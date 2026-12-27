import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dragPosition} from '../src/drag.ts';
const board={left:100,top:100,cell:45,step:50};
test('mouse drag lifts a 2x2 piece above the cursor',()=>{const p=dragPosition(147.5,191.5,2,2,false,board);assert.equal(p.index,0);assert.equal(p.left,100);assert.equal(p.top,100)});
test('touch lifts shape entirely above the finger',()=>{const p=dragPosition(147.5,275,2,2,true,board);assert.equal(p.index,0);assert.equal(p.top+95,195)});
test('right and bottom overflow never wrap into next row',()=>{assert.equal(dragPosition(497.5,147.5,2,2,false,board).index,null);assert.equal(dragPosition(147.5,523.5,2,2,false,board).index,null)});
test('release outside board cancels placement',()=>{assert.equal(dragPosition(10,10,2,2,false,board).index,null)});
test('cell snapping supports fractional responsive board size',()=>{const p=dragPosition(32.4+3*38.3+34/2,80.8+5*38.3+34/2+44,1,1,false,{left:32.4,top:80.8,cell:34,step:38.3});assert.equal(p.index,43)});

test('drag gain follows gesture origin without an initial horizontal jump',()=>{
 const origin={x:200,y:500};
 const start=dragPosition(200,500,2,2,true,board,origin);
 const moved=dragPosition(240,400,2,2,true,board,origin);
 assert.equal(start.left,152.5);assert.equal(start.top,325);
 assert.ok(Math.abs((moved.left-start.left)-60.8)<1e-9);assert.equal(moved.top-start.top,-152);
 assert.equal(moved.index,10);
 assert.deepEqual(dragPosition(240,400,2,2,true,board,origin),moved);
});

test('3x3 touch drag uses the full shape bounds and lands without wrapping',()=>{
 const p=dragPosition(172.5,325,3,3,true,board);
 assert.equal(p.left,100);assert.equal(p.top,100);assert.equal(p.index,0);
 const edge=dragPosition(422.5,575,3,3,true,board);assert.equal(edge.index,45);
 assert.equal(dragPosition(472.5,575,3,3,true,board).index,null);
});

test('pointer position scales from board coordinates independently of screen size',async()=>{
 const {boardPoint}=await import('../src/drag.ts');
 assert.deepEqual(boardPoint(297.5,297.5,2,board),{x:.5,y:.5,slot:2});
 assert.deepEqual(boardPoint(114,134,2,{left:20,top:40,cell:20,step:24}),{x:.5,y:.5,slot:2});
 assert.ok(boardPoint(100,600,0,board).y>1);
});

test('shared figure position matches the lifted, accelerated drag rather than raw pointer',async()=>{
 const {boardPoint}=await import('../src/drag.ts');
 const origin={x:200,y:500},position=dragPosition(240,400,3,3,true,board,origin);
 const transmitted=boardPoint(240,400,1,board,position),extent=board.step*7+board.cell;
 assert.equal(transmitted.x,(240-board.left)/extent);
 assert.equal(transmitted.figureX,(position.left-board.left)/extent);
 assert.equal(transmitted.figureY,(position.top-board.top)/extent);
 assert.notEqual(transmitted.figureY,transmitted.y);
 // Relative coordinates preserve alignment on a differently sized receiver board.
 const receiverExtent=188;
 assert.ok(Math.abs((transmitted.figureX*receiverExtent)/receiverExtent-(position.left-board.left)/extent)<1e-12);
});
test('remote smoothing is monotonic, frame-rate independent and handles changing targets',async()=>{
 const {smoothDragPose}=await import('../src/drag.ts');
 const from={x:0,y:1,figureX:-.2,figureY:.8},to={x:1,y:0,figureX:.7,figureY:-.1};
 assert.deepEqual(smoothDragPose(from,to,-1),from);
 let shown=from;
 for(let i=0;i<30;i++){
  const next=smoothDragPose(shown,to,16);
  for(const key of Object.keys(to))assert.ok(next[key]>=Math.min(shown[key],to[key])-1e-12&&next[key]<=Math.max(shown[key],to[key])+1e-12);
  shown=next;
 }
 assert.ok(Math.abs(shown.x-to.x)<.0001);
 const two=smoothDragPose(smoothDragPose(from,to,16),to,16),one=smoothDragPose(from,to,32);
 for(const key of Object.keys(to))assert.ok(Math.abs(two[key]-one[key])<1e-12);
 const reversed=smoothDragPose(shown,from,16);assert.ok(reversed.x<shown.x&&reversed.x>from.x);
 assert.ok(smoothDragPose(from,to,10000).x<to.x);
});

test('drag settings restore defaults, clamp unsafe values and preserve valid saved choices',async()=>{
 const {readDragSettings,DEFAULT_DRAG_SETTINGS}=await import('../src/drag.ts');
 for(const raw of [null,'broken','null','[]','42'])assert.deepEqual(readDragSettings(raw),DEFAULT_DRAG_SETTINGS);
 assert.deepEqual(readDragSettings('{"gain":999,"touchLift":-10,"mouseLift":999}'),{gain:2.5,touchLift:0,mouseLift:120});
 assert.deepEqual(readDragSettings('{"gain":"2","touchLift":null,"mouseLift":true}'),DEFAULT_DRAG_SETTINGS);
 const settings={gain:1.83,touchLift:112,mouseLift:30};assert.deepEqual(readDragSettings(JSON.stringify(settings)),settings);
 assert.deepEqual(readDragSettings('{"gain":1.837,"touchLift":111,"mouseLift":29}'),{gain:1.84,touchLift:112,mouseLift:30});
});

test('custom sensitivity and lifts affect capture and movement without changing snap geometry',()=>{
 const origin={x:200,y:500},settings={gain:2,touchLift:120,mouseLift:20};
 const start=dragPosition(200,500,2,2,true,board,origin,settings);
 const moved=dragPosition(240,400,2,2,true,board,origin,settings);
 assert.equal(start.left,152.5);assert.equal(start.top,285);
 assert.equal(moved.left-start.left,80);assert.equal(moved.top-start.top,-200);
 assert.equal(moved.index,3);
 const mouse=dragPosition(200,500,2,2,false,board,origin,settings);assert.equal(mouse.top,432.5);
 const zero=dragPosition(200,500,2,2,true,board,origin,{gain:.75,touchLift:0,mouseLift:0});assert.equal(zero.top+95,500);
 assert.deepEqual(dragPosition(240,400,2,2,true,board,origin,settings),moved);
});

test('snap tolerates overshoot, respects occupied cells and stabilizes the preview',async()=>{
 const {snapTarget}=await import('../src/drag.ts');
 const square=(x,y)=>x<=6&&y<=6;
 assert.equal(snapTarget(6.78,6,null,square),54);
 assert.equal(snapTarget(-.72,0,null,square),0);
 assert.equal(snapTarget(7,6,54,square),null);
 assert.equal(snapTarget(3.2,2,null,x=>x===4),20);
 assert.equal(snapTarget(3,2,null,x=>x===4),null);
 assert.equal(snapTarget(3.55,2,19,square),19);
 assert.equal(snapTarget(3.65,2,19,square),20);
});
