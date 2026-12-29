import {fits,resolvePlacement,type Game} from './game.ts';
export type Difficulty='easy'|'medium'|'hard';
export const BOT_LEVELS={easy:{name:'Лёгкий',delay:3200,description:'Не спешит и иногда ошибается'},medium:{name:'Средний',delay:1800,description:'Закрывает линии и бережёт место'},hard:{name:'Сложный',delay:1000,description:'Планирует до трёх фигур вперёд'}};
export type BotMove={slot:number;x:number;y:number};
function value(g:Game,initial:number){let occupied=0,holes=0,potential=0;for(let i=0;i<64;i++){if(g.board[i])occupied++;else{let walls=0;const x=i%8,y=Math.floor(i/8);if(x===0||g.board[i-1])walls++;if(x===7||g.board[i+1])walls++;if(y===0||g.board[i-8])walls++;if(y===7||g.board[i+8])walls++;if(walls>=3)holes++;}}for(let k=0;k<8;k++){let r=0,c=0;for(let j=0;j<8;j++){r+=Number(!!g.board[k*8+j]);c+=Number(!!g.board[j*8+k]);}potential+=r*r+c*c;}return (g.score-initial)*4-occupied*5-holes*20+potential*.7-(g.over?10000:0);}
type Star=Parameters<typeof resolvePlacement>[7];
function choices(g:Game,seed:number,sequence:number[][],star?:Star){const result:{action:BotMove;game:Game}[]=[];if(g.over)return result;for(let slot=0;slot<3;slot++){const shape=g.pieces[slot];if(shape===null)continue;for(let i=0;i<64;i++)if(fits(g.board,shape,i%8,Math.floor(i/8))){const action={slot,x:i%8,y:Math.floor(i/8)};result.push({action,game:resolvePlacement(g,seed,slot,action.x,action.y,sequence,false,star?.wave===g.goldClaim?null:star).game});}}return result;}
export function chooseBotMove(g:Game,seed:number,sequence:number[][],level:Difficulty,rng=Math.random,star?:Star,varyTies=false):BotMove|null{
 const list=choices(g,seed,sequence,star);if(!list.length)return null;
 if(level==='easy'&&rng()<.5)return list[Math.min(list.length-1,Math.floor(rng()*list.length))].action;
 // Stable sort preserves this random ordering only between equal evaluations.
 if(varyTies)for(let i=list.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1));
  [list[i],list[j]]=[list[j],list[i]];
 }
 list.sort((a,b)=>value(b.game,g.score)-value(a.game,g.score));
 if(level!=='hard')return list[0].action;
 // Bounded beam search over only the visible tray, never the future sequence.
 let beam=list.slice(0,6).map(p=>({...p,first:p.action}));
 for(let depth=1;depth<g.pieces.filter(p=>p!==null).length;depth++){
  const expanded:typeof beam=[];
  for(const node of beam){if(node.game.over||node.game.turn!==g.turn){expanded.push(node);continue}for(const child of choices(node.game,seed,sequence,star&&star.seconds*1000>depth*BOT_LEVELS[level].delay?star:null))expanded.push({...child,first:node.first});}
  expanded.sort((a,b)=>value(b.game,g.score)-value(a.game,g.score));beam=expanded.slice(0,6);
 }
 return beam[0]?.first??list[0].action;
}
export function botOutcome(human:Game,bot:Game,target:number,timed=false,expired=false):{finished:boolean;winner:'you'|'opponent'|null}{
 if(!timed&&human.score>=target)return {finished:true,winner:'you'};
 if(!timed&&bot.score>=target)return {finished:true,winner:'opponent'};
 if(expired||(human.over&&bot.over)||(human.over&&bot.score>human.score)||(bot.over&&human.score>bot.score))return {finished:true,winner:human.score===bot.score?null:human.score>bot.score?'you':'opponent'};
 return {finished:false,winner:null};
}
