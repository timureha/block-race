import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
const ids=Array.from({length:10},(_,i)=>'rematch-player-1234567890-'+i);
function setup(options={},count=2){
 const db=new DatabaseSync(':memory:');let time=10000;let api=createRoomService(db,()=>time);
 const {code}=api('POST',ids[0],{action:'create',name:'Игрок 1',...options}).body;
 for(let i=1;i<count;i++)assert.equal(api('POST',ids[i],{action:'join',code,name:'Игрок '+(i+1)}).status,200);
 if(options.race||options.teamBattle||options.coop)for(let i=0;i<count;i++)assert.equal(api('POST',ids[i],{action:'ready',code,ready:true}).status,200);
 time+=5000;
 const post=(i,body)=>api('POST',ids[i],{code,...body});
 const read=(i=0)=>api('GET',ids[i],{code}).body;
 const edit=fn=>{const room=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);fn(room);db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);};
 function finish(i=0){const r=read(i);edit(room=>{for(const p of room.players){
   p.game.pieces=[0,0,0];
   // Model equally accurate, active players for base streak and penalty tests.
   if(room.ranked){p.aim={sum:300,moves:3,prior:p.aim?.prior??null};p.game.score=80}
  }room.players[i].game.score=room.target-1;});return post(i,{action:'move',round:r.round,slot:0,x:0,y:0,score:r.target-1});}
 return {db,code,post,read,edit,finish,advance(ms){time+=ms},restart(){api=createRoomService(db,()=>time)}};
}

test('duel rematch waits for both, can cancel readiness and starts once with fresh shared pieces',()=>{
 const s=setup();try{
  const before=s.read();assert.equal(s.post(0,{action:'rematch',round:1,ready:true}).status,409);
  assert.equal(s.finish().body.finished,true);
  assert.equal(s.post(2,{action:'rematch',round:1,ready:true}).status,403);
  assert.equal(s.post(0,{action:'rematch',round:1,ready:'yes'}).status,400);
  assert.equal(s.post(0,{action:'rematch',ready:true}).status,409);
  s.post(0,{action:'rematch',round:1,ready:true});s.post(0,{action:'rematch',round:1,ready:true});
  assert.equal(s.read().players.filter(p=>p.rematchReady).length,1);
  s.post(0,{action:'rematch',round:1,ready:false});s.post(1,{action:'rematch',round:1,ready:true});
  assert.equal(s.read().finished,true);assert.equal(s.read().round,1);
  s.restart();assert.equal(s.read().players[1].rematchReady,true);
  const next=s.post(0,{action:'rematch',round:1,ready:true}).body;
  assert.equal(next.round,2);assert.equal(next.finished,false);assert.equal(next.start,20000);
  assert.equal(next.end,null);assert.equal(next.winner,null);assert.equal(next.endReason,undefined);
  assert.notEqual(next.seed,before.seed);assert.notDeepEqual(next.sequence,before.sequence);
  assert.equal(next.target,before.target);assert.equal(next.mode,before.mode);
  assert.deepEqual(next.players[0].game,next.players[1].game);
  assert.ok(next.players.every(p=>p.game.score===0&&p.game.board.every(c=>c===0)&&!p.game.over&&!p.rematchReady&&!p.left));
  assert.ok(!JSON.stringify(next).includes(ids[1]));
  for(const round of [undefined,1])for(const action of ['rematch','move','resign','start','team'])assert.equal(s.post(0,{action,round,ready:true,slot:0,x:0,y:0,score:0}).status,409);
  assert.equal(s.read().round,2);assert.equal(s.read().finished,false);
  assert.equal(s.post(0,{action:'move',round:2,slot:0,x:0,y:0,score:0}).status,409);
  s.advance(5000);assert.equal(s.post(0,{action:'move',round:2,slot:0,x:0,y:0,score:0}).status,200);
  assert.equal(s.read(1).players[0].game.score>0,true);
 }finally{s.db.close()}
});

