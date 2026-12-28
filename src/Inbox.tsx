import {useEffect,useState} from 'react';
import {Bell} from 'lucide-react';
import {useSocial,friendship,activities} from './friends';
import {PlayerLink} from './PlayerLink';
import {enabled,inbox,read,write} from './notifications';

export function ModeCount({mode}:{mode:string}){
 const {players}=useSocial();
 const n=players.filter(p=>mode==='duels'?['create','bot','attack','ranked'].includes(p.activity??''):mode===p.activity).length;
 return <small className="mode-count">● Онлайн · {n}</small>
}

export function BellButton({id,open,click}:{id:string;open:boolean;click:()=>void}){
 const [unread,setUnread]=useState(0);
 useEffect(()=>{
  function update(){
   if(open)write('seen:'+id,Date.now());
   setUnread(inbox(id).filter(e=>e.at>read<number>('seen:'+id,0)).length);
  }
  update();window.addEventListener('inbox-update',update);window.addEventListener('storage',update);
  return()=>{window.removeEventListener('inbox-update',update);window.removeEventListener('storage',update)};
 },[open,id]);
 return <button className="icon bell" aria-label="Уведомления" onClick={click}><Bell size={18}/>{unread>0&&<small>{unread>9?'9+':unread}</small>}</button>
}

export function Inbox({id,daily}:{id:string;daily:()=>void}){
 const {contacts}=useSocial();
 const [on,setOn]=useState(enabled),[message,setMessage]=useState('');
 const [,refresh]=useState(0);
 useEffect(()=>{
  const update=()=>refresh(n=>n+1);
  window.addEventListener('inbox-update',update);
  return()=>window.removeEventListener('inbox-update',update);
 },[]);
 async function toggle(){
  try{
   if(on){write('block-alerts',false);setOn(false);setMessage('');return}
   if(!('Notification' in window)){setMessage('Браузер не поддерживает уведомления');return}
   const permission=await Notification.requestPermission();
   if(permission!=='granted'){setMessage('Разреши уведомления в настройках сайта');return}
   write('block-alerts',true);setOn(enabled());setMessage('');
  }catch{setMessage('Уведомления недоступны в этом браузере')}
 }
 const items=inbox(id),requests=contacts.filter(c=>c.received&&!c.sent);
 return <><h2>Уведомления</h2>
  <button className="secondary" onClick={toggle}>{on?'Выключить уведомления браузера':'Включить уведомления браузера'}</button>
  <p>{message||'Оповещения работают, пока сайт открыт и браузер обновляет вкладку.'}</p>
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
