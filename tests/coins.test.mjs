import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createRoomService} from '../server/rooms.ts';
import {createWallet} from '../server/wallet.ts';
import {secondChance} from '../src/secondChance.ts';
import {fresh,fits,resolvePlacement} from '../src/game.ts';
import {saveEndless,readEndless} from '../src/endlessSave.ts';
const a='coins-player-a-123456789012',b='coins-player-b-123456789012';
const buy={action:'revive',mode:'endless',run:'123-1700000000000'};
const balance=async(who,w)=> (await w.api(who,{action:'balance'})).body.balance;

test('one credit per winning match, badge and daily entry, even on retries',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 let now=Date.parse('2026-12-11T12:00:00Z');
 const rooms=createRoomService(db,()=>now),w=createWallet(db);
 const post=(id,input)=>rooms('POST',id,input);
 const code=post(a,{action:'create',ranked:true}).body.code;
 post(b,{action:'join',code});now+=6000;
 post(b,{action:'resign',code});post(b,{action:'resign',code});
 assert.equal(await balance(a,w),15);assert.equal(await balance(b,w),0);
 for(let i=0;i<2;i++){
  post(a,{action:'sync-progress',badges:3,endlessBest:10});
  post(a,{action:'daily-start'});
 }
 assert.equal(await balance(a,w),65);
 createRoomService(db,()=>now);
 assert.equal(await balance(a,w),65);
});
test('second chance cannot be purchased in competitive modes, overdrawn or charged twice',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const rooms=createRoomService(db),w=createWallet(db);
 assert.equal((await w.api(a,buy)).status,409);
 rooms('POST',a,{action:'sync-progress',badges:3,endlessBest:0});
 for(const mode of ['time','score','ranked','coop','daily','bot','race','team','duel']){
  assert.equal((await w.api(a,{...buy,mode})).status,400);
 }
 assert.equal(await balance(a,w),40);
 const both=await Promise.all([w.api(a,buy),w.api(a,buy)]);
 assert.ok(both.every(x=>x.body.balance===10&&x.body.ok));
 assert.equal((await w.api(a,{...buy,run:'42-1700000000000'})).status,409);
 assert.equal(await balance(a,w),10);
 assert.equal((await w.api(b,buy)).status,409);
 assert.equal((await w.api(a,{action:'win',amount:999})).status,400);
 for(let i=0;i<2;i++)await w.api(a,{action:'bot-win',level:'medium',amount:999});
 assert.equal(await balance(a,w),15);
});
test('revival clears only the middle, preserves score and survives a save and next placement',()=>{
 const game={...fresh(42,true),score:1234,streak:3,over:true,board:Array(64).fill(1)};
 assert.equal(secondChance({...game,over:false},42),null);
 assert.equal(secondChance({...game,adaptive:false},42),null);
 const next=secondChance(game,42);
 assert.equal(next.score,1234);assert.equal(next.over,false);assert.equal(next.streak,0);
 assert.equal(game.board.filter(Boolean).length,64);
 assert.equal(next.board.filter(Boolean).length,48);
 assert.equal(next.pieces.length,3);
 let value;
 const store={setItem:(_,s)=>value=s,getItem:()=>value,removeItem:()=>value=null};
 saveEndless({seed:42,started:1234,game,pending:true},store);
 assert.equal(readEndless(store).pending,true);
 saveEndless({seed:42,started:1234,game:next},store);
 const restored=readEndless(store).game;
 const i=next.board.findIndex((_,i)=>fits(next.board,next.pieces[0],i%8,i>>3));
 assert.ok(i>=0);
 const moved=resolvePlacement(restored,42,0,i%8,i>>3).game;
 assert.equal(moved.revived,true);assert.equal(secondChance({...moved,over:true},42),null);
});
test('failed remote sync keeps queued events and never spends the local balance',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 const rooms=createRoomService(db);
 rooms('POST',a,{action:'sync-progress',badges:3,endlessBest:0});
 const calls=[];
 const w=createWallet(db,async(...args)=>{
  calls.push(args);
  if(calls.length===1)throw Error('offline');
  return [10,1];
 });
 assert.equal((await w.api(a,buy)).status,503);
 assert.equal((await w.api(a,buy)).body.balance,10);
 assert.deepEqual(calls[0],calls[1]);assert.ok(!calls[0].includes(a));
 assert.equal(db.prepare('SELECT count(*) AS n FROM coin_events WHERE synced=0').get().n,0);
});
