import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
import {createLobbyService} from '../server/lobby.ts';
import {fits} from '../src/game.ts';
const ids=Array.from({length:12},(_,i)=>'social-player-1234567890-'+i);
function setup(){
 const db=new DatabaseSync(':memory:');let now=10000;
 const rooms=createRoomService(db,()=>now),lobby=createLobbyService(rooms,()=>now);
 const post=(i,body)=>rooms('POST',ids[i],body),read=(i,code)=>rooms('GET',ids[i],{code}).body;
 const call=(i,body)=>lobby('POST',ids[i],body),beat=i=>call(i,{action:'heartbeat',available:true,name:'Player '+i});
 for(let i=0;i<4;i++){beat(i);post(i,{action:'profile'});}
 return {db,post,read,call,beat,advance(ms){now+=ms},search(i,ranked=false){return call(i,{action:'search-start',ranked})},count(){return db.prepare('SELECT count(*) AS n FROM rooms').get().n}};
}
test('only a legal placement resets the personal match clock',()=>{
 const s=setup();try{
  const {code}=s.post(0,{action:'create'}).body;
  const {start}=s.post(1,{action:'join',code}).body;
  s.advance(64000);
  s.post(0,{action:'chat',code,round:1,text:'Привет'});
  assert.equal(s.read(0,code).idleDeadline,start+90000);
  const moved=s.post(0,{action:'move',code,round:1,slot:0,x:0,y:0,score:0});
  assert.equal(moved.body.idleDeadline,start+149000);
  assert.equal(s.read(1,code).idleDeadline,start+90000);
 }finally{s.db.close()}
});
test('idle ranked player forfeits once while the opponent confirms presence',()=>{
 const s=setup();try{
  const {code}=s.post(0,{action:'create',ranked:true}).body;
  const {start}=s.post(1,{action:'join',code}).body;
  assert.equal(s.read(0,code).idleDeadline,start+90000);
  s.advance(65000);
  assert.equal(s.post(1,{action:'present',round:1,code}).body.idleDeadline,start+150000);
  s.advance(29999);assert.equal(s.read(0,code).finished,false);
  s.advance(1);assert.equal(s.read(1,code).winner,'you');
  assert.equal(s.read(0,code).players[0].idleExit,true);
  assert.equal(s.post(0,{action:'profile'}).body.rating,975);
 }finally{s.db.close()}
});
test('waiting room times out the absent host and starts the ready group',()=>{
 const s=setup();try{
  const {code,idleDeadline}=s.post(0,{action:'create',coop:true}).body;
  assert.equal(idleDeadline,220000);
  s.advance(60000);
  for(const i of [1,2]){
   s.post(i,{action:'join',code});
   s.post(i,{action:'ready',code,ready:true});
  }
  s.advance(149999);assert.equal(s.read(1,code).start,null);
  s.advance(1);const r=s.read(1,code);
  assert.ok(r.start);assert.equal(r.isHost,true);assert.equal(r.players.length,2);
  assert.equal(r.idleDeadline,null);
 }finally{s.db.close()}
});
test('active room can be found by player identity and declining ends a duel',()=>{
 const s=setup();try{
  const code=s.post(0,{action:'create',name:'Alice'}).body.code;
  s.post(1,{action:'join',code,name:'Bob'});
  assert.equal(s.post(0,{action:'recover'}).body.code,code);
  assert.equal(s.post(2,{action:'recover'}).body.code,null);
  const declined=s.post(0,{action:'resign',code,round:1}).body;
  assert.equal(declined.finished,true);
  assert.equal(declined.winner,'opponent');
  assert.equal(s.post(0,{action:'recover'}).body.code,null);
  assert.equal(s.read(0,code).endReason,'player_left');
 }finally{s.db.close()}
});
test('room chat reaches participants and rejects outsiders and spam',()=>{
 const s=setup();try{
  const created=s.post(0,{action:'create',name:'Alice'}).body,code=created.code;
  s.post(1,{action:'join',code,name:'Bob'});
  assert.equal(s.post(2,{action:'chat',code,round:1,text:'hello'}).status,403);
  assert.equal(s.post(0,{action:'chat',code,round:1,text:'  Привет!  '}).status,200);
  assert.equal(s.read(1,code).chat[0].text,'Привет!');
  assert.equal(s.post(0,{action:'chat',code,round:1,text:'again'}).status,429);
  s.advance(701);
  assert.equal(s.post(1,{action:'chat',code,round:1,text:'Ответ'}).status,200);
  assert.deepEqual(s.read(0,code).chat.map(m=>m.text),['Привет!','Ответ']);
  assert.equal(s.post(1,{action:'chat',code,round:1,text:'x'.repeat(201)}).status,400);
 }finally{s.db.close()}
});
test('daily challenge players share a day chat across separate rooms',()=>{
 const s=setup();try{
  const first=s.post(0,{action:'daily-start',name:'Alice'}).body;
  const second=s.post(1,{action:'daily-start',name:'Bob'}).body;
  assert.notEqual(first.code,second.code);
  assert.equal(s.post(0,{action:'chat',code:first.code,round:1,text:'Удачи!'}).status,200);
  assert.equal(s.read(1,second.code).chat[0].text,'Удачи!');
  assert.equal(s.read(1,second.code).chat[0].mine,false);
  assert.equal(s.read(0,first.code).chat[0].mine,true);
 }finally{s.db.close()}
});
test('quick match requires opt-in, separates ranked pools and delivers one common timed room',()=>{
 const s=setup();try{
  assert.equal(s.search(0).body.quickMatch.status,'searching');assert.equal(s.count(),0);
  assert.equal(s.search(1,true).body.quickMatch.status,'searching');assert.equal(s.count(),0);
  const found=s.search(2).body.quickMatch;assert.equal(found.status,'matched');assert.equal(s.count(),1);
  assert.equal(s.beat(0).body.quickMatch.code,found.code);assert.equal(s.beat(2).body.quickMatch.code,found.code);
  assert.equal(s.search(0).body.quickMatch.code,found.code);assert.equal(s.count(),1);
  const a=s.read(0,found.code),b=s.read(2,found.code);
  assert.equal(a.mode,'time');assert.equal(a.duration,60);assert.equal(a.ranked,false);assert.equal(a.start,b.start);assert.deepEqual(a.sequence,b.sequence);
  assert.equal(s.call(0,{action:'search-cancel'}).body.quickMatch.code,found.code);
  assert.equal(s.call(0,{action:'search-ack'}).body.quickMatch,null);
  assert.equal(s.search(0).status,409);
  assert.equal(s.search(3,true).body.quickMatch.status,'matched');assert.equal(s.count(),2);
  assert.equal(s.read(1,s.beat(1).body.quickMatch.code).ranked,true);
  assert.ok(!JSON.stringify(s.beat(3).body).includes(ids[1]));
 }finally{s.db.close()}
});
test('cancelled and disconnected searches cannot be matched or revived by heartbeat',()=>{
 const s=setup();try{
  s.search(0);assert.equal(s.call(0,{action:'search-cancel'}).body.quickMatch,null);s.search(1);assert.equal(s.count(),0);
  s.call(1,{action:'search-cancel'});s.search(0);s.advance(12001);
  assert.equal(s.beat(0).body.quickMatch,null);s.beat(1);s.search(1);assert.equal(s.count(),0);
  s.search(0);assert.equal(s.count(),1);
 }finally{s.db.close()}
});
test('rating is server-owned and range expands only for waiting players',()=>{
 const s=setup();try{
  s.db.prepare('UPDATE ratings SET rating=1300 WHERE id=?').run(ids[1]);
  s.search(0);s.call(1,{action:'search-start',rating:1000});assert.equal(s.count(),0);
  for(let n=0;n<9;n++){s.advance(3000);s.beat(0);s.beat(1);}
  assert.equal(s.count(),0);assert.equal(s.beat(0).body.quickMatch.range,200);
  s.advance(3000);s.beat(0);s.beat(1);assert.equal(s.count(),1);
  assert.equal(s.beat(0).body.quickMatch.code,s.beat(1).body.quickMatch.code);
 }finally{s.db.close()}
});
test('nearest compatible queued rating is selected',()=>{
 const s=setup();try{
  s.db.prepare('UPDATE ratings SET rating=1150 WHERE id=?').run(ids[1]);
  s.db.prepare('UPDATE ratings SET rating=1090 WHERE id=?').run(ids[2]);
  s.search(0);s.search(1);assert.equal(s.count(),0);s.search(2);
  const code=s.beat(2).body.quickMatch.code;
  assert.equal(s.beat(1).body.quickMatch.code,code);assert.equal(s.beat(0).body.quickMatch.status,'searching');
 }finally{s.db.close()}
});
test('queueing cancels invitations and prevents invite/search races',()=>{
 const s=setup();try{
  const key=s.beat(0).body.players.find(p=>p.name==='Player 1').id;
  const invite=s.call(0,{action:'invite',to:key}).body.invitations[0];s.search(0);
  assert.equal(s.call(1,{action:'accept',invite:invite.id}).status,409);
  assert.equal(s.call(0,{action:'invite',to:key}).status,409);
  s.search(1);assert.equal(s.count(),1);
  s.advance(66000);assert.equal(s.beat(0).body.quickMatch,null);
 }finally{s.db.close()}
});
function coop(s){
 const code=s.post(0,{action:'create',coop:true}).body.code;s.post(1,{action:'join',code});s.post(0,{action:'ready',code,ready:true});s.post(1,{action:'ready',code,ready:true});s.advance(5000);
 const signal=(i,body={})=>s.post(i,{action:'signal',code,round:1,revision:0,kind:'placement',slot:0,x:0,y:0,...body});
 return {code,signal};
}
test('coop hints identify a real tray shape without changing shared score, board or durable room',()=>{
 const s=setup();try{
  const {code,signal}=coop(s),before=s.read(0,code),stored=s.db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data;
  const result=signal(1,{shape:999});assert.equal(result.status,200);const hint=s.read(0,code).signals[0];
  assert.equal(hint.shape,before.players[0].game.pieces[0]);assert.equal(hint.actor,1);
  assert.deepEqual(result.body.players.map(p=>p.game),before.players.map(p=>p.game));
  assert.equal(s.db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data,stored);
  assert.ok(!JSON.stringify(hint).includes(ids[1]));
  assert.equal(result.body.signals[0].actor,1);
  s.advance(3001);assert.equal(s.read(0,code).signals.length,0);
 }finally{s.db.close()}
});
test('several coop players can show simultaneous hints to themselves and partners',()=>{
 const s=setup();try{
  const code=s.post(0,{action:'create',coop:true}).body.code;s.post(1,{action:'join',code});s.post(2,{action:'join',code});for(let i=0;i<3;i++)s.post(i,{action:'ready',code,ready:true});s.advance(5000);
  const signal=(i,body)=>s.post(i,{action:'signal',code,round:1,revision:0,kind:'placement',slot:0,x:0,y:0,...body});
  assert.equal(signal(1).status,200);assert.equal(signal(2,{slot:1,x:1,y:1}).status,200);
  for(const viewer of [0,1,2])assert.deepEqual(s.read(viewer,code).signals.filter(h=>h.kind==='placement').map(h=>h.actor),[1,2]);
  s.advance(3001);assert.deepEqual(s.read(0,code).signals,[]);
 }finally{s.db.close()}
});
test('coop validates membership, turn, placement, round and revision',()=>{
 const s=setup();try{
  const {code,signal}=coop(s);
  assert.equal(signal(2).status,403);assert.equal(signal(0).status,409);
  for(const body of [{round:undefined},{round:2},{revision:1}])assert.equal(signal(1,body).status,409);
  for(const body of [{slot:3},{slot:.5},{x:-1},{x:8},{y:8},{kind:'arbitrary'}])assert.equal(signal(1,body).status,400);
  const before=s.read(0,code);assert.equal(s.post(0,{action:'move',code,round:1,revision:0,slot:0,x:0,y:0,score:0}).status,200);
  assert.equal(signal(1).status,409);
  assert.equal(signal(0,{revision:1,slot:1,x:8,y:0}).status,400);
  const duel=s.post(2,{action:'create'}).body.code;s.post(3,{action:'join',code:duel});s.advance(5000);
  assert.equal(s.post(2,{action:'signal',code:duel,round:1,revision:0,kind:'nice'}).status,409);
 }finally{s.db.close()}
});
test('reactions are rate limited, expire, and disappear immediately after a move or finish',()=>{
 const s=setup();try{
  const {code,signal}=coop(s);
  assert.equal(signal(1,{kind:'nice'}).status,200);assert.equal(signal(1,{kind:'wait'}).status,429);
  s.advance(1000);assert.equal(signal(1,{kind:'wait'}).status,200);
  assert.equal(s.read(0,code).signals[0].kind,'wait');
  s.post(0,{action:'move',code,round:1,revision:0,slot:0,x:0,y:0,score:0});assert.deepEqual(s.read(1,code).signals,[]);
  assert.equal(signal(0,{revision:1,kind:'nice'}).status,200);
  s.post(1,{action:'resign',code,round:1});assert.deepEqual(s.read(0,code).signals,[]);
  assert.equal(signal(0,{revision:2,kind:'nice'}).status,409);
 }finally{s.db.close()}
});

