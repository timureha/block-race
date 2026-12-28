import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,move,deal,fits,soloFinished} from '../src/game.ts';

test('endless training continues past score goals and stops only when no moves remain',()=>{
 for(const target of [1000,3000,5000,10000]){
  let game={...fresh(42,true),score:target-1,pieces:[0,0,0]};
  game=move(game,42,0,0,0);
  assert.equal(game.score,target);
  assert.equal(soloFinished(game,'endless',target,true),false);
  assert.equal(soloFinished(game,'score',target),true);
  assert.equal(soloFinished(game,'time',target,false),false);
  assert.equal(soloFinished(game,'time',target,true),true);
  game=move(game,42,1,1,0);
  assert.equal(game.score,target+1);
  assert.equal(soloFinished(game,'endless',target),false);
 }
 const game=fresh(42,true);game.board=Array.from({length:64},(_,i)=>(i+Math.floor(i/8))%2);game.pieces=[0,4,4];
 const blocked=move(game,42,0,0,0);
 assert.equal(blocked.over,true);assert.equal(soloFinished(blocked,'endless',1000),true);
 assert.equal(soloFinished(fresh(43,true),'endless',1000),false);
});
test('same seed produces same pieces',()=>assert.deepEqual(deal(193,5),deal(193,5)));

test('successive clearing moves grow the streak, survive a new tray and reset on a non-clear',async()=>{
 const {resolvePlacement}=await import('../src/game.ts');
 let game=fresh(42,true);game.pieces=[0,0,0];game.board[63]=1;
 for(let row=0;row<3;row++)for(let x=0;x<7;x++)game.board[row*8+x]=1;
 for(let slot=0;slot<3;slot++){
  const before=structuredClone(game),preview=resolvePlacement(game,42,slot,7,slot,undefined,true),result=resolvePlacement(game,42,slot,7,slot);
  assert.deepEqual(game,before);assert.equal(result.game.streak,slot+1);assert.equal(result.streakBonus,slot*10);assert.equal(result.gained,151+slot*10);assert.equal(preview.gained,result.gained);game=result.game;
 }
 assert.equal(game.turn,1);assert.equal(game.streak,3);
 game={...game,pieces:[0,0,0]};const quiet=resolvePlacement(game,42,0,4,4);
 assert.equal(quiet.game.streak,0);assert.equal(quiet.streakBonus,0);
 assert.equal(fresh(43).streak,0);
});

test('multiple lines count as one streak move and the bonus caps at 100',async()=>{
 const {resolvePlacement}=await import('../src/game.ts');
 const game=fresh(42);game.pieces=[0,0,0];game.streak=15;
 for(let i=1;i<8;i++){game.board[i]=1;game.board[i*8]=1}
 const result=resolvePlacement(game,42,0,0,0);
 assert.equal(result.rows.length+result.cols.length,2);assert.equal(result.game.streak,16);assert.equal(result.streakBonus,100);assert.equal(result.gained,951);
 const legacy={...game};delete legacy.streak;assert.equal(resolvePlacement(legacy,42,0,0,0).game.streak,1);
 assert.throws(()=>resolvePlacement(game,42,0,1,0));assert.equal(game.streak,15);
});

test('each shape awards exactly one point per occupied cell without a line clear',async()=>{
 const {SHAPES,resolvePlacement}=await import('../src/game.ts');
 for(let shape=0;shape<SHAPES.length;shape++){
  const game={...fresh(42),score:200,pieces:[shape,0,0]};
  const result=resolvePlacement(game,42,0,2,2);
  assert.equal(result.gained,SHAPES[shape].length);
  assert.equal(result.game.score,200+SHAPES[shape].length);
  assert.equal(result.cleared.length,0);
 }
});
test('row and column clear together with bonus',()=>{const g=fresh(42);g.pieces=[0,0,0];for(let i=0;i<8;i++){g.board[i]=1;g.board[i*8]=1}g.board[0]=0;const next=move(g,42,0,0,0);assert.equal(next.score,851);assert.ok(next.board.every(v=>v===0));});
test('reject overlap and out-of-bounds without mutation',()=>{const g=fresh(1);g.pieces=[4,0,0];g.board[0]=1;assert.throws(()=>move(g,1,0,0,0));assert.equal(fits(g.board,4,7,7),false);assert.equal(g.score,0)});
test('deal only after all three slots are used',()=>{let g=fresh(42);g.pieces=[0,0,0];g=move(g,42,0,0,0);assert.equal(g.turn,0);g=move(g,42,1,1,0);g=move(g,42,2,2,0);assert.equal(g.turn,1);assert.deepEqual(g.pieces,deal(42,1));});
test('detect no remaining legal moves',()=>{const g=fresh(42);g.board=Array.from({length:64},(_,i)=>(i+Math.floor(i/8))%2);g.pieces=[0,4,4];const n=move(g,42,0,0,0);assert.equal(n.over,true)});

