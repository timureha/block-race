import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
const ids=Array.from({length:3},(_,i)=>'history-player-123456789-'+i);

test('experience uses personal best and unique badges for both profile views',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const api=createRoomService(db),post=body=>api('POST',ids[0],body).body;
  const profile=()=>post({action:'profile',details:true});
  const {publicId,xp}=profile();assert.equal(xp,0);
  for(const endlessBest of [1000,800])post({action:'sync-progress',badges:3,endlessBest});
  assert.equal(profile().xp,150);
  assert.equal(api('POST',ids[1],{action:'public-profile',publicId}).body.xp,150);
 }finally{db.close()}
});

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

for(const size of [2,3,4,5])test('team bots '+size+'v'+size+' wait for people, use matching trays and rematch without CPU votes',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;
 try{
  const service=createRoomService(db,()=>now);
  const names=Array.from({length:size+1},(_,i)=>'human-team-member-1234567-'+i);
  const post=(i,action,options={})=>service('POST',names[i],{code,action,...options});
  let code;
  const botLevel=size===2?'easy':size===5?'hard':'medium';
  const create=post(0,'create',{teamBattle:true,botSize:size,botLevel,attack:true,gold:true,ranked:true,mode:'time',duration:30});
  code=create.body.code;
  assert.ok(code);assert.equal(create.body.ranked,false);
  assert.equal(post(0,'team',{team:1}).status,409);
  for(let i=0;i<size;i++){
   if(i)assert.equal(post(i,'join').status,200);
   const r=post(i,'ready',{ready:true}).body;
   if(i<size-1)assert.equal(r.start,null);
  }
  assert.equal(post(size,'join').status,409);
  const read=()=>service('GET',names[0],{code}).body;
  const start=read();
  assert.equal(start.players.length,2*size);
  assert.equal(start.players.filter(p=>p.cpu&&p.team===1).length,size);
  assert.ok(start.attack&&start.gold);
  assert.equal(start.botLevel,botLevel);
  for(const p of start.players)assert.deepEqual(p.game.pieces,start.players[0].game.pieces);
  now=start.start-1;assert.deepEqual(read().teamScores,[0,0]);
  now=start.start+3600;
  const active=read();assert.ok(active.players.filter(p=>p.cpu).every(p=>p.game.score>0));
  assert.equal(active.teamScores[0],0);
  assert.equal(db.prepare('select count(*) n from ratings').get().n,size);
  now=start.start+30000;
  const end=read();assert.equal(end.finished,true);assert.equal(end.winner,'opponent');
  assert.equal(db.prepare('select count(*) n from match_history').get().n,size);
  assert.equal(post(0,'replay',{round:1}).body.players.length,size*2);
  for(let i=0;i<size;i++)post(i,'rematch',{ready:true,round:1});
  const again=read();assert.equal(again.round,2);assert.equal(again.players.length,size*2);
  assert.deepEqual(again.teamScores,[0,0]);assert.equal(again.botLevel,botLevel);
 }finally{db.close()}
});
test('team bots freeze opponents only and finish on combined score',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;
 try{
  const service=createRoomService(db,()=>now);
  let code;
  const post=(i,action,options={})=>service('POST',ids[i],{code,action,...options});
  for(const botSize of [1,6,2.5])assert.equal(post(0,'create',{teamBattle:true,botSize,botLevel:'hard'}).status,400);
  code=post(0,'create',{teamBattle:true,botSize:2,botLevel:'medium',attack:true,target:1000}).body.code;
  post(1,'join');post(0,'ready',{ready:true});now=post(1,'ready',{ready:true}).body.start;
  const room=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  const g=room.players[0].game;g.pieces=[0,0,0];g.board.fill(1,1,8);g.board[12]=2;g.score=400;
  room.players[1].game.score=599;
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);
  const end=post(0,'move',{slot:0,x:0,y:0,score:400}).body;
  assert.equal(end.endReason,'target');assert.equal(end.winner,'you');
  assert.equal(end.players[2].game.frozen,3);
  assert.ok(!end.players[1].game.frozen&&!end.players[3].game.frozen);
 }finally{db.close()}
});

import {spectators,teamSummary} from '../src/teamStats.ts';
test('team spectator prefers active allies and switches to rivals when needed',()=>{
 const players=[['me',0,30],['bot',1,12],['ally',0,70],['left',1,20]].map(([id,team,score])=>({id,team,game:{score,over:id==='me'},withdrawn:id==='left'}));
 assert.deepEqual(spectators(players,'me').map(p=>p.id),['ally','bot']);
 const blue=teamSummary(players,0);
 assert.equal(blue.active,1);
 assert.deepEqual(blue.rows.map(r=>[r.percent,r.leader]),[[30,false],[70,true]]);
 assert.equal(teamSummary(players,1).score,32);
 players[2].game.over=true;
 assert.deepEqual(spectators(players,'me').map(p=>p.id),['bot']);
 players[1].game.over=true;
 assert.deepEqual(spectators(players,'me'),[]);
});

test('profile titles and ordered showcase enforce earned badges and persist for visitors',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  let api=createRoomService(db);
  const post=(action,params={})=>api('POST',ids[0],{action,...params});
  const {publicId}=post('profile',{details:true}).body;
  const save=(title,pins)=>post('showcase',{showcase:{title,pins}});
  assert.equal(save(0,[]).status,400);
  post('sync-progress',{badges:15,endlessBest:1000});
  for(const [title,pins] of [[null,[1,1]],[1,[2,0,1,3]],[2,[5]],[6,[]],['1',[]],[null,[-1]]])assert.equal(save(title,pins).status,400);
  assert.equal(save(2,[1,0,3]).status,200);
  api=createRoomService(db);
  const publicView=()=>api('POST',ids[1],{action:'public-profile',publicId}).body;
  assert.deepEqual(publicView().showcase,{title:2,pins:[1,0,3]});
  assert.deepEqual(post('profile',{details:true}).body.showcase,publicView().showcase);
  assert.equal(save(null,[]).status,200);
  assert.deepEqual(publicView().showcase,{title:null,pins:[]});
 }finally{db.close()}
});
test('rating graph stores actual deltas once, independently for both players, and skips casual games',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;
 try{
  let api=createRoomService(db,()=>now);
  for(const ranked of [true,false]){
   const {code}=api('POST',ids[0],{action:'create',name:'Аня',ranked}).body;
   api('POST',ids[1],{action:'join',name:'Макс',code});
   now+=6000;
   api('POST',ids[1],{action:'resign',code});
   api('GET',ids[0],{code});api('POST',ids[1],{action:'resign',code});
   now+=4000000;
  }
  api=createRoomService(db,()=>now);
  for(const i of [0,1]){
   const {points,rating}=api('POST',ids[i],{action:'history'}).body;
   assert.equal(points.length,1);assert.equal(points[0].rating,rating);
   assert.equal(points[0].delta,i?-25:25);
   assert.equal(points[0].opponent,i?'Аня':'Макс');
   assert.equal(points[0].ended,16000);
  }
 }finally{db.close()}
});
