import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
import {createLobbyService} from '../server/lobby.ts';
const a='online-player-a-1234567890',b='online-player-b-1234567890',c='online-player-c-1234567890';
function setup(){
 const db=new DatabaseSync(':memory:');let now=10000;
 const rooms=createRoomService(db,()=>now),lobby=createLobbyService(rooms,()=>now,db);
 const call=(id,input)=>lobby('POST',id,input);
 const beat=(id,name=id,available=true,room)=>call(id,{action:'heartbeat',name,available,room});
 beat(a,'Алиса');beat(b,'Борис');beat(c,'Саша');
 const key=(id,other)=>beat(id).body.players.find(p=>p.name===other).id;
 const bkey=key(a,'Борис');beat(a,'Алиса');
 return {db,rooms,call,beat,bkey,advance(ms){now+=ms}};
}
test('busy players can exchange friend requests and keep invitations until they leave',()=>{
 const s=setup();try{
  const code=s.rooms('POST',b,{action:'create',race:true}).body.code;
  const peer=s.beat(b,'Борис',false,code).body.players.find(p=>p.name==='Алиса');
  const target=s.beat(a,'Алиса').body.players.find(p=>p.id===s.bkey);
  assert.equal(target.invitable,true);
  for(const [id,p] of [[a,target],[b,peer]])assert.equal(s.rooms('POST',id,{action:'friend',publicId:p.friendId,add:true}).status,200);
  const i=s.call(a,{action:'invite',to:s.bkey}).body.invitations[0];
  const accept={action:'accept',invite:i.id};
  assert.equal(s.call(b,{...accept,checkOnly:true}).status,200);
  assert.equal(s.call(b,accept).status,409);
  assert.equal(s.beat(b,'Борис',false,code).body.invitations[0].status,'pending');
  assert.equal(s.rooms('POST',b,{action:'resign',code}).status,200);
  s.beat(b,'Борис');
  assert.equal(s.call(b,accept).body.invitations[0].status,'accepted');
 }finally{s.db.close()}
});
test('online presence expires, busy state is visible and bearer identities never leak',()=>{
 const s=setup();try{
  let state=s.beat(a,'Алиса').body;assert.equal(state.players.length,2);assert.ok(!JSON.stringify(state).includes(b));assert.ok(!JSON.stringify(state).includes(a));
  s.beat(b,'Борис',false);assert.equal(s.beat(a).body.players.find(p=>p.id===s.bkey).available,false);
  assert.equal(s.call(a,{action:'invite',to:s.bkey}).status,200);
  s.advance(30000);assert.deepEqual(s.beat(a).body.players,[]);
  assert.equal(s.call(a,{action:'invite',to:s.bkey}).status,409);
  assert.equal(s.call('bad',{action:'heartbeat'}).status,401);
 }finally{s.db.close()}
});
test('both invitation kinds create the agreed shared match only upon acceptance; retries reuse it',()=>{
 for(const ranked of [false,true]){const s=setup();try{
  const sent=s.call(a,{action:'invite',to:s.bkey,ranked,mode:'time',duration:30,target:10000});assert.equal(sent.status,200);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM rooms').get().n,0);
  const invitation=s.beat(b,'Борис').body.invitations[0];assert.equal(invitation.direction,'incoming');assert.equal(invitation.ranked,ranked);assert.equal(invitation.duration,30);
  assert.equal(s.call(a,{action:'accept',invite:invitation.id}).status,403);
  assert.equal(s.call(c,{action:'accept',invite:invitation.id}).status,404);
  const accepted=s.call(b,{action:'accept',invite:invitation.id});assert.equal(accepted.status,200);const code=accepted.body.invitations[0].code;
  assert.equal(s.call(b,{action:'accept',invite:invitation.id}).body.invitations[0].code,code);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM rooms').get().n,1);
  const ar=s.rooms('GET',a,{code}).body,br=s.rooms('GET',b,{code}).body;
  assert.equal(ar.ranked,ranked);assert.equal(ar.mode,'time');assert.equal(ar.target,10000);assert.equal(ar.duration,30);assert.equal(ar.start,br.start);assert.deepEqual(ar.sequence,br.sequence);
  assert.equal(s.beat(a).body.invitations[0].code,code);
  assert.equal(s.beat(c).body.players.find(p=>p.id===s.bkey).available,false);
  assert.equal(s.call(c,{action:'invite',to:s.bkey}).status,409);
  assert.equal(s.call(a,{action:'ack',invite:invitation.id}).status,200);assert.equal(s.beat(a).body.invitations.length,0);
  assert.equal(s.beat(b).body.invitations.length,1);
  s.rooms('POST',b,{action:'resign',code});
  assert.equal(s.rooms('POST',a,{action:'profile'}).body.rating,ranked?1015:1000);
  assert.equal(s.beat(c).body.players.find(p=>p.id===s.bkey).available,true);
 }finally{s.db.close()}}
});
test('decline, cancellation, timeout, sender offline and cooldown never start a match',()=>{
 for(const action of ['decline','cancel','timeout','offline']){const s=setup();try{
  const i=s.call(a,{action:'invite',to:s.bkey}).body.invitations[0];
  assert.equal(s.call(a,{action:'invite',to:s.bkey}).status,409);
  if(action==='decline'||action==='cancel'){
   assert.equal(s.call(action==='decline'?a:b,{action,invite:i.id}).status,403);
   assert.equal(s.call(action==='decline'?b:a,{action,invite:i.id}).status,200);
  }else if(action==='timeout'){s.advance(60001);s.beat(b)}else{s.advance(30001);s.beat(b)}
  assert.equal(s.call(b,{action:'accept',invite:i.id}).status,409);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM rooms').get().n,0);
  if(action==='cancel')assert.equal(s.call(a,{action:'invite',to:s.bkey}).status,429);
 }finally{s.db.close()}}
});
test('competing invitations cannot place the same recipient into two games',()=>{
 const s=setup();try{
  const one=s.call(a,{action:'invite',to:s.bkey}).body.invitations[0];
  const two=s.call(c,{action:'invite',to:s.bkey}).body.invitations[0];
  assert.equal(s.call(b,{action:'accept',invite:one.id}).status,200);
  assert.equal(s.call(b,{action:'accept',invite:two.id}).status,409);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM rooms').get().n,1);
 }finally{s.db.close()}
});
test('joining another match requires explicit exit before accepting and exposes no room codes to others',()=>{
 const s=setup();try{
  const i=s.call(a,{action:'invite',to:s.bkey}).body.invitations[0];
  const code=s.rooms('POST',b,{action:'create'}).body.code;
  s.beat(b,'Борис',false,code);
  assert.equal(s.call(b,{action:'accept',invite:i.id}).status,409);
  const state=s.beat(c).body;assert.ok(!JSON.stringify(state).includes(code));assert.deepEqual(state.invitations,[]);
 }finally{s.db.close()}
});

