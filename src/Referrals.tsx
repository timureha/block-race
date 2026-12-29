import {useEffect,useState} from 'react';
import {Copy,Gift,Share2} from 'lucide-react';
import {coins} from './prices';
import {android} from './android';
import './referrals.css';

type Info={code:string;count:number;used:boolean};
function normalize(value:string){
 const text=value.trim();
 try{return (new URL(text).searchParams.get('ref')??'').toUpperCase()}
 catch{return text.toUpperCase().replace(/[ -]/g,'')}
}
async function request(id:string,code?:string):Promise<Info>{
 const res=await fetch('/api/wallet',{method:'POST',headers:{authorization:'Bearer '+id,'Content-Type':'application/json'},
  body:JSON.stringify({action:code===undefined?'referrals':'redeem-referral',code}),signal:AbortSignal.timeout(12000)});
 const data=await res.json();
 if(!res.ok||!data.code)throw Error(data.error||'Не удалось получить данные.');
 return data;
}
export function Referrals({id,back}:{id:string;back:()=>void}){
 const [info,setInfo]=useState<Info>(),[busy,setBusy]=useState(false),[message,report]=useState(''),[retry,reload]=useState(0);
 const [code,change]=useState(()=>normalize(new URLSearchParams(location.search).get('ref')??''));
 const [paid,success]=useState(false);
 const link=(android?'https://block-race-5mwu.onrender.com':location.origin)+'/?ref='+info?.code;
 useEffect(()=>{
  if(!id)return;
  let alive=true;
  request(id).then(data=>{if(alive)setInfo(current=>current?.used&&!data.used?current:data)}).catch(()=>{if(alive&&!info)report('Проверь подключение и попробуй ещё раз.')});
  return()=>{alive=false};
 },[id,retry]);
 useEffect(()=>{
  if(!info)return;
  const refresh=()=>{if(!document.hidden)reload(n=>n+1)};
  window.addEventListener('focus',refresh);
  const timer=setInterval(refresh,15000);
  return()=>{clearInterval(timer);window.removeEventListener('focus',refresh)};
 },[!!info]);
 useEffect(()=>{
  if(info?.count)window.dispatchEvent(new Event('coins-earned'));
 },[info?.count]);
 async function copy(value:string){
  try{await navigator.clipboard.writeText(value);report(value===link?'Ссылка скопирована':'Код скопирован')}
  catch{report('Выдели и скопируй код вручную.')}
 }
 async function activate(){
  if(busy||!info||info.used)return;
  setBusy(true);report('');
  try{
   const updated=await request(id,code);
   setInfo(updated);success(true);window.dispatchEvent(new Event('coins-earned'));
   const url=new URL(location.href);url.searchParams.delete('ref');history.replaceState(null,'',url);
  }catch(e){report(e instanceof Error&&!(e instanceof TypeError)?e.message:'Проверь подключение и повтори попытку.')}
  finally{setBusy(false)}
 }
 return <div className="referrals">
  <button className="text-button" onClick={back}>← Профиль</button>
  <h2>Пригласи друга</h2>
  <p>Когда друг активирует ваш код, каждый из вас получит <b>{coins.referral} монет</b>.</p>
  {!info&&!message&&<p>Загружаем код…</p>}
  {info&&<>
   <section className="ref-gift">
    <strong><Gift size={18}/> Ваш код</strong>
    <button className="ref-code" onClick={()=>copy(info.code)} aria-label="Скопировать код"><code>{info.code}</code><Copy size={16}/></button>
    <button className="primary" onClick={()=>copy(link)}>Скопировать ссылку</button>
    {typeof navigator.share==='function'&&<button className="secondary" onClick={()=>navigator.share({title:'Block Race',text:'Введи мой код '+info.code+' в Block Race — получим по '+coins.referral+' монет!',url:link}).catch(e=>{if(e.name!=='AbortError')void copy(link)})}><Share2 size={16}/> Поделиться</button>}
    <small>Приглашено друзей · {info.count}　+{coins.referral} монет за нового друга</small>
   </section>
   {info.used?<p role="status">{paid?'Готово! Вы оба получили по '+coins.referral+' монет.':'Вы уже активировали код друга.'}</p>:
   <form onSubmit={e=>{e.preventDefault();void activate()}}>
    <label htmlFor="ref-input">Код друга</label>
    <input id="ref-input" value={code} onChange={e=>{change(normalize(e.target.value));report('')}} disabled={busy} placeholder="Вставь код или ссылку" autoComplete="off" spellCheck={false}/>
    <small>Можно активировать один чужой код за всё время.</small>
    <button className="secondary" disabled={busy||!code} type="submit">{busy?'Проверяем…':'Активировать · +'+coins.referral+' монет'}</button>
   </form>}
  </>}
  {message&&<p role="status">{message}</p>}
  {!info&&message&&<button className="secondary" onClick={()=>{report('');reload(retry+1)}}>Повторить</button>}
 </div>
}
