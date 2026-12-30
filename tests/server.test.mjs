import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
const a='player-one-123456789012345',b='player-two-123456789012345',c='player-new-123456789012345';
function readyAll(api,ids,code){let result;for(const id of ids){result=api('POST',id,{action:'ready',code,ready:true});assert.equal(result.status,200)}return result;}
test('leaderboard includes completed ranked games only, shares tied places and hides identities',()=>{
 const db=new DatabaseSync(':memory:');try{
  const api=createRoomService(db);
  for(const [id,name] of [[a,'Аня'],[b,'Борис'],[c,'Вера']])api('POST',id,{action:'profile',name});
  assert.deepEqual(api('POST',a,{action:'leaderboard'}).body,{players:[],me:null,total:0});
  db.prepare('UPDATE ratings SET rating=1050,wins=2 WHERE id IN (?,?)').run(a,b);
  let result=api('POST',c,{action:'leaderboard'});
  assert.equal(result.status,200);assert.equal(result.body.total,2);assert.equal(result.body.me,null);
  assert.deepEqual(result.body.players.map(p=>p.place),[1,1]);
  assert.deepEqual(result.body.players.map(p=>p.name).sort(),['Аня','Борис']);
  for(const id of [a,b,c])assert.ok(!JSON.stringify(result.body).includes(id));
  db.prepare('UPDATE ratings SET rating=975,losses=1 WHERE id=?').run(c);
  result=api('POST',c,{action:'leaderboard'});
  assert.equal(result.body.me.place,3);assert.equal(result.body.me.self,1);
  api('POST',a,{action:'profile',name:'  Новое имя  '});
  assert.equal(api('POST',a,{action:'leaderboard'}).body.me.name,'Новое имя');
  assert.equal(api('POST','bad',{action:'leaderboard'}).status,401);
 }finally{db.close()}
});
test('leaderboard limits the list to 100 and returns own position below it',()=>{
 const db=new DatabaseSync(':memory:');try{
  const api=createRoomService(db),insert=db.prepare('INSERT INTO ratings(id,name,rating,wins) VALUES (?,?,?,1)');
  for(let i=0;i<105;i++)insert.run('test-player-1234567890-'+i,'Игрок '+i,2000-i);
  api('POST',a,{action:'profile',name:'Я'});db.prepare('UPDATE ratings SET losses=1 WHERE id=?').run(a);
  const data=api('POST',a,{action:'leaderboard'}).body;
  assert.equal(data.total,106);assert.equal(data.players.length,100);assert.equal(data.me.place,106);
  assert.equal(data.players.some(p=>p.self),false);assert.equal(data.players[99].rating,1901);
  assert.ok(data.players.every((p,i)=>p.place===i+1));
 }finally{db.close()}
});
test('existing rating database migrates names without resetting scores and survives service restart',()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec('CREATE TABLE ratings (id TEXT PRIMARY KEY,rating INTEGER NOT NULL,wins INTEGER NOT NULL,losses INTEGER NOT NULL,draws INTEGER NOT NULL); CREATE TABLE rooms (code TEXT PRIMARY KEY,data TEXT NOT NULL,created INTEGER NOT NULL)');
  db.prepare('INSERT INTO ratings VALUES (?,1075,4,1,2)').run(a);
  db.prepare('INSERT INTO rooms VALUES (?,?,?)').run('12345678',JSON.stringify({players:[{id:a,name:'Старое имя'}]}),1);
  let api=createRoomService(db);let data=api('POST',a,{action:'leaderboard'}).body.me;
  assert.equal(data.name,'Старое имя');assert.equal(data.rating,1075);assert.equal(data.wins,4);
  api('POST',a,{action:'profile',name:'Новое имя'});api=createRoomService(db);
  data=api('POST',a,{action:'leaderboard'}).body.me;
  assert.equal(data.name,'Новое имя');assert.equal(data.rating,1075);
 }finally{db.close()}
});
test('finishing a ranked duel immediately updates leaderboard using participant names',()=>{
 const db=new DatabaseSync(':memory:');try{
  const api=createRoomService(db),code=api('POST',a,{action:'create',ranked:true,name:'Аня'}).body.code;
  api('POST',b,{action:'join',code,name:'Борис'});
  api('POST',b,{action:'resign',code});
  const data=api('POST',b,{action:'leaderboard'}).body;
  assert.deepEqual(data.players.map(p=>[p.name,p.rating,p.place]),[['Аня',1015,1],['Борис',975,2]]);
  assert.equal(data.me.losses,1);
 }finally{db.close()}
});
function setup(){let now=10000;const db=new DatabaseSync(':memory:');const api=createRoomService(db,()=>now);const created=api('POST',a,{action:'create',name:'one',target:1000});const code=created.body.code;return {db,api,code,advance(ms){now+=ms}}}
test('room participants, countdown, secret identities and stale scores',()=>{const {db,api,code,advance}=setup();try{const joined=api('POST',b,{action:'join',code,name:'two'});assert.equal(joined.status,200);assert.deepEqual(joined.body.players[0].game,joined.body.players[1].game);assert.equal(joined.body.players[0].id,'opponent');assert.equal(api('POST',c,{action:'join',code}).status,409);assert.equal(api('GET',c,{code}).status,403);assert.equal(api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:0}).status,409);advance(5000);assert.equal(api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:0}).status,200);assert.equal(api('POST',b,{action:'move',code,slot:0,x:0,y:0,score:0}).status,200);assert.ok(api('GET',a,{code}).body.players.every(p=>p.game.score>0));assert.equal(api('POST',a,{action:'move',code,slot:1,x:0,y:0,score:0}).status,409);}finally{db.close()}});
test('first target finish is final and cannot be overwritten by second player',()=>{const {db,api,code,advance}=setup();try{api('POST',b,{action:'join',code});advance(5000);const r=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);for(const p of r.players){p.game.score=999;p.game.pieces=[0,0,0]}db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(r),code);const won=api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:999});assert.equal(won.body.winner,'you');assert.equal(won.body.finished,true);assert.equal(won.body.end,15000);assert.equal(api('POST',b,{action:'move',code,slot:0,x:0,y:0,score:999}).status,409);assert.equal(api('GET',b,{code}).body.winner,'opponent')}finally{db.close()}});
test('expiry and malformed inputs',()=>{const {db,api,code,advance}=setup();try{assert.equal(api('GET','bad',{code}).status,401);assert.equal(api('GET',a,{code:'invalid'}).status,400);advance(86400001);assert.equal(api('GET',a,{code}).status,410)}finally{db.close()}});

