import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,move,deal,fits} from '../src/game.ts';
test('same seed produces same pieces',()=>assert.deepEqual(deal(193,5),deal(193,5)));
test('row and column clear together with bonus',()=>{const g=fresh(42);g.pieces=[0,0,0];for(let i=0;i<8;i++){g.board[i]=1;g.board[i*8]=1}g.board[0]=0;const next=move(g,42,0,0,0);assert.equal(next.score,310);assert.ok(next.board.every(v=>v===0));});
test('reject overlap and out-of-bounds without mutation',()=>{const g=fresh(1);g.pieces=[4,0,0];g.board[0]=1;assert.throws(()=>move(g,1,0,0,0));assert.equal(fits(g.board,4,7,7),false);assert.equal(g.score,0)});
test('deal only after all three slots are used',()=>{let g=fresh(42);g.pieces=[0,0,0];g=move(g,42,0,0,0);assert.equal(g.turn,0);g=move(g,42,1,1,0);g=move(g,42,2,2,0);assert.equal(g.turn,1);assert.deepEqual(g.pieces,deal(42,1));});
test('detect no remaining legal moves',()=>{const g=fresh(42);g.board=Array.from({length:64},(_,i)=>(i+Math.floor(i/8))%2);g.pieces=[0,4,4];const n=move(g,42,0,0,0);assert.equal(n.over,true)});

test('animation keeps uncleared tiles and emits unique row/column cells',async()=>{const {resolvePlacement}=await import('../src/game.ts');const g=fresh(42);g.pieces=[0,0,0];for(let i=0;i<8;i++){g.board[i]=1;g.board[i*8]=1}g.board[0]=0;const r=resolvePlacement(g,42,0,0,0);assert.deepEqual(r.rows,[0]);assert.deepEqual(r.cols,[0]);assert.equal(r.cleared.length,15);assert.equal(new Set(r.cleared).size,15);assert.equal(r.beforeClear[0],1);assert.equal(r.game.board[0],0);assert.equal(r.gained,310);assert.equal(g.board[0],0)});
