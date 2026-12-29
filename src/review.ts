import type {Placement} from './game.ts';

import {validPath} from './trace.ts';
export type Frame={prior?:number[];at?:number;path?:string;
 board:string;placed:number[];rows:number[];cols:number[];
 score:number;gain:number;gold?:number;goldBonus?:number;actor?:string;actorKey?:string;
};
export type Review={moves:number;lines:number;bestStreak:number;bestGain:number;frames:Frame[]};

// Record committed placements only, never previews or the bot's search tree.
export function recorded(p:Placement,actor?:string,path?:string,at=Date.now(),actorKey?:string):Placement["game"]{
 const {game,rows,cols,placed,gained}=p;
 const prev=game.review;
 const frame:Frame={at,prior:p.prior,...(validPath(path)?{path}:{}),board:p.beforeClear.join(''),placed,rows,cols,score:game.score,gain:gained,...(p.goldCell===undefined?{}:{gold:p.goldCell,goldBonus:p.goldBonus}),...(actor?{actor}:{}),...(actorKey?{actorKey}:{})};
 return {...game,review:{
  moves:(prev?.moves??0)+1,
  lines:(prev?.lines??0)+rows.length+cols.length,
  bestStreak:Math.max(prev?.bestStreak??0,game.streak??0),
  bestGain:Math.max(prev?.bestGain??0,gained),
  frames:[...(prev?.frames??[]),frame]
 }};
}

export function frameBoard(frame:Frame,cleared:boolean){
 return Array.from(frame.board,(cell,i)=>cleared&&(frame.rows.includes(i>>3)||frame.cols.includes(i%8))?0:Number(cell));
}
