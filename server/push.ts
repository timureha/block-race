import {connectRedis} from './redis.ts';
import * as webpush from 'web-push';
import {createHash} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import {publicId} from './publicId.ts';

export const categories=['friend','invite','idle','result','daily','badge'] as const;
export type Category=typeof categories[number];
export type Sender=(id:string,type:Category,text:string,tag:string,ttl?:number)=>void;
type Device={owner:string,sub:webpush.PushSubscription,types:Category[],day?:string};
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export function validSubscription(s:any){
 try{
  const url=new URL(s.endpoint);
  return s.endpoint.length<1800&&url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
   /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/.test(url.hostname)&&
   /^[-_a-zA-Z0-9]{87}=?$/.test(s.keys.p256dh)&&/^[-_a-zA-Z0-9]{22}(==)?$/.test(s.keys.auth);
 }catch{return false}
}
export async function makePush(db:DatabaseSync,deliver=webpush.sendNotification.bind(webpush)){
 const remote=connectRedis();
 const durable=!!remote;
 const redis=remote!;
 db.exec('CREATE TABLE IF NOT EXISTS webpush(k TEXT PRIMARY KEY,v TEXT)');
 async function write(key:string,value?:unknown){
  if(durable)await redis(...(value?['HSET','br:push',key,JSON.stringify(value)]:['HDEL','br:push',key]));
  else if(value)db.prepare('INSERT OR REPLACE INTO webpush VALUES(?,?)').run(key,JSON.stringify(value));
  else db.prepare('DELETE FROM webpush WHERE k=?').run(key);
 }
 const rows:string[]=durable?await redis('HGETALL','br:push'):db.prepare('SELECT k,v FROM webpush').all().flatMap(r=>[String(r.k),String(r.v)]);
 const devices=new Map<string,Device>();
 let keys:ReturnType<typeof webpush.generateVAPIDKeys>|undefined;
 for(let i=0;i<rows.length;i+=2){
  if(rows[i]==='keys')keys=JSON.parse(rows[i+1]);
  else devices.set(rows[i],JSON.parse(rows[i+1]));
 }
 if(!keys){
  keys=webpush.generateVAPIDKeys();
  if(durable){
   await redis('HSETNX','br:push','keys',JSON.stringify(keys));
   keys=JSON.parse(await redis('HGET','br:push','keys')) as typeof keys;
  }else await write('keys',keys);
 }
 const vapidDetails={subject:'https://block-race-5mwu.onrender.com/',...keys};
 const has=(id:string,type:Category)=>[...devices.values()].some(d=>d.owner===publicId(id)&&d.types.includes(type));
 const foreground=new Map<string,Map<string,number>>();
 let sweepAt=0;
 function visibility(id:string,tab:unknown,visible:unknown){
  if(typeof tab!=='string'||!/^\w{1,24}$/.test(tab)||typeof visible!=='boolean'||!/^[-a-zA-Z0-9]{20,80}$/.test(id))return;
  const now=Date.now(),owner=publicId(id);
  if(now>=sweepAt){
   sweepAt=now+30000;
   for(const [key,tabs] of foreground){
    for(const [name,expires] of tabs)if(expires<=now)tabs.delete(name);
    if(!tabs.size)foreground.delete(key);
   }
  }
  const tabs=foreground.get(owner)??new Map<string,number>();
  if(visible){
   if(tabs.size<32||tabs.has(tab))tabs.set(tab,now+12000);
   foreground.set(owner,tabs);
  }else tabs.delete(tab);
 }
 async function sendOne(key:string,d:Device,type:Category|'test',text:string,tag:string,ttl:number){
  try{
   if(type!=='test'&&Array.from(foreground.get(d.owner)?.values()??[]).some(until=>until>Date.now()))return true;
   await deliver(d.sub,JSON.stringify({type,text,tag,until:Date.now()+ttl*1000}),{vapidDetails,TTL:ttl,timeout:8000,urgency:type==='daily'?'normal':'high'});
   return true;
  }catch(e:any){
   if([404,410].includes(e.statusCode)&&devices.get(key)===d){
    await write(key);devices.delete(key);
   }
   return false;
  }
 }
 const send:Sender=(id,type,text,tag,ttl=3600)=>{
  const owner=publicId(id);
  for(const [key,d] of devices)if(owner===d.owner&&d.types.includes(type))
   void sendOne(key,d,type,text,tag,ttl).catch(()=>console.warn('Push cleanup failed'));
 };
 let busy=false;
 async function daily(date=new Date()){
  const iso=date.toISOString(),day=iso.slice(0,10);
  if(busy||iso.slice(11,13)<'09')return;
  busy=true;
  try{
   const played=new Set(db.prepare('SELECT id FROM daily_runs WHERE day=?').all(day).map(r=>publicId(String(r.id))));
   for(const [key,d] of devices){
    if(d.day===day||!d.types.includes('daily')||played.has(d.owner))continue;
    if(await sendOne(key,d,'daily','Доступно новое испытание дня','daily-'+day,Math.min(21600,86400-Math.floor(Date.now()/1000)%86400))&&devices.get(key)===d){
     d.day=day;await write(key,d);
    }
   }
  }finally{busy=false}
 }
 const lastTest=new Map<string,number>();
 async function api(id:string,input:Record<string,unknown>){
  if(!/^[-a-zA-Z0-9]{20,80}$/.test(id))return {status:401,body:{}};
  if(input.action==='hidden'){visibility(id,input.tab,false);return {status:200,body:{}}}
  if(input.action==='key')return {status:200,body:{key:keys!.publicKey,durable}};
  const sub=input.sub as Device['sub'];
  if(!validSubscription(sub))return {status:400,body:{}};
  const key=hash(sub.endpoint),owner=publicId(id),old=devices.get(key);
  if(old&&old.owner!==owner)return {status:403,body:{}};
  if(input.action==='test'){
   if(!old)return {status:404,body:{}};
   const now=Date.now();
   if(now-(lastTest.get(key)??0)<30000)return {status:429,body:{}};
   lastTest.set(key,now);
   setTimeout(()=>lastTest.delete(key),30000).unref();
   const sent=await sendOne(key,old,'test','Проверка пройдена. Это устройство получает уведомления.','test-'+now,60);
   return {status:sent?200:502,body:{ok:sent,tag:'test-'+now}};
  }
  if(input.action==='remove'){
   if(old){await write(key);devices.delete(key)}
  }else if(input.action==='save'&&Array.isArray(input.types)){
   if(!old&&[...devices.values()].filter(d=>d.owner===owner).length>=8)return {status:429,body:{}};
   const types=categories.filter(t=>(input.types as unknown[]).includes(t));
   const device={owner,sub,types,day:old?.day??new Date().toISOString().slice(0,10)};
   if(JSON.stringify(old)!==JSON.stringify(device)){await write(key,device);devices.set(key,device)}
  }else return {status:400,body:{}};
  return {status:200,body:{ok:true}};
 }
 return {api,send,has,daily,visibility,redis:durable?redis:undefined};
}
