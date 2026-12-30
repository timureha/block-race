import {badgeCount} from './badgeCount';
import {useLayoutEffect,useRef,useState} from 'react';
import {Ticket,Check,Lock,Coins,ChevronLeft,ChevronRight} from 'lucide-react';
import {rewards,step,type PassState} from './pass';
import type {useWallet} from './Wallet';
import './pass.css';

export function PassButton({pass,open}:{pass:PassState|null;open:()=>void}){
 const pending=pass?pass.level-pass.claimed:0;
 return <button className="nav-button pass-button" aria-label="Боевой пропуск" title="Боевой пропуск" onClick={open}>
  <Ticket size={18}/><span>Пропуск</span>{pending>0&&<sup className="nav-count" title={"Наград к сбору: "+pending}>{badgeCount(pending)}</sup>}
 </button>
}
export function BattlePass({wallet}:{wallet:ReturnType<typeof useWallet>}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const {pass}=wallet;
 const track=useRef<HTMLOListElement>(null);
 function center(smooth:boolean){
  const el=track.current,card=el?.querySelector<HTMLElement>('[aria-current]');
  if(el&&card)el.scrollTo({left:card.offsetLeft+(card.offsetWidth-el.clientWidth)/2,behavior:smooth?'smooth':'instant'});
 }
 function move(direction:number){
  const el=track.current;
  if(el)el.scrollBy({left:direction*122*Math.max(1,Math.floor(el.clientWidth/122)),behavior:'smooth'});
 }
 useLayoutEffect(()=>{center(false)},[pass?.level]);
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
   <span>{level===rewards.length?'Все уровни открыты!':points+' из '+step*rewards.length+' очков · осталось '+(step-points%step)}</span>
  </div>
  <div className="pass-controls">
   <button aria-label="Предыдущие награды" onClick={()=>move(-1)}><ChevronLeft size={19}/></button>
   <button onClick={()=>center(true)}>К моему уровню</button>
   <button aria-label="Следующие награды" onClick={()=>move(1)}><ChevronRight size={19}/></button>
  </div>
  <ol ref={track} tabIndex={0} aria-label="Дорожка наград">
   {rewards.map((value,i)=>{
    const status=i<claimed?'Получено':i<level?'Забрать':'Закрыто';
    const special=i===34||i===49;
    return <li key={i} data-state={status} aria-current={i===Math.max(0,level-1)?'step':undefined}>
     <span>Ур. {i+1}</span>
     {i===49?<i data-skin="pulsar"/>:i===34?<i className="lagoon-swatch"/>:<Coins size={27}/>}
     <b>+{value} 🪙</b>
     {special&&<small>{i===49?'Пульсар + титул':claimed<35&&wallet.owned.includes('lagoon')?'Ещё +50 🪙':'Лагуна'}</small>}
     {status==='Забрать'?<button disabled={busy} onClick={claim} title="Забрать все доступные награды">Забрать все</button>:<span>{i<claimed?<Check size={14}/>:<Lock size={12}/>}{status}</span>}
    </li>
   })}
  </ol>
  <div className="pass-special"><b>35</b><span>Тема «Лагуна» или 50 монет, если она уже есть.</span>
  <b>50</b><span>Скин «Пульсар» и титул «Повелитель звёзд». Выбери их в профиле.</span></div>
  {!!total&&<button className="primary" disabled={busy} onClick={claim}>{busy?'Получаем…':'Забрать все награды · +'+total+' 🪙'}</button>}
  {notice&&<p role="status">{notice}</p>}
  {wallet.error&&<button className="secondary" onClick={()=>wallet.refresh()}>Обновить прогресс</button>}
  <details><summary>Как зарабатывать очки?</summary>
   <p>+1 за победу онлайн, достижение, участие в испытании дня или выполненное ежедневное задание. Первая победа над ботом за день на каждой сложности тоже даёт +1.</p>
   <p>+3 за каждое еженедельное задание. Очки за задания начисляются при сборе награды. Каждые {step} очка открывают уровень. Всего можно получить {rewards.reduce((a,b)=>a+b,0)} монет.</p>
  </details>
 </div>
}
