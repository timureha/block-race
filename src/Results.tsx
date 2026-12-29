import {useEffect,useRef,useState} from 'react';
import {progress} from './levels';
import {earned,type Tracker} from './quests';
import type {Review} from './review';

function Count({value,from=0}:{value:number;from?:number}){
 const [shown,set]=useState(from);
 const last=useRef(from);
 useEffect(()=>{
  const start=performance.now(),base=last.current;
  let frame=0;
  function tick(now:number){
   const t=Math.min(1,Math.max(0,(now-start)/650));
   last.current=Math.round(base+(value-base)*(1-(1-t)**3));
   set(last.current);
   if(t<1)frame=requestAnimationFrame(tick);
  }
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)set(value);
  else frame=requestAnimationFrame(tick);
  return ()=>cancelAnimationFrame(frame);
 },[value]);
 return <>{shown.toLocaleString('ru')}</>
}

type Totals={xp?:number;balance:number|null};
export function useBeforeFinish(key:string,finished:boolean,totals:Totals){
 const snapshot=useRef({key,...totals});
 useEffect(()=>{if(!finished||snapshot.current.key!==key)snapshot.current={key,...totals}},[key,finished,totals.xp,totals.balance]);
 return snapshot.current.key===key?snapshot.current:totals;
}
export function Results({before,xp,balance,rating,delta,tasks,review,open}:{before:Totals;xp?:number;balance:number|null;rating?:number;delta?:number;tasks:Tracker;review?:Review;open:()=>void}){
 const level=xp==null?null:progress(xp);
 const done=[earned(tasks),earned(tasks.week,true)].reduce((sum,a)=>sum+a.slice(0,3).filter(Boolean).length,0);
 const extra=(v:number,old?:number|null)=>old!=null&&v>old?<em>+{v-old}</em>:null;
 return <div className="results">
  {review&&<div className="result-highlights">Ходы · {review.moves}　Линии · {review.lines}　Лучшая серия · {review.bestStreak}</div>}
  <div className="result-metrics">
   {level&&xp!=null&&<div><small>Ур. {level.level} · XP</small><b><Count from={before.xp} value={xp}/> {extra(xp,before.xp)}</b><progress value={level.remaining} max={level.cost}/></div>}
   {balance!=null&&<div><small>Монеты</small><b><Count from={before.balance??balance} value={balance}/> {extra(balance,before.balance)}</b></div>}
   {rating!=null&&<div><small>Рейтинг</small><b><Count from={rating-(delta??0)} value={rating}/> {delta!=null&&<em>{delta>0?'+':''}{delta}</em>}</b></div>}
   <button onClick={open}><small>Задания ↗</small><b><Count value={done}/> / 6</b><progress value={done} max={6}/></button>
  </div>
 </div>
}
