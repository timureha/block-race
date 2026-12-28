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

import {goldAt} from '../src/gold.ts';
import {resolvePlacement,fresh} from '../src/game.ts';
test('gold follows shared five second windows and awards a single bonus per wave',()=>{
 const room={start:10000,seed:123,gold:true,finished:false};
 assert.equal(goldAt(room,14999),null);
 const star=goldAt(room,15000);
 assert.equal(star.seconds,5);
 assert.equal(goldAt(room,19999).cell,star.cell);
 assert.equal(goldAt(room,20000),null);
 assert.notEqual(goldAt(room,25000).cell,star.cell);
 assert.equal(goldAt({...room,finished:true},15000),null);
 const game=fresh(11);
 game.pieces=[0,0,0];
 const x=star.cell%8,y=star.cell>>3;
 for(let i=0;i<8;i++)if(i!==x)game.board[y*8+i]=1;
 for(let i=0;i<8;i++)if(i!==y)game.board[i*8+x]=1;
 const normal=resolvePlacement(game,11,0,x,y);
 const bonus=resolvePlacement(game,11,0,x,y,undefined,true,star);
 assert.equal(bonus.gained-normal.gained,200);
 assert.equal(goldAt(room,15100,bonus.game.goldClaim),null);
 assert.equal(resolvePlacement({...game,frozen:2},11,0,x,y,undefined,false,star).goldBonus,100);
});
test('combined modifiers award server gold and protect archived replays after room deletion',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;
 try{
  let api=createRoomService(db,()=>now);
  const {code}=api('POST',ids[0],{action:'create',gold:true,attack:true}).body;
  api('POST',ids[1],{action:'join',code});now=20000;
  const room=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  const star=goldAt(room,now),y=star.cell>>3;
  const g=room.players[0].game;
  g.pieces=[0,0,0];g.board.fill(1,y*8+1,y*8+8);g.board[(y*8+9)%64]=1;
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);
  const result=api('POST',ids[0],{action:'move',code,slot:0,x:0,y,score:0,path:'AAQQQQABQQQQ'});
  assert.equal(result.body.players[0].game.score,351);
  assert.equal(result.body.players[1].game.frozen,3);
  const replay={action:'replay',code,round:1};
  assert.equal(api('POST',ids[0],replay).status,404);
  api('POST',ids[1],{action:'resign',code});
  db.prepare('DELETE FROM rooms WHERE code=?').run(code);
  api=createRoomService(db,()=>now);
  const entry=api('POST',ids[0],{action:'history'}).body.history[0];
  assert.equal(entry.mode,'mixed');assert.equal(entry.replay,1);
  assert.equal(api('POST',ids[2],replay).status,404);
  const saved=api('POST',ids[1],replay).body;
  assert.equal(saved.players[0].game.review.frames[0].path,'AAQQQQABQQQQ');
  assert.equal(saved.players[1].id,'you');
  assert.equal(saved.players[0].game.review.frames[0].goldBonus,200);
  assert.ok(ids.every(id=>!JSON.stringify(saved).includes(id)));
 }finally{db.close()}
});

test('replay analysis finds legal extra lines without rotating, dropping gold or altering the original',async()=>{
 const {analyzeReplay}=await import('../src/replayAnalysis.ts');
 const frame={board:'11111100'+'10000000'.repeat(6)+'10000220',placed:[61,62],rows:[],cols:[0],gain:10,score:10};
 const board='11111100'+'00000010'.repeat(6)+'00000220';
 const base={...frame,board,cols:[]};
 const review={frames:[base,{...base,gain:55}],moves:14};
 const before=JSON.stringify(review);
 const {alternatives,peak}=analyzeReplay(review);
 assert.equal(peak,1);
 assert.deepEqual(alternatives[0].placed,[6,7]);
 assert.deepEqual(alternatives[0].rows,[0]);
 assert.equal(JSON.stringify(review),before);
 const full={...base,board:'11111100'+'00000010'.repeat(6)+'22000010',placed:[56,57]};
 assert.deepEqual(analyzeReplay({frames:[full]}).alternatives[0].cols,[6]);
 const gold={...base,board:'11111100'+'00000010'.repeat(6)+'11111221',cols:[6],rows:[7],gold:63,goldBonus:200};
 assert.equal(analyzeReplay({frames:[gold]}).alternatives[0],null);
});
