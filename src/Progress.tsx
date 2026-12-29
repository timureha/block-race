import {useEffect,useRef,useState} from 'react';
import {coins} from './prices';
import {notify} from './notifications';
import {rankedCoins,rankedMilestones} from './streaks';
import type {Placement} from './game';

import {rewards} from './catalog';
import {badges} from './badges';
export {badges};
function rewardName(index:number){
 const item=rewards.find(r=>r.badge===index);
 return item?(item.category==='effect'?'Эффект':item.category==='frame'?'Рамка':'Скин')+' «'+item.name+'»':'';
}



export function useProgress(id:string,record:number,rating:{rankedWins:number}|null,effect:Placement|null,finished:boolean,hardWin:boolean,onEarn:()=>void){
 const [earned,setEarned]=useState<number[]>([]);
 const ranked=rating?.rankedWins??0;
 useEffect(()=>{
  if(!id)return;
  const key='block-badges:'+id;
  let previous:number[]=[];
  try{const saved=JSON.parse(localStorage.getItem(key)??'[]');if(Array.isArray(saved))previous=saved}catch{}
  const done=[effect?.allClear,effect&&(effect.rows.length+effect.cols.length)>=2,(effect?.game.streak??0)>=3,record>=1000,record>=5000,(effect?.goldBonus??0)>0,false,false,false,hardWin];
  for(const {index,wins} of rankedMilestones)done[index]=ranked>=wins;
  const next=badges.map((_,i)=>previous[i]||(done[i]?Date.now():0));
  if(next.some((date,i)=>date&&!previous[i]))onEarn();
  next.forEach((date,i)=>{if(date&&!previous[i])notify(id,'badge-'+i,'Получено достижение «'+badges[i][0]+'» · +'+coins.badge+' монет'+(rewardName(i)?' · '+rewardName(i):''))});
  setEarned(next);
  if(next.some((t,i)=>t&&!previous[i]))try{localStorage.setItem(key,JSON.stringify(next))}catch{}
 },[id,record,effect,ranked,hardWin]);
 const mask=earned.reduce((bits,date,i)=>date?bits|(1<<i):bits,0);
 const limited=useRef('');
 const lastSynced=useRef('');
 const lastSent=useRef('');
 const latest=useRef('');
 useEffect(()=>{
  if(!id)return;
  latest.current=JSON.stringify({action:'sync-progress',endlessBest:record,badges:mask,recent:earned.reduce((bits,date,i)=>date&&Date.now()-date<30000?bits|(1<<i):bits,0)});
 },[id,record,mask]);
 useEffect(()=>{
  if(!id)return;
  function sync(){
   const body=latest.current;
   const date=new Date().toISOString().slice(0,10);
   if(!body||lastSent.current===id+body&&(!limited.current||limited.current===date))return;
   lastSent.current=id+body;
   const before=JSON.parse(lastSynced.current||'{}'),after=JSON.parse(body);
   const changed=after.badges!==(before.badges??0)||Math.floor(after.endlessBest/20)!==Math.floor((before.endlessBest??0)/20);
   fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},body,keepalive:true})
    .then(async r=>{if(!r.ok)lastSent.current='';else{const result=await r.json();const resumed=!!limited.current&&limited.current!==date;limited.current=result.partial?date:'';lastSynced.current=body;if(changed||resumed)window.dispatchEvent(new Event('coins-earned'))}}).catch(()=>{lastSent.current=''});
  }
  const timer=setTimeout(sync,500),interval=setInterval(sync,15000);
  window.addEventListener('pagehide',sync);
  return()=>{clearTimeout(timer);clearInterval(interval);window.removeEventListener('pagehide',sync)};
 },[id,finished,mask]);
 return {earned};
}

export function Progress({earned,record,ranked,prize}:{earned:number[];record:number;ranked?:number;prize?:number}){
 return <>
  <div className="profile-numbers">
   <div><b>★ {record.toLocaleString('ru')}</b>Рекорд без конца</div>
   <div><b>🔥 {ranked??'…'}</b>Серия в рейтинге</div>
   <div><b>+{ranked===undefined?'…':rankedCoins(ranked)} 🪙</b>За следующую победу</div>
   <div><b>+{prize??'…'}</b>Эло за следующую победу</div>
  </div>
  <details className="badge-list"><summary>Достижения · {earned.filter(Boolean).length} / {badges.length}</summary>
   {badges.map(([title,task],i)=><div key={title} className={earned[i]?'unlocked':''}>
    <b>{earned[i]?'★':'☆'} {title}</b><small>{task}{rewardName(i)&&' · '+rewardName(i)}{earned[i]?' · '+new Date(earned[i]).toLocaleDateString('ru'):''}</small>
   </div>)}
  </details>
 </>
}
