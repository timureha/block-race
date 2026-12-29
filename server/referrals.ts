import {randomBytes} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import {coins} from '../src/prices.ts';
import {publicId} from './publicId.ts';

export function referrals(db:DatabaseSync){
 db.exec(`CREATE TABLE IF NOT EXISTS referrals(
  owner TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, inviter TEXT,
  CHECK(owner<>inviter));
  CREATE TABLE IF NOT EXISTS referral_limits(bucket TEXT PRIMARY KEY,day TEXT,n INTEGER);
  CREATE INDEX IF NOT EXISTS referral_inviter ON referrals(inviter)`);
 const lookup=db.prepare('SELECT code,inviter FROM referrals WHERE owner=?');
 const count=db.prepare('SELECT count(*) AS n FROM referrals WHERE inviter=?');
 const award=db.prepare('INSERT INTO coin_events(owner,event,amount) VALUES(?,?,?)');
 function status(id:string){
  let row=lookup.get(id);
  while(!row){
   db.prepare('INSERT OR IGNORE INTO referrals(owner,code) VALUES(?,?)').run(id,randomBytes(6).toString('hex').toUpperCase());
   row=lookup.get(id);
  }
  return {code:String(row.code),used:!!row.inviter,count:Number(count.get(id)?.n)};
 }
 const fail=(error:string)=>({status:400,body:{error}});
 return function handle(id:string,raw?:unknown,network=''){
  if(raw===undefined)return {status:200,created:!lookup.get(id),body:status(id)};
  const code=typeof raw==='string'?raw.trim().toUpperCase():'';
  if(!/^[A-F0-9]{12}$/.test(code))return fail('Введи 12 символов кода друга.');
  const parent=db.prepare('SELECT owner FROM referrals WHERE code=?').get(code);
  if(!parent)return fail('Код не найден. Проверь его у друга.');
  const inviter=String(parent.owner);
  if(inviter===id)return fail('Это ваш код. Введите код друга.');
  if(status(id).used)return fail('Вы уже активировали код друга.');
  const cycle=db.prepare(`WITH RECURSIVE chain(owner) AS (
    SELECT ? UNION SELECT r.inviter FROM referrals r JOIN chain c ON r.owner=c.owner WHERE r.inviter IS NOT NULL
   ) SELECT 1 FROM chain WHERE owner=?`).get(inviter,id);
  if(cycle)return fail('Нельзя приглашать друг друга по кругу.');
  const day=new Date().toISOString().slice(0,10);
  const bucket=publicId(day+':'+network);
  if(network&&Number(db.prepare('SELECT n FROM referral_limits WHERE bucket=?').get(bucket)?.n??0)>=3)
   return fail('В этой сети сегодня уже активировали три приглашения. Попробуй завтра.');
  db.exec('BEGIN IMMEDIATE');
  try{
   if(network){
    db.prepare('DELETE FROM referral_limits WHERE day<?').run(day);
    db.prepare('INSERT INTO referral_limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET n=n+1').run(bucket,day);
   }
   db.prepare('UPDATE referrals SET inviter=? WHERE owner=?').run(inviter,id);
   award.run(id,'referral:joined',coins.referral);
   award.run(inviter,'referral:friend:'+publicId(id),coins.referral);
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error}
  return {status:200,body:status(id)};
 };
}
