import {badgeCount} from './badgeCount';
import {Mini} from './Avatar';
import {notify} from './notifications';
import {MessageButton} from './DirectChat';
import {useSocial,friendship,publish,receiveSocial,activities,type Social} from './friends';
import {PlayerLink} from './PlayerLink';
import {useEffect,useRef,useState} from 'react';
import {Modifiers,initialMods,modName} from './Modifiers';
import {createPortal} from 'react-dom';
import {Users,X,Search,Star,UserCheck} from 'lucide-react';

type Player={activity?:string;id:string;friendId:string;name:string;available:boolean;invitable?:boolean};
type Invitation={id:string;publicId?:string;direction:'incoming'|'outgoing';name:string;recipient?:string;botSize?:number;botLevel?:string;coop?:boolean;teamBattle?:boolean;royale?:boolean;race?:boolean;gold?:boolean;attack?:boolean;ranked:boolean;mode:'score'|'time'|'endless';target:number;duration:number;expires:number;status:'pending'|'accepted'|'declined'|'cancelled'|'expired';code?:string};
type Snapshot={past?:(Invitation&{at:number;publicId:string})[];social?:Social;quickMatch?:{status:'searching'|'matched';code?:string;since?:number;range?:number;ranked?:boolean}|null;serverTime:number;players:Player[];invitations:Invitation[]};
type Props={switching:boolean;onPrepareInvitation:()=>Promise<boolean>;activity:string;id:string;name:string;available:boolean;roomCode:string;inviteRoom?:{botSize?:number;botLevel?:string;coop?:boolean;teamBattle?:boolean;royale?:boolean;race?:boolean;gold?:boolean;attack?:boolean;ranked?:boolean;mode?:'score'|'time'|'endless';target:number;duration?:number};open:boolean;onOpen:()=>void;onBack:()=>void;onClose:()=>void;onMatch:(code:string)=>Promise<void>;onSearching:(value:boolean)=>void;onPrepareSearch:()=>Promise<void>;onNotice:(message:string)=>void};
const rules=(i:Pick<Invitation,'royale'|'mode'|'duration'|'target'>)=>i.royale?'Выбывание каждые 30 сек':i.mode==='endless'?'Общее поле · без цели и таймера':i.mode==='time'?`${i.duration} сек · больше очков`:`До ${i.target.toLocaleString('ru')} очков`;
const kindName=(i:{botSize?:number;botLevel?:string;coop?:boolean;teamBattle?:boolean;royale?:boolean;race?:boolean;gold?:boolean;attack?:boolean;ranked?:boolean})=>i.botSize?'Против ботов '+i.botSize+'×'+i.botSize+' · '+(i.botLevel==='hard'?'Сложный':i.botLevel==='easy'?'Лёгкий':'Средний')+(i.attack?' ❄':'')+(i.gold?' ★':''):i.coop?'Товарищество':i.teamBattle?'Командный бой':i.royale?'Королевская битва':i.race?'Гонка':i.attack||i.gold?modName(i):i.ranked?'Рейтинговая дуэль':'Дружеская дуэль';

