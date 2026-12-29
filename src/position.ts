import {SHAPES,resolvePlacement,type Game} from './game.ts';
import {recommend,moveAccuracy} from './coach.ts';
import type {Frame} from './review.ts';

export function position(frame:Frame){
 const board=Array.from(frame.board,Number);
 const x=Math.min(...frame.placed.map(i=>i%8)),y=Math.min(...frame.placed.map(i=>i>>3));
 const offsets=frame.placed.map(i=>i-y*8-x);
 const shape=SHAPES.findIndex(s=>s.length===offsets.length&&s.every(([a,b])=>offsets.includes(b*8+a)));
 if(shape<0||board.length!==64)return null;
 frame.placed.forEach(i=>board[i]=0);
 const prior=frame.prior;
 const known=prior?.length===8&&prior[prior[3]]===shape&&prior.slice(0,3).every(n=>n===-1||!!SHAPES[n]);
 const game:Game={board,score:frame.score-frame.gain,over:false,adaptive:true,
  pieces:known?prior.slice(0,3).map(n=>n<0?null:n):[shape,null,null],
  streak:known?prior[4]:0,protection:known?prior[5]:0,turn:known?prior[6]:0,frozen:known?prior[7]:0};
 return {game,known,action:{slot:known?prior[3]:0,x,y}};
}

export function inspect(frame:Frame){
 const start=position(frame);
 if(!start)return null;
 const {game,action}=start;
 const pick=recommend(game);
 if(!pick)return null;
 const gold=frame.gold==null?null:{cell:frame.gold,wave:0,seconds:1};
 const place=({slot,x,y}:typeof action)=>resolvePlacement(game,0,slot,x,y,undefined,true,gold);
 const actual=place(action),suggested=place(pick);
 const delta=suggested.gained-actual.gained;
 const accuracy=moveAccuracy(game,action);
 if(delta<=0&&(accuracy>=75||game.frozen||gold))return null;
 const {placed,rows,cols,beforeClear}=suggested;
 return {board:beforeClear.join(''),placed,rows,cols,delta,slot:pick.slot,accuracy};
}
