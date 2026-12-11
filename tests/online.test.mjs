import assert from 'node:assert/strict';
import {fits} from '../src/game.ts';
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const a=crypto.randomUUID(),b=crypto.randomUUID(),c=crypto.randomUUID();
async function post(id,body,expected=200){const r=await fetch(base+'/api/room',{method:'POST',headers:{authorization:'Bearer '+id,'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,expected,JSON.stringify(d));return d}
assert.equal((await fetch(base)).status,200);
const room=await post(a,{action:'create',name:'QA one',target:1000});const code=room.code;
const joined=await post(b,{action:'join',code,name:'QA two'});assert.equal(joined.players.length,2);assert.deepEqual(joined.players[0].game.pieces,joined.players[1].game.pieces);
await post(c,{action:'join',code,name:'Third'},409);
await post(a,{action:'move',code,slot:0,x:0,y:0,score:0},409);
await new Promise(r=>setTimeout(r,5100));
const results=await Promise.all([a,b].map(id=>post(id,{action:'move',code,slot:0,x:0,y:0,score:0})));
for(const id of [a,b]){const r=await fetch(base+'/api/room?code='+code,{headers:{authorization:'Bearer '+id}});const state=await r.json();assert.ok(state.players.every(p=>p.game.score>0));assert.equal(state.players.filter(p=>p.id==='opponent').length,1)}
await post(a,{action:'move',code,slot:1,x:0,y:0,score:0},409);
const denied=await fetch(base+'/api/room?code='+code,{headers:{authorization:'Bearer '+c}});assert.equal(denied.status,403);
console.log('PASS: HTTP, create/join, identical pieces, capacity, countdown, concurrent moves, score synchronization, stale move rejection and access control');

const ended=await post(b,{action:'resign',code,round:1});assert.equal(ended.finished,true);
await post(b,{action:'join',code,name:'QA two'});
await post(a,{action:'rematch',code,round:1,ready:true});
const rematch=await post(b,{action:'rematch',code,round:1,ready:true});
assert.equal(rematch.round,2);assert.equal(rematch.finished,false);assert.notEqual(rematch.seed,room.seed);
assert.ok(rematch.players.every(p=>p.game.score===0&&p.game.board.every(cell=>cell===0)));
assert.deepEqual(rematch.players[0].game.pieces,rematch.players[1].game.pieces);
await post(a,{action:'move',code,round:1,slot:0,x:0,y:0,score:0},409);
await post(a,{action:'resign',code,round:1},409);
await post(a,{action:'move',code,round:2,slot:0,x:0,y:0,score:0},409);
await new Promise(r=>setTimeout(r,5100));
const played=await post(a,{action:'move',code,round:2,slot:0,x:0,y:0,score:0});
assert.ok(played.players.find(p=>p.id===a).game.score>0);
const peer=await (await fetch(base+'/api/room?code='+code,{headers:{authorization:'Bearer '+b}})).json();
assert.equal(peer.round,2);assert.ok(peer.players.find(p=>p.id==='opponent').game.score>0);
console.log('PASS: rematch keeps room, resets scores, starts together, rejects previous-round requests and accepts new moves.');
