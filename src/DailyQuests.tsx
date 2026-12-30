import {badgeCount} from './badgeCount';
import {useEffect,useRef,useState} from 'react';
import {ListChecks,Check,Gift} from 'lucide-react';
import {tracker,ahead,weeklyGoals,weeklyBonus,advance,utcDay,dailyGoals,bonus,earned,type QuestMove,type Tracker} from './quests';
import {read,write,notify} from './notifications';
import {Gold,type useWallet} from './Wallet';

export function useQuests(id:string,wallet:ReturnType<typeof useWallet>,toast:(s:string)=>void){
 const key='block-quests:'+id;
 const [initial]=useState(()=>tracker(utcDay()));
 const current=useRef(initial);
 const synced=useRef(initial);
 const [,render]=useState(0);
 const saving=useRef(false),moves=useRef(0);
 const [failed,setFailed]=useState(false);
 const changed=()=>ahead(current.current,synced.current);
 function update(next:Tracker){
  current.current=next;
  write(key,next);
  render(n=>n+1);
 }
 function rollover(){
  const day=utcDay();
  if(current.current.day!==day){
   synced.current=tracker(day,synced.current);update(tracker(day,current.current));moves.current=0;setFailed(false);
  }
 }
 async function save(){
  rollover();
  if(!id||saving.current||!changed())return;
  saving.current=true;
  const before=current.current;
  try{
   await wallet.request({action:'quests',...before});
   moves.current=0;setFailed(false);
  }catch{setFailed(true);return}
  finally{saving.current=false}
  if(changed()&&current.current!==before)void save();
 }
 function record(move:QuestMove){
  if(!id)return;
  rollover();
  const prev=current.current,next={...advance(prev,move),week:advance(prev.week,move,true)};
  if(!ahead(next,prev))return;
  update(next);
  const old=earned(prev),oldWeek=earned(prev.week,true);
  if(++moves.current>=15||earned(next).some((amount,i)=>amount>old[i])||earned(next.week,true).some((amount,i)=>amount>oldWeek[i]))void save();
 }
 useEffect(()=>{
  if(!id)return;
  const day=utcDay();
  synced.current=tracker(day);
  update(tracker(day,read<Tracker|null>(key,null)));
  function receive(event:Event){
   const data=(event as CustomEvent<{id:string;tasks:Tracker}>).detail;
   if(data.id!==id||data.tasks.day!==utcDay())return;
   rollover();
   const before=earned(synced.current),priorWeek=earned(synced.current.week,true);
   synced.current=tracker(data.tasks.day,synced.current,data.tasks);
   const reward=earned(synced.current).reduce((sum,v,i)=>sum+v-before[i],0);
   const weekly=earned(synced.current.week,true).reduce((sum,v,i)=>sum+v-priorWeek[i],0);
   if((reward||weekly)&&saving.current){
    const text=(weekly?(reward?'Задания дня и недели':'Задания недели'):'Задания дня')+' · забери награду';
    toast(text);notify(id,'quests-'+data.tasks.day+'-'+[...earned(synced.current),...earned(synced.current.week,true)].join('-'),text,Date.now(),undefined,false);
   }
   update(tracker(data.tasks.day,current.current,synced.current));
   if(changed()&&!saving.current)void save();
  }
  window.addEventListener('quest-sync',receive);
  const flush=()=>void save();
  window.addEventListener('pagehide',flush);
  window.addEventListener('online',flush);
  document.addEventListener('visibilitychange',flush);
  const timer=setInterval(flush,45000);
  let midnight:number;
  const schedule=()=>{midnight=window.setTimeout(()=>{rollover();schedule()},86400000-Date.now()%86400000+10)};
  schedule();
  return()=>{
   clearTimeout(midnight);clearInterval(timer);window.removeEventListener('quest-sync',receive);
   window.removeEventListener('pagehide',flush);window.removeEventListener('online',flush);
   document.removeEventListener('visibilitychange',flush);
  };
 },[id]);
 async function claim(weekly:boolean,day:string,index:number|'all'){
  const result=await wallet.request({action:'claim-quests',day,weekly,index});
  if(!result.paid)throw Error();
  window.dispatchEvent(new Event('coins-earned'));
 }
 return {record,progress:current.current,synced:synced.current,save,failed,claim,paid:wallet.paid};
}
type Tasks=ReturnType<typeof useQuests>;
function rewards(tasks:Tasks,weekly:boolean){
 const available=earned(weekly?tasks.synced.week:tasks.synced,weekly);
 const paid=tasks.paid?.day===tasks.synced.day?(weekly?tasks.paid.weekly:tasks.paid.daily):[0,0,0,0];
 return {available,paid,pending:available.filter((v,i)=>v>0&&!paid[i]).length};
}
export function QuestButton({tasks,open}:{tasks:Tasks;open:()=>void}){
 const pending=rewards(tasks,false).pending+rewards(tasks,true).pending;
 const count=completed(tasks.synced,false)+completed(tasks.synced,true);
 return <button className="nav-button quest-link" title="Задания дня и недели" aria-label="Задания дня и недели" onClick={()=>{void tasks.save();open()}}>
  <ListChecks size={18}/>{pending>0&&<sup className="nav-count" title={"Наград к сбору: "+pending}>{badgeCount(pending)}</sup>}<span>Задания</span><b>{count===6?'✓':count+'/6'}</b>
 </button>
}
function completed(p:Tracker,weekly:boolean){
 return earned(weekly?p.week:p,weekly).slice(0,3).filter(Boolean).length;
}
export function DailyQuests({tasks,shop}:{tasks:Tasks;shop:()=>void}){
 const [weekly,setWeekly]=useState(false);
 const [busy,wait]=useState(false),[error,fail]=useState(false);
 const progress=weekly?tasks.progress.week:tasks.progress;
 const goals=(weekly?weeklyGoals:dailyGoals)(progress.day);
 const {available,paid}=rewards(tasks,weekly);
 const ready=available.reduce((sum,v,i)=>sum+(paid[i]?0:v),0);
 async function collect(index:number|'all'){
  if(busy)return;
  wait(true);fail(false);
  try{await tasks.claim(weekly,progress.day,index)}catch{fail(true)}finally{wait(false)}
 }
 const button=(i:number)=><button className="quest-claim" disabled={busy} onClick={()=>collect(i)}>Забрать</button>;
 const extra=weekly?weeklyBonus:bonus;
 const total=goals.reduce((sum,g)=>sum+g.reward,extra);
 const [now,tick]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(t)},[]);
 const remaining=Math.max(0,Math.ceil((Date.parse(progress.day+'T00:00:00Z')+(weekly?7:1)*86400000-now)/1000));
 const days=Math.floor(remaining/86400);
 const time=[Math.floor(remaining/3600)%24,Math.floor(remaining/60)%60,remaining%60].map(n=>String(n).padStart(2,'0')).join(':');
 return <section className="quests">
  <h2>Задания</h2>
  <div className="quest-tabs">{[false,true].map(w=><button key={String(w)} data-nav-tab aria-pressed={weekly===w} onClick={()=>setWeekly(w)}>{w?'Неделя':'День'} · {completed(tasks.synced,w)}/3</button>)}</div>
  <p>До обновления · {days>0&&days+' д. '}{time}</p>
  {goals.map((g,i)=><div key={i} className="quest-row">
   <strong>{g.label}</strong><Gold value={g.reward}/>
   <progress aria-label={g.label} value={progress.counts[i]} max={g.goal}/><small>{paid[i]?<><Check size={14}/> Получено</>:available[i]?button(i):progress.counts[i]+' / '+g.goal}</small>
  </div>)}
  <div className="quest-row"><strong><Gift size={18}/> {paid[3]?'Бонус получен':available[3]?'Бонус':'Выполни все три'}</strong><Gold value={extra}/>{!!available[3]&&!paid[3]&&button(3)}</div>
  {!!ready&&<button className="primary" disabled={busy} onClick={()=>collect('all')}>Забрать все · +{ready} 🪙</button>}
  {error&&<p role="alert">Не удалось получить награду. Попробуй ещё раз.</p>}
  {tasks.failed&&<button className="text-button" onClick={()=>void tasks.save()}>Повторить синхронизацию</button>}
  <p>Забери монеты и очки пропуска до обновления заданий {weekly?'по понедельникам':'каждый день'} в 00:00 UTC.</p>
  <button className="secondary" onClick={shop}>В магазин · получено {paid.reduce((s,n)=>s+n,0)} из {total}</button>
 </section>
}
