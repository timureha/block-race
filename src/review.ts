import type {Placement} from './game.ts';

type Frame={
 board:string;placed:number[];rows:number[];cols:number[];
 score:number;gain:number;gold?:number;goldBonus?:number;actor?:string;
};
export type Review={moves:number;lines:number;bestStreak:number;bestGain:number;frames:Frame[]};

// Record committed placements only, never previews or the bot's search tree.
export function recorded(p:Placement,actor?:string):Placement["game"]{
 const {game,rows,cols,placed,gained}=p;
 const prev=game.review;
 const frame:Frame={board:p.beforeClear.join(''),placed,rows,cols,score:game.score,gain:gained,...(p.goldCell===undefined?{}:{gold:p.goldCell,goldBonus:p.goldBonus}),...(actor?{actor}:{})};
 return {...game,review:{
  moves:(prev?.moves??0)+1,
  lines:(prev?.lines??0)+rows.length+cols.length,
  bestStreak:Math.max(prev?.bestStreak??0,game.streak??0),
  bestGain:Math.max(prev?.bestGain??0,gained),
  frames:[...(prev?.frames??[]).slice(-7),frame]
 }};
}

export function frameBoard(frame:Frame,cleared:boolean){
 return Array.from(frame.board,(cell,i)=>cleared&&(frame.rows.includes(i>>3)||frame.cols.includes(i%8))?0:Number(cell));
}
