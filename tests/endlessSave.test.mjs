import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,resolvePlacement} from '../src/game.ts';
import {readEndless,saveEndless} from '../src/endlessSave.ts';

function mock(){
 let raw=null;
 return {getItem:()=>raw,setItem:(_,s)=>{raw=s},removeItem:()=>{raw=null}};
}
function run(){
 const game=fresh(42,true);
 game.board.fill(1,1,8);
 Object.assign(game,{score:200,turn:5,streak:2,pieces:[null,0,null]});
 return {game,seed:42,started:123};
}
test('endless restore preserves the streak, remaining piece and next deal',()=>{
 const store=mock(),before=run();
 assert.ok(saveEndless(before,store));
 const after=readEndless(store);
 assert.deepEqual(after,before);
 const play=s=>resolvePlacement(s.game,s.seed,1,0,0);
 assert.deepEqual(play(after),play(before));
 assert.equal(play(after).game.streak,3);
 assert.equal(play(after).game.turn,6);
});
test('completed and discarded attempts cannot be resumed',()=>{
 const store=mock(),data=run();
 saveEndless(data,store);
 data.game.over=true;
 saveEndless(data,store);
 assert.equal(store.getItem(),null);
 saveEndless(run(),store);
 saveEndless(null,store);
 assert.equal(readEndless(store),null);
});
test('unavailable storage and invalid saves are safe',()=>{
 const store=mock();
 store.setItem('', 'broken');
 assert.equal(readEndless(store),null);
 for(const patch of [{pieces:[999,null,0]},{board:[0]},{board:Array(64).fill(2)},{score:-1}]){
  const data=run();
  Object.assign(data.game,patch);
  saveEndless(data,store);
  assert.equal(readEndless(store),null);
 }
 assert.equal(saveEndless(run(),{}),false);
 assert.equal(readEndless({}),null);
});
test('drag preview matches frozen and normal streak and full clear scoring',()=>{
 for(const frozen of [0,2]){
  const {game,seed}=run();
  game.frozen=frozen;
  const preview=resolvePlacement(game,seed,1,0,0,undefined,true);
  const placed=resolvePlacement(game,seed,1,0,0);
  assert.ok(preview.allClear);
  assert.equal(preview.gained,placed.game.score-game.score);
  assert.equal(game.frozen,frozen);
  assert.equal(game.score,200);
 }
});

import {recorded,frameBoard} from '../src/review.ts';
test('replay keeps all placements and totals across an endless save',()=>{
 let game=fresh(11,true);
 for(let i=0;i<10;i++){
  game.pieces=[0,0,0];
  const placement=resolvePlacement(game,11,0,i%8,0);
  game=recorded(placement);
 }
 assert.equal(game.review.frames.length,10);
 assert.equal(game.review.frames[0].score,1);
 assert.equal(game.review.moves,10);
 assert.equal(game.review.lines,1);
 assert.equal(game.review.bestStreak,1);
 assert.equal(game.review.bestGain,651);
 const store=mock();
 saveEndless({seed:11,started:1,game},store);
 assert.deepEqual(readEndless(store).game.review,game.review);
});
test('replay reconstructs intersecting lines before and after the clear',()=>{
 const game=fresh(3,true);
 game.pieces=[0,0,0];
 for(let i=1;i<8;i++)game.board[i]=game.board[i*8]=1;
 const placement=resolvePlacement(game,3,0,0,0);
 const review=recorded(placement,'Маша').review;
 assert.equal(review.lines,2);
 assert.equal(review.frames[0].actor,'Маша');
 assert.deepEqual(frameBoard(review.frames[0],false),placement.beforeClear);
 assert.deepEqual(frameBoard(review.frames[0],true),placement.game.board);
 assert.equal(game.review,undefined);
});

import {sample,encodePath,decodePath} from '../src/trace.ts';
import {packFrames,unpackFrames} from '../src/packedReview.ts';
test('long gestures retain endpoints with bounded payload and invalid traces are ignored',()=>{
 const points=[];
 for(let i=0;i<800;i++)sample(points,i/100,9-i/100,i*10,i===799);
 const text=encodePath(points),path=decodePath(text);
 assert.ok(text.length<=288);
 assert.equal(path[0].y,9);
 assert.ok(Math.abs(path.at(-1).x-7.99)<.01);
 assert.ok(Math.abs(path.at(-1).t-7990)<5);
 assert.deepEqual(decodePath('A'.repeat(300)),[]);
});
test('compact replay restores every move including clears, time and pointer data',()=>{
 let game=fresh(11,true);
 for(let i=0;i<120;i++){
  game.pieces=[0,0,0];
  game=recorded(resolvePlacement(game,11,0,i%8,0),'Игрок','AAQQQQABQQQQ',1000+i*800);
 }
 const frames=game.review.frames;
 const result=JSON.stringify(packFrames(frames));
 assert.deepEqual(unpackFrames(JSON.parse(result)),frames);
 assert.ok(result.length<JSON.stringify(frames).length/2);
});
