import {useState} from 'react';
import {Ticket,Check,Lock,Coins} from 'lucide-react';
import {rewards,step,type PassState} from './pass';
import type {useWallet} from './Wallet';
import './pass.css';

export function PassButton({pass,open}:{pass:PassState|null;open:()=>void}){
 return <button className="nav-button pass-button" aria-label="Боевой пропуск" title="Боевой пропуск" onClick={open}>
  <Ticket size={18}/><span>Пропуск</span>{pass&&pass.level>pass.claimed&&<i className="notification-dot"/>}
 </button>
}
export function BattlePass({wallet}:{wallet:ReturnType<typeof useWallet>}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const {pass}=wallet;
 if(!pass)return <><h2>Боевой пропуск</h2>{wallet.error?<button className="secondary" onClick={()=>wallet.refresh()}>Повторить загрузку</button>:<p>Загружаем прогресс…</p>}</>;
 const {points,level,claimed}=pass;
 const total=rewards.slice(claimed,level).reduce((a,b)=>a+b,0);
 async function claim(){
  if(!total||busy)return;
  setBusy(true);setNotice('');
  try{
   const result=await wallet.request({action:'claim-pass'});
   if(!result.paid)throw Error();
   setNotice('Награды получены');
   window.dispatchEvent(new Event('coins-earned'));
  }catch{setNotice('Не удалось подтвердить получение. Попробуй ещё раз.')}
  finally{setBusy(false)}
 }
 return <div className="pass-panel">
  <h2>Боевой пропуск</h2>
  <div className="pass-hero">
   <small>Бесплатно · без срока действия</small>
   <strong>Уровень {level} из {rewards.length}</strong>
   <progress value={points} max={step*rewards.length} aria-label="Очки активности"/>
   <span>{level===rewards.length?'Все уровни открыты!':points+' из '+step*rewards.length+' очков · до уровня '+(level+1)+' ещё '+(step-points%step)}</span>
  </div>
  {!!total&&<button className="primary" disabled={busy} onClick={claim}>{busy?'Получаем…':'Забрать все награды · +'+total+' 🪙'}</button>}
  {notice&&<p role="status">{notice}</p>}
  {wallet.error&&<button className="secondary" onClick={()=>wallet.refresh()}>Обновить прогресс</button>}
  <details><summary>Как зарабатывать очки?</summary>
   <p>+1 за победу онлайн, достижение, участие в испытании дня или выполненное ежедневное задание. Первая победа над ботом за день на каждой сложности тоже даёт +1.</p>
   <p>+3 за каждое еженедельное задание. Каждые {step} очка открывают уровень. Всего можно получить {rewards.reduce((a,b)=>a+b,0)} монет.</p>
  </details>
  <ol>{rewards.map((value,i)=>{
   const status=i<claimed?'Получено':i<level?'Доступно':'Закрыто';
   return <li key={i} data-state={status} aria-label={'Уровень '+(i+1)+', '+value+' монет. '+status}>
    <small>{i+1} {i<claimed?<Check size={13}/>:i<level?<Ticket size={13}/>:<Lock size={11}/>}</small>
    <b><Coins size={14}/>{value}</b>
   </li>
  })}</ol>
 </div>
}