test('room stores a shared sequence before second player joins',()=>{const {db,api,code}=setup();try{const before=api('GET',a,{code}).body;assert.ok(before.sequence.length>30);const stored=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);assert.deepEqual(stored.sequence,before.sequence);const joined=api('POST',b,{action:'join',code}).body;assert.deepEqual(joined.sequence,before.sequence);for(const p of joined.players)assert.deepEqual(p.game.pieces,before.sequence[0]);}finally{db.close()}});

test('10000 point goal is accepted',()=>{const db=new DatabaseSync(':memory:');try{const api=createRoomService(db);const r=api('POST',a,{action:'create',target:10000});assert.equal(r.body.target,10000);assert.ok(r.body.sequence.length*40.5-800>10000)}finally{db.close()}});
test('timed matches close at server deadline on GET and reject late moves',()=>{for(const duration of [30,60,120]){let now=10000;const db=new DatabaseSync(':memory:');try{const api=createRoomService(db,()=>now);const created=api('POST',a,{action:'create',mode:'time',duration,target:1000}).body;const code=created.code;api('POST',b,{action:'join',code});now+=5000;const stored=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);stored.players[0].game.score=1200;stored.players[1].game.score=1100;db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(stored),code);assert.equal(api('GET',a,{code}).body.finished,false);if(duration===120){now=75000;for(const id of [a,b])api('POST',id,{action:'present',code,round:1})}now=15000+duration*1000-1;assert.equal(api('GET',a,{code}).body.finished,false);now++;const result=api('GET',a,{code}).body;assert.equal(result.finished,true);assert.equal(result.winner,'you');assert.equal(result.end,15000+duration*1000);assert.equal(api('GET',b,{code}).body.winner,'opponent');assert.equal(api('POST',b,{action:'move',code,slot:0,x:0,y:0,score:1100}).status,409);assert.equal(api('GET',b,{code}).body.players.find(p=>p.id===b).game.score,1100);assert.equal(JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data).finished,true);}finally{db.close()}}});
test('timed match reaching score goal keeps playing; late POST closes a tie without polling',()=>{let now=10000;const db=new DatabaseSync(':memory:');try{const api=createRoomService(db,()=>now);const code=api('POST',a,{action:'create',mode:'time',duration:30,target:1000}).body.code;api('POST',b,{action:'join',code});now=15000;const stored=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);stored.players[0].game.score=999;stored.players[0].game.pieces=[0,0,0];db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(stored),code);const result=api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:999});assert.equal(result.body.finished,false);const data=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);data.players[1].game.score=1000;db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(data),code);now=45000;assert.equal(api('POST',b,{action:'move',code,slot:0,x:0,y:0,score:1000}).status,409);assert.equal(api('GET',a,{code}).body.winner,null);assert.equal(api('GET',a,{code}).body.finished,true);}finally{db.close()}});

