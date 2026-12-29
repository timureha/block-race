import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Coins} from 'lucide-react';
import type {Tracker} from './quests';
import type {PassState} from './pass';
import {coins} from './prices';

type Request={action:'hint';run:string;index:number}|{action:'claim-quests';weekly:boolean;day:string;index:number|'all'}|({action:'quests'}&Tracker)|{action:'buy'|'frame';item:string}|{action:'balance'|'claim-pass'}|{action:'bot-win';level:string}|{action:'revive';mode:'endless';run:string};
export function useWallet(id:string,profile:boolean,finished:boolean,day?:string,botWin?:string){
 const [paid,setPaid]=useState<{day:string;daily:number[];weekly:number[]}|null>(null);
 const [pass,setPass]=useState<PassState|null>(null);
 const [balance,setBalance]=useState<number|null>(null);
 const [error,setError]=useState('');
 const [owned,setOwned]=useState<string[]>([]),[frame,setFrame]=useState('none');
 const seq=useRef(0);
 async function request(body:Request){
  const n=++seq.current;
  const response=await fetch('/api/wallet',{method:'POST',headers:{authorization:'Bearer '+id,'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:body.action==='quests',signal:AbortSignal.timeout(12000)});
  const data=await response.json();
  if(!Number.isSafeInteger(data.balance))throw Error();
  if(data.tasks)window.dispatchEvent(new CustomEvent('quest-sync',{detail:{id,tasks:data.tasks}}));
  if(n===seq.current||body.action==='buy'||body.action==='frame'){
   if(data.paid)setPaid(data.paid);
   if(data.pass)setPass(data.pass);
   if(Array.isArray(data.owned))setOwned(data.owned);
   if(typeof data.frame==='string')setFrame(data.frame);
   setBalance(data.balance);setError('')}
  return {paid:response.ok&&data.ok,balance:data.balance};
 }
 function refresh(level?:string){
  if(!id)return;
  void request(level?{action:'bot-win',level}:{action:'balance'}).catch(()=>setError('Баланс недоступен'));
 }
 useEffect(()=>{
  if(!id)return;
  const update=()=>refresh();
  update();
  window.addEventListener('coins-earned',update);
  window.addEventListener('online',update);
  return()=>{window.removeEventListener('coins-earned',update);window.removeEventListener('online',update)};
 },[id]);
 useEffect(()=>{if(finished||day||profile)refresh(botWin)},[id,finished,day,profile,botWin]);
 return {balance,error,refresh,request,owned,frame,pass,paid};
}

export function MobileBalance({value,open}:{value:number|null;open:(compact:boolean)=>void}){
 const button=useRef<HTMLButtonElement>(null);
 const [compact,setCompact]=useState(false);
 const amount=value?.toLocaleString('ru')??'…';
 useLayoutEffect(()=>{
  const el=button.current!;
  const measure=()=>setCompact(el.clientWidth>0&&el.scrollWidth>el.clientWidth);
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(el);
  return ()=>observer.disconnect();
 },[amount]);
 return <button ref={button} className="mobile-balance coin-counter" aria-label={'Баланс монет · '+amount}
  data-compact={compact} onClick={()=>open(compact||value===null)}>
  <Coins size={18} aria-hidden="true"/><strong>{amount}</strong>
 </button>
}
export function Gold({value}:{value:number|null}){
 return <span className="gold-amount"><Coins size={17} aria-hidden="true"/>{value?.toLocaleString('ru')??'…'}</span>
}
export function Wallet({wallet}:{wallet:ReturnType<typeof useWallet>}){
 return <details className="wallet">
  <summary>Золотые монеты <Gold value={wallet.balance}/></summary>
  {wallet.error&&<button className="text-button" onClick={()=>wallet.refresh()}>{wallet.error} · Обновить</button>}
  <p>Победа онлайн <b>+{coins.win}</b></p>
  <p>Победа в рейтинге с учётом серии <b>+25–50</b></p>
  <p>Каждое достижение <b>+{coins.badge}</b></p>
  <p>Участие в испытании дня <b>+{coins.daily}</b></p>
  <p>Первая победа за день на каждом уровне бота <b>+{coins.bot}</b></p>
  <small>За {coins.revive} монет можно продолжить бесконечную тренировку один раз за партию. Также монеты можно потратить на оформление в магазине.</small>
 </details>
}
export function ContinueRun({balance,used,busy,buy,retry}:{balance:number|null;used?:boolean;busy:boolean;buy:()=>void;retry:boolean}){
 const short=balance!==null&&balance<coins.revive&&!retry;
 return <div className="second-chance">
  <small><Gold value={balance}/> · {used?'Второй шанс использован':short?'Не хватает '+(coins.revive-balance!)+' монет':'Очистить центр 4 × 4 и сохранить очки'}</small>
  {!used&&<button className="secondary" disabled={busy||short} onClick={buy}>{busy?'Проверяем…':retry?'Повторить запрос':'Второй шанс'} · <Gold value={coins.revive}/></button>}
 </div>
}
