import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,resolvePlacement,fits,SHAPES} from '../src/game.ts';
import {recorded} from '../src/review.ts';
import {packFrames,unpackFrames} from '../src/packedReview.ts';
import {position,inspect} from '../src/position.ts';
import {analyzeReplay} from '../src/replayAnalysis.ts';
import {recommend} from '../src/coach.ts';

test('packed replay starts before placement and keeps tray, shields and streak',()=>{
 const game={...fresh(8),pieces:[null,0,1],score:32,turn:5,streak:3,protection:1};
 game.board.fill(2,0,6);
 const saved=structuredClone(game);
 const review=recorded(resolvePlacement(game,8,1,1,4)).review;
 const [frame]=unpackFrames(packFrames(review.frames));
 const fork=position(frame);
 assert.deepEqual(fork.action,{slot:1,x:1,y:4});
 assert.deepEqual(fork.game,{...saved,adaptive:true,frozen:0});
 const [better]=analyzeReplay(review).alternatives;
 assert.equal(better.slot,2);
 assert.equal(better.delta,681);
 assert.deepEqual(better.placed,[6,7]);
 assert.deepEqual(recommend(game).cells,[6,7]);
 assert.equal(inspect(frame).delta,681);
 assert.deepEqual(game,saved);
});

test('legacy replay recognises every recorded orientation without inventing a tray',()=>{
 for(let i=0;i<SHAPES.length;i++){
  const game={...fresh(1),pieces:[i,0,0]};
  const f=recorded(resolvePlacement(game,1,0,1,1)).review.frames[0];
  delete f.prior;
  const fork=position(f);
  assert.deepEqual(fork.game.pieces,[i,null,null]);
  assert.ok(fits(fork.game.board,i,1,1));
 }
});
test('coach never offers an occupied square or a missing piece',()=>{
 const g=fresh(11);
 g.board.fill(3);g.pieces=[0,null,null];
 assert.equal(recommend(g),null);
 g.board[54]=0;
 assert.deepEqual(recommend(g).cells,[54]);
 g.over=true;
 assert.equal(recommend(g),null);
});
