import {SHAPES,ALL_CLEAR_BONUS,CLEAR_BONUS,type Game} from './game.ts';


// Eight bit masks per board. Search only the current tray, never the next deal.
const bits=Array.from({length:256},(_,n)=>n.toString(2).split('1').length-1);
const patterns=SHAPES.map(shape=>{
 const out:{x:number;y:number;mask:number[]}[]=[];
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  if(shape.some(([a,b])=>x+a>=8||y+b>=8))continue;
  const mask=Array<number>(8).fill(0);
  for(const [a,b] of shape)mask[y+b]|=1<<(x+a);
  out.push({x,y,mask});
 }
 return out;
});
type Position={board:number[];remaining:number;gain:number;streak:number;shield:number;value:number};
type Action={slot:number;x:number;y:number};

// Prefer connected empty space, accessible lines and fewer isolated cells.
function space(board:number[]){
 let total=0;
 for(let y=0;y<8;y++){
  const row=board[y],above=board[y-1]??255,below=board[y+1]??255;
  const holes=(~row)&above&below&((row<<1)|1)&((row>>1)|128)&255;
  const n=bits[row];
  total+=n*n*.65-5*n-22*bits[holes]-2*bits[(row^(row>>1))&127]-2*bits[row^above];
  let col=0;
  for(const r of board)col+=(r>>y)&1;
  total+=col*col*.65;
 }
 return total;
}
function options(node:Position,pieces:Game['pieces'],visit:(p:Position,slot:number,x:number,y:number)=>void){
 for(let slot=0;slot<3;slot++){
  const shape=pieces[slot];
  if(shape==null||!(node.remaining&(1<<slot)))continue;
  for(const {x,y,mask} of patterns[shape]){
   if(mask.some((v,i)=>v&node.board[i]))continue;
   const board=node.board.slice();
   let columns=255,rows=0;
   for(let i=0;i<8;i++){board[i]|=mask[i];columns&=board[i];if(board[i]===255)rows++}
   const lines=rows+bits[columns];
   if(lines)for(let i=0;i<8;i++)board[i]=board[i]===255?0:board[i]&~columns;
   const streak=lines?node.streak+1:node.shield?node.streak:0;
   const shield=lines?node.shield+lines-1:Math.max(0,node.shield-1);
   const gain=node.gain+SHAPES[shape].length+(lines?CLEAR_BONUS+lines*(lines>1?150:100)+Math.min(100,node.streak*10)+(board.some(Boolean)?0:ALL_CLEAR_BONUS):0);
   visit({board,remaining:node.remaining^(1<<slot),gain,streak,shield,value:space(board)+gain*.72+shield*8+Math.min(streak,10)*2},slot,x,y);
  }
 }
}
// Bounded search also explores the player's branch when it missed the shortlist.
function continuation(front:Position[],pieces:Game['pieces']){
 let best=-Infinity;
 while(front.length){
  const next:Position[]=[];
  for(const p of front){
   if(!p.remaining){best=Math.max(best,p.value);continue}
   let legal=false;
   options(p,pieces,child=>{legal=true;next.push(child)});
   if(!legal)best=Math.max(best,p.value-380);
  }
  front=next.sort((a,b)=>b.value-a.value).slice(0,5);
 }
 return best;
}
export function moveAccuracy(game:Game,action:Action){
 const board=Array<number>(8).fill(0);
 game.board.forEach((cell,i)=>{if(cell)board[i>>3]|=1<<(i&7)});
 const remaining=game.pieces.reduce<number>((mask,p,i)=>p===null?mask:mask|(1<<i),0);
 const moves:Position[]=[];
 let index=-1;
 options({board,remaining,gain:0,streak:game.streak??0,shield:game.protection??0,value:0},game.pieces,(p,slot,x,y)=>{
  if(slot===action.slot&&x===action.x&&y===action.y)index=moves.length;
  moves.push(p);
 });
 const chosen=moves[index];
 if(!chosen)throw Error('Invalid ranked placement');
 const top=moves.sort((a,b)=>b.value-a.value).slice(0,8);
 const actual=continuation([chosen],game.pieces);
 const reference=Math.max(actual,continuation(top,game.pieces));
 // A small tolerance treats symmetric and nearly equivalent placements equally.
 const gap=Math.max(0,reference-actual-2);
 return Math.round(100*Math.exp(-gap/65));
}

// Explore the strongest first moves using the same tray search as ranked play.
export function recommend(game:Game){
 if(game.over)return null;
 const board=Array<number>(8).fill(0);
 game.board.forEach((v,i)=>{if(v)board[i>>3]|=1<<(i&7)});
 const remaining=game.pieces.reduce<number>((m,p,i)=>p===null?m:m|(1<<i),0);
 const choices:{node:Position;action:Action}[]=[];
 options({board,remaining,gain:0,streak:game.streak??0,shield:game.protection??0,value:0},game.pieces,
  (node,slot,x,y)=>choices.push({node,action:{slot,x,y}}));
 const top=choices.sort((a,b)=>b.node.value-a.node.value).slice(0,8);
 let best=-Infinity,move:Action|null=null;
 for(const {node,action} of top){
  const value=continuation([node],game.pieces)+node.gain*.001;
  if(value>best){best=value;move=action}
 }
 if(!move)return null;
 const {slot,x,y}=move;
 const shape=game.pieces[slot]!;
 return {slot,x,y,shape,cells:SHAPES[shape].map(([a,b])=>(y+b)*8+x+a)};
}

// Scan a whole replay without running the deeper tray search on every frame.
export function immediate(game:Game){
 const board=Array<number>(8).fill(0);
 game.board.forEach((v,i)=>{if(v)board[i>>3]|=1<<(i&7)});
 const remaining=game.pieces.reduce<number>((m,p,i)=>p===null?m:m|(1<<i),0);
 let high=0;
 const best:Action={slot:-1,x:0,y:0};
 options({board,remaining,gain:0,streak:game.streak??0,shield:game.protection??0,value:0},game.pieces,
  (node,slot,x,y)=>{
   if(node.gain>high){high=node.gain;Object.assign(best,{slot,x,y})}
  });
 return best.slot===-1?null:best;
}
