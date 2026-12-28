import {test} from 'node:test';import assert from 'node:assert/strict';import {MoveQueue} from '../src/moveQueue.ts';
const tick=()=>new Promise(r=>setImmediate(r));const m=n=>({slot:0,x:0,y:0,score:n-10,after:{score:n}});
test('rapid moves queue behind slow response without reverting optimistic board',async()=>{const replies=[],sent=[],accepted=[];const q=new MoveQueue({send:x=>{sent.push(x.score);return new Promise(r=>replies.push(r))},read:async()=>({score:0}),game:r=>r,accept:(r,o)=>accepted.push(o?.score??r.score),error:()=>{},wait:tick});q.enqueue(m(10));q.enqueue(m(20));q.enqueue(m(30));assert.deepEqual(sent,[0]);replies.shift()({score:10});await tick();assert.deepEqual(accepted,[30]);assert.deepEqual(sent,[0,10]);replies.shift()({score:20});await tick();replies.shift()({score:30});await tick();assert.deepEqual(accepted,[30,30,30]);assert.equal(q.pending.length,0)});
test('lost response reconciles applied move without replay',async()=>{let calls=0;const q=new MoveQueue({send:async()=>{calls++;throw Error()},read:async()=>({score:10}),game:r=>r,accept:()=>{},error:()=>{},wait:tick});q.enqueue(m(10));await tick();assert.equal(calls,1);assert.equal(q.pending.length,0)});
test('rejected move discards dependent moves and restores server state',async()=>{let restored;const q=new MoveQueue({send:async()=>{throw {rejected:true}},read:async()=>({score:0}),game:r=>r,accept:r=>restored=r.score,error:()=>{},wait:tick});q.enqueue(m(10));q.enqueue(m(20));await tick();assert.equal(restored,0);assert.equal(q.pending.length,0)});
test('room switch ignores late response',async()=>{let reply;let accepted=false;const q=new MoveQueue({send:()=>new Promise(r=>reply=r),read:async()=>({score:0}),game:r=>r,accept:()=>accepted=true,error:()=>{},wait:tick});q.enqueue(m(10));q.cancel();reply({score:10});await tick();assert.equal(accepted,false)});

test('a lost response with a reduced bonus should not replay an accepted move',async()=>{
 let sends=0;
 const q=new MoveQueue({send:async()=>{sends++;throw Error()},read:async()=>({score:76}),game:r=>r,
  accept:()=>{},error:()=>{},wait:async()=>{q.cancel()}});
 q.enqueue({...m(151),score:0});
 await q.whenIdle();
 assert.equal(sends,1);
 assert.equal(q.cancelled,false);
});
test('task progress is confirmed once after an uncertain response and never for rejected moves',async()=>{
 const accepted=[];
 for(const applied of [true,false]){
  const q=new MoveQueue({send:async()=>{throw {rejected:true}},read:async()=>({score:applied?12:0}),game:r=>r,accept:()=>{},error:()=>{},wait:async()=>{}});
  q.enqueue({...m(10),committed:score=>accepted.push(score)});await q.whenIdle();
 }
 assert.deepEqual(accepted,[12]);
});
