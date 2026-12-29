import {frameBoard,type Frame} from './review.ts';

// Save a full board only at the beginning or after a discontinuity (e.g. revival).
export function packFrames(frames:Frame[]){
 let previous='',score=0,time=0;
 return frames.map(f=>{
  const cells=f.placed.map(i=>String.fromCharCode(i+65)).join('');
  const placed=previous.split('');
  const color=f.board[f.placed[0]];
  for(const i of f.placed)placed[i]=color;
  const board=placed.join('')===f.board?null:f.board;
  const row=[cells,color,f.rows.join(''),f.cols.join(''),f.gain,f.score-score,(f.at??0)-time,f.path??'',board,f.gold,f.goldBonus,f.actor,f.actorKey,f.prior];
  while(row.at(-1)==null)row.pop();
  previous=frameBoard(f,true).join('');score=f.score;time=f.at??0;
  return row;
 });
}
export function unpackFrames(rows:unknown[][]){
 let previous:number[]=[],score=0,time=0;
 return rows.map(([cells,color,r,c,gain,delta,dt,path,board,gold,bonus,actor,actorKey,prior])=>{
  const placed=Array.from(String(cells),s=>s.charCodeAt(0)-65);
  if(placed.some(i=>i<0||i>63))throw Error('Invalid placement');
  for(const i of placed)previous[i]=Number(color);
  score+=Number(delta);time+=Number(dt);
  const f:Frame={placed,board:typeof board==='string'?board:previous.join(''),rows:Array.from(String(r),Number),cols:Array.from(String(c),Number),gain:Number(gain),score};
  if(f.board.length!==64)throw Error('Invalid replay');
  if(time)f.at=time;
  if(typeof path==='string'&&path)f.path=path;
  if(typeof gold==='number')f.gold=gold;
  if(typeof bonus==='number')f.goldBonus=bonus;
  if(typeof actor==='string')f.actor=actor;
  if(typeof actorKey==='string')f.actorKey=actorKey;
  if(Array.isArray(prior)&&prior.length===8&&prior.every(Number.isSafeInteger))f.prior=prior;
  previous=frameBoard(f,true);
  return f;
 });
}