test('ranked win against inactive newcomer awards +15/-25 once; normal matches never change rating',()=>{for(const ranked of [false,true]){let now=10000;const db=new DatabaseSync(':memory:');try{const api=createRoomService(db,()=>now),code=api('POST',a,{action:'create',ranked}).body.code;assert.equal(api('POST',a,{action:'inspect',code}).body.ranked,ranked);api('POST',b,{action:'join',code});now=15000;const stored=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);stored.players[0].game.score=999;stored.players[0].game.pieces=[0,0,0];db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(stored),code);const won=api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:999});assert.equal(won.body.finished,true);for(let n=0;n<3;n++){api('GET',a,{code});api('GET',b,{code});api('POST',a,{action:'resign',code});}const pa=api('POST',a,{action:'profile'}).body,pb=api('POST',b,{action:'profile'}).body;assert.equal(pa.rating,ranked?1015:1000);assert.equal(pb.rating,ranked?975:1000);assert.equal(pa.wins,ranked?1:0);assert.equal(pb.losses,ranked?1:0);if(ranked){assert.deepEqual(won.body.ratingDeltas,[15,-25]);assert.equal(won.body.players[1].id,'opponent');assert.ok(!JSON.stringify(won.body).includes(b));}const restarted=createRoomService(db,()=>now);assert.equal(restarted('POST',a,{action:'profile'}).body.rating,pa.rating);}finally{db.close()}}});
test('ranked timed draw has zero delta and only one draw recorded',()=>{let now=10000;const db=new DatabaseSync(':memory:');try{const api=createRoomService(db,()=>now),code=api('POST',a,{action:'create',ranked:true,mode:'time',duration:30}).body.code;api('POST',b,{action:'join',code});now=45000;const result=api('GET',a,{code}).body;assert.deepEqual(result.ratingDeltas,[0,0]);api('GET',b,{code});assert.deepEqual(api('POST',a,{action:'profile'}).body,{rating:1000,wins:0,losses:0,draws:1});}finally{db.close()}});
test('ranked resignation cannot be forged, is counted once and rating stays nonnegative',()=>{const {db,api,code}=setup();try{const stored=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);stored.ranked=true;db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(stored),code);api('POST',b,{action:'join',code});db.prepare('UPDATE ratings SET rating=10 WHERE id=?').run(a);assert.equal(api('POST',c,{action:'resign',code}).status,403);const result=api('POST',a,{action:'resign',code}).body;assert.equal(result.winner,'opponent');assert.deepEqual(result.ratingDeltas,[-10,15]);api('POST',a,{action:'resign',code});assert.equal(api('POST',a,{action:'profile'}).body.rating,0);assert.equal(api('POST',a,{action:'profile'}).body.losses,1);assert.equal(api('POST',b,{action:'profile'}).body.rating,1015);}finally{db.close()}});
test('cancelling ranked waiting room does not affect rating and blocks new joins',()=>{const db=new DatabaseSync(':memory:');try{const api=createRoomService(db),code=api('POST',a,{action:'create',ranked:true}).body.code;api('POST',a,{action:'resign',code});assert.deepEqual(api('POST',a,{action:'profile'}).body,{rating:1000,wins:0,losses:0,draws:0});assert.equal(api('POST',b,{action:'join',code}).status,409);}finally{db.close()}});

test('server counts clear and empty-board bonuses once and can finish a duel with them',()=>{
 const {db,api,code,advance}=setup();try{
  api('POST',b,{action:'join',code});advance(5000);
  const room=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  const game=room.players[0].game;game.board.fill(0);for(let i=0;i<7;i++)game.board[i]=1;game.pieces=[0,0,0];game.score=400;game.streak=2;
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);
  const result=api('POST',a,{action:'move',code,slot:0,x:7,y:0,score:400});
  assert.equal(result.status,200);assert.equal(result.body.players[0].game.score,1071);assert.equal(result.body.finished,true);assert.equal(result.body.winner,'you');assert.equal(result.body.players[0].game.streak,3);
  assert.equal(api('POST',a,{action:'move',code,slot:0,x:7,y:0,score:400}).status,409);
  assert.equal(api('GET',a,{code}).body.players[0].game.score,1071);
 }finally{db.close()}
});

test('race admits ten players, shares sequence, requires host start and never rates',()=>{
 const db=new DatabaseSync(':memory:');try{
  let now=10000;const api=createRoomService(db,()=>now),ids=Array.from({length:11},(_,i)=>'race-player-1234567890-'+i);
  const created=api('POST',ids[0],{action:'create',race:true,ranked:true}).body,code=created.code;
  assert.equal(created.ranked,false);assert.equal(created.isHost,true);
  assert.equal(api('POST',ids[0],{action:'start',code}).status,409);
  for(const id of ids.slice(1,10))assert.equal(api('POST',id,{action:'join',code}).status,200);
  assert.equal(api('POST',ids[10],{action:'join',code}).status,409);
  const snapshot=api('GET',ids[3],{code}).body;
  assert.equal(snapshot.start,null);assert.equal(snapshot.players.length,10);assert.equal(new Set(snapshot.players.map(p=>p.id)).size,10);
  for(const id of ids.filter(id=>id!==ids[3]))assert.ok(!JSON.stringify(snapshot).includes(id));
  assert.ok(snapshot.players.every(p=>JSON.stringify(p.game)===JSON.stringify(snapshot.players[0].game)));
  assert.equal(api('POST',ids[1],{action:'start',code}).status,403);
  assert.equal(readyAll(api,ids.slice(0,10),code).body.start,15000);
  assert.equal(api('POST',ids[0],{action:'start',code}).status,409);
  assert.equal(api('POST',ids[1],{action:'move',code,slot:0,x:0,y:0,score:0}).status,409);
  now=15000;const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  raw.players[4].game.score=999;raw.players[4].game.pieces=[0,0,0];raw.players[2].game.score=500;
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code);
  const end=api('POST',ids[4],{action:'move',code,slot:0,x:0,y:0,score:999}).body;
  assert.equal(end.finished,true);assert.equal(end.winner,'you');assert.equal(end.players[4].place,1);assert.equal(end.players[2].place,2);
  assert.equal(api('POST',ids[2],{action:'profile'}).body.rating,1000);
  assert.equal(api('POST',ids[2],{action:'move',code,slot:0,x:0,y:0,score:500}).status,409);
 }finally{db.close()}
});
test('timed race ranks all players at deadline including ties and rejects late moves',()=>{
 for(const duration of [30,60,120]){const db=new DatabaseSync(':memory:');try{
  let now=10000;const api=createRoomService(db,()=>now),code=api('POST',a,{action:'create',race:true,mode:'time',duration}).body.code;
  api('POST',b,{action:'join',code});api('POST',c,{action:'join',code});readyAll(api,[a,b,c],code);
  const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  raw.players.forEach((p,i)=>p.game.score=i===0?100:300);db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code);
  if(duration===120){now=75000;for(const id of [a,b,c])api('POST',id,{action:'present',code,round:1})}
  now=15000+duration*1000-1;assert.equal(api('GET',a,{code}).body.finished,false);now++;
  assert.equal(api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:100}).status,409);
  const end=api('GET',a,{code}).body;assert.equal(end.finished,true);assert.deepEqual(end.players.map(p=>p.place),[3,1,1]);assert.equal(end.winner,null);
 }finally{db.close()}}
});
test('race transfers waiting host, prevents late entrants and lets others continue after withdrawal',()=>{
 const db=new DatabaseSync(':memory:');try{
  let now=10000;const api=createRoomService(db,()=>now),code=api('POST',a,{action:'create',race:true}).body.code;
  api('POST',b,{action:'join',code});api('POST',c,{action:'join',code});api('POST',a,{action:'resign',code});
  assert.equal(api('GET',b,{code}).body.isHost,true);readyAll(api,[b,c],code);
  assert.equal(api('POST',a,{action:'join',code}).status,409);now=15000;
  const left=api('POST',b,{action:'resign',code}).body;assert.equal(left.finished,false);assert.equal(left.players[0].withdrawn,true);
  assert.equal(api('POST',b,{action:'move',code,slot:0,x:0,y:0,score:0}).status,409);
  assert.equal(api('POST',c,{action:'move',code,slot:0,x:0,y:0,score:0}).status,200);
  assert.equal(api('POST',c,{action:'resign',code}).body.finished,true);
 }finally{db.close()}
});