test('animation keeps uncleared tiles and emits unique row/column cells',async()=>{const {resolvePlacement}=await import('../src/game.ts');const g=fresh(42);g.pieces=[0,0,0];for(let i=0;i<8;i++){g.board[i]=1;g.board[i*8]=1}g.board[0]=0;const r=resolvePlacement(g,42,0,0,0);assert.deepEqual(r.rows,[0]);assert.deepEqual(r.cols,[0]);assert.equal(r.cleared.length,15);assert.equal(new Set(r.cleared).size,15);assert.equal(r.beforeClear[0],1);assert.equal(r.game.board[0],0);assert.equal(r.gained,851);assert.equal(g.board[0],0)});

test('new random seeds vary opening trays',async()=>{const {randomSeed}=await import('../src/game.ts');const seeds=Array.from({length:32},randomSeed);assert.equal(new Set(seeds).size,32);assert.ok(new Set(seeds.map(s=>JSON.stringify(fresh(s,true).pieces))).size>20)});
test('assistance offers clears and has a legal three-piece route',async()=>{const {assistedDeal,resolvePlacement}=await import('../src/game.ts');const board=Array(64).fill(0);for(let i=0;i<6;i++)board[i]=1;let immediate=0;
 for(let seed=0;seed<40;seed++){const pack=assistedDeal(board,seed,3);assert.equal(pack.path.length,3);let g={...fresh(seed),board:board.slice(),pieces:pack.pieces.slice()};for(let slot=0;slot<3;slot++){const p=pack.path[slot];assert.ok(fits(g.board,p.shape,p.x,p.y));const result=resolvePlacement(g,seed,slot,p.x,p.y);if(slot===0&&result.cleared.length)immediate++;g=result.game;}assert.deepEqual(g.board.map(Boolean),pack.board.map(Boolean));assert.deepEqual(pack,assistedDeal(board,seed,3));}
 assert.ok(immediate>=28,`only ${immediate} immediate clear opportunities`);
});
test('duel sequence is precomputed, independent of both boards and covers the goal',async()=>{const {buildSequence}=await import('../src/game.ts');const sequence=buildSequence(876,5000),snapshot=JSON.stringify(sequence);assert.ok(sequence.length*40.5-800>5000);assert.deepEqual(sequence,buildSequence(876,5000));assert.notDeepEqual(sequence,buildSequence(877,5000));let a=fresh(876,false,sequence),b=fresh(876,false,sequence);
 for(let slot=0;slot<3;slot++){const ia=a.board.findIndex((_,i)=>fits(a.board,a.pieces[slot],i%8,Math.floor(i/8)));const ib=Array.from({length:64},(_,i)=>63-i).find(i=>fits(b.board,b.pieces[slot],i%8,Math.floor(i/8)));assert.ok(ia>=0&&ib!==undefined);a=move(a,876,slot,ia%8,Math.floor(ia/8),sequence);b=move(b,876,slot,ib%8,Math.floor(ib/8),sequence);}
 assert.notDeepEqual(a.board,b.board);assert.deepEqual(a.pieces,b.pieces);assert.deepEqual(a.pieces,sequence[1]);assert.equal(JSON.stringify(sequence),snapshot);
});
test('adaptive flag survives moves and next tray uses the resulting board',async()=>{const {assistedDeal}=await import('../src/game.ts');let g=fresh(251,true);g.pieces=[0,0,0];for(let i=0;i<3;i++)g=move(g,251,i,i,0);assert.equal(g.adaptive,true);assert.deepEqual(g.pieces,assistedDeal(g.board,251,1).pieces)});

