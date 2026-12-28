import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {accounts} from '../server/accounts.ts';
import {openStore} from '../server/storage.ts';
import {createRoomService} from '../server/rooms.ts';

test('password change rotates session and blocks old credentials without resetting progress',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  let offline=false;
  const service=accounts(db,async()=>{if(offline)throw Error('offline')});
  const id='c'.repeat(48),login='test_user',password='password-old',next='password-new';
  const call=(action,cookie='',args={})=>service.api(id,cookie,{action,...args},'ip');
  const first=await call('register','',{login,password});
  const other=await call('login','',{login,password});
  assert.equal((await call('password','',{password,next})).status,401);
  assert.equal((await call('password',first.cookie,{password:'wrong',next})).status,403);
  assert.equal(service.allowed(id,other.cookie),true);
  offline=true;
  await assert.rejects(call('sync',first.cookie,{data:{'block-name':'Тест'}}),/offline/);
  offline=false;
  assert.equal((await call('sync',first.cookie,{data:{'block-name':'Тест'}})).body.saved,true);
  const updated=await call('password',first.cookie,{password,next});
  assert.equal(updated.status,200);
  assert.equal(service.allowed(id,first.cookie),false);
  assert.equal(service.allowed(id,other.cookie),false);
  assert.equal(service.allowed(id,updated.cookie),true);
  assert.equal((await call('login','',{login,password})).status,401);
  assert.equal((await call('login','',{login,password:next})).body.data['block-name'],'Тест');
 }finally{db.close()}
});

function mock(){
 const rows=new Map();
 async function redis(cmd,...args){
  if(cmd==='EXISTS')return Number(rows.has('0'));
  if(cmd==='HEXISTS')return Number(args[0]==='br:push'&&args[1]==='keys'&&rows.has('pushKeys'));
  if(cmd==='HGET')return rows.get('head');
  if(cmd==='HMGET')return args.slice(1).map(k=>rows.get(k));
  assert.equal(cmd,'EVAL');
  if((rows.get('head')||'')!==args[3])return 0;
  rows.set('head',args[4]);
  for(let i=5;i<args.length;i+=2)rows.set(args[i],args[i+1]);
  return 1;
 }
 return {rows,redis};
}
test('legacy guest retains rating, two sessions, logout, restore without local files',async()=>{
 const root=await mkdtemp(join(tmpdir(),'br-test-')),path=join(root,'old.sqlite');
 const id='a'.repeat(48),credentials={login:'Tester',password:'test-password'};
 const original=new DatabaseSync(path);
 createRoomService(original)('POST',id,{action:'profile',name:'Игрок'});
 original.prepare('UPDATE ratings SET rating=1267 WHERE id=?').run(id);
 original.close();
 const {redis,rows}=mock();
 const a=await openStore(path,redis);
 const first=accounts(a.db,a.save);
 const result=await first.api(id,'',{action:'register',...credentials,data:{'block-records:':'{"endless":101}' }},'ip');
 assert.equal(result.status,200);
 assert.equal(first.allowed(id,''),false);
 assert.equal(first.allowed(id,result.cookie),true);
 assert.equal((await first.api(id,'',{action:'login',...credentials,password:'wrongpassword'},'ip')).status,401);
 const login=await first.api('b'.repeat(48),'',{action:'login',...credentials},'ip');
 assert.equal(login.body.id,id);
 await first.api(id,login.cookie,{action:'sync',data:{'block-records:':'{"endless":22,"timed":{"60":75}}'}},'ip');
 await first.api(id,login.cookie,{action:'logout'},'ip');
 a.db.close();
 const b=await openStore(join(root,'missing'),redis);
 const second=accounts(b.db,b.save);
 assert.equal(second.allowed(id,login.cookie),false);
 assert.equal(second.allowed(id,result.cookie),true);
 assert.equal(b.db.prepare('select rating from ratings where id=?').get(id).rating,1267);
 const data=(await second.api(id,result.cookie,{action:'status'},'ip')).body.data;
 assert.deepEqual(JSON.parse(data['block-records:']),{endless:101,timed:{30:0,60:75,120:0}});
 b.db.close();
 rows.set('0','broken');
 await assert.rejects(openStore(path,redis));
});
test('stale server cannot replace newer snapshot',async()=>{
 const {redis}=mock();
 await assert.rejects(openStore(':memory:',redis,false),/Missing Redis snapshot/);
 const a=await openStore(':memory:',redis);
 a.db.exec('CREATE TABLE scores(n); INSERT INTO scores VALUES(42)');
 await a.save();
 const b=await openStore(':memory:',redis);
 a.db.exec('INSERT INTO scores VALUES(43)');
 await a.save();
 b.db.exec('INSERT INTO scores VALUES(44)');
 await assert.rejects(b.save(),/Another server/);
 a.db.close();b.db.close();
});

test('Render upgrade creates a separate snapshot once and refuses incomplete storage',async()=>{
 const {redis,rows}=mock();
 await assert.rejects(openStore(':memory:',redis,'upgrade'),/Missing legacy/);
 rows.set('pushKeys','existing');
 rows.set('wallet','35');
 const a=await openStore(':memory:',redis,'upgrade');
 accounts(a.db,a.save);
 createRoomService(a.db)('POST','a'.repeat(48),{action:'profile',name:'Existing'});
 await a.save();a.db.close();
 const b=await openStore(':memory:',redis,'upgrade');
 assert.equal(b.db.prepare('select name from ratings').get().name,'Existing');
 b.db.close();
 assert.equal(rows.get('wallet'),'35');assert.equal(rows.get('pushKeys'),'existing');
 rows.delete('head');
 await assert.rejects(openStore(':memory:',redis,'upgrade'),/damaged snapshot/);
});
