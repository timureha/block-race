import type {DatabaseSync} from 'node:sqlite';
import {weekPrizes} from '../src/calendar.ts';
import {referrals} from './referrals.ts';
import {passState,rewards as passRewards} from '../src/pass.ts';
import {experience} from './experience.ts';
import {levelCoins,progress as levelProgress,trophies,trophy} from '../src/levels.ts';
import {publicId} from './publicId.ts';
import {catalog,findItem,rewards} from '../src/catalog.ts';
import {utcDay,tracker,earned,dailyGoals,weeklyGoals,weekStart,ahead,type Tracker} from '../src/quests.ts';
import {coins} from '../src/prices.ts';

// Keep awards in the same SQLite transaction as the event that earned them.
export function setupCoins(db:DatabaseSync){
 db.exec(`CREATE TABLE IF NOT EXISTS coin_events(
  owner TEXT NOT NULL,event TEXT NOT NULL,amount INTEGER NOT NULL,synced INTEGER DEFAULT 0,
  PRIMARY KEY(owner,event));
 CREATE INDEX IF NOT EXISTS coin_queue ON coin_events(synced,owner);
 DROP TRIGGER IF EXISTS win_coins;
 DROP TRIGGER IF EXISTS daily_coins;
 CREATE TRIGGER daily_coins AFTER INSERT ON daily_runs
 BEGIN INSERT OR IGNORE INTO coin_events(owner,event,amount) VALUES(NEW.id,'daily:'||NEW.day,${coins.daily}); END;`);
 const earn=db.prepare('INSERT OR IGNORE INTO coin_events(owner,event,amount) VALUES(?,?,?)');
 return {
  awardBadge:(id:string,bit:number)=>earn.run(id,'badge:'+bit,coins.badge),
  awardWin:(id:string,code:string,round:number,amount=Number(coins.win))=>earn.run(id,'win:'+code+':'+round,amount)
 };
}

// All event IDs and prices are assigned by the server. Retry the same purchase
// after a lost response without charging the player twice.
export const script=`
local k=KEYS[1]
local balance=tonumber(redis.call('HGET',k,'balance') or '0')
local price=tonumber(ARGV[2])
local equip=ARGV[3]
local prev=redis.call('HGET',k,'tasks') or ''
if ARGV[4]~='' then
 local incoming=cjson.decode(ARGV[4])
 if prev~='' then
  local saved=cjson.decode(prev)
  if saved.week and incoming.week and saved.week.day==incoming.week.day then
   for i=1,3 do incoming.week.counts[i]=math.max(saved.week.counts[i],incoming.week.counts[i]) end
   saved.week=incoming.week
  end
  if saved.day==incoming.day then
   for i=1,3 do incoming.counts[i]=math.max(saved.counts[i],incoming.counts[i]) end
  elseif saved.day>incoming.day then incoming=saved end
 end
 prev=cjson.encode(incoming)
 redis.call('HSET',k,'tasks',prev)
end
for i=5,#ARGV,2 do
 if redis.call('HSETNX',k,ARGV[i],ARGV[i+1])==1 then balance=balance+tonumber(ARGV[i+1]) end
end
if redis.call('HEXISTS',k,'pass1:35')==1 and redis.call('HSETNX',k,'pass-lagoon',1)==1 then
 if redis.call('HSETNX',k,'shop:lagoon',0)==1 then
  redis.call('HSET',k,'owned',(redis.call('HGET',k,'owned') or '')..',lagoon')
 else
  balance=balance+50
  redis.call('HSET',k,'balance',balance,'lagoon-refund',50)
 end
end
local spend=ARGV[1]
local ok=1
if spend~='' and redis.call('HEXISTS',k,spend)==0 then
 local hints=string.match(spend,'^hint:([%w%-]+):%d+$')
 if balance<price or (hints and tonumber(redis.call('HGET',k,'hints:'..hints) or '0')>=2) then ok=0
 else
  if hints then redis.call('HINCRBY',k,'hints:'..hints,1) end
  balance=balance-price
  redis.call('HSET',k,spend,-price)
  if string.sub(spend,1,5)=='shop:' then
   local prev=redis.call('HGET',k,'owned') or ''
   redis.call('HSET',k,'owned',prev..','..string.sub(spend,6))
  end
 end
end
if #ARGV>4 or spend~='' then redis.call('HSET',k,'balance',balance) end
local rewards=redis.call('HEXISTS',k,'pass1:50')==1 and ',pulsar' or ''
local earnedFrame=false
${rewards.map(i=>"if redis.call('HEXISTS',k,'badge:"+i.badge+"')==1 then rewards=rewards..',"+i.id+"'"+(i.category==='frame'?" if equip=='"+i.id+"' then earnedFrame=true end":"")+" end").join('\n')}
local milestone=string.match(equip,'^level%-(%d+)$')
if milestone and redis.call('HEXISTS',k,'level:'..milestone)==1 then earnedFrame=true end
if equip~='' and ok==1 then
 if equip=='none' or earnedFrame or redis.call('HEXISTS',k,'shop:'..equip)==1 then
  redis.call('HSET',k,'frame',equip)
 else ok=0 end
end
local items=redis.call('HMGET',k,'frame','owned')
return {balance,ok,items[1] or 'none',(items[2] or '')..rewards,prev}`;

