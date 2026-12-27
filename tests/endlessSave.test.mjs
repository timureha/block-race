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