function teamSetup(mode='score',duration=30){
 const db=new DatabaseSync(':memory:');let now=10000;const api=createRoomService(db,()=>now),ids=Array.from({length:11},(_,i)=>'team-player-123456789-'+i);
 const code=api('POST',ids[0],{action:'create',teamBattle:true,ranked:true,race:true,mode,duration}).body.code;
 for(const id of ids.slice(1,4))api('POST',id,{action:'join',code});
 return {db,api,ids,code,advance(ms){now+=ms},setScores(scores){const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);raw.players.forEach((p,i)=>{p.game.score=scores[i]??0;p.game.pieces=[0,0,0]});db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code)}};
}
test('team score goal uses sum of teammates and returns win to each teammate only',()=>{
 const s=teamSetup();try{
  const {api,ids,code}=s,before=api('GET',ids[0],{code}).body;
  assert.equal(before.teamBattle,true);assert.equal(before.ranked,false);assert.equal(before.race,false);assert.equal(before.start,null);
  assert.deepEqual(before.players.map(p=>p.team),[0,1,0,1]);assert.equal(new Set(before.players.map(p=>p.id)).size,4);
  for(const id of ids.slice(1))assert.ok(!JSON.stringify(before).includes(id));
  assert.ok(before.players.every(p=>JSON.stringify(p.game)===JSON.stringify(before.players[0].game)));
  readyAll(api,ids.slice(0,4),code);s.advance(5000);s.setScores([499,800,500,0]);
  const end=api('POST',ids[0],{action:'move',code,slot:0,x:0,y:0,score:499}).body;
  assert.equal(end.finished,true);assert.deepEqual(end.teamScores,[1000,800]);assert.equal(end.winnerTeam,0);
  assert.equal(end.winner,'you');assert.equal(api('GET',ids[2],{code}).body.winner,'you');assert.equal(api('GET',ids[1],{code}).body.winner,'opponent');
  assert.equal(api('POST',ids[1],{action:'move',code,slot:0,x:0,y:0,score:800}).status,409);
  assert.deepEqual(api('POST',ids[0],{action:'profile'}).body,{rating:1000,wins:0,losses:0,draws:0});
 }finally{s.db.close()}
});
test('timed team battle ignores score goal and compares team totals including draws at deadline',()=>{
 for(const duration of [30,60,120])for(const tie of [false,true]){const s=teamSetup('time',duration);try{
  const {api,ids,code}=s;readyAll(api,ids.slice(0,4),code);s.advance(5000);s.setScores([1200,1500,500,tie?201:0]);
  const move=api('POST',ids[0],{action:'move',code,slot:0,x:0,y:0,score:1200});assert.equal(move.body.finished,false);
  if(duration===120){s.advance(60000);for(const id of ids.slice(0,4))api('POST',id,{action:'present',code,round:1})}
  s.advance(Math.min(duration,60)*1000);assert.equal(api('POST',ids[1],{action:'move',code,slot:0,x:0,y:0,score:1500}).status,409);
  const end=api('GET',ids[0],{code}).body;assert.equal(end.finished,true);assert.equal(end.winnerTeam,tie?null:0);assert.equal(end.winner,tie?null:'you');
 }finally{s.db.close()}}
});
test('team selection requires membership, equal sides at start and at most five per team',()=>{
 const s=teamSetup();try{
  const {api,ids,code}=s;
  assert.equal(api('POST',ids[10],{action:'team',code,team:0}).status,403);
  assert.equal(api('POST',ids[1],{action:'team',code,team:9}).status,400);
  assert.equal(api('POST',ids[1],{action:'team',code,team:0}).status,200);
  assert.equal(api('POST',ids[0],{action:'start',code}).status,409);
  api('POST',ids[1],{action:'team',code,team:1});
  for(const id of ids.slice(4,10))assert.equal(api('POST',id,{action:'join',code}).status,200);
  assert.equal(api('POST',ids[1],{action:'team',code,team:0}).status,409);
  assert.equal(api('POST',ids[10],{action:'join',code}).status,409);
  assert.equal(api('POST',ids[1],{action:'start',code}).status,403);
  assert.equal(readyAll(api,ids.slice(0,10),code).status,200);
  assert.equal(api('POST',ids[0],{action:'team',code,team:1}).status,409);
 }finally{s.db.close()}
});
test('team withdrawal preserves earned points, allows remaining players and ends when all stop',()=>{
 const s=teamSetup();try{
  const {api,ids,code}=s;readyAll(api,ids.slice(0,4),code);s.advance(5000);s.setScores([500,200,100,100]);
  const left=api('POST',ids[0],{action:'resign',code}).body;assert.equal(left.finished,false);assert.deepEqual(left.teamScores,[600,300]);
  assert.equal(api('POST',ids[0],{action:'move',code,slot:0,x:0,y:0,score:500}).status,409);
  assert.equal(api('POST',ids[2],{action:'move',code,slot:0,x:0,y:0,score:100}).status,200);
  for(const id of ids.slice(1,4))api('POST',id,{action:'resign',code});
  const end=api('GET',ids[2],{code}).body;assert.equal(end.finished,true);assert.equal(end.winnerTeam,0);
 }finally{s.db.close()}
});

