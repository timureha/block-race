import {immediate} from './coach.ts';
import {position} from './position.ts';
import {resolvePlacement} from './game.ts';
import type {Review} from './review.ts';
type Frame=Review['frames'][number];

export function analyzeReplay(review:Review){
 const alternatives=review.frames.map(opportunity);
 const peak=review.frames.reduce((best,f,i)=>f.gain>review.frames[best].gain?i:best,0);
 return {alternatives,peak};
}

function opportunity(frame:Frame){
 const start=position(frame);
 if(!start?.known||frame.gold!=null)return moreLines(frame);
 const {game}=start;
 const move=immediate(game);
 if(!move)return null;
 const {x,y,slot}=move;
 const p=resolvePlacement(game,0,slot,x,y,undefined,true);
 const delta=p.gained-frame.gain;
 if(delta<10)return null;
 return {board:p.beforeClear.join(''),rows:p.rows,cols:p.cols,placed:p.placed,slot,delta};
}

// Compare only the recorded piece, without rotation or knowledge of future draws.
function moreLines(frame:Frame){
 const {placed,board,gold}=frame;
 if(!placed.length||board.length!==64)return null;
 const base=board.split('');
 const left=Math.min(...placed.map(i=>i%8)),top=Math.min(...placed.map(i=>i>>3));
 const offsets=placed.map(i=>[i%8-left,(i>>3)-top]);
 const width=Math.max(...offsets.map(p=>p[0]))+1,height=Math.max(...offsets.map(p=>p[1]))+1;
 for(const i of placed)base[i]='0';
 let best:{slot?:number;delta?:number;board:string;placed:number[];rows:number[];cols:number[]}|null=null;
 let max=frame.rows.length+frame.cols.length;
 for(let y=0;y<=8-height;y++)for(let x=0;x<=8-width;x++){
  const cells=offsets.map(([dx,dy])=>(y+dy)*8+x+dx);
  if(cells.some(i=>base[i]!=='0'))continue;
  const next=base.slice();
  cells.forEach((i,k)=>next[i]=board[placed[k]]);
  const rows:number[]=[],cols:number[]=[];
  for(let n=0;n<8;n++){
   if(!next.slice(n*8,n*8+8).includes('0'))rows.push(n);
   if(next.every((v,i)=>i%8!==n||v!=='0'))cols.push(n);
  }
  const lines=rows.length+cols.length;
  if(lines<=max)continue;
  if(frame.goldBonus&&gold!=null&&!rows.includes(gold>>3)&&!cols.includes(gold%8))continue;
  best={board:next.join(''),placed:cells,rows,cols};max=lines;
 }
 return best;
}
