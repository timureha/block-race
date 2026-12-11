import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
const alice='daily-alice-123456789012345',bob='daily-bob-123456789012345';
test('daily challenge has the same prepared pieces, one run, saved exit score and a new day',()=>{
 const db=new DatabaseSync(':memory:');let now=Date.parse('2026-12-11T12:00:00Z');
 try{
  let api=createRoomService(db,()=>now),post=(id,body)=>api('POST',id,body);
  const first=post(alice,{action:'daily-start',name:'Алиса'}),second=post(bob,{action:'daily-start',name:'Борис'});
  assert.equal(first.status,200);assert.equal(second.status,200);
  assert.equal(first.body.seed,second.body.seed);assert.deepEqual(first.body.sequence,second.body.sequence);
  assert.equal(post(alice,{action:'daily-start'}).body.code,first.body.code);
  const code=first.body.code;
  assert.equal(post(bob,{action:'join',code}).status,403);
  const moved=post(alice,{action:'move',code,slot:0,x:0,y:0,score:0});assert.equal(moved.status,200);
  const score=moved.body.players[0].game.score;assert.ok(score>0);
  assert.equal(post(alice,{action:'resign',code}).status,200);
  const status=post(alice,{action:'daily-status'}).body;
  assert.deepEqual(status.own,{score,finished:true,code:undefined,rank:1});
  assert.equal(status.leaders[0].score,score);
  assert.equal(post(alice,{action:'daily-start'}).status,409);
  api=createRoomService(db,()=>now);post=(id,body)=>api('POST',id,body);
  assert.equal(post(alice,{action:'daily-start'}).status,409);
  now+=86400000;
  assert.equal(post(alice,{action:'daily-status'}).body.own,null);
  assert.equal(post(alice,{action:'daily-start'}).status,200);
 }finally{db.close()}
});