test('ranked rematches rate each round exactly once and preserve totals across restart',()=>{
 const s=setup({ranked:true});try{
  const one=s.finish().body;assert.deepEqual(one.ratingDeltas,[25,-25]);
  s.post(0,{action:'rematch',round:1,ready:true});const two=s.post(1,{action:'rematch',round:1,ready:true}).body;
  assert.equal(two.ranked,true);assert.equal(two.rated,undefined);assert.equal(two.ratingDeltas,undefined);
  assert.deepEqual(two.players.map(p=>p.rating),[1025,975]);
  s.advance(5000);assert.deepEqual(s.finish(1).body.ratingDeltas,[-25,25]);
  s.restart();s.read();s.read(1);
  assert.deepEqual(s.read().players.map(p=>p.rating),[1000,1000]);
  assert.deepEqual(s.db.prepare('SELECT wins,losses FROM ratings ORDER BY id').all().map(p=>({...p})),[{wins:1,losses:1},{wins:1,losses:1}]);
  s.post(0,{action:'rematch',round:2,ready:true});s.post(1,{action:'rematch',round:2,ready:true});
  assert.equal(s.read().round,3);assert.equal(s.post(0,{action:'resign',round:1}).status,409);
  assert.equal(s.read().finished,false);
 }finally{s.db.close()}
});

test('race and team rematches require the whole room and preserve teams and time rules',()=>{
 for(const options of [{race:true,mode:'time',duration:30},{teamBattle:true,mode:'time',duration:60}]){
  const s=setup(options,options.race?10:4);try{
   const before=s.read(),count=before.players.length;
   s.advance(options.duration*1000);assert.equal(s.read().finished,true);
   for(let i=0;i<count-1;i++)s.post(i,{action:'rematch',round:1,ready:true});
   assert.equal(s.read().finished,true);
   const next=s.post(count-1,{action:'rematch',round:1,ready:true}).body;
   assert.equal(next.round,2);assert.equal(next.players.length,count);assert.equal(next.mode,'time');assert.equal(next.duration,options.duration);
   assert.equal(next.ranked,false);assert.deepEqual(next.players.map(p=>p.team),before.players.map(p=>p.team));
   assert.ok(next.players.every(p=>JSON.stringify(p.game)===JSON.stringify(next.players[0].game)));
   assert.equal(s.post(0,{action:'start',round:1}).status,409);
   s.advance(5000+options.duration*1000);assert.equal(s.read().finished,true);assert.equal(s.read().endReason,'time');
  }finally{s.db.close()}
 }
});

test('leaving after a result closes rematch for the other player',()=>{
 const s=setup();try{
  s.finish();s.post(0,{action:'rematch',round:1,ready:true});
  s.post(0,{action:'resign',round:1});assert.equal(s.post(1,{action:'rematch',round:1,ready:true}).status,409);
  const waiting=s.read();assert.equal(waiting.finished,true);assert.equal(waiting.players[0].left,true);assert.equal(waiting.players[0].rematchReady,false);
  assert.equal(waiting.endReason,'target');assert.equal(waiting.winner,'you');assert.equal(waiting.rematchClosed,true);
  assert.equal(s.post(0,{action:'rematch',round:1,ready:true}).status,409);
  const back=s.post(0,{action:'join'}).body;assert.equal(back.players[0].left,undefined);assert.equal(back.players[0].rematchReady,undefined);
  assert.equal(s.post(0,{action:'rematch',round:1,ready:true}).status,409);
 }finally{s.db.close()}
});

