import type {DatabaseSync} from 'node:sqlite';
import {publicId} from './publicId.ts';
import {coins} from '../src/prices.ts';

// Keep awards in the same SQLite transaction as the event that earned them.
export function setupCoins(db:DatabaseSync){
 db.exec(`CREATE TABLE IF NOT EXISTS coin_events(
  owner TEXT NOT NULL,event TEXT NOT NULL,amount INTEGER NOT NULL,synced INTEGER DEFAULT 0,
  PRIMARY KEY(owner,event));
 CREATE INDEX IF NOT EXISTS coin_queue ON coin_events(synced,owner);
 CREATE TRIGGER IF NOT EXISTS win_coins AFTER INSERT ON match_history
 WHEN NEW.result='win' AND NEW.mode NOT IN ('daily','coop')
 BEGIN INSERT OR IGNORE INTO coin_events(owner,event,amount) VALUES(NEW.id,'win:'||NEW.code||':'||NEW.round,${coins.win}); END;
 CREATE TRIGGER IF NOT EXISTS daily_coins AFTER INSERT ON daily_runs
 BEGIN INSERT OR IGNORE INTO coin_events(owner,event,amount) VALUES(NEW.id,'daily:'||NEW.day,${coins.daily}); END;`);
 const earn=db.prepare('INSERT OR IGNORE INTO coin_events(owner,event,amount) VALUES(?,?,?)');
 return (id:string,bit:number)=>earn.run(id,'badge:'+bit,coins.badge);
}

// All event IDs and prices are assigned by the server. Retry the same purchase
// after a lost response without charging the player twice.
export const script=`
local k=KEYS[1]
local balance=tonumber(redis.call('HGET',k,'balance') or '0')
for i=2,#ARGV,2 do
 if redis.call('HSETNX',k,ARGV[i],ARGV[i+1])==1 then balance=balance+tonumber(ARGV[i+1]) end
end
local spend=ARGV[1]
local ok=1
if spend~='' and redis.call('HEXISTS',k,spend)==0 then
 if balance<${coins.revive} then ok=0
 else
  balance=balance-${coins.revive}
  redis.call('HSET',k,spend,'-${coins.revive}')
 end
end
if #ARGV>1 or spend~='' then redis.call('HSET',k,'balance',balance) end
return {balance,ok}`;

type Redis=(...args:string[])=>Promise<any>;
export function createWallet(db:DatabaseSync,remote?:Redis){
 const insert=db.prepare('INSERT OR IGNORE INTO coin_events(owner,event,amount) VALUES(?,?,?)');
 const pending=db.prepare('SELECT event,amount FROM coin_events WHERE owner=? AND synced=0');
 const mark=db.prepare('UPDATE coin_events SET synced=1 WHERE owner=? AND event=?');
 const total=db.prepare('SELECT COALESCE(SUM(amount),0) AS balance FROM coin_events WHERE owner=?');
 const exists=db.prepare('SELECT 1 FROM coin_events WHERE owner=? AND event=?');
 async function settle(id:string,spend=''){
  if(remote){
   const rows=pending.all(id);
   const result=await remote('EVAL',script,'1','br:coins:'+publicId(id),spend,...rows.flatMap(row=>[String(row.event),String(row.amount)]));
   if(!Array.isArray(result)||!Number.isSafeInteger(result[0])||![0,1].includes(result[1]))throw Error('Wallet unavailable');
   for(const row of rows)mark.run(id,row.event);
   return {balance:result[0] as number,ok:!!result[1]};
  }
  let balance=Number(total.get(id)?.balance);
  if(spend&&!exists.get(id,spend)){
   if(balance<coins.revive)return {balance,ok:false};
   insert.run(id,spend,-coins.revive);balance-=coins.revive;
  }
  return {balance,ok:true};
 }
 async function api(id:string,input:Record<string,unknown>){
  if(!/^[-a-zA-Z0-9]{20,80}$/.test(id))return {status:401,body:{}};
  const {action,run,level}=input;
  let spend='';
  if(action==='revive'&&input.mode==='endless'&&typeof run==='string'&&/^\d{1,10}-\d{10,15}$/.test(run))spend='revive:'+run;
  else if(action==='bot-win'&&(level==='easy'||level==='medium'||level==='hard')){
   // Bot matches are local. Bound these claims independently of online wins.
   insert.run(id,'bot:'+new Date().toISOString().slice(0,10)+':'+level,coins.bot);
  }else if(action!=='balance')return {status:400,body:{}};
  try{
   const body=await settle(id,spend);
   return {status:body.ok?200:409,body};
  }catch{return {status:503,body:{}}}
 }
 let flushing=false;
 async function flush(){
  if(!remote||flushing)return;
  flushing=true;
  try{
   for(const row of db.prepare('SELECT DISTINCT owner FROM coin_events WHERE synced=0 LIMIT 40').all())await settle(String(row.owner));
  }finally{flushing=false}
 }
 return {api,flush};
}