test('clear bonuses apply once per move; full board bonus requires an actual empty board',async()=>{
 const {resolvePlacement}=await import('../src/game.ts');
 const base=fresh(42);base.pieces=[0,0,0];for(let i=0;i<7;i++)base.board[i]=1;
 const partial=structuredClone(base);partial.board[63]=2;
 const line=resolvePlacement(partial,42,0,7,0);
 assert.equal(line.gained,151);assert.equal(line.clearBonus,50);assert.equal(line.allClearBonus,0);assert.equal(line.allClear,false);
 const empty=resolvePlacement(base,42,0,7,0);
 assert.equal(empty.gained,651);assert.equal(empty.clearBonus,50);assert.equal(empty.allClearBonus,500);assert.equal(empty.allClear,true);
 assert.equal(resolvePlacement(base,42,0,7,0,undefined,true).gained,empty.gained);
 assert.deepEqual(move(base,42,0,7,0),empty.game);
 const next=resolvePlacement(empty.game,42,1,1,1);
 assert.equal(next.gained,1);assert.equal(next.clearBonus,0);assert.equal(next.allClearBonus,0);assert.equal(next.allClear,false);
 assert.equal(base.score,0);assert.equal(base.board[7],0);
});

test('expanded catalog preserves original IDs and contains every distinct quarter-turn without duplicates',async()=>{
 const {SHAPES}=await import('../src/game.ts');
 const originals=[[[0,0]],[[0,0],[1,0]],[[0,0],[1,0],[2,0]],[[0,0],[0,1],[0,2]],[[0,0],[1,0],[0,1],[1,1]],[[0,0],[0,1],[0,2],[1,2]],[[0,0],[1,0],[2,0],[1,1]],[[0,0],[1,0],[2,0],[3,0]],[[1,0],[2,0],[0,1],[1,1]],[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]]];
 assert.deepEqual(SHAPES.slice(0,10),originals);
 const key=shape=>shape.map(([x,y])=>y*8+x).sort((a,b)=>a-b).join(',');
 const keys=new Set(SHAPES.map(key));assert.equal(keys.size,SHAPES.length);assert.equal(SHAPES.length,36);
 for(const shape of SHAPES){
  assert.equal(Math.min(...shape.map(p=>p[0])),0);assert.equal(Math.min(...shape.map(p=>p[1])),0);
  assert.equal(new Set(shape.map(String)).size,shape.length);
  const rotated=shape.map(([x,y])=>[-y,x]),minX=Math.min(...rotated.map(p=>p[0]));
  assert.ok(keys.has(key(rotated.map(([x,y])=>[x-minX,y]))));
  assert.ok(shape.every(([x,y])=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<4&&y<4));
 }
 const drawn=new Set(Array.from({length:500},(_,seed)=>deal(seed,0)).flat());
 assert.equal(drawn.size,SHAPES.length);
});
test('3x3 square respects all edges and clears intersecting lines with the correct score',async()=>{
 const {SHAPES,resolvePlacement}=await import('../src/game.ts'),square=SHAPES.findIndex(s=>s.length===9);
 assert.ok(square>=10);const game=fresh(11);game.pieces=[square,0,0];
 assert.ok(fits(game.board,square,5,5));assert.equal(fits(game.board,square,6,5),false);assert.equal(fits(game.board,square,5,6),false);
 assert.equal(fits(game.board,square,-1,0),false);
 game.board[9]=1;assert.equal(fits(game.board,square,0,0),false);game.board.fill(0);
 for(let y=0;y<8;y++)for(let x=0;x<8;x++)if((y<3&&x>=3)||(x<3&&y>=3))game.board[y*8+x]=1;
 const result=resolvePlacement(game,11,0,0,0);
 assert.deepEqual(result.rows,[0,1,2]);assert.deepEqual(result.cols,[0,1,2]);assert.equal(result.cleared.length,39);assert.equal(result.placed.length,9);
 assert.equal(result.gained,1459);assert.ok(result.allClear);assert.ok(result.game.board.every(cell=>cell===0));
});

