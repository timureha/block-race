const ORIGINAL_SHAPES = [[[0,0]],[[0,0],[1,0]],[[0,0],[1,0],[2,0]],[[0,0],[0,1],[0,2]],[[0,0],[1,0],[0,1],[1,1]],[[0,0],[0,1],[0,2],[1,2]],[[0,0],[1,0],[2,0],[1,1]],[[0,0],[1,0],[2,0],[3,0]],[[1,0],[2,0],[0,1],[1,1]],[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]]];

// Keep the original IDs stable for rooms whose sequences are already stored.
function shapeKey(shape:number[][]){return shape.map(([x,y])=>y*8+x).sort((a,b)=>a-b).join(',');}
function rotateShape(shape:number[][]){
 const rotated=shape.map(([x,y])=>[-y,x]);
 const minX=Math.min(...rotated.map(p=>p[0])),minY=Math.min(...rotated.map(p=>p[1]));
 return rotated.map(([x,y])=>[x-minX,y-minY]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);
}
function buildShapes(){
 const shapes=ORIGINAL_SHAPES.map(s=>s.map(p=>p.slice())),seen=new Set(shapes.map(shapeKey));
 const additions=[
  // Solid 3x3 square, small corner, mirrored L and mirrored zigzag.
  [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]],
  [[0,0],[0,1],[1,1]],
  [[1,0],[1,1],[1,2],[0,2]],
  [[0,0],[1,0],[1,1],[2,1]],
  // Wide five-cell corner and cross.
  [[0,0],[0,1],[0,2],[1,2],[2,2]],
  [[1,0],[0,1],[1,1],[2,1],[1,2]],
 ];
 for(const source of [...ORIGINAL_SHAPES,...additions]){
  let shape=source;
  for(let turn=0;turn<4;turn++){
   const key=shapeKey(shape);if(!seen.has(key)){seen.add(key);shapes.push(shape.map(p=>p.slice()));}
   shape=rotateShape(shape);
  }
 }
 return shapes;
}
export const SHAPES=buildShapes();
export type Game = { revived?:boolean; goldClaim?:number; review?:import("./review.ts").Review; frozen?:number; board:number[]; pieces:(number|null)[]; score:number; turn:number; over:boolean; adaptive?:boolean; streak?:number; protection?:number; protectedMove?:boolean };
export type TrainingMode='endless'|'score'|'time';
export const CLEAR_BONUS=50,ALL_CLEAR_BONUS=500;
export function soloFinished(game:Game,mode:TrainingMode,target:number,timeExpired=false){return game.over||(mode==='time'?timeExpired:mode==='score'&&game.score>=target);}
export function deal(seed:number, turn:number) { return [0,1,2].map(i=>{let x=(seed+turn*997+i*7919)|0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)%SHAPES.length;}); }
export function randomSeed(){return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];}
export function fresh(seed:number,adaptive=false,sequence?:number[][]):Game {return {board:Array(64).fill(0),pieces:sequence?.[0]?.slice()??(adaptive?assistedDeal(Array(64).fill(0),seed,0).pieces:deal(seed,0)),score:0,turn:0,over:false,adaptive,streak:0,protection:0};}
export function fits(board:number[], shape:number, x:number,y:number) {return SHAPES[shape].every(([dx,dy])=>x+dx>=0&&x+dx<8&&y+dy>=0&&y+dy<8&&!board[(y+dy)*8+x+dx]);}
export function resolvePlacement(game:Game,seed:number,slot:number,x:number,y:number,sequence?:number[][],previewOnly=false,gold:ReturnType<typeof import("./gold.ts").goldAt>=null) {
 const shape=game.pieces[slot]; if(game.over||shape==null||!fits(game.board,shape,x,y))throw Error('Фигура не помещается');
 const board=[...game.board];SHAPES[shape].forEach(([dx,dy])=>board[(y+dy)*8+x+dx]=shape%5+1);
 const rows=[],cols=[];for(let n=0;n<8;n++){if(board.slice(n*8,n*8+8).every(Boolean))rows.push(n);if(Array.from({length:8},(_,r)=>board[r*8+n]).every(Boolean))cols.push(n);}
 const beforeClear=[...board],cleared:number[]=[];
 const placed=SHAPES[shape].map(([dx,dy])=>(y+dy)*8+x+dx);
 for(let i=0;i<64;i++)if(rows.includes(Math.floor(i/8))||cols.includes(i%8)){cleared.push(i);board[i]=0;}
 let pieces=[...game.pieces];pieces[slot]=null;let turn=game.turn;if(!previewOnly&&pieces.every(p=>p===null)){++turn;pieces=sequence?.[turn]?.slice()??(game.adaptive?assistedDeal(board,seed,turn).pieces:deal(seed,turn));}
 const over=!pieces.some(p=>p!==null&&board.some((_,i)=>fits(board,p,i%8,Math.floor(i/8))));
 const allClear=cleared.length>0&&board.every(cell=>cell===0);
 const clearBonus=cleared.length?CLEAR_BONUS:0,allClearBonus=allClear?ALL_CLEAR_BONUS:0;
 const lines=rows.length+cols.length;
 const reserve=game.protection??0;
 // The last shield still covers this placement, even when the new balance is zero.
 const protectedMove=lines===0&&reserve>0;
 const protection=reserve+Math.max(0,lines-1)-Number(protectedMove);
 const streak=lines?(game.streak??0)+1:protectedMove?(game.streak??0):0;
 const streakBonus=lines?Math.min(100,(streak-1)*10):0;
 const collected=gold&&cleared.includes(gold.cell)?gold:null;
 const bonus=(collected?200:0)+(rows.length+cols.length)*100+(rows.length+cols.length>1?50*(rows.length+cols.length):0)+clearBonus+allClearBonus+streakBonus;
 const frozen=game.frozen??0;
 const gained=SHAPES[shape].length+(frozen?Math.floor(bonus/2):bonus);
 return {prior:previewOnly?undefined:[...game.pieces.map(n=>n??-1),slot,game.streak??0,game.protection??0,game.turn,game.frozen??0],goldCell:gold?.cell,goldBonus:collected?(frozen?100:200):0,game:{...game,...(collected?{goldClaim:collected.wave}:{}),...(frozen?{frozen:frozen-1}:{}),board,pieces,turn,over,score:game.score+gained,streak,protection,protectedMove},beforeClear,cleared,rows,cols,placed,gained,allClear,clearBonus:frozen?clearBonus/2:clearBonus,allClearBonus:frozen?allClearBonus/2:allClearBonus,streakBonus:frozen?streakBonus/2:streakBonus};
}
export function freezeRival(game:Game,placement:Placement){
 const lines=placement.rows.length+placement.cols.length;
 if(!lines||game.over)return game;
 return {...game,frozen:Math.min(5,(game.frozen??0)+2+lines)};
}
export type Placement = ReturnType<typeof resolvePlacement>;
export function move(game:Game,seed:number,slot:number,x:number,y:number,sequence?:number[][]):Game {return resolvePlacement(game,seed,slot,x,y,sequence).game;}