test('coop rematch keeps pair record, alternates first player and rejects old pointer packets',()=>{
 const s=setup({coop:true});try{
  s.edit(room=>{for(const p of room.players){p.game.score=1234;p.game.pieces=[0,0,0];}});
  const point={action:'pointer',round:1,active:true,revision:0,pointerSeq:1,slot:0,pointerX:.5,pointerY:1,figureX:.4,figureY:.5};
  assert.equal(s.post(0,point).status,200);
  s.post(1,{action:'resign',round:1});assert.equal(s.read().coopBest,1234);
  s.post(1,{action:'join'});s.post(0,{action:'rematch',round:1,ready:true});s.post(1,{action:'rematch',round:1,ready:true});
  const next=s.read();assert.equal(next.mode,'endless');assert.equal(next.coopBest,1234);assert.equal(next.nextPlayer,1);assert.equal(next.myTurn,false);
  assert.deepEqual(next.players[0].game,next.players[1].game);assert.equal(next.players[0].game.adaptive,true);
  assert.equal(s.post(1,{action:'pointer-read'}).body.pointer,null);
  s.advance(5000);
  assert.equal(s.post(0,{...point,pointerSeq:99}).status,409);
  assert.equal(s.post(1,{...point,round:2}).status,200);
  assert.equal(s.post(1,{...point,active:false,pointerSeq:100}).status,409);
  assert.equal(s.post(0,{action:'pointer-read'}).body.pointer.round,2);
  assert.equal(s.post(1,{action:'move',round:2,revision:0,slot:0,x:0,y:0,score:0}).status,200);
  assert.equal(s.read().myTurn,true);assert.equal(s.read().coopBest,1234);
 }finally{s.db.close()}
});

test('rematching an old room renews its lifetime without deleting the room or record',()=>{
 const s=setup();try{
  s.finish();s.advance(86300000);s.post(0,{action:'rematch',round:1,ready:true});s.post(1,{action:'rematch',round:1,ready:true});
  s.advance(65000);
  for(const i of [0,1])s.post(i,{action:'present',round:2});
  s.advance(55000);assert.equal(s.read().round,2);assert.equal(s.read().finished,false);
 }finally{s.db.close()}
});

test('declining a rematch closes the room for the remaining player',()=>{
 const game=setup();try{game.finish();assert.equal(game.post(0,{action:'rematch',round:1,ready:true}).status,200);assert.equal(game.post(1,{action:'resign',round:1}).status,200);const other=game.read(0);assert.equal(other.rematchClosed,true);assert.equal(other.players[1].left,true);assert.equal(game.post(0,{action:'rematch',round:1,ready:true}).status,409);}finally{game.db.close()}
});

test('only finished rooms expose replays and a rematch starts clean',()=>{
 const s=setup();
 try{
  s.edit(room=>{room.players[0].game.pieces=[0,0,0]});
  assert.equal(s.post(0,{action:'move',slot:0,x:2,y:2,score:0}).status,200);
  assert.equal(s.read(1).players[0].game.review,undefined);
  assert.ok(s.finish().body.finished);
  const review=s.read(1).players[0].game.review;
  assert.equal(review.moves,2);
  assert.deepEqual(review.frames[0].placed,[18]);
  for(const i of [0,1])s.post(i,{action:'rematch',round:1,ready:true});
  assert.equal(s.read().round,2);
  s.advance(5000);assert.equal(s.finish().body.players[0].game.review.moves,1);
 }finally{s.db.close()}
});