test('cooperative room enforces alternating moves, one shared tray, endless score and revisions',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;try{
  const api=createRoomService(db,()=>now),created=api('POST',a,{action:'create',coop:true,ranked:true,race:true,teamBattle:true,mode:'time',duration:30}).body,code=created.code;
  assert.equal(created.coop,true);assert.equal(created.mode,'endless');assert.equal(created.ranked,false);assert.equal(created.teamBattle,false);assert.equal(created.race,false);assert.equal(created.sequence,undefined);
  const joined=api('POST',b,{action:'join',code}).body;assert.deepEqual(joined.players[0].game,joined.players[1].game);assert.equal(joined.myTurn,false);
  assert.equal(api('POST',c,{action:'join',code}).status,200);assert.equal(api('GET',c,{code}).status,200);
  readyAll(api,[a,b,c],code);
  assert.equal(api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:0,revision:0}).status,409);
  now=15000;
  const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);for(const p of raw.players){p.game.pieces=[0,0,0];p.game.score=10000;}
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code);
  assert.equal(api('POST',b,{action:'move',code,slot:0,x:0,y:0,score:10000,revision:0}).status,409);
  assert.equal(api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:10000,revision:99}).status,409);
  const first=api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:10000,revision:0}).body;
  assert.equal(first.myTurn,false);assert.equal(first.revision,1);assert.equal(first.finished,false);assert.equal(first.players[0].game.score,10001);assert.deepEqual(first.players[0].game,first.players[1].game);
  assert.equal(api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:10000,revision:0}).status,409);
  assert.equal(api('POST',b,{action:'move',code,slot:1,x:0,y:0,score:10001,revision:1}).status,400);
  assert.equal(api('GET',b,{code}).body.myTurn,true);
  api('POST',b,{action:'move',code,slot:1,x:1,y:0,score:10001,revision:1});
  const third=api('POST',c,{action:'move',code,slot:2,x:2,y:0,score:10002,revision:2}).body;
  assert.equal(third.revision,3);assert.equal(third.players[0].game.turn,1);assert.equal(third.players[0].game.pieces.length,3);assert.deepEqual(third.players[0].game,third.players[1].game);
  now+=120000;const reloaded=createRoomService(db,()=>now)('POST',b,{action:'join',code}).body;
  assert.equal(reloaded.finished,false);assert.equal(reloaded.revision,3);assert.equal(reloaded.myTurn,false);assert.equal(reloaded.players[1].game.score,10003);
  assert.ok(!JSON.stringify(reloaded).includes(a));assert.equal(api('POST',a,{action:'profile'}).body.rating,1000);
 }finally{db.close()}
});
test('cooperative game shares streak, ends for both when blocked and never awards rating',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;try{
  const api=createRoomService(db,()=>now),code=api('POST',a,{action:'create',coop:true}).body.code;api('POST',b,{action:'join',code});readyAll(api,[a,b],code);now=15000;
  const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data),game=raw.players[0].game;
  game.board.fill(0);for(let y=0;y<2;y++)for(let x=0;x<7;x++)game.board[y*8+x]=1;game.board[63]=1;game.pieces=[0,0,0];raw.players[1].game=game;
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code);
  const one=api('POST',a,{action:'move',code,slot:0,x:7,y:0,score:0,revision:0}).body;
  const two=api('POST',b,{action:'move',code,slot:1,x:7,y:1,score:one.players[0].game.score,revision:1}).body;
  assert.equal(two.players[0].game.streak,2);assert.equal(two.players[0].game.score,312);
  const blocked=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  for(const p of blocked.players){p.game.board=Array.from({length:64},(_,i)=>(i+(i>>3))%2);p.game.pieces=[0,4,4];}
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(blocked),code);
  const end=api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:312,revision:2}).body;
  assert.equal(end.finished,true);assert.equal(end.winner,null);assert.equal(end.myTurn,false);assert.deepEqual(end.players[0].game,end.players[1].game);
  assert.equal(api('GET',b,{code}).body.finished,true);assert.deepEqual(api('POST',a,{action:'profile'}).body,{rating:1000,wins:0,losses:0,draws:0});
 }finally{db.close()}
});
test('explicit cooperative exit ends the shared session without a winner',()=>{
 const db=new DatabaseSync(':memory:');try{const api=createRoomService(db),code=api('POST',a,{action:'create',coop:true}).body.code;
 api('POST',b,{action:'join',code});readyAll(api,[a,b],code);const end=api('POST',b,{action:'resign',code}).body;assert.equal(end.finished,true);assert.equal(end.winner,null);assert.equal(api('GET',a,{code}).body.finished,true);
 }finally{db.close()}
});