type Redis=(...args:string[])=>Promise<any>;
export function createWallet(db:DatabaseSync,remote?:Redis,clock=Date.now){
 const refer=referrals(db);
 const insert=db.prepare('INSERT OR IGNORE INTO coin_events(owner,event,amount) VALUES(?,?,?)');
 const activity=db.prepare(`SELECT
  COALESCE(SUM(CASE
   WHEN event GLOB 'weekly:*:[012]' THEN 3
   WHEN event GLOB 'quest:*:[012]' OR event GLOB 'win:*' OR event GLOB 'daily:*'
     OR event GLOB 'badge:*' OR event GLOB 'bot:*' THEN 1 ELSE 0 END),0) AS points,
  COUNT(CASE WHEN event GLOB 'pass1:*' THEN 1 END) AS claimed
  FROM coin_events WHERE owner=?`);
 function readPass(id:string){
  const row=activity.get(id)!;
  return passState(Number(row.points),Number(row.claimed));
 }
 const pending=db.prepare('SELECT event,amount FROM coin_events WHERE owner=? AND synced=0');
 const mark=db.prepare('UPDATE coin_events SET synced=1 WHERE owner=? AND event=?');
 const total=db.prepare('SELECT COALESCE(SUM(amount),0) AS balance FROM coin_events WHERE owner=?');
 const exists=db.prepare('SELECT 1 FROM coin_events WHERE owner=? AND event=?');
 db.exec('CREATE TABLE IF NOT EXISTS frames(profile TEXT PRIMARY KEY,frame TEXT)');
 db.exec('CREATE TABLE IF NOT EXISTS quest_progress(owner TEXT PRIMARY KEY, payload TEXT NOT NULL)');
 const readTasks=(id:string)=>db.prepare('SELECT payload FROM quest_progress WHERE owner=?').get(id)?.payload;
 function saveTasks(id:string,progress:Tracker){
  const old=readTasks(id);
  const merged=tracker(progress.day,progress,old?JSON.parse(String(old)):null);
  db.prepare('INSERT OR REPLACE INTO quest_progress VALUES(?,?)').run(id,JSON.stringify(merged));
 }
 function questPaid(id:string,p:Tracker,weekly:boolean){
  const period=weekly?p.week:p;
  return earned(period,weekly).map((value,i)=>exists.get(id,(weekly?'weekly:':'quest:')+period.day+':'+i)?value:0);
 }
 function claimQuests(id:string,weekly:boolean,date:unknown,index:unknown){
  const raw=readTasks(id);
  const p=tracker(utcDay(),raw?JSON.parse(String(raw)):null);
  const period=weekly?p.week:p;
  if(date!==period.day||!['all',0,1,2,3].includes(index as number))return false;
  earned(period,weekly).forEach((value,i)=>{
   if(value&&(index==='all'||index===i))insert.run(id,(weekly?'weekly:':'quest:')+period.day+':'+i,value);
  });
  return true;
 }
 async function frame(profile:string){
  if(!/^[a-f0-9]{64}$/.test(profile))return 'none';
  const value=remote?await remote('HGET','br:coins:'+profile,'frame'):db.prepare('SELECT frame FROM frames WHERE profile=?').get(profile)?.frame;
  return trophy(value)||findItem(value)?.category==='frame'?String(value):'none';
 }
 async function settle(id:string,spend='',price:number=coins.revive,equip=''){
  const {level}=levelProgress(experience(db,id));
  const last=Number(db.prepare("SELECT MAX(CAST(substr(event,7) AS INTEGER)) AS n FROM coin_events WHERE owner=? AND event LIKE 'level:%'").get(id)?.n??1);
  for(let n=last+1;n<=level;n++)insert.run(id,'level:'+n,levelCoins);
  const frames=trophies.slice(0,Math.floor(Math.max(last,level)/5)).map(t=>t.id);
  const day=utcDay();
  const current=readTasks(id);
  const progress=tracker(day,current?JSON.parse(String(current)):null);
  if(remote){
   const rows=pending.all(id);
   const result=await remote('EVAL',script,'1','br:coins:'+publicId(id),spend,String(price),equip,current?JSON.stringify(progress):'',...rows.flatMap(row=>[String(row.event),String(row.amount)]));
   if(!Array.isArray(result)||!Number.isSafeInteger(result[0])||![0,1].includes(result[1]))throw Error('Wallet unavailable');
   const tasks=tracker(day,progress,result[4]?JSON.parse(result[4]):null);
   if(ahead(tasks,progress))saveTasks(id,tasks);
   for(const row of rows)mark.run(id,row.event);
   return {tasks,balance:result[0] as number,ok:!!result[1],frame:result[2]??'none',owned:String(result[3]??'').split(',').filter(Boolean).concat(frames)};
  }
  if(exists.get(id,'pass1:35')&&!exists.get(id,'pass-lagoon')){
   if(exists.get(id,'shop:lagoon'))insert.run(id,'lagoon-refund',50);
   else insert.run(id,'shop:lagoon',0);
   insert.run(id,'pass-lagoon',0);
  }
  let balance=Number(total.get(id)?.balance);
  if(spend&&!exists.get(id,spend)){
   if(spend.startsWith('hint:')&&Number(db.prepare('SELECT COUNT(*) AS n FROM coin_events WHERE owner=? AND event GLOB ?').get(id,spend.slice(0,spend.lastIndexOf(':')+1)+'*')?.n)>=2)return {balance,ok:false};
   if(balance<price)return {balance,ok:false};
   insert.run(id,spend,-price);balance-=price;
  }
  const unlocked=(i:typeof catalog[number])=>i.pass?exists.get(id,'pass1:50'):exists.get(id,i.badge===undefined?'shop:'+i.id:'badge:'+i.badge);
  if(equip){
   if(equip!=='none'&&!frames.includes(equip)&&!catalog.some(i=>i.id===equip&&unlocked(i)))return {balance,ok:false};
   db.prepare('INSERT OR REPLACE INTO frames(profile,frame) VALUES(?,?)').run(publicId(id),equip);
  }
  const owned=catalog.filter(unlocked).map(i=>i.id).concat(frames);
  return {tasks:progress,balance,ok:true,owned,frame:await frame(publicId(id))};
 }
 function calendar(id:string,claim:boolean){
  const time=clock(),date=utcDay(time);
  const event='login:'+date;
  const dayAt=(offset:number)=>'login:'+utcDay(time-offset*86400000);
  const days=db.prepare('SELECT event,amount FROM coin_events WHERE owner=? AND event BETWEEN ? AND ? ORDER BY event DESC').all(id,dayAt(6),event);
  const claimed=days[0]?.event===event;
  let day=1;
  // A completed week starts a new cycle even if no day was missed.
  for(let offset=1;offset<=6;offset++){
   const prior=days[claimed?offset:offset-1];
   if(prior?.event!==dayAt(offset)||prior.amount===35||prior.amount===weekPrizes[6])break;
   day++;
  }
  if(claim&&!claimed)insert.run(id,event,weekPrizes[day-1]);
  const paid=days.slice(0,day-(claimed?0:1)).reverse().map(d=>Number(d.amount));
  if(claim&&!claimed)paid.push(weekPrizes[day-1]);
  return {date,day,claimed:claimed||claim,paid};
 }
 async function api(id:string,input:Record<string,unknown>,network=''){
  if(!/^[-a-zA-Z0-9]{20,80}$/.test(id))return {status:401,body:{}};
  const {action,run,level}=input;
  if(action==='referrals')return refer(id);
  if(action==='redeem-referral')return refer(id,input.code??'',network);
  if(action==='calendar')return {status:200,body:calendar(id,false)};
  if(action==='claim-login'){
   const login=calendar(id,true);
   try{return {status:200,body:{...await settle(id),login}}}catch{return {status:503,body:{}}}
  }
  let spend='',price:number=coins.revive,equip='';
  const item=findItem(input.item);
  if(action==='hint'&&typeof run==='string'&&/^(solo|review)-[0-9]{1,10}$/.test(run)&&typeof input.index==='number'&&Number.isSafeInteger(input.index)&&input.index>=0){
   spend='hint:'+run+':'+input.index;price=20;
  }else if(action==='revive'&&input.mode==='endless'&&typeof run==='string'&&/^\d{1,10}-\d{10,15}$/.test(run))spend='revive:'+run;
  else if(action==='buy'&&item&&!item.pass&&item.badge===undefined){
   spend='shop:'+item.id;price=item.price;
   if(item.category==='frame')equip=item.id;
  }else if(action==='frame'&&(input.item==='none'||trophy(input.item)||item?.category==='frame'))equip=String(input.item);
  else if(action==='bot-win'&&(level==='easy'||level==='medium'||level==='hard')){
   // Bot matches are local. Bound these claims independently of online wins.
   insert.run(id,'bot:'+new Date().toISOString().slice(0,10)+':'+level,coins.bot);
  }else if(action==='quests'){
   const day=utcDay(),counts=input.counts;
   if(input.day!==day||!Array.isArray(counts)||counts.length!==3||dailyGoals(day).some((g,i)=>!Number.isSafeInteger(counts[i])||counts[i]<0||counts[i]>g.goal))return {status:400,body:{}};
   const monday=weekStart(day);
   const week=input.week as Partial<Tracker['week']>|undefined;
   const weeklyCounts=week?.counts;
   if(week!==undefined&&(week?.day!==monday||!Array.isArray(weeklyCounts)||weeklyCounts.length!==3||weeklyGoals(monday).some((g,i)=>!Number.isSafeInteger(weeklyCounts[i])||weeklyCounts[i]<0||weeklyCounts[i]>g.goal)))return {status:400,body:{}};
   saveTasks(id,{day,counts,week:{day:monday,counts:week?.counts??[0,0,0]}});
  }else if(action==='claim-quests'){
   if(typeof input.weekly!=='boolean'||!claimQuests(id,input.weekly,input.day,input.index))return {status:400,body:{}};
  }else if(action==='claim-pass'){
   const {claimed,level}=readPass(id);
   // Unique wallet events make retries safe in both SQLite and Redis.
   for(let i=claimed;i<level;i++)insert.run(id,'pass1:'+(i+1),passRewards[i]);
  }else if(action!=='balance')return {status:400,body:{}};
  try{
   const body=await settle(id,spend,price,equip);
   return {status:body.ok?200:409,body:{...body,pass:readPass(id),...(body.tasks?{paid:{day:body.tasks.day,daily:questPaid(id,body.tasks,false),weekly:questPaid(id,body.tasks,true)}}:{})}};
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
 return {api,flush,frame};
}
