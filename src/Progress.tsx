import {useEffect,useRef,useState} from 'react';
import {notify} from './notifications';
import {combinedWins,winRun,type Run} from './streaks';
import {readBotHistory} from './botHistory';
import type {Placement} from './game';

export const badges=[
 ['Чистый лист','Полностью очистить поле'],
 ['Перекрёсток','Убрать две линии за ход'],
 ['Конвейер','Очистить линии в трёх ходах подряд'],
 ['Первая тысяча','Набрать 1 000 в бесконечной игре'],
 ['Пять тысяч','Набрать 5 000 в бесконечной игре'],
 ['Золотая лихорадка','Успеть собрать золотую клетку'],
 ['Хет-трик','Выиграть три матча подряд'],
 ['На волне','Выиграть пять матчей подряд'],
 ['В высшей лиге','Победить трижды подряд на рейтинг'],
 ['Сложный соперник','Победить сложного бота']
] as const;

export function readBotRun(id:string):Run{
 try{
  const saved=JSON.parse(localStorage.getItem('block-bot-run:'+id)??'null');
  if(Array.isArray(saved?.wins)&&Number.isFinite(saved.stop))return saved;
  return winRun(readBotHistory(localStorage.getItem('block-bot-history:'+id)));
 }catch{return {wins:[],stop:0}}
}

export function useProgress(id:string,record:number,rating:{onlineRun:Run;rankedWins:number}|null,effect:Placement|null,finished:boolean,hardWin:boolean){
 const [earned,setEarned]=useState<number[]>([]);
 const [local,setLocal]=useState<Run>({wins:[],stop:0});
 useEffect(()=>{if(id)setLocal(readBotRun(id))},[id,finished]);
 const wins=combinedWins(rating?.onlineRun??{wins:[],stop:0},local);
 const ranked=rating?.rankedWins??0;
 useEffect(()=>{
  if(!id)return;
  const key='block-badges:'+id;
  let previous:number[]=[];
  try{const saved=JSON.parse(localStorage.getItem(key)??'[]');if(Array.isArray(saved))previous=saved}catch{}
  const done=[effect?.allClear,effect&&(effect.rows.length+effect.cols.length)>=2,(effect?.game.streak??0)>=3,record>=1000,record>=5000,(effect?.goldBonus??0)>0,wins>=3,wins>=5,ranked>=3,hardWin];
  const next=badges.map((_,i)=>previous[i]||(done[i]?Date.now():0));
  next.forEach((date,i)=>{if(date&&!previous[i])notify(id,'badge-'+i,'Получено достижение «'+badges[i][0]+'»')});
  setEarned(next);
  if(next.some((t,i)=>t&&!previous[i]))try{localStorage.setItem(key,JSON.stringify(next))}catch{}
 },[id,record,effect,wins,ranked,hardWin]);
 const mask=earned.reduce((bits,date,i)=>date?bits|(1<<i):bits,0);
 const lastSent=useRef('');
 const latest=useRef('');
 useEffect(()=>{
  if(!id)return;
  latest.current=JSON.stringify({action:'sync-progress',endlessBest:record,badges:mask});
 },[id,record,mask]);
 useEffect(()=>{
  if(!id)return;
  function sync(){
   const body=latest.current;
   if(!body||lastSent.current===id+body)return;
   lastSent.current=id+body;
   fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},body,keepalive:true})
    .then(r=>{if(!r.ok)lastSent.current=''}).catch(()=>{lastSent.current=''});
  }
  const timer=setTimeout(sync,500),interval=setInterval(sync,15000);
  window.addEventListener('pagehide',sync);
  return()=>{clearTimeout(timer);clearInterval(interval);window.removeEventListener('pagehide',sync)};
 },[id,finished,mask]);
 return {earned,wins};
}

export function Progress({earned,wins,record,ranked,prize}:{earned:number[];wins:number;record:number;ranked?:number;prize?:number}){
 return <>
  <div className="profile-numbers">
   <div><b>★ {record.toLocaleString('ru')}</b>Рекорд без конца</div>
   <div><b>🔥 {wins}</b>Побед подряд</div>
   <div><b>{ranked??'…'}</b>Серия в рейтинге</div>
   <div><b>+{prize??'…'}</b>За победу в рейтинге</div>
  </div>
  <details className="badge-list"><summary>Достижения · {earned.filter(Boolean).length} / {badges.length}</summary>
   {badges.map(([title,task],i)=><div key={title} className={earned[i]?'unlocked':''}>
    <b>{earned[i]?'★':'☆'} {title}</b><small>{task}{earned[i]?' · '+new Date(earned[i]).toLocaleDateString('ru'):''}</small>
   </div>)}
  </details>
 </>
}
