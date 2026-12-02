import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dragPosition} from '../src/drag.ts';
const board={left:100,top:100,cell:45,step:50};
test('mouse drag anchors a 2x2 piece at its center',()=>{const p=dragPosition(147.5,147.5,2,2,false,board);assert.equal(p.index,0);assert.equal(p.left,100);assert.equal(p.top,100)});
test('touch lifts shape entirely above the finger',()=>{const p=dragPosition(147.5,223,2,2,true,board);assert.equal(p.index,0);assert.equal(p.top+95,195)});
test('right and bottom overflow never wrap into next row',()=>{assert.equal(dragPosition(497.5,147.5,2,2,false,board).index,null);assert.equal(dragPosition(147.5,497.5,2,2,false,board).index,null)});
test('release outside board cancels placement',()=>{assert.equal(dragPosition(10,10,2,2,false,board).index,null)});
test('cell snapping supports fractional responsive board size',()=>{const p=dragPosition(32.4+3*38.3+34/2,80.8+5*38.3+34/2,1,1,false,{left:32.4,top:80.8,cell:34,step:38.3});assert.equal(p.index,43)});
