import {createContext,useState,useRef,useMemo,useEffect} from 'react';
import {recommend} from './coach';
import type {Game} from './game';
import type {useWallet} from './Wallet';

type Wallet=ReturnType<typeof useWallet>;
export const HintWallet=createContext<Wallet|null>(null);
export function useHints(wallet:Wallet|null,run:string,game:Game){
 const [tip,show]=useState<{game:Game;move:ReturnType<typeof recommend>}|null>(null);
 const [pending,wait]=useState(false),[error,fail]=useState('');
 const lock=useRef(false);
 const key='br-hints:'+run;
 const position=useMemo(()=>[...game.board,...game.pieces].reduce<number>((h,v)=>Math.imul(h,131)+(v??-1)>>>0,game.turn),[game.board,game.pieces,game.turn]);
 useEffect(()=>{fail('')},[position,key]);
 const [cache,store]=useState<{key:string;used:number[]}|null>(null);
 const used=useMemo(()=>cache?.key===key?cache.used:read(key),[cache,key]);
 const paid=used.includes(position),left=2-used.length;
 const move=tip?.game===game?tip.move:null;
 async function ask(){
  if(move){show(null);return}
  if(!wallet||lock.current||game.over)return;
  fail('');
  if(!paid&&left<=0)return;
  const suggestion=recommend(game);
  if(!suggestion)return;
  if(!paid){
   if(wallet.balance===null||wallet.balance<20){fail('Нужно 20 монет');return}
   lock.current=true;wait(true);
   try{
    const result=await wallet.request({action:'hint',run,index:position});
    if(!result.paid){fail('Нет монет или исчерпан лимит');return}
    const next={key,used:[...used,position]};
    store(next);
    try{localStorage.setItem(key,JSON.stringify(next.used))}catch{}
   }catch{fail('Нет связи. Повтори запрос');return}
   finally{lock.current=false;wait(false)}
  }
  show({game,move:suggestion});
 }
 return {move,pending,ask,error,label:pending?'Покупка…':move?'Скрыть':paid?'Показать':left>0?'Подсказка · 20 🪙 · '+left+'/2':'Лимит 2/2',disabled:pending||!paid&&left<=0};
}
function read(key:string):number[]{
 try{const a=JSON.parse(localStorage.getItem(key)??'[]');if(Array.isArray(a)&&a.every(Number.isSafeInteger))return a}catch{}
 return [];
}
