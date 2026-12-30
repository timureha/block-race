import {badgeCount} from './badgeCount';
import {android,permission} from './android';
import {useEffect,useState} from 'react';
import {Bell} from 'lucide-react';
import {useSocial,friendship,activities} from './friends';
import {PlayerLink} from './PlayerLink';
import {enabled,inbox,read,write} from './notifications';

import {all,labels,preferences,registration,remote,durable,testPush,syncPush,type Category} from './push';

type Install=Event&{prompt:()=>Promise<void>};
let install:Install|null=null;
window.addEventListener('beforeinstallprompt',event=>{
 event.preventDefault();install=event as Install;window.dispatchEvent(new Event('install-ready'));
});
window.addEventListener('appinstalled',()=>{install=null;window.dispatchEvent(new Event('install-ready'))});

export function ModeCount({mode}:{mode:string}){
 const {players}=useSocial();
 const n=players.filter(p=>mode==='duels'?['create','bot','attack','ranked'].includes(p.activity??''):mode===p.activity).length;
 return <small className="mode-count">● Онлайн · {n}</small>
}

export function BellButton({id,open,click}:{id:string;open:boolean;click:()=>void}){
 useEffect(()=>{
  if(!id)return;
  if(!android)void registration().catch(()=>{});
  const update=()=>{if(enabled())void syncPush(id,true).catch(()=>{})};
  update();
  const timer=setInterval(update,15*60000);
  window.addEventListener('online',update);
  return()=>{clearInterval(timer);window.removeEventListener('online',update)};
 },[id]);
 const [unread,setUnread]=useState(0);
 useEffect(()=>{
  function update(){
   if(open)write('seen:'+id,Date.now());
   setUnread(inbox(id).filter(e=>e.at>read<number>('seen:'+id,0)).length);
  }
  update();window.addEventListener('inbox-update',update);window.addEventListener('storage',update);
  return()=>{window.removeEventListener('inbox-update',update);window.removeEventListener('storage',update)};
 },[open,id]);
 return <button className="icon bell" aria-label="Уведомления" onClick={click}><Bell size={18}/>{unread>0&&<small>{badgeCount(unread)}</small>}</button>
}