test('cooperative room admits ten players and cycles turns past joined and departed players',()=>{
 const s=setup();try{const code=s.post(0,{action:'create',coop:true}).body.code;for(let i=1;i<10;i++)assert.equal(s.post(i,{action:'join',code,name:'Player '+i}).status,200);assert.equal(s.read(0,code).players.length,10);assert.equal(s.post(10,{action:'join',code}).status,409);for(let i=0;i<10;i++)assert.equal(s.post(i,{action:'ready',code,ready:true}).status,200);s.advance(5000);let r=s.read(0,code);assert.equal(r.start,15000);for(let i=0;i<4;i++){const slot=r.players[i].game.pieces.findIndex(v=>v!==null);assert.ok(slot>=0);const open=r.players[i].game.board.findIndex((_,n)=>fits(r.players[i].game.board,r.players[i].game.pieces[slot],n%8,Math.floor(n/8)));const placed=s.post(i,{action:'move',code,round:1,revision:r.revision,slot,x:open%8,y:Math.floor(open/8),score:r.players[i].game.score});assert.equal(placed.status,200);r=s.read((i+1)%10,code);assert.equal(r.nextPlayer,i+1);assert.equal(r.myTurn,true);}const j=s.post(4,{action:'resign',code,round:1});assert.equal(j.status,200);assert.equal(s.read(0,code).nextPlayer,5);}finally{s.db.close()}
});
test('cooperative room stops admitting players at ten',()=>{const s=setup();try{const code=s.post(0,{action:'create',coop:true}).body.code;for(let i=1;i<10;i++)s.post(i,{action:'join',code});assert.equal(s.post(10,{action:'join',code}).status,409);}finally{s.db.close()}});
