import {move,type Game} from './game.ts';
export type QueuedMove={path?:string;committed?:(score:number)=>void;round?:number;slot:number;x:number;y:number;score:number;revision?:number;after:Game};
// One in-flight move. A failed response is reconciled before any retry.
export class MoveQueue<T>{
 pending:QueuedMove[]=[];running=false;cancelled=false;
 constructor(privateOptions:{send:(m:QueuedMove)=>Promise<T>;read:()=>Promise<T>;game:(r:T)=>Game;accept:(r:T,optimistic:Game|null)=>void;error:()=>void;wait:()=>Promise<void>}){this.options=privateOptions}
 options:{send:(m:QueuedMove)=>Promise<T>;read:()=>Promise<T>;game:(r:T)=>Game;accept:(r:T,optimistic:Game|null)=>void;error:()=>void;wait:()=>Promise<void>};
 enqueue(m:QueuedMove){this.pending.push(m);void this.drain()}
 cancel(){this.cancelled=true;this.pending=[]}
 async whenIdle(){while(this.running||this.pending.length)await new Promise<void>(resolve=>setTimeout(resolve,25))}
 async drain(){if(this.running||this.cancelled)return;this.running=true;
 try{while(this.pending.length&&!this.cancelled){const current=this.pending[0];let result:T;
 try{result=await this.options.send(current)}catch(error){
  if(this.cancelled)return;
  try{result=await this.options.read()}catch{this.options.error();await this.options.wait();continue}
  if(this.cancelled)return;
  // Every accepted placement awards at least one point. An attack may
  // have reduced the predicted bonus while the request was in flight.
  if(this.options.game(result).score<=current.score){
   if((error as {rejected?:boolean}).rejected){this.pending=[];this.options.accept(result,null);this.options.error();return}
   this.options.error();await this.options.wait();continue;
  }
 }
 if(this.cancelled)return;this.pending.shift();current.committed?.(this.options.game(result).score);this.options.accept(result,this.pending.at(-1)?.after??null);
 }}finally{this.running=false}}
}