// Seeded randomness makes the same generation reproducible on client and server.
function random(seed:number,turn:number){let state=(seed^Math.imul(turn+1,0x9e3779b9))>>>0;return ()=>{state=(state+0x6d2b79f5)|0;let n=Math.imul(state^(state>>>15),1|state);n^=n+Math.imul(n^(n>>>7),61|n);return ((n^(n>>>14))>>>0)/4294967296;};}
function simulate(board:number[],shape:number,x:number,y:number){
 const next=board.slice(),rows=Array(8).fill(0),cols=Array(8).fill(0);
 for(const [dx,dy] of SHAPES[shape])next[(y+dy)*8+x+dx]=1;
 for(let i=0;i<64;i++)if(next[i]){rows[i>>3]++;cols[i&7]++;}
 const lines=rows.filter(n=>n===8).length+cols.filter(n=>n===8).length;
 for(let i=0;i<64;i++)if(rows[i>>3]===8||cols[i&7]===8)next[i]=0;
 rows.fill(0);cols.fill(0);let holes=0,occupied=0;
 for(let i=0;i<64;i++){if(next[i]){rows[i>>3]++;cols[i&7]++;occupied++;}else{
  const x=i&7,y=i>>3;
  if((x===0||next[i-1])&&(x===7||next[i+1])&&(y===0||next[i-8])&&(y===7||next[i+8]))holes++;
 }}
 const potential=rows.concat(cols).reduce((sum,n)=>sum+n*n+(n===7?12:0),0);
 return {board:next,lines,potential,holes,occupied};
}
export type DealStep={shape:number;x:number;y:number};
// A witness proves that all three pieces can be placed, including intervening clears.
export function verifyDeal(board:number[],pieces:number[],path:DealStep[]){
 if(pieces.length!==3||path.length!==3)return false;
 let next=board.slice();
 for(let slot=0;slot<3;slot++){const p=path[slot];if(p.shape!==pieces[slot]||!SHAPES[p.shape]||!fits(next,p.shape,p.x,p.y))return false;next=simulate(next,p.shape,p.x,p.y).board;}
 return true;
}
// Construct a complete route rather than accepting three individually fitting pieces.
export function assistedDeal(board:number[],seed:number,turn:number){
 const rng=random(seed,turn),pieces:number[]=[],path:DealStep[]=[];let virtual=board.slice();
 for(let slot=0;slot<3;slot++){
  const candidates:{shape:number;x:number;y:number;board:number[];lines:number;value:number}[]=[];
  for(let shape=0;shape<SHAPES.length;shape++){
   let best:typeof candidates[number]|undefined;
   for(let i=0;i<64;i++){const x=i&7,y=i>>3;if(!fits(virtual,shape,x,y))continue;
    const result=simulate(virtual,shape,x,y);
    // Prefer multi-line clears, near-complete lines and fewer isolated holes.
    const value=result.lines*1000+result.potential-result.holes*60-result.occupied+rng()*24;
    if(!best||value>best.value)best={shape,x,y,board:result.board,lines:result.lines,value};
   }if(best)candidates.push(best);
  }
  if(!candidates.length)break;
  const clears=candidates.filter(c=>c.lines>0),crowded=virtual.filter(Boolean).length>=40;
  const pool=clears.length&&(crowded||rng()<.92)?clears:candidates;
  const weights=pool.map(c=>(pieces.includes(c.shape)?.35:1)*(c.shape===0?.45:1)*(1+Math.max(0,c.lines-1)));
  let pick=rng()*weights.reduce((a,b)=>a+b,0),chosen=pool[pool.length-1];
  for(let i=0;i<pool.length;i++){pick-=weights[i];if(pick<0){chosen=pool[i];break;}}
  pieces.push(chosen.shape);path.push({shape:chosen.shape,x:chosen.x,y:chosen.y});virtual=chosen.board;
 }
 if(verifyDeal(board,pieces,path))return {pieces,board:virtual,path};
 // Safe fallback for any non-full board; a final gap clears its row/column.
 const safe:number[]=[],route:DealStep[]=[];let next=board.slice();
 for(let slot=0;slot<3;slot++){const i=next.findIndex(cell=>!cell);if(i<0)break;const p={shape:0,x:i&7,y:i>>3};safe.push(0);route.push(p);next=simulate(next,0,p.x,p.y).board;}
 if(verifyDeal(board,safe,route))return {pieces:safe,board:next,path:route};
 return {pieces:[],board:board.slice(),path:[]};
}
export function buildSequence(seed:number,target:number){
 // After P placed cells, at most 64 remain; a cleared line removes at most 8.
 // Thus score >= P + 100*(P-64)/8 = 13.5*P-800. Each tray places >=3 cells.
 const count=Math.ceil((target+800)/40.5)+1,sequence:number[][]=[];let board=Array(64).fill(0);
 for(let turn=0;turn<count;turn++){const next=assistedDeal(board,seed,turn);sequence.push(next.pieces);board=next.board;}
 return sequence;
}
