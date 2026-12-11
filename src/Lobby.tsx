import {useEffect,useRef,useState} from 'react';
import {Users,X,Search} from 'lucide-react';

type Player={id:string;name:string;available:boolean};
type Invitation={id:string;direction:'incoming'|'outgoing';name:string;recipient?:string;coop?:boolean;teamBattle?:boolean;race?:boolean;ranked:boolean;mode:'score'|'time'|'endless';target:number;duration:number;expires:number;status:'pending'|'accepted'|'declined'|'cancelled'|'expired';code?:string};
type Snapshot={quickMatch?:{status:'searching'|'matched';code?:string;since?:number;range?:number;ranked?:boolean}|null;serverTime:number;players:Player[];invitations:Invitation[]};
type Props={id:string;name:string;available:boolean;roomCode:string;inviteRoom?:{coop?:boolean;teamBattle?:boolean;race?:boolean;ranked?:boolean;mode?:'score'|'time'|'endless';target:number;duration?:number};open:boolean;onOpen:()=>void;onClose:()=>void;onMatch:(code:string)=>Promise<void>;onSearching:(value:boolean)=>void;onPrepareSearch:()=>Promise<void>;onNotice:(message:string)=>void};
const rules=(i:Pick<Invitation,'mode'|'duration'|'target'>)=>i.mode==='endless'?'Общее поле · без цели и таймера':i.mode==='time'?`${i.duration} сек · больше очков`:`До ${i.target.toLocaleString('ru')} очков`;