test('online race invitation creates one friendly waiting race and retries reuse it',()=>{
 const s=setup();try{
  const i=s.call(a,{action:'invite',to:s.bkey,race:true,ranked:true,mode:'time',duration:120}).body.invitations[0];
  assert.equal(i.race,true);assert.equal(i.ranked,false);
  const accepted=s.call(b,{action:'accept',invite:i.id});assert.equal(accepted.status,200);const code=accepted.body.invitations[0].code;
  const room=s.rooms('GET',a,{code}).body;assert.equal(room.race,true);assert.equal(room.ranked,false);assert.equal(room.start,null);assert.equal(room.duration,120);
  assert.equal(s.call(b,{action:'accept',invite:i.id}).body.invitations[0].code,code);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM rooms').get().n,1);
 }finally{s.db.close()}
});
test('existing friendly and ranked rooms keep code and authoritative rules on invitation',()=>{
 for(const ranked of [false,true]){const s=setup();try{
  const code=s.rooms('POST',a,{action:'create',ranked,mode:'time',duration:30,target:10000}).body.code;
  s.beat(a,'Алиса',false,code);
  const sent=s.call(a,{action:'invite',to:s.bkey,room:code,ranked:!ranked,race:true,target:1000,duration:120});assert.equal(sent.status,200);
  const i=sent.body.invitations[0];assert.equal(i.ranked,ranked);assert.equal(i.race,false);assert.equal(i.duration,30);assert.equal(i.target,10000);
  assert.equal(s.beat(a,'Алиса',false,code).body.invitations[0].status,'pending');
  assert.equal(s.call(b,{action:'accept',invite:i.id}).body.invitations[0].code,code);
  assert.equal(s.db.prepare('SELECT count(*) AS n FROM rooms').get().n,1);assert.equal(s.rooms('GET',a,{code}).body.players.length,2);
 }finally{s.db.close()}}
});
test('race host can invite multiple people into same room and heartbeat preserves invitations',()=>{
 const s=setup();try{
  const code=s.rooms('POST',a,{action:'create',race:true}).body.code;s.beat(a,'Алиса',false,code);
  const ckey=s.beat(a,'Алиса',false,code).body.players.find(p=>p.name==='Саша').id;
  const first=s.call(a,{action:'invite',to:s.bkey,room:code}).body.invitations[0];s.advance(5000);
  const second=s.call(a,{action:'invite',to:ckey,room:code}).body.invitations.find(i=>i.id!==first.id);
  assert.equal(s.call(b,{action:'accept',invite:first.id}).status,200);
  assert.equal(s.beat(a,'Алиса',false,code).body.invitations.find(i=>i.id===second.id).status,'pending');
  assert.equal(s.call(c,{action:'accept',invite:second.id}).body.invitations.find(i=>i.id===second.id).code,code);
  assert.equal(s.rooms('GET',a,{code}).body.players.length,3);assert.equal(s.rooms('GET',a,{code}).body.start,null);
 }finally{s.db.close()}
});
test('nonhosts cannot invite into rooms and race start invalidates pending invitation',()=>{
 const s=setup();try{
  const code=s.rooms('POST',a,{action:'create',race:true}).body.code;s.rooms('POST',c,{action:'join',code});
  s.beat(a,'Алиса',false,code);s.beat(c,'Саша',false,code);
  assert.equal(s.call(c,{action:'invite',to:s.bkey,room:code}).status,409);
  const i=s.call(a,{action:'invite',to:s.bkey,room:code}).body.invitations[0];s.rooms('POST',a,{action:'ready',code,ready:true});s.rooms('POST',c,{action:'ready',code,ready:true});
  assert.equal(s.call(b,{action:'accept',invite:i.id}).status,409);
  assert.equal(s.rooms('GET',a,{code}).body.players.length,2);
 }finally{s.db.close()}
});