test('adaptive trays have a verified full route on crowded and irregular boards',async()=>{
 const {assistedDeal,verifyDeal}=await import('../src/game.ts');
 const boards=[Array(64).fill(0),Array.from({length:64},(_,i)=>(i+(i>>3))%2),Array.from({length:64},(_,i)=>Number(i%9!==0)),Array.from({length:64},(_,i)=>Number((i%8)<6)),Array.from({length:64},(_,i)=>Number(i!==27))];
 for(const board of boards)for(let seed=0;seed<12;seed++){
  const before=board.slice(),pack=assistedDeal(board,seed,5);
  assert.ok(verifyDeal(board,pack.pieces,pack.path));assert.deepEqual(board,before);
  let game={...fresh(seed),board:board.slice(),pieces:pack.pieces.slice()};
  for(let slot=0;slot<3;slot++){const p=pack.path[slot];game=move(game,seed,slot,p.x,p.y);}
  assert.deepEqual(game.board.map(Boolean),pack.board.map(Boolean));
 }
 // One 3x3 pocket and narrow empty borders: squares fit individually but not as a trio.
 const pocket=Array.from({length:64},(_,i)=>Number(!((i%8<3&&(i>>3)<3)||i%8===7||(i>>3)===7)));
 const square=(await import('../src/game.ts')).SHAPES.findIndex(s=>s.length===9);
 assert.ok(fits(pocket,square,0,0));
 const after=move({...fresh(1),board:pocket,pieces:[square,square,square]},1,0,0,0);
 assert.equal(after.over,true);
 const pack=assistedDeal(pocket,1,1);assert.ok(verifyDeal(pocket,pack.pieces,pack.path));
 const full=assistedDeal(Array(64).fill(1),5,0);assert.deepEqual(full.pieces,[]);assert.deepEqual(full.path,[]);
});
test('route validation rejects overlapping placements despite individual fit',async()=>{
 const {verifyDeal}=await import('../src/game.ts'),board=Array(64).fill(1);board[0]=0;board[63]=0;
 assert.equal(verifyDeal(Array(64).fill(0),[4,4,4],[{shape:4,x:0,y:0},{shape:4,x:0,y:0},{shape:4,x:3,y:3}]),false);
 assert.equal(verifyDeal(board,[4,4,4],[{shape:4,x:0,y:0},{shape:4,x:2,y:2},{shape:4,x:4,y:4}]),false);
});

test('multi-line shields stack, preserve the next bonus and never pay on quiet moves',async()=>{
 const {resolvePlacement}=await import('../src/game.ts');
 let game=fresh(11);
 const clear=n=>{
  game.board=Array(64).fill(0);
  for(let i=0;i<n;i++)game.board.fill(1,i*8+1,i*8+8);
  game.pieces=[n===3?3:n===2?3:0,0,0];
  return resolvePlacement(game,11,0,0,0);
 };
 const quiet=()=>{
  game.pieces=[0,0,0];
  const p=resolvePlacement(game,11,0,game.board.indexOf(0)%8,Math.floor(game.board.indexOf(0)/8));
  assert.equal(p.gained,1);assert.equal(p.streakBonus,0);
  return p.game;
 };
 game=clear(2).game;
 assert.equal(game.protection,1);
 game=quiet();assert.equal(game.streak,1);assert.equal(game.protection,0);
 const next=clear(1);assert.equal(next.streakBonus,10);game=next.game;
 game=quiet();assert.equal(game.streak,0);
 game=clear(3).game;assert.equal(game.protection,2);
 game=clear(2).game;assert.equal(game.protection,3);
 game=clear(1).game;assert.equal(game.protection,3);
 for(let i=2;i>=0;i--){game=quiet();assert.equal(game.streak,3);assert.equal(game.protection,i)}
 const protectedGame=structuredClone(game);
 assert.equal(clear(1).streakBonus,30);
 game=protectedGame;game=quiet();assert.equal(game.streak,0);
});