export function Lobby(props:Props){
 const [state,setState]=useState<Snapshot>({serverTime:0,players:[],invitations:[]}),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[selected,setSelected]=useState<Player|null>(null);
 const [kind,setKind]=useState<'friendly'|'ranked'|'race'|'team'|'coop'>('friendly'),[mode,setMode]=useState<'score'|'time'>('score'),[target,setTarget]=useState(1000),[duration,setDuration]=useState(60);
 const [quickRanked,setQuickRanked]=useState(false);
 const latest=useRef(props);latest.current=props;
 const requestInFlight=useRef(false),joining=useRef(false),handled=useRef(new Set<string>());
 async function request(body:object){
  const p=latest.current;
  const response=await fetch('/api/lobby',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+p.id},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  const result=await response.json() as Snapshot & {error?:string};
  if(!response.ok)throw Error(result.error||'Не удалось связаться с игроками');
  return result;
 }
 async function receive(data:Snapshot){
  setState(data);setConnected(true);latest.current.onSearching(!!data.quickMatch);
  if(data.quickMatch?.status==='matched'&&data.quickMatch.code){
   if(joining.current)return;joining.current=true;
   try{await latest.current.onMatch(data.quickMatch.code);await request({action:'search-ack'});latest.current.onSearching(false);setState(s=>({...s,quickMatch:null}));}
   catch(e){latest.current.onNotice((e as Error).message);}
   finally{joining.current=false;}
   return;
  }
  for(const invitation of data.invitations){
   if(invitation.status==='pending'||handled.current.has(invitation.id))continue;
   if(invitation.status==='accepted'&&invitation.code){
    if(joining.current)continue;joining.current=true;
    try{await latest.current.onMatch(invitation.code);handled.current.add(invitation.id);setSelected(null);await request({action:'ack',invite:invitation.id});}
    catch(e){latest.current.onNotice((e as Error).message);}
    finally{joining.current=false;}
   }else{
    handled.current.add(invitation.id);
    if(invitation.direction==='outgoing')latest.current.onNotice(invitation.status==='declined'?'Игрок отклонил приглашение':invitation.status==='expired'?'Время приглашения истекло':'Приглашение отменено');
    void request({action:'ack',invite:invitation.id}).catch(()=>{});
   }
  }
 }
 async function heartbeat(){
  if(!latest.current.id||requestInFlight.current)return;
  requestInFlight.current=true;
  try{const p=latest.current;await receive(await request({action:'heartbeat',name:p.name,available:p.available,room:p.roomCode}));}
  catch{setConnected(false);}finally{requestInFlight.current=false;}
 }
 useEffect(()=>{if(!props.id)return;void heartbeat();const timer=setInterval(()=>void heartbeat(),3000);const visible=()=>{if(document.visibilityState==='visible')void heartbeat()};document.addEventListener('visibilitychange',visible);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',visible)}},[props.id]);
 useEffect(()=>{void heartbeat()},[props.available,props.roomCode,props.name]);
 async function act(action:string,invite?:string){
  if(busy)return;setBusy(true);
  try{await receive(await request(action==='invite'?{action,to:selected?.id,ranked:kind==='ranked',coop:kind==='coop',teamBattle:kind==='team',race:kind==='race',room:props.inviteRoom?props.roomCode:undefined,mode,target,duration}:{action,invite}));if(action==='invite')setSelected(null);}
  catch(e){props.onNotice((e as Error).message);void heartbeat();}finally{setBusy(false);}
 }
 async function quick(action:'search-start'|'search-cancel'){
  if(busy)return;setBusy(true);
  try{if(action==='search-start'){await props.onPrepareSearch();await request({action:'heartbeat',name:props.name,available:true,room:''});}const data=await request({action,ranked:quickRanked});await receive(data);if(action==='search-start'&&data.quickMatch?.status==='searching')props.onClose();}
  catch(e){props.onNotice((e as Error).message);}finally{setBusy(false);}
 }
 const pending=state.invitations.filter(i=>i.status==='pending'),incoming=pending.filter(i=>i.direction==='incoming'),outgoing=pending.find(i=>i.direction==='outgoing');
 const canInvite=!state.quickMatch&&(props.available||!!props.inviteRoom);
 const blocked=(playerId:string)=>!!outgoing&&!props.inviteRoom?.race&&!props.inviteRoom?.teamBattle||pending.some(i=>i.direction==='outgoing'&&i.recipient===playerId);
 const players=state.players.filter(p=>p.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).sort((a,b)=>Number(b.available)-Number(a.available)||a.name.localeCompare(b.name));
 function inviteCard(i:Invitation){return <article className="invite-card" key={i.id}><b>{i.direction==='incoming'?`${i.name} приглашает`:`Приглашение: ${i.name}`}</b><span>{i.coop?'Товарищество · по очереди':i.teamBattle?'Командный бой · без рейтинга':i.race?'Гонка · до 10 друзей':i.ranked?'Рейтинговая · +25 / −25':'Дружеская · без рейтинга'}</span><span>{rules(i)}</span><small>Действует ещё {Math.max(0,Math.ceil((i.expires-state.serverTime)/1000))} сек</small>{i.direction==='incoming'?<div className="inline-actions"><button className="primary" disabled={busy||!props.available} onClick={()=>act('accept',i.id)}>Принять</button><button className="secondary" disabled={busy} onClick={()=>act('decline',i.id)}>Отклонить</button></div>:<button className="text-button" disabled={busy} onClick={()=>act('cancel',i.id)}>Отменить приглашение</button>}</article>}
 return <>
  <button className="nav-button online-button" onClick={props.onOpen}><Users size={17}/><span>{state.quickMatch?'Поиск…':'Онлайн'}</span><b>{state.quickMatch?'◌':connected?state.players.length:'…'}</b>{incoming.length>0&&<i className="notification-dot"/>}</button>
  {!props.open&&!state.quickMatch&&pending.length>0&&<button className="invite-notification" onClick={props.onOpen} aria-live="polite">{incoming.length?`${incoming[0].name} приглашает в игру`:'Приглашение отправлено · ждём ответа'} <b>Открыть</b></button>}
  {props.open&&<div className="modal-backdrop" onClick={props.onClose}><section className="modal lobby-modal" role="dialog" aria-modal="true" aria-label="Игроки онлайн" onClick={e=>e.stopPropagation()}><button className="close icon" aria-label="Закрыть список игроков" onClick={props.onClose}><X/></button><h2>Игроки онлайн <small>{connected?state.players.length:'…'}</small></h2>
   {!connected?<p role="status">Подключаемся к игрокам… Приглашения появятся, когда связь восстановится.</p>:<p className="lobby-description">Найди соперника и пригласи в игру. Список обновляется автоматически.</p>}
   {!canInvite&&!state.quickMatch&&<p className="rating-notice">Заверши текущую дуэль, чтобы отправлять и принимать приглашения.</p>}
   <section className="quick-search"><h3>Быстрый поиск</h3><p>Дуэль на 60 секунд с близким по рейтингу соперником. Пока ждёшь, можно тренироваться.</p>{state.quickMatch?<><p role="status">{state.quickMatch.status==='matched'?'Соперник найден! Подключаемся…':`Поиск: ${Math.max(0,Math.floor((state.serverTime-(state.quickMatch.since??state.serverTime))/1000))} сек · рейтинг ±${state.quickMatch.range}`}</p><button className="secondary" disabled={busy||state.quickMatch.status==='matched'} onClick={()=>quick('search-cancel')}>Отменить поиск</button></>:<><div className="targets"><button className={!quickRanked?'chosen':''} onClick={()=>setQuickRanked(false)}>Дружеская</button><button className={quickRanked?'chosen':''} onClick={()=>setQuickRanked(true)}>На рейтинг</button></div><p>{quickRanked?'Победа +25 · поражение −25 · ничья 0':'Матч не влияет на рейтинг'}</p><button className="primary" disabled={busy||!connected||!props.available} onClick={()=>quick('search-start')}>Найти соперника</button></>}</section>
   {pending.map(inviteCard)}
   {selected?<div className="invitation-settings"><button className="text-button" onClick={()=>setSelected(null)}>← К списку игроков</button><h3>Игра с {selected.name}</h3>{props.inviteRoom?<p>Приглашение в твою комнату: {props.inviteRoom.coop?'Товарищество':props.inviteRoom.teamBattle?'Командный бой':props.inviteRoom.race?'Гонка':props.inviteRoom.ranked?'Рейтинговая дуэль':'Дружеская дуэль'} · {rules({mode:props.inviteRoom.mode??'score',target:props.inviteRoom.target,duration:props.inviteRoom.duration??60})}</p>:<><div className="targets"><button className={kind==='friendly'?'chosen':''} onClick={()=>setKind('friendly')}>Дружеская</button><button className={kind==='ranked'?'chosen':''} onClick={()=>setKind('ranked')}>На рейтинг</button><button className={kind==='race'?'chosen':''} onClick={()=>setKind('race')}>Гонка</button><button className={kind==='team'?'chosen':''} onClick={()=>setKind('team')}>Команды</button><button className={kind==='coop'?'chosen':''} onClick={()=>setKind('coop')}>Товарищество</button></div><p>{kind==='coop'?'Одно поле, три общие фигуры и общий счёт. Ходите по очереди, пока есть ходы.':kind==='team'?'Две команды до 5 игроков. Побеждает общий счёт команды.':kind==='ranked'?'Победа +25 · поражение −25 · ничья 0':kind==='race'?'До 10 друзей. Создатель запускает гонку, когда все соберутся.':'Матч не влияет на рейтинг'}</p>{kind!=='coop'&&<><div className="targets"><button className={mode==='score'?'chosen':''} onClick={()=>setMode('score')}>До очков</button><button className={mode==='time'?'chosen':''} onClick={()=>setMode('time')}>На время</button></div><div className="targets">{(mode==='score'?[1000,3000,5000,10000]:[30,60,120]).map(n=><button key={n} className={(mode==='score'?target:duration)===n?'chosen':''} onClick={()=>mode==='score'?setTarget(n):setDuration(n)}>{mode==='score'?n.toLocaleString('ru'):n+' сек'}</button>)}</div></>}</>}<p>После принятия вы оба перейдёте в матч. Текущая одиночная тренировка завершится.</p><button className="primary" disabled={busy||!canInvite||blocked(selected.id)||!connected||!state.players.some(p=>p.id===selected.id&&p.available)} onClick={()=>act('invite')}>{busy?'Отправляем…':'Отправить приглашение'}</button></div>:<>
   <label className="player-search"><Search size={17}/><input aria-label="Поиск игрока по имени" placeholder="Поиск по имени" maxLength={20} value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <div className="online-list">{connected&&players.length===0&&<p>{query?'По этому имени никого нет.':'Пока никого нет. Другу достаточно открыть сайт — он появится здесь.'}</p>}{connected&&players.map(p=><div className="online-player" key={p.id}><span className={'presence-dot '+(p.available?'':'occupied')}/><div><b>{p.name}</b><small>{p.available?'Готов к игре':'В матче'}</small></div><button className="secondary" disabled={busy||!canInvite||!p.available||blocked(p.id)} onClick={()=>setSelected(p)}>Пригласить</button></div>)}</div>
   <p className="lobby-footnote">Ты виден другим под именем «{props.name}». Изменить имя можно в профиле. При принятии приглашения одиночная тренировка завершится.</p>
   </>}
  </section></div>}
 </>;
}