test('team invitations create friendly team room and preserve it for subsequent teammates',()=>{
 const s=setup();try{
  const first=s.call(a,{action:'invite',to:s.bkey,teamBattle:true,race:true,ranked:true,mode:'time',duration:60}).body.invitations[0];
  assert.equal(first.teamBattle,true);assert.equal(first.race,false);assert.equal(first.ranked,false);
  const code=s.call(b,{action:'accept',invite:first.id}).body.invitations[0].code;
  const room=s.rooms('GET',a,{code}).body;assert.equal(room.teamBattle,true);assert.equal(room.start,null);assert.deepEqual(room.players.map(p=>p.team),[0,1]);
  s.advance(5000);const ckey=s.beat(a,'Алиса',false,code).body.players.find(p=>p.name==='Саша').id;
  const next=s.call(a,{action:'invite',room:code,to:ckey,teamBattle:false,ranked:true}).body.invitations.find(i=>i.status==='pending');
  assert.equal(next.teamBattle,true);assert.equal(next.ranked,false);
  assert.equal(s.call(c,{action:'accept',invite:next.id}).status,200);
  assert.equal(s.rooms('GET',a,{code}).body.players.length,3);assert.equal(s.rooms('POST',a,{action:'start',code}).status,409);
 }finally{s.db.close()}
});