export function Lobby(props:Props){
 const [state,setState]=useState<Snapshot>({serverTime:0,players:[],invitations:[]}),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[selected,setSelected]=useState<Player|null>(null),[inviteOpen,setInviteOpen]=useState(false);
 const [mods,setMods]=useState(initialMods);
 const [kind,setKind]=useState<'friendly'|'attack'|'ranked'|'royale'|'race'|'team'|'coop'>('friendly'),[mode,setMode]=useState<'score'|'time'>('score'),[target,setTarget]=useState(1000),[duration,setDuration]=useState(60),[quickRanked,setQuickRanked]=useState(false);
 const latest=useRef(props);latest.current=props;
 const tab=useRef(Math.random().toString(36).slice(2));
 const requestInFlight=useRef(false),joining=useRef(false),handled=useRef(new Set<string>()),seenIncoming=useRef(new Set<string>());
 async function request(body:object){const p=latest.current;const response=await fetch('/api/lobby',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+p.id},body:JSON.stringify({...body,tab:tab.current,visible:document.visibilityState==='visible'}),signal:AbortSignal.timeout(8000)});const result=await response.json() as Snapshot & {error?:string};if(!response.ok)throw Error(result.error||'Не удалось связаться с игроками');return result;}
 async function receive(data:Snapshot){
  if(data.social)receiveSocial(latest.current.id,data.social);
  publish({players:data.players});
  for(const i of [...(data.past??[]),...data.invitations]){
   const incoming=i.direction==='incoming';
   const label=i.status==='pending'?(incoming?'Приглашение от':'Приглашение для'):({accepted:'Принято',declined:'Отклонено',cancelled:'Отменено',expired:'Время истекло'})[i.status];
   notify(latest.current.id,'invite-'+i.id+i.status,label+' · '+i.name+' · '+kindName(i),('at' in i?Number(i.at):Date.now()),'publicId' in i?{publicId:String(i.publicId),name:i.name}:undefined,incoming&&i.status==='pending');
  }
  setState(data);setConnected(true);latest.current.onSearching(!!data.quickMatch);
  const incoming=data.invitations.filter(i=>i.direction==='incoming'&&i.status==='pending'&&!seenIncoming.current.has(i.id));
  if(incoming.length){incoming.forEach(i=>seenIncoming.current.add(i.id));if(latest.current.available){setSelected(null);setInviteOpen(true);latest.current.onClose();}}
  if(data.quickMatch?.status==='matched'&&data.quickMatch.code){if(joining.current)return;joining.current=true;try{await latest.current.onMatch(data.quickMatch.code);await request({action:'search-ack'});latest.current.onSearching(false);setState(s=>({...s,quickMatch:null}));}catch(e){latest.current.onNotice((e as Error).message)}finally{joining.current=false}return;}
  for(const invitation of data.invitations){
   if(invitation.status==='pending'||handled.current.has(invitation.id))continue;
   if(invitation.status==='accepted'&&invitation.code){if(joining.current)continue;joining.current=true;try{await latest.current.onMatch(invitation.code);handled.current.add(invitation.id);setSelected(null);setInviteOpen(false);await request({action:'ack',invite:invitation.id});}catch(e){latest.current.onNotice((e as Error).message)}finally{joining.current=false}}
   else{handled.current.add(invitation.id);if(invitation.direction==='outgoing')latest.current.onNotice(invitation.status==='declined'?'Игрок отклонил приглашение':invitation.status==='expired'?'Время приглашения истекло':'Приглашение отменено');void request({action:'ack',invite:invitation.id}).catch(()=>{});}
  }
 }
 async function heartbeat(){if(!latest.current.id||requestInFlight.current)return;requestInFlight.current=true;try{const p=latest.current;await receive(await request({action:'heartbeat',activity:p.activity,name:p.name,available:p.available,room:p.roomCode}));}catch{setConnected(false);publish({players:[],invite:null})}finally{requestInFlight.current=false}}
 useEffect(()=>{if(!props.id)return;void heartbeat();const timer=setInterval(()=>void heartbeat(),3000);const hide=()=>{void fetch('/api/push',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json',authorization:'Bearer '+props.id},body:JSON.stringify({action:'hidden',tab:tab.current})}).catch(()=>{})};
 const visible=()=>document.visibilityState==='visible'?void heartbeat():hide();
 document.addEventListener('visibilitychange',visible);
 return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visible);hide()}},[props.id]);
 useEffect(()=>{void heartbeat()},[props.available,props.roomCode,props.name,props.activity]);
 async function act(action:string,invite?:string){if(busy)return;setBusy(true);try{const payload=action==='invite'?{action,to:selected?.id,attack:kind==='attack'&&mods.attack,gold:kind==='attack'&&mods.gold,ranked:kind==='ranked',coop:kind==='coop',teamBattle:kind==='team',royale:kind==='royale',race:kind==='race'||kind==='royale',room:props.inviteRoom?props.roomCode:undefined,mode,target,duration}:{action,invite};
  if(action==='accept'||(action==='invite'&&!props.inviteRoom)){
   if(!props.available){
    await request({...payload,checkOnly:true});
    if(latest.current.roomCode!==props.roomCode||!await latest.current.onPrepareInvitation())return;
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   }
   await request({action:'heartbeat',available:true,name:props.name,activity:'solo',room:''});
  }
  await receive(await request(payload));if(action==='invite')setSelected(null);if(action==='decline'||action==='cancel')setInviteOpen(false);}catch(e){props.onNotice((e as Error).message);void heartbeat()}finally{setBusy(false)}}
 async function quick(action:'search-start'|'search-cancel'){if(busy)return;setBusy(true);try{if(action==='search-start'){await props.onPrepareSearch();await request({action:'heartbeat',name:props.name,available:true,room:''})}const data=await request({action,ranked:quickRanked});await receive(data);if(action==='search-start'&&data.quickMatch?.status==='searching')props.onClose();}catch(e){props.onNotice((e as Error).message)}finally{setBusy(false)}}
 const pending=state.invitations.filter(i=>i.status==='pending'),incoming=pending.filter(i=>i.direction==='incoming'),outgoing=pending.find(i=>i.direction==='outgoing');
 const canInvite=!state.quickMatch&&!props.switching;
 const blocked=(playerId:string)=>!!outgoing&&!props.inviteRoom?.race&&!props.inviteRoom?.teamBattle&&!props.inviteRoom?.coop||pending.some(i=>i.direction==='outgoing'&&i.recipient===playerId);
 const [friendsOnly,setFriendsOnly]=useState(false);
 const {contacts}=useSocial();
 const unread=contacts.reduce((sum,c)=>sum+(c.sent&&c.received?c.unread??0:0),0);
 const incomingFriends=new Set(contacts.filter(c=>c.received&&!c.sent).map(c=>c.publicId));
 const friendLabel=(key:string)=>incomingFriends.has(key)?'Принять заявку':contacts.some(c=>c.publicId===key&&c.sent)?(Object.hasOwn(friends,key)?'Убрать из друзей':'Отменить заявку'):'В друзья';
 const friends=Object.fromEntries(contacts.filter(p=>p.sent&&p.received).map(p=>[p.publicId,p.name]));
 useEffect(()=>{
  publish({invite:canInvite&&connected?(key:string)=>{
   const p=state.players.find(v=>v.friendId===key);
   const friend=state.social?.contacts.find(c=>c.publicId===key&&c.sent&&c.received&&c.push);
   if(p&&(p.invitable??p.available)&&!blocked(p.id))choosePlayer(p);
   else if(!p&&friend&&!blocked('friend:'+key))choosePlayer({id:'friend:'+key,name:friend.name,friendId:key,available:true});
   else props.onNotice('Игрок занят или уже приглашён');
  }:null});
 },[state,canInvite,connected]);
 useEffect(()=>{
  const error=(e:Event)=>latest.current.onNotice((e as CustomEvent).detail);
  window.addEventListener('friend-error',error);
  return()=>window.removeEventListener('friend-error',error);
 },[]);
 const online=new Map(state.players.map(p=>[p.friendId,p]));
 const list=friendsOnly?Object.entries(friends).map(([friendId,name])=>online.get(friendId)??{id:'friend:'+friendId,friendId,name,available:!!contacts.find(c=>c.publicId===friendId)?.push}):state.players;
 const players=list.filter(p=>p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).sort((a,b)=>Number(b.available)-Number(a.available)||Number(!!b.id)-Number(!!a.id)||a.name.localeCompare(b.name));
 function choosePlayer(p:Player){setSelected(p);setInviteOpen(true);props.onClose()}
 useEffect(()=>{
  const show=()=>{setSelected(null);setInviteOpen(true);latest.current.onClose();void heartbeat()};
  window.addEventListener('show-invite',show);
  return()=>window.removeEventListener('show-invite',show);
 },[]);
 function closeInvite(){setInviteOpen(false);setSelected(null)}
 function inviteCard(i:Invitation){return <article className="invite-card" key={i.id}><b><Mini p={i}/>{i.direction==='incoming'?`${i.name} приглашает`:`Приглашение: ${i.name}`}</b><span>{kindName(i)}{i.ranked?' · рейтинг':''}</span><span>{rules(i)}{i.attack&&" · Линия уменьшает бонусы соперника вдвое на 3 хода"}{i.gold&&" · Очисти звезду за 5 секунд для бонуса"}</span><small>Действует ещё {Math.max(0,Math.ceil((i.expires-state.serverTime)/1000))} сек</small>{i.direction==='incoming'?<div className="inline-actions"><button className="primary" disabled={busy||props.switching} onClick={()=>act('accept',i.id)}>Принять</button><button className="secondary" disabled={busy} onClick={()=>act('decline',i.id)}>Отклонить</button></div>:<button className="text-button" disabled={busy} onClick={()=>act('cancel',i.id)}>Отменить приглашение</button>}</article>}
 const invitePanel=selected?<><h2>Приглашение в игру</h2><p>Игрок: <b><Mini p={{name:selected.name,publicId:selected.friendId}}/>{selected.name}</b></p>{props.inviteRoom?<p>Ваша комната · {kindName(props.inviteRoom)} · {rules({mode:props.inviteRoom.mode??'score',target:props.inviteRoom.target,duration:props.inviteRoom.duration??60})}</p>:<><div className="targets"><button className={kind==='friendly'?'chosen':''} onClick={()=>setKind('friendly')}>Дружеская</button><button className={kind==='attack'?'chosen':''} onClick={()=>setKind('attack')}>С модификациями</button><button className={kind==='ranked'?'chosen':''} onClick={()=>setKind('ranked')}>На рейтинг</button><button className={kind==='race'?'chosen':''} onClick={()=>setKind('race')}>Гонка</button><button className={kind==='royale'?'chosen':''} onClick={()=>setKind('royale')}>Королевская битва</button><button className={kind==='team'?'chosen':''} onClick={()=>setKind('team')}>Команды</button><button className={kind==='coop'?'chosen':''} onClick={()=>setKind('coop')}>Товарищество</button></div><p>{kind==='coop'?'Общее поле и счёт. Игра начинается, когда все готовы.':kind==='team'?'Две равные команды до пяти человек. Все подтверждают готовность.':kind==='royale'?'До 25 участников вместе с ботами. Выбывание каждые 30 секунд.':kind==='race'?'До 10 друзей. Все подтверждают готовность.':kind==='attack'?'Выбери одно или оба правила. Без рейтинга.':kind==='ranked'?'Победа +25–50 · поражение от −25 до −35 · ничья 0':'Матч не влияет на рейтинг'}</p>{kind==='attack'&&<Modifiers value={mods} onChange={setMods}/>}{kind!=='coop'&&kind!=='royale'&&<><div className="targets"><button className={mode==='score'?'chosen':''} onClick={()=>setMode('score')}>До очков</button><button className={mode==='time'?'chosen':''} onClick={()=>setMode('time')}>На время</button></div><div className="targets">{(mode==='score'?[1000,3000,5000,10000]:[30,60,120]).map(n=><button key={n} className={(mode==='score'?target:duration)===n?'chosen':''} onClick={()=>mode==='score'?setTarget(n):setDuration(n)}>{mode==='score'?n.toLocaleString('ru'):n+' сек'}</button>)}</div></>}</>}<button className="primary" disabled={busy||(!props.inviteRoom&&kind==='attack'&&!mods.attack&&!mods.gold)||!canInvite||blocked(selected.id)||!connected||(!selected.id.startsWith('friend:')&&!state.players.some(p=>p.id===selected.id&&(p.invitable??p.available)))} onClick={()=>act('invite')}>{busy?'Отправляем…':'Отправить приглашение'}</button></>:<><h2>Приглашения</h2>{pending.map(inviteCard)}</>;
 return <>
  <button className="nav-button mode-nav-button online-button play-hub" aria-label="Играть" title="Играть · игроки онлайн" onClick={props.onOpen}><span>{state.quickMatch?'Поиск…':'Играть'}</span><b><Users size={13}/>{state.quickMatch?'◌':connected?state.players.length:'…'}</b>{unread>0?<sup className="nav-count" aria-label={'Непрочитанных сообщений: '+unread}>{badgeCount(unread)}</sup>:incoming.length>0&&<i className="notification-dot"/>}</button>
  {!inviteOpen&&!state.quickMatch&&pending.length>0&&<button className="invite-notification" onClick={()=>{setSelected(null);setInviteOpen(true);props.onClose()}} aria-live="polite"><Mini p={incoming[0]}/>{incoming.length?`${incoming[0].name} приглашает в игру`:'Приглашение отправлено · ждём ответа'} <b>Открыть</b></button>}
  {props.open&&createPortal(<div className="modal-backdrop" onClick={props.onBack}><section className="modal lobby-modal" role="dialog" aria-modal="true" aria-label="Игроки онлайн" onClick={e=>e.stopPropagation()}><button className="close icon" aria-label="Закрыть список игроков" onClick={props.onBack}><X/></button><h2>Игроки онлайн <small>{connected?state.players.length:'…'}</small></h2>
   {!connected?<p role="status">Подключаемся к игрокам…</p>:<p className="lobby-description">Звёздочка отправляет заявку. Дружба станет взаимной после ответа.</p>}

   <div className="targets friend-tabs">{['Онлайн','Друзья · '+Object.keys(friends).length+(unread?' ✉ '+unread:'')].map((label,i)=><button key={i} className={friendsOnly===!!i?'chosen':''} onClick={()=>{setFriendsOnly(!!i);setQuery('')}}>{label}</button>)}</div>
   {(!friendsOnly||state.quickMatch)&&<section className="quick-search"><h3>Быстрый поиск</h3><p>Дуэль на 60 секунд с близким по рейтингу соперником. Пока ждёшь, можно тренироваться.</p>{state.quickMatch?<><p role="status">{state.quickMatch.status==='matched'?'Соперник найден! Подключаемся…':`Поиск: ${Math.max(0,Math.floor((state.serverTime-(state.quickMatch.since??state.serverTime))/1000))} сек · рейтинг ±${state.quickMatch.range}`}</p><button className="secondary" disabled={busy||state.quickMatch.status==='matched'} onClick={()=>quick('search-cancel')}>Отменить поиск</button></>:<><div className="targets"><button className={!quickRanked?'chosen':''} onClick={()=>setQuickRanked(false)}>Дружеская</button><button className={quickRanked?'chosen':''} onClick={()=>setQuickRanked(true)}>На рейтинг</button></div><p>{quickRanked?'Победа +25–50 · поражение от −25 до −35 · ничья 0':'Матч не влияет на рейтинг'}</p><button className="primary" disabled={busy||!connected||!props.available} onClick={()=>quick('search-start')}>Найти соперника</button></>}</section>}
   {pending.length>0&&<button className="secondary" onClick={()=>{setSelected(null);setInviteOpen(true);props.onClose()}}>Приглашения · {pending.length}</button>}
   <label className="player-search"><Search size={17}/><input aria-label="Поиск игрока по имени" placeholder="Поиск по имени" maxLength={20} value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <div className="online-list">{connected&&players.length===0&&<p>{query?'По этому имени никого нет.':friendsOnly?'Здесь появятся взаимные друзья.':'Пока никого нет. Другу достаточно открыть сайт — он появится здесь.'}</p>}{connected&&players.map(p=><div className="online-player" key={p.friendId}><button className="friend-star" disabled={!p.friendId} aria-pressed={contacts.some(c=>c.publicId===p.friendId&&!!c.sent)} title={friendLabel(p.friendId)} aria-label={friendLabel(p.friendId)+' — '+p.name} onClick={()=>friendship(props.id,p.friendId,!contacts.some(c=>c.publicId===p.friendId&&c.sent))}>{incomingFriends.has(p.friendId)?<UserCheck size={18}/>:<Star size={18}/>}</button><span className={'presence-dot '+(p.id.startsWith('friend:')?'offline':p.available?'':'occupied')}/><div><PlayerLink viewer={props.id} player={{name:p.name,publicId:p.friendId}}/><small>{p.id.startsWith('friend:')?p.available?'Не в сети · push':'Не в сети':activities[p.activity??'']??(p.available?'Готов к игре':'В матче')}{contacts.some(c=>c.publicId===p.friendId&&c.received&&!c.sent)&&' · Входящая заявка'}</small></div>{Object.hasOwn(friends,p.friendId)&&<MessageButton compact peer={{name:p.name,publicId:p.friendId}} count={contacts.find(c=>c.publicId===p.friendId)?.unread}/>}<button className="secondary" disabled={busy||!canInvite||!(p.invitable??p.available)||blocked(p.id)} onClick={()=>choosePlayer(p)}>Пригласить</button></div>)}</div>
  </section></div>,document.body)}
  {inviteOpen&&(selected||pending.length>0)&&createPortal(<div className="modal-backdrop invitation-backdrop" onClick={closeInvite}><section className="modal invitation-modal" role="dialog" aria-modal="true" aria-label="Приглашение в игру" onClick={e=>e.stopPropagation()}><button className="close icon" aria-label="Закрыть приглашение" onClick={closeInvite}><X/></button>{invitePanel}</section></div>,document.body)}
 </>;
}