export function Inbox({id,daily}:{id:string;daily:()=>void}){
 const {contacts}=useSocial();
 const [on,setOn]=useState(enabled),[message,setMessage]=useState('');
 const [types,setTypes]=useState(preferences),[busy,setBusy]=useState(false);
 const [testing,setTesting]=useState(false);
 const [,refresh]=useState(0);
 useEffect(()=>{
  const update=()=>refresh(n=>n+1);
  window.addEventListener('inbox-update',update);
  window.addEventListener('push-status',update);
  window.addEventListener('install-ready',update);
  return()=>{window.removeEventListener('push-status',update);window.removeEventListener('inbox-update',update);window.removeEventListener('install-ready',update)};
 },[]);
 async function test(){
  setTesting(true);setBusy(true);setMessage('');
  try{
   const shown=await testPush(id);
   setMessage(shown?'Браузер подтвердил показ уведомления на этом устройстве.':'Сервис принял уведомление. Если оно не появилось, проверь разрешения и режим «Не беспокоить».');
  }catch(e){setMessage((e as Error).message||'Проверка недоступна. Попробуй позже.')}
  finally{setTesting(false);setBusy(false)}
 }
 async function save(next:Category[]){
  setBusy(true);setMessage('');
  try{
   await syncPush(id,true,next);write('push-types',next);setTypes(next);
   setMessage('Настройки сохранены');
  }catch{setMessage('Не удалось сохранить настройки. Проверь подключение.')}
  finally{setBusy(false)}
 }
 async function toggle(){
  setBusy(true);
  try{
   if(on){write('block-alerts',false);setOn(false);setMessage('');await syncPush(id,false);return}
   if(android){
    if(!await permission()){setMessage('Разреши уведомления в настройках Android для Block Race.');return}
    write('block-alerts',true);setOn(true);await syncPush(id,true);
    android.notifyGame('test','Уведомления включены');setMessage('');return;
   }
   if(!('Notification' in window)){setMessage('Браузер не поддерживает уведомления');return}
   const granted=await Notification.requestPermission();
   if(granted!=='granted'){setMessage('Разреши уведомления в настройках сайта');return}
   write('block-alerts',true);setOn(enabled());setMessage('');await syncPush(id,true);setMessage('Уведомления подключены');
  }catch{setMessage(enabled()?'Пока доступны только уведомления открытой вкладки. Попробуй подключиться снова.':'Не удалось обновить подписку. Проверь разрешения браузера.')}
  finally{setBusy(false)}
 }
 const items=inbox(id),requests=contacts.filter(c=>c.received&&!c.sent);
 return <><h2>Уведомления</h2>
  <button className="secondary" disabled={busy} onClick={toggle}>{android?(on?'Выключить уведомления Android':'Включить уведомления Android'):on?'Выключить уведомления браузера':'Включить уведомления браузера'}</button>
  <p role="status">{testing?'Отправляем пробное уведомление…':busy?'Обновляем подписку…':message||(android?'События игры приходят, пока приложение работает. Напоминание об испытании доступно и после закрытия.':on?remote?'Уведомления подключены.':'Фоновые уведомления пока не подключены.':'Разреши уведомления, чтобы получать приглашения вне игры.')}</p>
  {on&&remote&&<div className="push-check">
   <small>{durable?'Подписка сохраняется после перезапуска сервера.':'Подписка временная. После перезапуска сервера снова открой игру.'}</small>
   <button type="button" className="text-button" disabled={busy} onClick={test}>Проверить доставку</button>
  </div>}
  {on&&<details className="social-list"><summary>Какие уведомления получать</summary>
   <div className="push-types">{all.map(t=><label key={t}><input type="checkbox" disabled={busy} checked={types.includes(t)} onChange={()=>save(types.includes(t)?types.filter(v=>v!==t):[...types,t])}/>{labels[t]}</label>)}</div>
   {!android&&!remote&&<button disabled={busy} onClick={()=>save(types)}>Подключить заново</button>}
  </details>}
  {!android&&!matchMedia('(display-mode: standalone)').matches&&(install?<button className="secondary" onClick={()=>{void install?.prompt();install=null;refresh(n=>n+1)}}>Установить Block Race</button>:<details className="social-list"><summary>Как установить игру</summary><p>На iPhone и iPad открой игру в Safari, нажми «Поделиться» → «На экран Домой». Запусти игру с иконки и включи уведомления. На Android или компьютере выбери «Установить приложение» в меню браузера, если доступно.</p></details>)}
  {requests.length>0&&<h3>Заявки в друзья</h3>}
  {requests.map(p=><article className="notice" key={p.publicId}><PlayerLink viewer={id} player={p}/>
   <div className="targets"><button className="chosen" onClick={()=>friendship(id,p.publicId,true)}>Принять</button><button onClick={()=>friendship(id,p.publicId,false)}>Отклонить</button></div></article>)}
  <h3>Последние события</h3>
  {!items.length&&<p>Новых событий пока нет</p>}
  {items.map(e=><article className="notice" key={e.key}><b>{e.text}</b>
   <small>{new Date(e.at).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small>
   {e.person&&<PlayerLink viewer={id} player={e.person}/>}
   {e.key==='daily-'+new Date().toISOString().slice(0,10)&&<button className="text-button" onClick={daily}>Открыть испытание</button>}
  </article>)}
 </>
}
export function MyConnections({id}:{id:string}){
 const {contacts,players}=useSocial();
 const outgoing=contacts.filter(c=>c.sent&&!c.received);
 const legacy=Object.entries(read<Record<string,string>>('block-friends-v1',{})).filter(([key])=>!contacts.some(c=>c.publicId===key));
 return <>{outgoing.length>0&&<details className="social-list"><summary>Отправленные заявки · {outgoing.length}</summary>{outgoing.map(p=><div key={p.publicId}><PlayerLink viewer={id} player={p}/><button className="text-button" onClick={()=>friendship(id,p.publicId,false)}>Отменить</button></div>)}</details>}
 {legacy.length>0&&<details className="social-list"><summary>Прежние избранные · {legacy.length}</summary>{legacy.map(([publicId,name])=><div key={publicId}><PlayerLink viewer={id} player={{publicId,name}}/><small>{activities[players.find(p=>p.friendId===publicId)?.activity??'']}</small></div>)}</details>}</>
}