function coopSetup(){
 const db=new DatabaseSync(':memory:');let now=10000;const api=createRoomService(db,()=>now),code=api('POST',a,{action:'create',coop:true,name:'Алиса'}).body.code;
 api('POST',b,{action:'join',code,name:'Борис'});readyAll(api,[a,b],code);now=15000;
 return {db,api,code,advance(ms){now+=ms},setScore(score){const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);for(const p of raw.players){p.game.score=score;p.game.pieces=[0,0,0]}db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code)}};
}
test('coop record belongs to pair, survives new rooms and restart, and never decreases',()=>{
 const s=coopSetup();try{
  const {db,api,code}=s;s.setScore(500);
  const moved=api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:500,revision:0}).body;
  assert.equal(moved.coopBest,501);assert.equal(api('GET',b,{code}).body.coopBest,501);
  assert.equal(api('POST',b,{action:'resign',code}).body.coopBest,501);
  const next=api('POST',b,{action:'create',coop:true}).body.code;api('POST',a,{action:'join',code:next});
  assert.equal(api('GET',a,{code:next}).body.coopBest,501);api('POST',a,{action:'resign',code:next});
  const restarted=createRoomService(db,()=>15000);assert.equal(restarted('GET',b,{code:next}).body.coopBest,0);
  db.prepare('DELETE FROM rooms WHERE code=?').run(code);assert.equal(api('GET',b,{code:next}).body.coopBest,0);
  const reunion=api('POST',a,{action:'create',coop:true}).body.code;api('POST',b,{action:'join',code:reunion});assert.equal(api('GET',a,{code:reunion}).body.coopBest,501);
  const another=api('POST',a,{action:'create',coop:true}).body.code;api('POST',c,{action:'join',code:another});
  assert.equal(api('GET',a,{code:another}).body.coopBest,0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM coop_records').get().n,2);
  assert.ok(!JSON.stringify(api('GET',a,{code:next}).body).includes(b));
 }finally{s.db.close()}
});
test('coop records recover existing stored games when table is first added',()=>{
 const s=coopSetup();try{const {db,code}=s;s.setScore(1234);db.exec('DROP TABLE coop_records');
  const restarted=createRoomService(db,()=>15000);assert.equal(restarted('GET',a,{code}).body.coopBest,1234);
 }finally{s.db.close()}
});
test('coop pointer is authorized, ephemeral, revision-bound and hidden on release or turn change',()=>{
 const s=coopSetup();try{
  const {api,code,db}=s,point={action:'pointer',code,active:true,revision:0,pointerSeq:1,slot:0,pointerX:.4,pointerY:1.2};
  assert.equal(api('POST',c,point).status,403);assert.equal(api('POST',b,point).status,409);
  assert.equal(api('POST',a,{...point,pointerX:Infinity}).status,400);
  assert.equal(api('POST',a,{...point,slot:8}).status,400);
  assert.equal(api('POST',a,{...point,revision:9}).status,409);
  const original=db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data;
  assert.equal(api('POST',a,point).status,200);
  assert.deepEqual(api('POST',b,{action:'pointer-read',code}).body.pointer,{round:1,x:.4,y:1.2,slot:0,revision:0,seq:1,ttl:1200});
  assert.equal(api('POST',a,{action:'pointer-read',code}).body.pointer,null);
  assert.equal(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data,original);
  api('POST',a,{...point,active:false,pointerSeq:3});api('POST',a,{...point,pointerSeq:2});
  assert.equal(api('POST',b,{action:'pointer-read',code}).body.pointer,null);
  api('POST',a,{...point,pointerSeq:4});s.advance(1201);assert.equal(api('POST',b,{action:'pointer-read',code}).body.pointer,null);
  api('POST',a,{...point,pointerSeq:5});s.setScore(0);api('POST',a,{action:'move',code,slot:0,x:0,y:0,score:0,revision:0});
  assert.equal(api('POST',b,{action:'pointer-read',code}).body.pointer,null);
  assert.equal(api('POST',a,{...point,pointerSeq:6}).status,409);
  api('POST',b,{...point,pointerSeq:7,revision:1,slot:1});
  api('POST',a,{...point,active:false,pointerSeq:8});
  assert.ok(api('POST',a,{action:'pointer-read',code}).body.pointer);
  api('POST',b,{action:'resign',code});assert.equal(api('POST',a,{action:'pointer-read',code}).body.pointer,null);
 }finally{s.db.close()}
});
test('cooperative and duel exits explain who left; completion reason stays final',()=>{
 for(const coop of [false,true]){const db=new DatabaseSync(':memory:');try{
  const api=createRoomService(db),code=api('POST',a,{action:'create',coop,name:'Алиса'}).body.code;
  api('POST',b,{action:'join',code,name:'Борис'});
  if(coop)readyAll(api,[a,b],code);
  const end=api('POST',b,{action:'resign',code}).body;assert.equal(end.endReason,'player_left');assert.equal(end.endedBy,'Борис');
  assert.equal(api('POST',a,{action:'resign',code}).body.endedBy,'Борис');assert.equal(api('GET',a,{code}).body.endReason,'player_left');
 }finally{db.close()}}
});
test('timed, target and cancelled matches explain their endings',()=>{
 const s=teamSetup('time',30);try{const {api,ids,code}=s;readyAll(api,ids.slice(0,4),code);s.advance(35000);assert.equal(api('GET',ids[0],{code}).body.endReason,'time');}finally{s.db.close()}
 const t=teamSetup();try{const {api,ids,code}=t;readyAll(api,ids.slice(0,4),code);t.advance(5000);t.setScores([499,0,500,0]);assert.equal(api('POST',ids[0],{action:'move',code,slot:0,x:0,y:0,score:499}).body.endReason,'target');}finally{t.db.close()}
 const db=new DatabaseSync(':memory:');try{const api=createRoomService(db),code=api('POST',a,{action:'create',race:true,name:'Алиса'}).body.code;const end=api('POST',a,{action:'resign',code}).body;assert.equal(end.endReason,'cancelled');assert.equal(end.endedBy,'Алиса');}finally{db.close()}
});