test('cooperative invitations create or reuse an endless room with a shared board',()=>{
 for(const existing of [false,true]){const s=setup();try{
  let code=existing?s.rooms('POST',a,{action:'create',coop:true}).body.code:undefined;if(code)s.beat(a,'Алиса',false,code);
  const invitation=s.call(a,{action:'invite',to:s.bkey,room:code,coop:true,teamBattle:true,ranked:true,mode:'time'}).body.invitations[0];
  assert.equal(invitation.coop,true);assert.equal(invitation.mode,'endless');assert.equal(invitation.ranked,false);
  const accepted=s.call(b,{action:'accept',invite:invitation.id});assert.equal(accepted.status,200);const joinedCode=accepted.body.invitations[0].code;if(code)assert.equal(joinedCode,code);code=joinedCode;
  const room=s.rooms('GET',a,{code}).body;assert.equal(room.coop,true);assert.equal(room.mode,'endless');assert.deepEqual(room.players[0].game,room.players[1].game);
 }finally{s.db.close()}}
});

test('friend identity survives absence and rename and distinguishes namesakes',()=>{
 const {beat,advance,db}=setup();
 const before=beat(a).body.players.find(p=>p.name==='Борис');
 assert.ok(before.friendId);
 assert.notEqual(before.friendId,b);
 advance(600000);
 assert.equal(beat(a).body.players.length,0);
 beat(b,'Ник');beat(c,'Ник');
 const ids=beat(a).body.players.map(p=>p.friendId);
 assert.equal(new Set(ids).size,2);
 assert.ok(ids.includes(before.friendId));
 db.close();
});

test('attack invite starts an unrated timed duel, freezes stack and only reduce bonuses',()=>{
 const s=setup();
 try{
  s.call(a,{action:'invite',to:s.bkey,attack:true,mode:'time',duration:60});
  const invite=s.beat(b,'Борис').body.invitations[0];
  assert.equal(invite.attack,true);
  const code=s.call(b,{action:'accept',invite:invite.id}).body.invitations[0].code;
  const read=()=>JSON.parse(s.db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  const room=read();
  assert.ok(room.attack&&!room.ranked);
  for(const p of room.players){
   p.game.pieces=[0,0,0];
   p.game.board.fill(1,1,8);
   p.game.board.fill(1,9,16);
   p.game.board[20]=1;
  }
  s.db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);
  s.advance(5000);
  function place(id,slot,score){
   const response=s.rooms('POST',id,{action:'move',code,slot,x:0,y:slot,score});
   assert.equal(response.status,200);
   return read().players.map(p=>p.game);
  }
  const first=place(a,0,0);
  assert.equal(first[0].score,151);
  assert.equal(first[1].frozen,3);
  assert.equal(place(a,1,151)[1].frozen,5);
  const counter=place(b,0,0);
  assert.equal(counter[1].score,76);
  assert.equal(counter[1].frozen,4);
  assert.equal(counter[0].frozen,3);
  const normal=place(a,2,counter[0].score);
  assert.equal(normal[0].score,counter[0].score+1);
  assert.equal(normal[0].frozen,2);
 }finally{s.db.close()}
});