import {rankedPrize,rankedPenalty,rankedCoins} from '../src/streaks.ts';
test('ranked streak compounds once per match, persists across restart and resets on defeat',()=>{
 const s=setup({ranked:true});
 try{
  const profile=()=>s.post(0,{action:'profile',details:true}).body;
  function again(round){
   for(const i of [0,1])s.post(i,{action:'rematch',round,ready:true});
   s.advance(5000);
  }
  assert.equal(profile().nextPrize,25);
  for(let round=1;round<=3;round++){
   const result=s.finish().body;
   assert.deepEqual(result.ratingDeltas,[[25,26,28][round-1],-25]);
   s.read();s.restart();
   assert.equal(profile().rankedWins,round);
   assert.equal(result.winCoins,15+3*(round-1));
   assert.equal(s.read().winCoins,result.winCoins);
   const awards=s.db.prepare("SELECT amount FROM coin_events WHERE owner=? AND event LIKE 'win:%' ORDER BY rowid").all(ids[0]);
   assert.deepEqual(awards.map(r=>r.amount),[15,18,21].slice(0,round));
   again(round);
  }
  assert.equal(profile().rating,1079);
  assert.deepEqual(s.finish(1).body.ratingDeltas,[-25,25]);
  assert.equal(profile().rankedWins,0);
  assert.equal(profile().nextPrize,25);
  assert.equal(rankedPrize(15),50);
  assert.equal(rankedPrize(99999),50);
 }finally{s.db.close()}
});
test('unranked results do not affect the ranked streak and a ranked draw resets it',()=>{
 const s=setup({ranked:true});
 try{
  s.finish();
  const profile=()=>s.post(0,{action:'profile',details:true}).body;
  s.db.prepare("INSERT INTO match_history(code,round,id,mode,score,opponent_score,players,result,ended) VALUES ('ABCD1234',1,?,'friendly',0,1,2,'loss',16000)").run(ids[0]);
  assert.equal(profile().rankedWins,1);
  for(const mode of ['friendly','race','team','attack','mixed','gold']){
   s.db.prepare("INSERT INTO match_history(code,round,id,mode,score,opponent_score,players,result,ended) VALUES (?,1,?,?,1,0,2,'win',17000)").run(mode,ids[0],mode);
   assert.equal(profile().rankedWins,1);
  }
  assert.equal(profile().nextPrize,26);
  for(const i of [0,1])s.post(i,{action:'rematch',round:1,ready:true});
  s.edit(room=>{room.mode='time';room.duration=30});
  s.advance(36000);s.read();
  assert.equal(profile().nextPrize,25);
  assert.equal(profile().draws,1);
 }finally{s.db.close()}
});
test('ranked penalties use the pre-match rating and cap at 35',()=>{
 for(const [rating,penalty] of [[1000,25],[1100,25],[1139,25],[1140,26],[1300,30],[1499,34],[1500,35],[2800,35]]){
  assert.equal(rankedPenalty(rating),penalty);
  const s=setup({ranked:true});
  try{
   s.db.prepare('UPDATE ratings SET rating=? WHERE id=?').run(rating,ids[1]);
   const match=s.finish().body;
   assert.deepEqual(match.ratingDeltas,[25,-penalty]);
   assert.equal(s.read(1).players[1].rating,rating-penalty);
   assert.equal(s.post(1,{action:'profile'}).body.rating,rating-penalty);
  }finally{s.db.close()}
 }
});
test('coin streak caps, ignores casual wins, and starts again after a ranked loss',()=>{
 assert.deepEqual([0,1,2,3,4,5,6,99].map(rankedCoins),[15,18,21,24,27,30,30,30]);
 const s=setup({ranked:true});
 try{
  for(const [i,winner] of [0,0,1,0].entries()){
   if(i){
    for(const j of [0,1])s.post(j,{action:'rematch',round:i,ready:true});
    s.advance(5000);
    assert.equal(s.read().winCoins,undefined);
   }
   assert.equal(s.finish(winner).body.winCoins,[15,18,15,15][i]);
  }
 }finally{s.db.close()}
 const casual=setup();
 try{
  for(let i=0;i<3;i++){
   if(i){
    for(const j of [0,1])casual.post(j,{action:'rematch',round:i,ready:true});
    casual.advance(5000);
   }
   casual.finish();
  }
  assert.equal(casual.post(0,{action:'profile',details:true}).body.rankedWins,0);
  assert.deepEqual(casual.db.prepare("SELECT amount FROM coin_events WHERE owner=?").all(ids[0]).map(r=>r.amount),[15,15,15]);
 }finally{casual.db.close()}
});