test('cooperative drag transmits the authoritative shape and validates figure coordinates',()=>{
 const s=coopSetup();try{
  const {db,api,code}=s;
  const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  for(const p of raw.players)p.game.pieces=[20,0,0];db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code);
  const point={action:'pointer',code,active:true,revision:0,pointerSeq:1,slot:0,pointerX:.5,pointerY:1.2,figureX:.3,figureY:.65,shape:999};
  for(const bad of [{figureX:Infinity},{figureY:NaN},{figureX:5},{figureY:undefined}])assert.equal(api('POST',a,{...point,...bad}).status,400);
  assert.equal(api('POST',a,point).status,200);
  const shared=api('POST',b,{action:'pointer-read',code}).body.pointer;
  assert.equal(shared.shape,20);assert.equal(shared.figureX,.3);assert.equal(shared.figureY,.65);assert.equal(shared.slot,0);
  assert.ok(!JSON.stringify(shared).includes(a));
  api('POST',a,{...point,active:false,pointerSeq:2});assert.equal(api('POST',b,{action:'pointer-read',code}).body.pointer,null);
 }finally{s.db.close()}
});

test('duel ends immediately when the player without moves is behind',()=>{
 const db=new DatabaseSync(':memory:');let now=10000;try{const api=createRoomService(db,()=>now),code=api('POST',a,{action:'create',mode:'time',duration:120}).body.code;api('POST',b,{action:'join',code});now=15000;const raw=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);raw.players[0].game.over=true;raw.players[0].game.score=3;raw.players[1].game.score=4;raw.players[1].game.pieces=[0,0,0];db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(raw),code);const result=api('POST',b,{action:'move',code,slot:0,x:0,y:0,score:4});assert.equal(result.status,200);assert.equal(result.body.finished,true);assert.equal(result.body.winner,'you');assert.equal(result.body.end,now);assert.equal(api('GET',a,{code}).body.winner,'opponent');}finally{db.close()}
});

test('last protection preserves the streak through a server refresh, a rejected move and the next clear',()=>{
 const {db,api,code,advance}=setup();
 try{
  api('POST',b,{action:'join',code});advance(5000);
  const room=JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data);
  const game=room.players[0].game;
  game.pieces=[3,0,0];game.streak=2;
  game.board.fill(1,1,8);game.board.fill(1,9,16);game.board.fill(2,17,23);
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(JSON.stringify(room),code);
  const place=(slot,x,y,score)=>api('POST',a,{action:'move',code,slot,x,y,score});
  const read=()=>api('GET',a,{code}).body.players[0].game;
  assert.equal(place(0,0,0,0).status,200);
  assert.equal(read().protection,1);
  assert.equal(place(1,7,7,0).status,409);
  assert.equal(read().protection,1);
  assert.equal(place(1,7,7,373).status,200);
  const saved=read();
  assert.equal(saved.streak,3);assert.equal(saved.protection,0);assert.equal(saved.protectedMove,true);
  assert.equal(place(2,7,2,374).status,200);
  assert.equal(read().score,555);assert.equal(read().streak,4);assert.equal(read().protectedMove,false);
  assert.equal(read().protection,0);
 }finally{db.close()}
});