test('gold alone and combined modifiers survive player invitations',()=>{
 for(const attack of [false,true]){
  const s=setup();
  try{
   s.call(a,{action:'invite',to:s.bkey,gold:true,attack});
   const invite=s.beat(b,'Борис').body.invitations[0];
   assert.equal(invite.gold,true);assert.equal(invite.attack,attack);
   const code=s.call(b,{action:'accept',invite:invite.id}).body.invitations[0].code;
   const room=s.rooms('GET',a,{code}).body;
   assert.equal(room.gold,true);assert.equal(room.attack,attack);
   assert.equal(room.ranked,false);
  }finally{s.db.close()}
 }
});

test('online, history and leaderboard link to the same public profile without exposing private data',()=>{
 const s=setup();
 try{
  const post=(id,action,options={})=>s.rooms('POST',id,{action,...options});
  const publicId=s.beat(a,'Алиса').body.players.find(p=>p.name==='Борис').friendId;
  assert.equal(post(b,'sync-progress',{endlessBest:2345,badges:3}).status,200);
  assert.equal(post(b,'sync-progress',{endlessBest:1,badges:4}).status,200);
  const {code}=post(a,'create',{ranked:true,name:'Алиса'}).body;
  post(b,'join',{code,name:'Борис'});s.advance(5000);
  post(b,'resign',{code});
  post(b,'profile',{name:'Саша'});
  const opponents=post(a,'history').body.history[0].participants;
  assert.deepEqual(opponents.map(p=>[p.publicId,p.name]),[[publicId,'Саша']]);
  assert.equal(post(a,'leaderboard').body.players.find(p=>!p.self).publicId,publicId);
  const result=post(a,'public-profile',{publicId});
  assert.equal(result.status,200);
  assert.equal(result.body.name,'Саша');assert.equal(result.body.rating,975);
  assert.equal(result.body.endlessBest,2345);assert.equal(result.body.badges,7);
  assert.equal(result.body.versus.wins,1);
  assert.equal(result.body.headToHead[0].mode,'ranked');assert.equal(result.body.headToHead[0].wins,1);
  assert.equal(post(c,'public-profile',{publicId}).body.versus.matches,0);
  assert.ok(!JSON.stringify(result.body).includes(b));
  assert.equal(result.body.history,undefined);
  assert.equal(post(a,'public-profile',{publicId:b}).status,400);
  assert.equal(post(a,'public-profile',{publicId:'f'.repeat(64)}).status,404);
  assert.equal(post(a,'sync-progress',{endlessBest:-5,badges:0}).status,400);
  const restart=createRoomService(s.db,()=>16000);
  assert.equal(restart('POST',a,{action:'public-profile',publicId}).body.endlessBest,2345);
 }finally{s.db.close()}
});

test('only reciprocal requests appear in the public list and removal clears both directions',()=>{
 const s=setup();
 try{
  const post=(id,action,options={})=>s.rooms('POST',id,{action,...options}).body;
  const key=s.beat(a,'Алиса').body.players.find(p=>p.name==='Борис').friendId;
  const alice=s.beat(b,'Борис').body.players.find(p=>p.name==='Алиса').friendId;
  const view=()=>post(c,'public-profile',{publicId:key}).friends;
  post(a,'friend',{publicId:key,add:true});
  post(a,'friend',{publicId:key,add:true});
  assert.equal(view().length,0);
  assert.equal(post(b,'social').events.length,1);
  post(b,'friend',{publicId:alice,add:true});
  assert.equal(view()[0].publicId,alice);
  assert.equal(post(a,'social').events[0].mutual,1);
  assert.equal(s.rooms('POST',a,{action:'friend',publicId:alice,add:true}).status,400);
  const api=createRoomService(s.db,()=>12000);
  assert.equal(api('POST',b,{action:'social'}).body.contacts.length,1);
  post(a,'friend',{publicId:key,add:false});
  assert.equal(view().length,0);
  assert.equal(post(b,'social').contacts.length,0);
 }finally{s.db.close()}
});
test('past invitations survive expiry and are visible only to participants',()=>{
 const s=setup();
 try{
  s.call(b,{action:'heartbeat',available:true,name:'Борис',activity:'bot'});
  assert.equal(s.beat(a,'Алиса').body.players.find(p=>p.name==='Борис').activity,'bot');
  s.call(a,{action:'invite',to:s.bkey});
  s.advance(200000);
  const snapshot=s.beat(b,'Борис').body;
  assert.equal(snapshot.past[0].status,'expired');
  assert.equal(s.beat(c).body.past.length,0);
  assert.ok(!JSON.stringify(snapshot.past).includes(a));
 }finally{s.db.close()}
});

