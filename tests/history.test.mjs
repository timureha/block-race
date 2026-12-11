import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
const ids=Array.from({length:3},(_,i)=>'history-player-123456789-'+i);

test('finished matches enter each player history once and survive restart',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;
 try{
  let api=createRoomService(db,()=>now),code=api('POST',ids[0],{action:'create',ranked:true}).body.code;
  api('POST',ids[1],{action:'join',code});now=15000;
  assert.equal(api('POST',ids[1],{action:'resign',code}).status,200);
  const first=api('POST',ids[0],{action:'history'}).body;
  assert.equal(first.totals.matches,1);assert.equal(first.totals.wins,1);assert.equal(first.history[0].mode,'ranked');
  assert.equal(api('POST',ids[1],{action:'history'}).body.totals.losses,1);
  api('POST',ids[0],{action:'resign',code});
  api=createRoomService(db,()=>now);
  assert.equal(api('POST',ids[0],{action:'history'}).body.totals.matches,1);
  db.prepare('DELETE FROM rooms WHERE code=?').run(code);
  assert.equal(api('POST',ids[0],{action:'history'}).body.totals.matches,1);
 }finally{db.close()}
});

test('group readiness waits for every player and early exit keeps the earned score',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;
 try{
  const api=createRoomService(db,()=>now),code=api('POST',ids[0],{action:'create',race:true}).body.code;
  for(const id of ids.slice(1))api('POST',id,{action:'join',code});
  assert.equal(api('POST',ids[0],{action:'ready',code,ready:true}).body.start,null);
  assert.equal(api('POST',ids[1],{action:'ready',code,ready:true}).body.start,null);
  assert.equal(api('POST',ids[1],{action:'ready',code,ready:false}).body.players[1].ready,false);
  assert.equal(api('POST',ids[2],{action:'ready',code,ready:true}).body.start,null);
  assert.equal(api('POST',ids[1],{action:'ready',code,ready:true}).body.start,15000);
  assert.equal(api('POST',ids[1],{action:'ready',code,ready:false}).status,409);
  now=15000;const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);raw.players[1].game.score=321;db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code);
  assert.equal(api('POST',ids[1],{action:'resign',code}).status,200);
  assert.equal(api('POST',ids[1],{action:'history'}).body.history[0].score,321);
  api('POST',ids[0],{action:'resign',code});api('POST',ids[2],{action:'resign',code});
  assert.equal(api('POST',ids[1],{action:'history'}).body.history[0].score,321);
 }finally{db.close()}
});

test('cooperative and team rooms wait for all ready players and balanced teams',()=>{
 for(const teamBattle of [false,true]){
  const db=new DatabaseSync(':memory:');let now=10000;
  try{
   const api=createRoomService(db,()=>now),code=api('POST',ids[0],{action:'create',coop:!teamBattle,teamBattle}).body.code;
   api('POST',ids[1],{action:'join',code});
   if(teamBattle)api('POST',ids[2],{action:'join',code});
   assert.equal(api('POST',ids[0],{action:'ready',code,ready:true}).body.start,null);
   assert.equal(api('POST',ids[1],{action:'ready',code,ready:true}).body.start,teamBattle?null:15000);
   if(teamBattle){assert.equal(api('POST',ids[2],{action:'ready',code,ready:true}).body.start,null);const fourth='history-player-123456789-4';api('POST',fourth,{action:'join',code});assert.equal(api('POST',fourth,{action:'ready',code,ready:true}).body.start,15000);}
   assert.equal(api('POST',teamBattle?'history-player-123456789-5':ids[2],{action:'join',code}).status,409);
  }finally{db.close()}
 }
});