test('royale eliminates one every 30 seconds, fixes places and resets on rematch',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 let now=10000;
 const api=createRoomService(db,()=>now),ids=[a,b,c];
 const {code}=api('POST',a,{action:'create',race:true,royale:true,mode:'time',duration:30}).body;
 const post=(id,action,options={})=>api('POST',id,{action,code,...options});
 const read=()=>api('GET',a,{code}).body;
 post(b,'join');post(c,'join');readyAll(api,ids,code);
 now=read().start;
 assert.equal(read().royale,true);
 assert.equal(post(c,'move',{slot:0,x:0,y:0,round:1,score:0}).status,200);
 now+=29999;assert.ok(read().players.every(p=>!p.out));
 now++;assert.equal(read().players[1].out,3);assert.equal(read().players[1].outReason,'joined');assert.equal(read().finished,false);
 assert.equal(post(b,'move',{slot:0,x:0,y:0}).status,409);
 now+=30000;
 assert.equal(read().finished,true);assert.deepEqual(read().players.map(p=>p.place),[2,3,1]);assert.equal(read().players[0].outReason,'score');
 assert.equal(post(c,'history').body.history[0].mode,'royale');
 for(const id of ids)assert.equal(post(id,'rematch',{round:1,ready:true}).status,200);
 assert.equal(read().round,2);assert.ok(read().players.every(p=>!p.out&&!p.outReason&&!p.game.over));
 now=read().start;
 post(c,'resign',{round:2});post(b,'resign',{round:2});assert.equal(read().winner,'you');
});
test('only mutual friends outside the match may watch a public board, permission checked every poll',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 let now=10000;const api=createRoomService(db,()=>now);
 const post=(id,action,options={})=>api('POST',id,{action,...options});
 for(const id of [a,b,c])post(id,'profile',{name:'User',details:true});
 const key=id=>db.prepare('SELECT publicId FROM public_profiles WHERE id=?').get(id).publicId;
 const watch=()=>post(c,'watch',{publicId:key(a)});
 const {code}=post(a,'create').body;post(b,'join',{code});now+=6000;
 post(c,'friend',{publicId:key(a),add:true});
 assert.equal(watch().status,403);
 post(a,'friend',{publicId:key(c),add:true});
 const live=watch().body.live;
 assert.equal(live.board.length,64);
 for(const field of ['code','id','chat','players','pieces','seed','sequence','review'])assert.ok(!(field in live));
 post(a,'friend',{publicId:key(c),add:false});assert.equal(watch().status,403);
});

test('host reserves royale bots before or after friends join, up to 25 seats total',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 let now=10000;
 const api=createRoomService(db,()=>now);
 const {code}=api('POST',a,{action:'create',race:true,royale:true}).body;
 const call=(id,action,options={})=>api('POST',id,{action,code,...options});
 const bots=(n,id=a)=>call(id,'royale-bots',{royaleBots:n});
 assert.equal(bots(24).body.royaleBots,24);
 assert.equal(call(b,'join').status,409);
 assert.equal(bots(1).status,200);
 assert.equal(call(b,'join').status,200);
 assert.equal(bots(3,b).status,403);
 for(const n of [24,1.5,-1,'4'])assert.equal(bots(n).status,400);
 assert.equal(bots(23).status,200);
 assert.equal(call(c,'join').status,409);
 assert.equal(call(a,'ready',{ready:true}).body.start,null);
 const room=call(b,'ready',{ready:true}).body;
 assert.equal(room.players.length,25);
 const cpu=room.players.filter(p=>p.cpu);
 assert.equal(cpu.length,23);
 assert.equal(new Set(cpu.map(p=>p.tier)).size,5);
 assert.ok(cpu.every(p=>!p.publicId&&JSON.stringify(p.game.pieces)===JSON.stringify(room.players[0].game.pieces)));
 assert.equal(bots(0).status,409);
 now=room.start+4000;
 const next=api('GET',a,{code}).body;
 assert.ok(next.players.filter(p=>p.cpu).every(p=>p.game.score>0));
 now=room.start+30000;
 const cut=api('GET',a,{code}).body;
 assert.equal(cut.cuts,1);
 assert.equal(cut.players[1].out,cut.players.filter(p=>!p.out).length+1);
 assert.equal(cut.finished,false);
});
test('solo royale can start with one bot and rematch with exactly the same number',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 let now=10000;
 const api=createRoomService(db,()=>now);
 const {code}=api('POST',a,{action:'create',race:true,royale:true}).body;
 const call=(action,options={})=>api('POST',a,{code,action,...options});
 assert.equal(call('ready',{ready:true}).body.start,null);
 assert.equal(call('royale-bots',{royaleBots:1}).body.players[0].ready,false);
 const room=call('ready',{ready:true}).body;
 assert.equal(room.players.length,2);
 now=room.start+30000;
 const final=api('GET',a,{code}).body;
 assert.equal(final.finished,true);
 assert.ok(final.winner);
 const again=call('rematch',{ready:true,round:1}).body;
 assert.equal(again.round,2);assert.equal(again.players.length,2);
 now=again.start+4000;
 assert.ok(api('GET',a,{code}).body.players[1].game.score>0);
});

test('royale admits 25 humans without changing regular race capacity',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const api=createRoomService(db,()=>10000);
 const {code}=api('POST',a,{action:'create',race:true,royale:true}).body;
 for(let i=1;i<25;i++){
  const joined=api('POST','royale-human-player-000'+i,{code,action:'join'});
  assert.equal(joined.status,200);
  assert.equal(joined.body.players.length,i+1);
 }
 assert.equal(api('POST',b,{code,action:'join'}).status,409);
 assert.equal(api('POST',a,{code,action:'royale-bots',royaleBots:1}).status,400);
 const race=api('POST',b,{action:'create',race:true}).body;
 assert.equal(api('POST',b,{code:race.code,action:'royale-bots',royaleBots:1}).status,409);
});
