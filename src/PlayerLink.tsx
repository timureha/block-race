import {Spectator,PersonalStats,type DuelStats} from './Spectator';
import {AverageAccuracy,type AccuracyProfile} from './Accuracy';
import {Honors} from './Showcase';
import type {Showcase} from './profileAwards';
import {MessageButton} from './DirectChat';
import {Viewer} from './Viewer';
import {useContext} from 'react';
import {Level} from './Level';
import {useSocial,friendship,activities} from './friends';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Face,ProfileTop} from './Avatar';
import {X,Star,Share2,Copy} from 'lucide-react';
import {Rank} from './Rank';
import {badges} from './Progress';

export type Participant={self?:number|boolean;name:string;publicId:string};
type Profile=AccuracyProfile & {showcase?:Showcase;xp:number;frame?:string;friends:Participant[];name:string;rating:number;wins:number;losses:number;draws:number;
 endlessBest:number;badges:number;rankedWins:number;
 headToHead?:DuelStats[];versus:null|{matches:number;wins:number;losses:number;draws:number}};

export function SharedProfile({viewer,countdown}:{viewer:string;countdown:number}){
 const [key,setKey]=useState(()=>/^#player=([a-f0-9]{64})$/.exec(location.hash)?.[1]);
 useEffect(()=>{
  const openProfile=()=>{
   const next=/^#player=([a-f0-9]{64})$/.exec(location.hash)?.[1];
   if(next)setKey(next);
  };
  window.addEventListener('hashchange',openProfile);
  return()=>window.removeEventListener('hashchange',openProfile);
 },[]);
 useEffect(()=>{
  if(!key)return;
  if(location.hash==='#player='+key)history.replaceState(null,'',location.pathname+location.search);
  if(countdown>0&&countdown<=5)setKey(undefined);
 },[key,countdown]);
 return key?createPortal(<PlayerCard key={key} viewer={viewer} player={{name:'Профиль игрока',publicId:key}} close={()=>setKey(undefined)}/>,document.body):null;
}

export function ShareProfile({publicId}:{publicId?:string}){
 const [status,setStatus]=useState('');
 if(!publicId||!/^[a-f0-9]{64}$/.test(publicId))return null;
 const url=location.origin+'/#player='+publicId;
 async function share(copy:boolean){
  setStatus('');
  try{
   if(!copy&&navigator.share){await navigator.share({title:'Мой профиль в Block Race',url});return}
   await navigator.clipboard.writeText(url);
   setStatus('Ссылка скопирована');
  }catch(e){if((e as Error).name!=='AbortError')setStatus(url)}
 }
 return <div className="share-profile">
  <button className="secondary" onClick={()=>share(false)}><Share2 size={16}/>Поделиться профилем</button>
  <button className="icon" aria-label="Скопировать ссылку на профиль" title="Скопировать ссылку" onClick={()=>share(true)}><Copy size={17}/></button>
  {status===url?<input readOnly aria-label="Ссылка на профиль" value={url} onFocus={e=>e.target.select()}/>:status&&<small role="status">{status}</small>}
 </div>
}

export function PlayerLink({viewer,player}:{viewer:string;player:Participant}){
 const [open,setOpen]=useState(false);
 const viewerId=useContext(Viewer);
 const label=player.self||viewerId&&viewerId===player.publicId?'Вы':player.name;
 if(!player.publicId)return <b>{label}</b>;
 return <><button type="button" className="player-link" aria-label={label==='Вы'?'Ваш профиль':'Профиль игрока '+label} onClick={()=>setOpen(true)}>
  <Face mini name={player.name} player={player.publicId}/><span>{label}</span>
 </button>{open&&createPortal(<PlayerCard viewer={viewer} player={player} close={()=>setOpen(false)}/>,document.body)}</>
}

function PlayerCard({viewer,player,close}:{viewer:string;player:Participant;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [data,setData]=useState<Profile|null>(null),[error,setError]=useState('');
 const [attempt,retry]=useState(0);
 useEffect(()=>{
  const el=dialog.current!;
  el.showModal();
  return()=>el.close();
 },[]);
 useEffect(()=>{
  const controller=new AbortController();
  setError('');
  fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+viewer},
   body:JSON.stringify({action:'public-profile',publicId:player.publicId}),
   signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])})
   .then(async r=>{const d=await r.json();if(r.status===404){setError('Профиль недоступен. Попроси игрока снова открыть игру.');return}if(!r.ok)throw Error();setData(d)})
   .catch(()=>{if(!controller.signal.aborted)setError('Не удалось открыть профиль')});
  return()=>controller.abort();
 },[viewer,player.publicId,attempt]);
 const social=useSocial();
 const relation=social.contacts.find(c=>c.publicId===player.publicId);
 const offlineInvite=!!(relation?.sent&&relation.received&&relation.push);
 const saved=!!relation?.sent;
 const online=social.players.find(p=>p.friendId===player.publicId);
 const [message,setMessage]=useState('');
 useEffect(()=>{
  const error=(e:Event)=>setMessage((e as CustomEvent).detail);
  window.addEventListener('friend-error',error);
  return()=>window.removeEventListener('friend-error',error);
 },[]);
 const versus=data?.versus;
 const earned=badges.filter((_,i)=>data&&data.badges&(1<<i));
 return <dialog className="modal player-card" aria-label="Профиль игрока" ref={dialog} onCancel={close} onClick={e=>{
  e.stopPropagation();
  const rect=e.currentTarget.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)close();
 }}>
  <button className="close icon" aria-label="Закрыть профиль" onClick={close}><X size={20}/></button>
  <ProfileTop player={player.publicId} frame={data?.frame??'none'} name={data?.name??player.name}/>
  {error?<><p role="alert">{error}</p><button className="secondary" onClick={()=>retry(attempt+1)}>Повторить</button></>:!data?<p role="status">Загружаем профиль…</p>:<>
   {data.showcase&&<Honors value={data.showcase}/>}
   <div className="public-rank"><strong>{data.rating.toLocaleString('ru')} Эло</strong><Rank rating={data.rating}/></div>
   {data.xp!=null&&<Level xp={data.xp}/>}<AverageAccuracy data={data}/>
   <div className="profile-numbers">
    <div><b>★ {data.endlessBest.toLocaleString('ru')}</b>Бесконечная игра</div>
    <div><b>{data.wins+data.losses+data.draws?Math.round(100*data.wins/(data.wins+data.losses+data.draws))+'%':'—'}</b>Побед в рейтинге</div>
    <div><b>{data.rankedWins}</b>Серия в рейтинге</div>
    <div><b>{data.wins+data.losses+data.draws}</b>Рейтинговых игр</div>
   </div>
   <p>На рейтинг · {data.wins} побед · {data.losses} поражений · {data.draws} ничьих</p>
   {versus&&saved&&!!relation?.received&&<Spectator key={player.publicId} viewer={viewer} peer={player.publicId}/>}
   {versus&&saved&&!!relation?.received&&<MessageButton peer={player} count={relation.unread}/>}
   {versus&&<button type="button" className="secondary friend-action" aria-pressed={saved} onClick={()=>friendship(viewer,player.publicId,!saved)}>
    <Star size={16} fill={saved?'currentColor':'none'}/>{saved?(relation?.received?'Убрать из друзей':'Отменить заявку'):relation?.received?'Принять заявку':'Добавить в друзья'}
   </button>}
   {online&&<small>{activities[online.activity??'']??'Онлайн'}</small>}
   {message&&<p role="status">{message}</p>}
   {versus&&<button className="primary" disabled={!(online?.invitable??online?.available??offlineInvite)||!social.invite} onClick={()=>{close();social.invite?.(player.publicId)}}>{!online?offlineInvite?'Пригласить офлайн':'Не в сети':!(online.invitable??online.available)?'Игрок занят':!social.invite?'Приглашения недоступны':'Пригласить в матч'}</button>}
   <FriendList viewer={viewer} friends={data.friends}/>
   {versus&&<section className="versus-score"><b>Ваши дуэли</b>{versus.matches?<p>Ваши победы — {versus.wins} · Поражения — {versus.losses} · Ничьи — {versus.draws}</p>:<p>Вы ещё не играли друг против друга.</p>}{data.headToHead&&<PersonalStats rows={data.headToHead}/>}</section>}
   <h3>Достижения · {earned.length} / {badges.length}</h3>
   <div className="public-badges">{earned.map(([name,task])=><span key={name} title={task}>★ {name}</span>)}</div>
  </>}
 </dialog>
}

export function FriendList({viewer,friends}:{viewer:string;friends?:Participant[]}){
 const {contacts,players}=useSocial();
 const list=friends??contacts.filter(c=>c.sent&&c.received);
 return <details className="social-list"><summary>Друзья · {list.length}</summary>
 {list.length===0&&<small>Пока нет взаимных друзей</small>}
 {list.map(p=>{
  const live=players.find(v=>v.friendId===p.publicId);
  return <div key={p.publicId}><PlayerLink viewer={viewer} player={p}/><small>{live?activities[live.activity??'']??'Онлайн':'Не в сети'}</small></div>
 })}
 </details>
}