test('direct chats require mutual friends, hide private IDs and keep unread state across restarts',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  let api=createRoomService(db);
  const post=(id,action,params={})=>api('POST',id,{action,...params});
  const key=id=>post(id,'profile',{details:true}).body.publicId;
  const alice=key(a),bob=key(b),carol=key(c);
  const follow=(id,publicId,add=true)=>post(id,'friend',{publicId,add});
  const send=(id,publicId,nonce='friend-test-1',text='Привет!')=>post(id,'message-send',{publicId,nonce,text});
  const read=(id,publicId,params={})=>post(id,'messages',{publicId,...params});
  const unread=()=>post(b,'social').body.contacts.find(p=>p.publicId===alice).unread;
  assert.equal(send(a,bob).status,403);follow(a,bob);
  assert.equal(send(a,bob).status,403);assert.equal(read(b,alice).status,403);
  follow(b,alice);follow(a,carol);follow(c,alice);
  assert.equal(send(a,bob).status,200);assert.equal(send(a,bob).status,200);
  assert.equal(send(a,bob,'friend-test-1','другое').status,409);
  assert.equal(send(a,bob,'friend-test-2','  ').status,400);
  assert.equal(send(a,bob,'friend-test-2','a'.repeat(501)).status,400);
  assert.equal(unread(),1);assert.deepEqual(read(c,alice).body.messages,[]);
  api=createRoomService(db);
  const first=read(b,alice).body.messages;
  assert.equal(first.length,1);assert.equal(first[0].mine,false);
  assert.equal(first[0].text,'Привет!');assert.ok(!JSON.stringify(first).includes(a));
  assert.equal(read(a,bob).body.messages[0].mine,true);
  send(a,bob,'friend-test-2','Ещё одно');
  const next=read(b,alice,{after:first[0].seq,seen:first[0].seq});
  assert.equal(next.body.messages.length,1);assert.equal(unread(),1);
  const last=next.body.messages[0].seq;
  assert.equal(post(b,'message-read',{publicId:alice,seen:last,after:last}).status,200);
  assert.equal(unread(),0);
  assert.equal(send(b,alice).status,200);
  assert.equal(read(a,bob).body.messages.at(-1).mine,false);
  follow(b,alice,false);assert.equal(read(a,bob).status,403);
  assert.equal(send(b,alice).status,403);
 }finally{db.close()}
});
test('direct chats enforce sending rate and retain at most 200 messages per pair',()=>{
 const db=new DatabaseSync(':memory:');let now=50000;
 try{
  const api=createRoomService(db,()=>now);
  const post=(id,action,params={})=>api('POST',id,{action,...params});
  const key=id=>post(id,'profile',{details:true}).body.publicId;
  const alice=key(a),bob=key(b);
  post(a,'friend',{publicId:bob,add:true});post(b,'friend',{publicId:alice,add:true});
  const send=i=>post(a,'message-send',{publicId:bob,text:String(i),nonce:'unique-test-'+i});
  for(let i=0;i<8;i++)assert.equal(send(i).status,200);
  assert.equal(send(8).status,429);
  for(let i=8;i<203;i++){now+=5100;assert.equal(send(i).status,200)}
  const messages=post(b,'messages',{publicId:alice}).body.messages;
  assert.equal(messages.length,200);assert.equal(messages[0].text,'3');
 }finally{db.close()}
});
