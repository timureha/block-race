import {scrypt,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import type {DatabaseSync} from 'node:sqlite';
import {mergeData,type Data} from '../src/accountData.ts';

const digest=(token:string)=>createHash('sha256').update(token).digest('hex');
const random=(n=32)=>randomBytes(n).toString('hex');
const derive=(password:string,salt:string)=>new Promise<Buffer>((resolve,reject)=>
 scrypt(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024},(err,key)=>err?reject(err):resolve(key)));
const fail=(error:string,status=400)=>({status,body:{error}});
const lifetime=30*86400;
export function accounts(db:DatabaseSync,save:()=>Promise<void>){
 db.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,login TEXT UNIQUE,salt TEXT,password BLOB,data TEXT);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner TEXT,expires INTEGER);`);
 const lookup=db.prepare('SELECT login,data FROM accounts WHERE id=?');
 const linked=db.prepare('SELECT 1 FROM accounts WHERE id=?');
 const session=db.prepare('SELECT 1 FROM sessions WHERE token=? AND owner=? AND expires>?');
 const token=(cookie:string)=>digest(cookie.match(/(?:^|; *)br_session=([a-f0-9]{64})(?:;|$)/)?.[1]||'');
 const valid=(id:string,cookie:string)=>!!session.get(token(cookie),id,Date.now());
 const allowed=(id:string,cookie:string)=>!linked.get(id)||valid(id,cookie);
 const limits=new Map<string,number>();
 setInterval(()=>limits.clear(),600000).unref();
 let busy=0;
 async function api(id:string,cookie:string,input:Record<string,unknown>,ip:string){
  const {action,login,password}=input;
  const row=lookup.get(id);
  const ok=(body:object,sessionKey?:string)=>({status:200,body,cookie:sessionKey===undefined?undefined:
   'br_session='+sessionKey+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(sessionKey?lifetime:0)+(process.env.RENDER||process.env.NODE_ENV==='production'?'; Secure':'')});
  if(action==='status'&&!row)return ok({guest:true});
  if(action==='password'){
   if(!row||!valid(id,cookie))return fail('Войди в аккаунт заново',401);
   const next=input.next;
   if(typeof password!=='string'||password.length>128||typeof next!=='string'||next.length<10||next.length>128||password===next)
    return fail('Новый пароль должен отличаться от текущего и содержать 10–128 символов.');
   const bucket='change:'+id;
   if(busy>=2||(limits.get(bucket)||0)>=8)return fail('Слишком много попыток. Попробуй позже.',429);
   limits.set(bucket,(limits.get(bucket)||0)+1);
   const user=db.prepare('SELECT salt,password FROM accounts WHERE id=?').get(id)!;
   const salt=random(16),value=random();
   busy++;
   let key:Buffer;
   try{
    if(!timingSafeEqual(await derive(password,String(user.salt)),user.password as Uint8Array))return fail('Неверный текущий пароль',403);
    key=await derive(next,salt);
   }finally{busy--}
   if(!valid(id,cookie))return fail('Войди в аккаунт заново',401);
   db.exec('BEGIN IMMEDIATE');
   try{
    db.prepare('UPDATE accounts SET password=?,salt=? WHERE id=?').run(key,salt,id);
    db.prepare('DELETE FROM sessions WHERE owner=?').run(id);
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(value),id,Date.now()+lifetime*1000);
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e}
   await save();
   return ok({changed:true},value);
  }
  if(action==='login'||action==='register'){
   if(typeof login!=='string'||!/^[a-zA-Z0-9_-]{3,32}$/.test(login)||typeof password!=='string'||password.length<10||password.length>128)
    return fail('Логин — 3–32 латинских буквы, цифры, _ или -. Пароль — 10–128 символов.');
   const name=login.toLowerCase();
   if(busy>=2||[ip,'@'+name].some(k=>(limits.get(k)||0)>=15))return fail('Слишком много попыток. Попробуй позже.',429);
   for(const k of [ip,'@'+name])limits.set(k,(limits.get(k)||0)+1);
   const register=action==='register';
   if(register&&(!/^[a-f0-9]{48}$/.test(id)||row))return fail('Войди в существующий аккаунт');
   const user=db.prepare('SELECT * FROM accounts WHERE login=?').get(name);
   const salt=register?random(16):String(user?.salt||random(16));
   busy++;
   let key:Buffer;
   try{key=await derive(password,salt)}finally{busy--}
   let data:string;
   if(register){
    data=JSON.stringify(mergeData({},(input.data??{}) as Data));
    if(!db.prepare('INSERT OR IGNORE INTO accounts VALUES (?,?,?,?,?)').run(id,name,salt,key,data).changes)return fail('Логин или профиль уже занят',409);
   }else{
    if(!user||db.prepare('SELECT salt FROM accounts WHERE id=?').get(user.id)?.salt!==salt||!timingSafeEqual(key,user.password as Uint8Array))return fail('Неверный логин или пароль',401);
    id=String(user.id);data=String(lookup.get(id)!.data);
   }
   const value=random();
   db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(),token(cookie));
   db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(value),id,Date.now()+lifetime*1000);
   await save();
   return ok({id,login:name,data:JSON.parse(data)},value);
  }
  if(!row||!valid(id,cookie))return fail('Войди в аккаунт заново',401);
  if(action==='status')return ok({login:row.login,data:JSON.parse(String(row.data))});
  if(action==='sync'){
   const data=mergeData(JSON.parse(String(row.data)),(input.data??{}) as Data);
   const serialized=JSON.stringify(data);
   if(serialized!==row.data)db.prepare('UPDATE accounts SET data=? WHERE id=?').run(serialized,id);
   await save();
   return ok({saved:true});
  }
  if(action==='logout'){
   db.prepare('DELETE FROM sessions WHERE token=?').run(token(cookie));
   await save();return ok({},'');
  }
  return fail('Неизвестная команда');
 }
 return {allowed,api};
}
