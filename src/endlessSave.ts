import {SHAPES,fits,type Game} from './game.ts';

type Save={pending?:boolean;seed:number;game:Game;started:number};
const key='block-endless-v1';
const natural=(x:number)=>Number.isSafeInteger(x)&&x>=0;

export function readEndless(storage?:Storage):Save|null{
 try{
  const {seed,game,started,pending}:Save=JSON.parse((storage??localStorage).getItem(key)??'null');
  if(!natural(seed)||seed>0xffffffff||!natural(started)||!started||
     !game.adaptive||game.over!==(pending===true)||pending&&!!game.revived||!natural(game.score)||!game.score||
     !natural(game.turn)||!natural(game.streak??0)||!natural(game.protection??0))return null;
  const {board,pieces}=game;
  if(!Array.isArray(board)||board.length!==64||!board.every(x=>natural(x)&&x<=5)||
     !Array.isArray(pieces)||pieces.length!==3||
     !pieces.every(x=>x===null||(natural(x)&&x<SHAPES.length)))return null;
  if(pending===true)return {seed,started,game,pending};
  if(!pieces.some(p=>p!==null&&board.some((_,i)=>fits(board,p,i%8,Math.floor(i/8)))))return null;
  return {seed,started,game};
 }catch{return null}
}

export function saveEndless(save:Save|null,storage?:Storage){
 try{
  const store=storage??localStorage;
  if(!save||save.game.over&&!save.pending)store.removeItem(key);
  else store.setItem(key,JSON.stringify(save));
  return true;
 }catch{return false}
}
