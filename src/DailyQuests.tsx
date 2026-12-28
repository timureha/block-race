import {useEffect,useRef,useState} from 'react';
import {ListChecks,Check,Gift} from 'lucide-react';
import {combine,advance,utcDay,dailyGoals,bonus,earned,type QuestMove,type Progress} from './quests';
import {read,write,notify} from './notifications';
import {Gold,type useWallet} from './Wallet';

export function useQuests(id:string,wallet:ReturnType<typeof useWallet>,toast:(s:string)=>void){
 const key='block-quests:'+id;
 const current=useRef(combine(utcDay()));
 const synced=useRef(combine(utcDay()));
 const [,render]=useState(0);
 const saving=useRef(false),moves=useRef(0);
 const [failed,setFailed]=useState(false);
 const changed=()=>current.current.counts.some((v,i)=>v>synced.current.counts[i]);
 function update(next:Progress){
  current.current=next;
  write(key,next);
  render(n=>n+1);
 }
 function rollover(){
  const day=utcDay();
  if(current.current.day!==day){
   synced.current=combine(day);update(combine(day));moves.current=0;setFailed(false);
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
  const prev=current.current,next=advance(prev,move);
  if(next.counts.every((v,i)=>v===prev.counts[i]))return;
  update(next);
  const old=earned(prev);
  if(++moves.current>=15||earned(next).some((amount,i)=>amount>old[i]))void save();
 }
 useEffect(()=>{
  if(!id)return;
  const day=utcDay();
  synced.current=combine(day);
  update(combine(day,read<Progress|null>(key,null)));
  function receive(event:Event){
   const data=(event as CustomEvent<{id:string;tasks:Progress}>).detail;
   if(data.id!==id||data.tasks.day!==utcDay())return;
   rollover();
   const before=earned(synced.current);
   synced.current=combine(data.tasks.day,synced.current,data.tasks);
   const reward=earned(synced.current).reduce((sum,v,i)=>sum+v-before[i],0);
   if(reward&&saving.current){
    const text='Задания дня · +'+reward+' монет';
    toast(text);notify(id,'quests-'+data.tasks.day+'-'+earned(synced.current).join('-'),text,Date.now(),undefined,false);
   }
   update(combine(data.tasks.day,current.current,synced.current));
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
 return {record,progress:current.current,synced:synced.current,save,failed};
}
type Tasks=ReturnType<typeof useQuests>;
export function QuestButton({tasks,open}:{tasks:Tasks;open:()=>void}){
 const count=earned(tasks.synced).slice(0,3).filter(Boolean).length;
 return <button className="nav-button quest-link" title="Задания дня" aria-label="Задания дня" onClick={()=>{void tasks.save();open()}}>
  <ListChecks size={18}/><span>Задания</span><b>{count===3?'✓':count+'/3'}</b>
 </button>
}
export function DailyQuests({tasks,shop}:{tasks:Tasks;shop:()=>void}){
 const {progress,synced}=tasks;
 const goals=dailyGoals(progress.day),paid=earned(synced);
 const [now,tick]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(t)},[]);
 const remaining=86400-Math.floor(now/1000)%86400;
 const time=[Math.floor(remaining/3600),Math.floor(remaining/60)%60,remaining%60].map(n=>String(n).padStart(2,'0')).join(':');
 return <section className="quests">
  <h2>Задания дня</h2><p>До обновления · {time}</p>
  {goals.map((g,i)=><div key={i} className="quest-row">
   <strong>{g.label}</strong><Gold value={g.reward}/>
   <progress value={progress.counts[i]} max={g.goal}/><small>{paid[i]?<><Check size={14}/> Получено</>:progress.counts[i]+' / '+g.goal}</small>
  </div>)}
  <div className="quest-row"><strong><Gift size={18}/> {paid[3]?'Бонус получен':'Выполни все три'}</strong><Gold value={bonus}/></div>
  {tasks.failed&&<button className="text-button" onClick={()=>void tasks.save()}>Повторить синхронизацию</button>}
  <p>Учитываются твои ходы во всех режимах. Монеты начисляются автоматически. Новый набор в 00:00 UTC.</p>
  <button className="secondary" onClick={shop}>В магазин · получено {paid.reduce((s,n)=>s+n,0)} из 35</button>
 </section>
}
