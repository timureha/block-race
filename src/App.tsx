import {WatchControls,EliminationFeed,useRoyaleWatch} from './RoyaleWatch';
import {exitLabels,type ExitReason} from './royale';
import {openSeats,ROYALE_LIMIT,strength,strengths} from './royale';
import {HintWallet,useHints} from './useHints';
import {Results,useBeforeFinish} from './Results';
import './coach.css';
import {PassButton,BattlePass} from './BattlePass';
import {useModalHistory} from './useModalHistory';
import {Level} from './Level';
import {Music,QuickMusic} from './Music';
import {botStyle,moveArt,type StyledPlayer} from './playerStyle';
import {Effects,OpponentArt,MoveVisual,effectAttributes,fx} from './Effects';
import {Updates,UpdatesButton,Calendar,useLogin,LevelUp,ComboBurst} from './Extras';
import {AverageAccuracy,AccuracyResult,type Aim,type AccuracyProfile} from './Accuracy';
import {EditHonors} from './Showcase';
import type {Showcase} from './profileAwards';
import {Messenger} from './DirectChat';
import {Viewer,roomName} from './Viewer';
import {Referrals} from './Referrals';
import {Mini,showLevel} from './Avatar';
import {progress as levelProgress} from './levels';
import {AvatarEditor,Face} from './Avatar';
import {Haptics} from './Haptics';
import {android} from './android';
import {vibrate} from './Haptics';
import {flyCoins} from './coinFlight';
import {TeamOverview,TeamWatch} from './TeamOverview';
import {Account} from './Account';
import {useQuests,QuestButton,DailyQuests} from './DailyQuests';
import {questMove} from './quests';
import {Shop,ShopButton} from './Shop';
import {MobileBalance,Gold,useWallet,Wallet,ContinueRun} from './Wallet';
import {secondChance} from './secondChance';
import {coins} from './prices';
import {readEndless,saveEndless} from './endlessSave';
import {Modifiers,initialMods,modName} from './Modifiers';
import {goldAt} from './gold';
import {recorded} from './review';
import {MatchReview} from './MatchReview';
import {BellButton,Inbox,ModeCount,MyConnections} from './Inbox';
import {FriendList,SharedProfile,ShareProfile} from './PlayerLink';
import {notify} from './notifications';
import {AppearancePanel} from './AppearancePanel';
import {rankedPenalty,rankedCoins} from './streaks';
import {Progress,useProgress} from './Progress';

import {Rank} from './Rank';

import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import {BOT_LEVELS,botOutcome,type Difficulty,type BotMove} from './bot';
import {MoveQueue} from './moveQueue';
import {ScoreAnimation} from './scoreAnimation';
import {readRecords,updateRecord} from './records';
import {CoopHelp,type CoopSignal} from './CoopHelp';
import {Lobby} from './Lobby';
import {Leaderboard} from './Leaderboard';
import {ReadyOverlay} from './ReadyOverlay';
import {Statistics} from './Statistics';
import {RoomChat,type ChatMessage} from './RoomChat';
import {addBotHistory,readBotHistory,writeBotHistory} from './botHistory';
import {usePartnerPointer,PointerArrow,PartnerDrag,BotDrag} from './PartnerPointer';
import {GameAudio} from './audio';
import {ControlSettings} from './ControlSettings';
import {RematchPanel} from './RematchPanel';
import {readDragSettings,DRAG_STORAGE_KEY,type DragSettings} from './drag';
import {useDrag} from './useDrag';
import {SHAPES,fresh,freezeRival,randomSeed,fits,resolvePlacement,soloFinished,type TrainingMode,type Game,type Placement} from './game';
import {Blocks, Trophy, Users, Link as LinkIcon, Copy, RotateCcw, Volume2, VolumeX, Sparkles, Flag, Zap, X, CircleHelp, SlidersHorizontal, Settings} from 'lucide-react';
type MatchMode='score'|'time';
type RatingProfile=AccuracyProfile & {showcase?:Showcase;badges?:number;xp:number;publicId?:string;rankedWins:number;nextPrize:number;rating:number;wins:number;losses:number;draws:number};
const hintColors=['#a78bfa','#38bdf8','#fb923c','#f472b6','#4ade80','#facc15','#f87171','#2dd4bf','#c084fc','#a3e635'];
type Room={royaleBots?:number;accuracyBonus?:number;unrewarded?:boolean;botSize?:number;botLevel?:Difficulty;gold?:boolean;attack?:boolean;idleDeadline?:number|null;chat?:ChatMessage[];dailyDate?:string;rematchClosed?:boolean;signals?:CoopSignal[];round?:number;coopBest?:number;endReason?:'survival'|'time'|'target'|'no_moves'|'player_left'|'cancelled'|'bot_error'|'expired'|'unavailable';endedBy?:string;endedActors?:string[];coop?:boolean;myTurn?:boolean;nextPlayer?:number;revision?:number;lastMove?:{revision:number;actor:number;slot:number;x:number;y:number};teamBattle?:boolean;teamScores?:number[];winnerTeam?:0|1|null;royale?:boolean;cuts?:number;race?:boolean;isHost?:boolean;ranked?:boolean;winCoins?:number;mode?:MatchMode|'endless';duration?:number;bot?:Difficulty;botError?:boolean;seed:number;sequence?:number[][];target:number;players:(Aim & {appearance?:StyledPlayer["appearance"];art?:StyledPlayer["art"];cpu?:boolean;idleExit?:boolean;ready?:boolean;rematchReady?:boolean;left?:boolean;id:string;name:string;publicId?:string;game:Game;team?:0|1;place?:number;out?:number;outReason?:ExitReason;withdrawn?:boolean;rating?:number;ratingDelta?:number})[];start:number|null;end?:number|null;serverTime?:number;finished:boolean;winner:string|null};
function AnimatedScore({value}:{value:number}){
 const [shown,setShown]=useState(value),counter=useRef(new ScoreAnimation(value));
 useEffect(()=>{
  const animation=counter.current;
  animation.setTarget(value,performance.now(),window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  setShown(animation.value);
  let frame=0,active=true;
  const tick=(now:number)=>{if(!active)return;setShown(animation.sample(now));if(animation.value!==animation.target)frame=requestAnimationFrame(tick);};
  if(animation.value!==animation.target)frame=requestAnimationFrame(tick);
  return()=>{active=false;cancelAnimationFrame(frame);};
 },[value]);
 return <>{shown.toLocaleString('ru')}</>;
}
function trayStyle(shape:number):CSSProperties {
 return {'--shape-cols':Math.max(...SHAPES[shape].map(p=>p[0]))+1,'--shape-rows':Math.max(...SHAPES[shape].map(p=>p[1]))+1} as CSSProperties;
}
function resultReason(room:Room,id:string){
 const mine=room.players.find(p=>p.id===id);
 const others=room.players.filter(p=>p.id!==id);
 const who=room.endedActors?.map(key=>room.players.find(p=>p.publicId===key)).filter((p):p is Room['players'][number]=>!!p);
 const left=who?.length?who.map(p=>roomName(p,id)).join(', '):room.endedBy;
 const plural=who?.some(p=>p.id===id)||Number(who?.length)>1;

 if(room.dailyDate)return room.endReason==='cancelled'?'Попытка завершена при выходе. Очки сохранены.':room.players[0]?.game.over?'Закончилось место на поле. Очки сохранены.':'Результат сохранён в таблице испытания.';
 switch(room.endReason){
  case 'survival':return room.winner==='you'?'Вы остались последним на поле.':'В битве остался один игрок.';
  case 'player_left':return left?left+(plural?' покинули матч.':' покинул матч.'):'Игрок покинул матч.';
  case 'cancelled':return left?left+(plural?' отменили комнату.':' отменил комнату.'):'Комната отменена до старта.';
  case 'time':return 'Время вышло — итог определён по очкам.';
  case 'target':return room.teamBattle?(room.winner==='you'?'Ваша команда достигла цели.':'Команда соперников достигла цели.'):room.winner==='you'?'Вы достигли цели по очкам.':(others.find(p=>p.game.score>=room.target)?.name||'Соперник')+' достиг цели по очкам.';
  case 'no_moves':return room.coop||room.teamBattle||room.race?'Закончилось место на поле.':mine?.game.over&&others[0]?.game.over?'У обоих игроков закончилось место на поле.':mine?.game.over?'У вас закончилось место на поле.':'У соперника закончилось место на поле.';
  case 'bot_error':return 'Не удалось рассчитать ход бота. Начни новую игру.';
  case 'expired':return 'Срок комнаты истёк. Создай новую комнату.';
  case 'unavailable':return 'Комната больше недоступна на сервере.';
  default:return room.botError?'Ошибка бота.':room.mode==='time'?'Время матча завершилось.':'Матч завершён.';
 }
}
export default function Home(){
 const [mods,setMods]=useState(initialMods);
 const [savedRun,setSavedRun]=useState(()=>readEndless());
 const saveWarning=useRef(false);
 function persistRun(run:ReturnType<typeof readEndless>){
  setSavedRun(run);
  if(!saveEndless(run)&&!saveWarning.current){
   saveWarning.current=true;
   setToast('Браузер не смог сохранить тренировку');
  }
 }
 const [id,setId]=useState(''),[name,setName]=useState('Игрок'),[target,setTarget]=useState(1000),[code,setCode]=useState(''),[room,setRoom]=useState<Room|null>(null),[join,setJoin]=useState(''),[modal,setModal,goBack,modalPanel]=useModalHistory(),[pendingMode,setPendingMode]=useState(''),[seed,setSeed]=useState(()=>savedRun?.seed??randomSeed()),[local,setLocal]=useState(()=>savedRun?.game??fresh(seed,true)),[selected,setSelected]=useState<number|null>(null),[hover,setHover]=useState<number|null>(null),[busy,setBusy]=useState(false),[toast,setToast]=useState(''),[now,setNow]=useState(0),[started,setStarted]=useState(savedRun?.started??0),[sound,setSound]=useState(true);
 const [searching,setSearching]=useState(false),[hinting,setHinting]=useState(false),[signalBusy,setSignalBusy]=useState(false);
 const [connection,setConnection]=useState<'online'|'syncing'|'reconnecting'>('online');
 const [confirming,setConfirming]=useState(false);
 const warned=useRef('');
 const [recovery,setRecovery]=useState<{code:string;room:Room}|null>(null);
 const [recoveryChecked,setRecoveryChecked]=useState(false);
 const [controls,setControls]=useState(()=>{try{return readDragSettings(localStorage.getItem(DRAG_STORAGE_KEY))}catch{return readDragSettings(null)}});
 function updateControls(next:DragSettings){setControls(next);try{localStorage.setItem(DRAG_STORAGE_KEY,JSON.stringify(next))}catch{setToast('Настройки применены, но браузер не разрешил их сохранить.')}}
 useEffect(()=>{const sync=(e:StorageEvent)=>{if(e.key===DRAG_STORAGE_KEY||e.key===null)setControls(readDragSettings(e.key===null?null:e.newValue))};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync)},[]);
 const [mode,setMode]=useState<MatchMode>('score'),[duration,setDuration]=useState(60),[soloRules,setSoloRules]=useState<{mode:TrainingMode;duration:number;target:number}|null>({mode:'endless',duration:60,target:1000});
 const audio=useRef<GameAudio|null>(null),playedResult=useRef('');
 useEffect(()=>{
  let engine:GameAudio;try{engine=new GameAudio(setToast)}catch{setSound(false);setToast('Не удалось запустить звук. Попробуй другой браузер.');return;}audio.current=engine;
  const saved=localStorage.getItem('block-sound')!=='off';setSound(saved);engine.setEnabled(saved);
  const unlock=()=>engine.unlock();window.addEventListener('pointerdown',unlock,{capture:true});window.addEventListener('keydown',unlock,{capture:true});window.addEventListener('pointerup',unlock,{capture:true});window.addEventListener('touchend',unlock,{capture:true});
  return()=>{window.removeEventListener('pointerdown',unlock,{capture:true});window.removeEventListener('keydown',unlock,{capture:true});window.removeEventListener('pointerup',unlock,{capture:true});window.removeEventListener('touchend',unlock,{capture:true});engine.dispose();audio.current=null;};
 },[]);
 function toggleSound(){const next=!sound;setSound(next);localStorage.setItem('block-sound',next?'on':'off');audio.current?.setEnabled(next);if(next)audio.current?.unlock();}
 const [records,setRecords]=useState(()=>readRecords(null));
 const loadedRecords=useRef('');
 useEffect(()=>{
  if(!id)return;const key='block-records:'+id;
  const load=()=>{try{setRecords(readRecords(localStorage.getItem(key)))}catch{setRecords(readRecords(null))}loadedRecords.current=id;};load();
  const sync=(e:StorageEvent)=>{if(e.key===key)load()};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);
 },[id]);
 const [trainingMode,setTrainingMode]=useState<TrainingMode>('endless');
 const [dailyInfo,setDailyInfo]=useState<{day:string;own:{score:number;finished:boolean;rank:number;code?:string}|null;leaders:{name:string;publicId?:string;score:number;finished:number}[]}|null>(null);
 const [ping,setPing]=useState<number|null>(null);
 const [rating,setRating]=useState<RatingProfile|null>(null),[joinInfo,setJoinInfo]=useState<{target:number;mode:MatchMode;duration:number}|null>(null);
 useEffect(()=>{
  if(!id)return;
  function show(view:string){
   if(view==='daily')openMode('daily');
   if(view==='stats'||view==='inbox')setModal(view);
   if(view==='invite')window.dispatchEvent(new Event('show-invite'));
  }
  const link=new URL(location.href),view=link.searchParams.get('alert');
  if(view){link.searchParams.delete('alert');history.replaceState(null,'',link);show(view)}
  const receive=(e:MessageEvent)=>show(e.data?.open);
  navigator.serviceWorker?.addEventListener('message',receive);
  return()=>navigator.serviceWorker?.removeEventListener('message',receive);
 },[id,room,searching]);
 function openMode(next:string){if(purchasing.current)return;if(searching){setToast('Сначала отмени поиск во вкладке «Онлайн»');setModal('online');return;}if(room&&!room.finished){setPendingMode(next);setModal('leave');return;}setModal(next)}
 async function refreshRating(profileName=name){try{const r=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},body:JSON.stringify({action:'profile',details:true,name:profileName})});if(r.ok){const result=await r.json() as RatingProfile;setRating(result);if(result.xp!=null)showLevel(id,levelProgress(result.xp).level)}}catch{}}
 useEffect(()=>{if(id)void refreshRating()},[id,room?.finished]);
 useEffect(()=>{if(id&&modal==='profile')void refreshRating()},[modal]);
 useEffect(()=>{
  const sync=()=>{if(id)void refreshRating()};
  window.addEventListener('coins-earned',sync);
  return()=>window.removeEventListener('coins-earned',sync);
 },[id,name]);
 const moving=useRef(false), generation=useRef(0),queue=useRef<MoveQueue<Room>|null>(null);
 const liveGame=useRef<Game|null>(null),roomSnapshot=useRef<Room|null>(null);
 const [effect,setEffect]=useState<(Placement & {key:number;appearance?:StyledPlayer["appearance"]})|null>(null),[ended,setEnded]=useState(0);
 const clockOffset=useRef(0),botSession=useRef(0),setupWorker=useRef<Worker|null>(null);
 const [teamBots,setTeamBots]=useState(false),[botSize,setBotSize]=useState(2);
 const [teamLevel,setTeamLevel]=useState<Difficulty>('medium');
 const [teamMods,setTeamMods]=useState({attack:false,gold:false});
 const vsBots=modal==='team'&&teamBots;
 const [botMods,setBotMods]=useState({attack:false,gold:false});
 const [difficulty,setDifficulty]=useState<Difficulty>('medium');
 const [botPointer,setBotPointer]=useState<{x:number;y:number;figureX:number;figureY:number;shape:number;key:number}|null>(null);
 useEffect(()=>{if(!id||!room?.bot||!room.finished||room.botError||!room.start)return;const mine=room.players.find(p=>p.id===id),bot=room.players.find(p=>p.id!==id);if(!mine||!bot)return;const key='block-bot-history:'+id;try{const before=readBotHistory(localStorage.getItem(key));const after=addBotHistory(before,{key:room.seed+':'+room.start,ended:room.end??Date.now(),difficulty:room.bot,attack:room.attack,gold:room.gold,score:mine.game.score,botScore:bot.game.score,replay:[mine,bot].map((p,i)=>({id:i?'bot':'you',name:p.name,game:{score:p.game.score,review:p.game.review}})),result:room.winner==='you'?'win':room.winner?'loss':'draw'});if(after!==before)localStorage.setItem(key,writeBotHistory(after));}catch{setToast('Не удалось сохранить повтор. Проверь свободное место в браузере.')}},[id,room?.bot,room?.finished,room?.botError,room?.start,room?.end,room?.winner]);
 useEffect(()=>()=>{setupWorker.current?.terminate()},[]);
 async function startBot(repeat=false){
  const previous=repeat&&room?.bot?room:null;
  const level=previous?.bot??difficulty;
  const rules=previous?{attack:!!previous.attack,gold:!!previous.gold,mode:previous.mode,target:previous.target,duration:previous.duration}:{...botMods,mode,target,duration};
  setBusy(true);try{await leaveFinishedRoom()}catch(e){setBusy(false);setToast((e as Error).message);return;}
  const session=++botSession.current;setupWorker.current?.terminate();setBusy(true);
  const worker=new Worker(new URL('./bot.worker.ts',import.meta.url),{type:'module'});setupWorker.current=worker;const seed=randomSeed();
  const fail=()=>{worker.terminate();if(session===botSession.current){setBusy(false);setToast('Не удалось запустить бота. Попробуй ещё раз.')}};
  worker.onerror=fail;
  worker.onmessage=({data})=>{worker.terminate();if(session!==botSession.current)return;if(data.error){fail();return}
   queue.current?.cancel();queue.current=null;generation.current++;cancelDrag();setCode('');clockOffset.current=0;
   const sequence=data.result as number[][];const start=Date.now();setNow(start);const next:Room={bot:level,seed,sequence,...rules,start:start+3000,end:null,finished:false,winner:null,players:[{id,name,game:fresh(seed,false,sequence)},{id:'opponent',appearance:botStyle(seed,1),name:'Бот · '+BOT_LEVELS[level].name,game:fresh(seed,false,sequence)}]};
   acceptRoom(next,true);setEffect(null);setEnded(0);setSelected(null);setModal('');setBusy(false);history.replaceState(null,'',location.pathname);
  };worker.postMessage({type:'create',seed,target:rules.mode==='time'?10000:rules.target});
 }

 function acceptRoom(data:Room,switching=false){
  const previous=switching?null:roomSnapshot.current,next=data.players.find(p=>p.id===id)?.game??null;
  if(previous&&(data.round??1)<(previous.round??1))return;
  if(previous&&(data.round??1)>(previous.round??1)){
   queue.current?.cancel();generation.current++;cancelDrag();setEffect(null);setEnded(0);setModal('');setNow(Date.now());
  }
  if(data.coop&&previous?.coop&&data.seed===previous.seed){
   if((data.revision??0)<(previous.revision??0))return;
   const last=data.lastMove,before=liveGame.current;
   if(last&&last.revision===(previous.revision??0)+1&&last.revision===data.revision&&data.players[last.actor]?.id!==id&&before&&next&&before.score<next.score){
    try{const animation=resolvePlacement(before,data.seed,last.slot,last.x,last.y);if(animation.game.score===next.score){setEffect({...animation,appearance:data.players[last.actor].appearance,key:performance.now()});audio.current?.play(animation.cleared.length?'clear':'place',animation.game.streak);}}catch{}
   }
  }
  roomSnapshot.current=data;moving.current=false;liveGame.current=next;if(data.serverTime)clockOffset.current=data.serverTime-Date.now();setRoom(data);if(!queue.current?.running)setConnection('online');
 }
 useEffect(()=>{let token=localStorage.getItem('block-profile')||sessionStorage.getItem('block-player');if(!token){token=Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');sessionStorage.setItem('block-player',token)}localStorage.setItem('block-profile',token);setId(token);setName(localStorage.getItem('block-name')||'Игрок');const c=new URLSearchParams(location.search).get('room');if(c){setJoin(c);openMode('join')}else if(new URLSearchParams(location.search).has('ref'))setModal('referrals');setNow(Date.now());const t=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(t)},[]);
 useEffect(()=>{
  if(!id||recoveryChecked||new URLSearchParams(location.search).has('room'))return;
  let active=true,checking=false;
  const check=async()=>{
   if(checking||!active)return;checking=true;
   try{
    const saved=localStorage.getItem('block-active-room');
    let stored:{code?:string;round?:number}|null=null;
    if(saved)try{stored=JSON.parse(saved) as {code?:string;round?:number}}catch{localStorage.removeItem('block-active-room')}
    let candidate=typeof stored?.code==='string'&&/^[A-F0-9]{8}$/.test(stored.code)?stored.code:null;
    for(let attempt=0;attempt<2;attempt++){
     if(!candidate){const found=await api({action:'recover'}) as unknown as {code:string|null};candidate=found.code;}
     if(!candidate)break;
     const response=await fetch('/api/room?code='+candidate,{headers:{authorization:'Bearer '+id},signal:AbortSignal.timeout(8000)});
     if(response.ok){const found=await response.json() as Room;const mine=found.players.find(p=>p.id===id);
      if(active&&mine&&!mine.left&&!mine.withdrawn){setRecovery({code:candidate,room:found});setRecoveryChecked(true);return;}}
     localStorage.removeItem('block-active-room');candidate=null;
    }
    if(active)setRecoveryChecked(true);
   }catch{if(active)setConnection('reconnecting')}finally{checking=false}
  };
  void check();const timer=setInterval(()=>{if(!recoveryChecked)void check()},5000);
  window.addEventListener('online',check);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('online',check)};
 },[id,recoveryChecked]);
 useEffect(()=>{
  if(!recoveryChecked||!code||!room||room.bot||room.dailyDate)return;
  if(room.finished)localStorage.removeItem('block-active-room');
  else localStorage.setItem('block-active-room',JSON.stringify({code,round:room.round??1}));
 },[recoveryChecked,code,room?.round,room?.finished,room?.bot,room?.dailyDate]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3500);return()=>clearTimeout(t)},[toast]);
 useEffect(()=>{
  if(!code||!id||room?.bot||room?.endReason==='expired'||room?.endReason==='unavailable')return;
  let active=true,polling=false;setPing(null);
  const poll=async()=>{
   if(queue.current?.running||polling)return;
   polling=true;const gen=generation.current,requested=performance.now();
   try{
    const r=await fetch('/api/room?code='+code,{headers:{authorization:'Bearer '+id},signal:AbortSignal.timeout(8000)});
    const data=await r.json() as Room & {error?:string};
    if(!r.ok){if(active&&r.status===403){exitInactive();return;}if(active&&(r.status===404||r.status===410)){setRoom(previous=>previous?{...previous,finished:true,winner:null,endReason:r.status===410?'expired':'unavailable',end:Date.now()}:previous);return;}throw Error(data.error);}
    if(active&&r.ok){const ms=Math.max(1,Math.round(performance.now()-requested));setPing(prev=>prev===null?ms:Math.round(prev*.65+ms*.35))}
    if(active&&!queue.current?.running&&gen===generation.current){acceptRoom(data);setConnection('online');}
   }catch{if(active)setConnection('reconnecting')}finally{polling=false}
  };
  const offline=()=>setConnection('reconnecting');
  window.addEventListener('online',poll);window.addEventListener('offline',offline);
  void poll();const t=setInterval(poll,room?.coop&&!room.finished?350:900);
  return()=>{active=false;clearInterval(t);window.removeEventListener('online',poll);window.removeEventListener('offline',offline)};
 },[code,id,room?.coop,room?.finished,room?.round,room?.endReason]);
 useEffect(()=>{if(modal!=='daily'||!id)return;void api({action:'daily-status'}).then(data=>setDailyInfo(data as unknown as typeof dailyInfo)).catch(e=>setToast((e as Error).message))},[modal,id,room?.finished]);
 const me=room?.players.find(p=>p.id===id),opponent=room?.players.find(p=>p.id!==id),game=me?.game||local,goal=room?.target||soloRules?.target||target;
 function exitInactive(){
  queue.current?.cancel();queue.current=null;generation.current++;moving.current=false;
  liveGame.current=null;roomSnapshot.current=null;clockOffset.current=0;
  cancelDrag();setEffect(null);setModal('');setRoom(null);setCode('');setStarted(0);setEnded(0);setSoloRules(null);
  startPractice('endless',savedRun);
  localStorage.removeItem('block-active-room');history.replaceState(null,'',location.pathname);
  setToast('Вы покинули комнату из-за бездействия');void refreshRating();
 }
 useEffect(()=>{if(me?.idleExit)exitInactive()},[me?.idleExit,code]);
 const due=room?.idleDeadline;
 const idleSeconds=due==null?null:Math.max(0,Math.ceil((due-now-clockOffset.current)/1000));
 const promptIdle=idleSeconds!==null&&idleSeconds<=30&&!room?.finished&&!me?.idleExit&&!queue.current?.running;
 useEffect(()=>{
  if(!promptIdle||!idleSeconds||warned.current===code+':'+due)return;
  warned.current=code+':'+due;
  notify(id,'idle-'+code+'-'+due,'Вы ещё тут? Подтвердите присутствие в игре, чтобы остаться в комнате.');
  cancelDrag();audio.current?.play('countdown2');
 },[promptIdle,due,code,idleSeconds]);
 async function confirmHere(){
  if(!room||confirming)return;
  setConfirming(true);
  try{
   const data=await api({action:'present',code,round:room.round??1});
   if(roomSnapshot.current?.seed===room.seed&&roomSnapshot.current?.idleDeadline===due)acceptRoom(data);
  }catch{setConnection('reconnecting')}finally{setConfirming(false)}
 }
 const duel=!!room&&!room.coop&&!room.race&&!room.teamBattle&&!room.dailyDate&&!!opponent;
 const botGameRef=useRef(opponent?.game);
 useLayoutEffect(()=>{
  if(room?.bot){liveGame.current=game;botGameRef.current=opponent?.game}
 },[room?.bot,game,opponent?.game]);
 const elo=me?.rating??rating?.rating??1000;
 const loss=Math.min(elo,rankedPenalty(elo));
 const rankedTerms='База за победу +'+(rating?.nextPrize??25)+' Эло и '+rankedCoins(rating?.rankedWins??0)+' монет · поражение −'+loss+' Эло · ничья 0. Поправка за точность соперника от −40% до +20%';
 const activeMode=room?(room.coop?'endless':room.mode??'score'):(soloRules?.mode??trainingMode),endless=activeMode==='endless';
 const timed=activeMode==='time',limit=room?.duration??soloRules?.duration??duration;
 const matchStart=room?room.start:started;
 const deadline=timed&&matchStart?matchStart+limit*1000:0;
 const expired=!!deadline&&(room?.end||ended||now+(room&&!room.bot?clockOffset.current:0))>=deadline;
 const countdown=room?.start?Math.max(0,Math.ceil((room.start-now-clockOffset.current)/1000)):0;
 const finished=room?room.finished:soloFinished(game,activeMode,goal,expired);
 const login=useLogin(id);
 const wallet=useWallet(id,modal==='pass'||modal==='balance'||modal==='profile'||modal==='effects'||modal.startsWith('shop'),finished,room?.dailyDate,room?.bot&&finished&&!room.botError&&room.winner==='you'?room.bot:undefined);
 const tasks=useQuests(id,wallet,setToast);
 const purchasing=useRef(false);
 async function buyChance(){
  if(!id||busy||purchasing.current||room||!endless||!game.over||game.revived||!started)return;
  const next=secondChance(game,seed);
  if(!next)return;
  const ticket={seed,started,game,pending:true};
  if(!saveEndless(ticket)){setToast('Разреши сохранение игры перед покупкой');return}
  setSavedRun(ticket);setBusy(true);purchasing.current=true;
  const version=generation.current;
  try{
   const result=await wallet.request({action:'revive',mode:'endless',run:seed+'-'+started});
   if(!result.paid){persistRun(null);setToast('Недостаточно монет');return}
   persistRun({game:next,seed,started});
   if(version!==generation.current)return;
   liveGame.current=next;playedResult.current='';
   setLocal(next);setEnded(0);setSelected(null);setHover(null);setEffect(null);
   setToast('Второй шанс · очки сохранены');
  }catch{setToast('Проверь связь и повтори запрос. Двойного списания не будет.')}
  finally{purchasing.current=false;setBusy(false)}
 }
 const lastCountdown=useRef({match:'',seen:6,playedAt:-Infinity});
 useEffect(()=>{
  if(!room?.start||room.finished||room.players.length<2)return;
  if(countdown>0&&countdown<=5&&modal)setModal('');
 },[modal,countdown,room?.start,room?.round,room?.finished,room?.players.length]);
 useEffect(()=>{
  if(!room?.start||room.finished||room.players.length<2||countdown<1||countdown>5)return;
  const match=(code||'bot:'+room.seed)+':'+(room.round??1)+':'+room.start;
  if(lastCountdown.current.match!==match)lastCountdown.current={match,seen:6,playedAt:-Infinity};
  if(countdown>=lastCountdown.current.seen)return;
  lastCountdown.current.seen=countdown;
  const time=performance.now();
  if(time-lastCountdown.current.playedAt<500)return;
  lastCountdown.current.playedAt=time;
  audio.current?.beep(countdown===1);
 },[countdown,room?.start,room?.round,room?.finished,room?.players.length,code]);
 const enabled=!promptIdle&&modal!=='controls'&&(!room?.coop||!!room.myTurn)&&!busy&&!finished&&!expired&&!game.over&&(endless||timed||room?.royale||game.score<goal)&&(!room||!!room.start&&countdown===0);
 const elapsed=Math.max(0,Math.floor(((room?(room.end||now+clockOffset.current):(ended||now))-(matchStart||now))/1000));
 useEffect(()=>{
  if(!id||loadedRecords.current!==id||room||!started||(activeMode!=='endless'&&activeMode!=='time'))return;
  const key='block-records:'+id;
  let saved=records;try{saved=readRecords(localStorage.getItem(key))}catch{}
  const next=updateRecord(saved,activeMode,limit,game.score);
  if(JSON.stringify(next)!==JSON.stringify(records))setRecords(next);
  if(next!==saved)try{localStorage.setItem(key,JSON.stringify(next))}catch{}
 },[id,room,started,activeMode,limit,game.score,records]);
 const previousBalance=useRef<{id:string;amount:number}|null>(null);
 useEffect(()=>{
  if(wallet.balance===null)return;
  const old=previousBalance.current;
  if(old?.id===id&&old.amount<wallet.balance){
   audio.current?.play('coins');
   flyCoins(wallet.balance-old.amount,wallet.balance);
  }
  previousBalance.current={id,amount:wallet.balance};
 },[id,wallet.balance]);
 const progress=useProgress(id,records.endless,rating,effect,finished,!!(finished&&room?.bot==='hard'&&room.winner==='you'),()=>audio.current?.play('achievement'));
 const trainingBest=endless?records.endless:records.timed[limit]??0;
 const clockSeconds=timed?Math.max(0,Math.ceil((deadline?deadline-(room?.end||ended||now+(room&&!room.bot?clockOffset.current:0)):limit*1000)/1000)):elapsed;
 async function api(body:object){const r=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},body:JSON.stringify(['move','ready'].includes((body as {action:string}).action)?{...body,appearance:{...fx,skin:document.body.dataset.skin??'default'}}:body),signal:AbortSignal.timeout(8000)});const d=await r.json() as Room & {code?:string;error?:string};if(!r.ok)throw Object.assign(Error(d.error),{rejected:true});return d;}
 async function startDaily(){setBusy(true);try{await leaveFinishedRoom();const data=await api({action:'daily-start',name});queue.current?.cancel();generation.current++;cancelDrag();setCode(data.code!);acceptRoom(data,true);setEffect(null);setEnded(0);setSelected(null);setModal('');history.replaceState(null,'','?room='+data.code)}catch(e){setToast((e as Error).message);void api({action:'daily-status'}).then(data=>setDailyInfo(data as unknown as typeof dailyInfo)).catch(()=>{})}finally{setBusy(false)}}
 async function leaveFinishedRoom(){if(room&&!room.bot&&room.finished&&code&&room.endReason!=='expired'&&room.endReason!=='unavailable'){const result=await api({action:'resign',code,round:room.round??1});acceptRoom(result);}}
 async function connect(action:string,confirmed=false){if(searching)return;setBusy(true);try{if(action==='join'&&!confirmed){const info=await api({action:'inspect',code:join.trim().toUpperCase()});if(info.ranked){setJoinInfo({target:info.target,mode:info.mode==='time'?'time':'score',duration:info.duration??60});setModal('rankedjoin');return;}}await leaveFinishedRoom();const d=await api({action,name,target,mode,duration,botSize:vsBots?botSize:undefined,botLevel:vsBots?teamLevel:undefined,attack:vsBots?teamMods.attack:modal==='attack'&&mods.attack,gold:vsBots?teamMods.gold:modal==='attack'&&mods.gold,ranked:modal==='ranked',coop:modal==='coop',teamBattle:modal==='team',royale:modal==='royale',race:modal==='race'||modal==='royale',code:join.trim().toUpperCase()});botSession.current++;setupWorker.current?.terminate();queue.current?.cancel();generation.current++;setCode(d.code||join.trim().toUpperCase());acceptRoom(d,true);setEffect(null);setEnded(0);setSelected(null);setModal('');localStorage.setItem('block-name',name);history.replaceState(null,'','?room='+(d.code||join.trim().toUpperCase()));}catch(e){setToast((e as Error).message)}finally{setBusy(false)}}
 async function prepareInvitation(){
  if(busy)return false;
  if(!room||room.finished)return true;
  const warning=room.dailyDate?'Повторно начать это испытание сегодня нельзя.':room.start?'Текущая игра завершится для вас. В соревновательном матче выход засчитывается как поражение.':'Вы покинете текущую комнату.';
  if(!window.confirm(warning+' Продолжить?'))return false;
  return reset();
 }
 async function enterInvitedMatch(nextCode:string){
  if(code===nextCode)return;
  if(room&&code===nextCode){return;}
  if(room&&!room.finished)throw Error('Заверши текущую дуэль перед новой игрой');
  await leaveFinishedRoom();const next=await api({action:'join',code:nextCode,name});
  botSession.current++;setupWorker.current?.terminate();queue.current?.cancel();generation.current++;cancelDrag();setSoloRules(null);setCode(nextCode);acceptRoom(next,true);setEffect(null);setEnded(0);setSelected(null);setModal('');history.replaceState(null,'','?room='+nextCode);
 }

 useEffect(()=>{if(!room||room.bot||!code||!id)return;
 const round=room.round??1;
 const q=new MoveQueue<Room>({
  send:m=>api({action:'move',path:m.path,code,round:m.round,slot:m.slot,x:m.x,y:m.y,score:m.score,revision:m.revision}),
  read:async()=>{const r=await fetch('/api/room?code='+code,{headers:{authorization:'Bearer '+id},signal:AbortSignal.timeout(8000)});if(!r.ok){if(r.status===404||r.status===410){q.cancel();setRoom(previous=>previous?{...previous,finished:true,winner:null,endReason:r.status===410?'expired':'unavailable',end:Date.now()}:previous);}throw Error();}return await r.json() as Room},
  game:r=>r.players.find(p=>p.id===id)!.game,
  accept:(r,optimistic)=>{
   // A concurrent attack can change the bonus on a move already in flight.
   if((r.attack||r.gold)&&!r.finished&&(r.round??1)===round&&q.pending.length){
    let base=r.players.find(p=>p.id===id)!.game;
    for(const m of q.pending){
     m.score=base.score;
     base=m.after=resolvePlacement(base,r.seed,m.slot,m.x,m.y,r.sequence,false,goldAt(r,Date.now()+clockOffset.current,base.goldClaim)).game;
    }
    optimistic=base;
   }
   if(r.finished||(r.round??1)!==round){q.cancel();optimistic=null}acceptRoom(optimistic?{...r,players:r.players.map(p=>p.id===id?{...p,game:optimistic}:p)}:r);setConnection(q.pending.length?'syncing':'online')},
  error:()=>{if(!q.cancelled)setConnection('reconnecting')},wait:()=>new Promise(r=>setTimeout(r,1000))
 });queue.current=q;return()=>{q.cancel();if(queue.current===q)queue.current=null};
 },[code,id,room?.round]);
 useEffect(()=>{
  if(!room?.bot||room.finished||!room.start||!opponent||opponent.game.over)return;
  const start=room.start,level=room.bot,session=botSession.current,motionMs=window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:360;let worker:Worker|null=null,cancelled=false,placementTimer=0;
  const timer=setTimeout(()=>{
   worker=new Worker(new URL('./bot.worker.ts',import.meta.url),{type:'module'});
   worker.onerror=()=>{worker?.terminate();if(!cancelled){setToast('Ошибка бота. Начни новый матч.');setRoom(r=>r?.bot?{...r,botError:true,finished:true,winner:null,endReason:'bot_error',end:Date.now()}:r)}};
   worker.onmessage=({data})=>{worker?.terminate();if(cancelled||session!==botSession.current)return;
    if(data.error){setToast('Ошибка бота. Начни новый матч.');setRoom(r=>r?.bot?{...r,botError:true,finished:true,winner:null,endReason:'bot_error',end:Date.now()}:r);return;}
    const action=data.result as BotMove|null;
    if(action){const shape=opponent.game.pieces[action.slot]!;const cells=SHAPES[shape];setBotPointer({x:(action.x+(Math.max(...cells.map(p=>p[0]))+1)/2)/8,y:(action.y+(Math.max(...cells.map(p=>p[1]))+1)/2)/8,figureX:action.x/8,figureY:action.y/8,shape,key:performance.now()});}
    placementTimer=window.setTimeout(()=>{if(cancelled||session!==botSession.current)return;setBotPointer(null);
    setRoom(r=>{if(!r?.bot||r.finished||r.start!==start)return r;if(r.mode==='time'&&Date.now()>=start+(r.duration??60)*1000)return {...r,...botOutcome(r.players[0].game,r.players[1].game,r.target,true,true),end:start+(r.duration??60)*1000,endReason:'time'};const b=r.players[1];
     const placement=action?resolvePlacement(b.game,r.seed,action.slot,action.x,action.y,r.sequence,false,goldAt(r,Date.now(),b.game.goldClaim)):null;
     const next=placement?recorded(placement):{...b.game,over:true};
     const human=r.players[0];
     const players=[r.attack&&placement?{...human,game:freezeRival(human.game,placement)}:human,{...b,game:next,art:placement?moveArt(placement):b.art}],outcome=botOutcome(players[0].game,next,r.target,r.mode==='time');return {...r,players,...outcome,endReason:outcome.finished?(r.mode!=='time'&&players.some(p=>p.game.score>=r.target)?'target':'no_moves'):undefined,end:outcome.finished?Date.now():null}});
    },action?motionMs:0);
   };
   const latest=botGameRef.current??opponent.game;
   const star=goldAt(room,Date.now()+motionMs,latest.goldClaim);
   worker.postMessage({type:'move',game:{...latest,review:undefined},seed:room.seed,sequence:room.sequence,level,star});
  },Math.max(0,start-Date.now())+Math.max(0,BOT_LEVELS[level].delay-motionMs));
  return()=>{cancelled=true;clearTimeout(timer);clearTimeout(placementTimer);worker?.terminate();setBotPointer(null)};
 },[room?.bot,room?.start,room?.finished,opponent?.game.score,opponent?.game.over]);
 useEffect(()=>{
  if(!expired||finished)return;
  if(room?.bot)setRoom(r=>r?.bot&&!r.finished?{...r,...botOutcome(r.players[0].game,r.players[1].game,r.target,true,true),end:deadline,endReason:'time'}:r);
 },[expired,finished,room?.bot,deadline]);
 useEffect(()=>{if(!effect)return;const t=setTimeout(()=>setEffect(null),effect.allClear?1100:effect.cleared.length?720:(effect.appearance??fx).landing==='plain'?180:440);return()=>clearTimeout(t)},[effect]);
 const resultKey=room?(code?code+':'+(room.round??1):'bot:'+room.seed+':'+room.start):'solo:'+seed;
 useEffect(()=>{
  if(!finished||effect||playedResult.current===resultKey)return;
  playedResult.current=resultKey;
  if(room?.endReason==='expired'||room?.endReason==='unavailable')return;
  if(room){if(room.coop)audio.current?.play('win');else if(room.teamBattle){if(room.winner)audio.current?.play(room.winner==='you'?'win':'lose');}else if(room.race)audio.current?.play('win');else if(!room.botError&&room.players.length===2&&room.winner)audio.current?.play(room.winner==='you'?'win':'lose');}
  else audio.current?.play(activeMode==='score'&&game.score>=goal||timed&&expired&&!game.over?'win':'lose');
 },[finished,effect,resultKey,room?.winner,room?.botError,activeMode,game.score,goal,timed,expired,game.over]);
 function place(i:number,slot=selected,path?:string){
  if(slot===null||!enabled||(room?.coop&&moving.current))return;
  const current=liveGame.current??game;
  if(soloFinished(current,activeMode,goal,!!deadline&&Date.now()+(room&&!room.bot?clockOffset.current:0)>=deadline))return;
  const shape=current.pieces[slot];if(shape===null||!fits(current.board,shape,i%8,Math.floor(i/8)))return;
  if(room&&!room.bot&&!queue.current)return;
  const placedAt=Date.now();
  const animation=resolvePlacement(current,room?.seed??seed,slot,i%8,Math.floor(i/8),room?.sequence,false,goldAt(room,placedAt+clockOffset.current,current.goldClaim));
  if(!room||room.bot){animation.game=recorded(animation,undefined,path,placedAt);tasks.record(questMove(animation))}
  liveGame.current=animation.game;generation.current++;
  if(room?.bot){setRoom(r=>{if(!r?.bot||r.finished)return r;
   const human=r.players[0];
   const applied=human.game===current?animation.game:recorded(resolvePlacement(human.game,r.seed,slot,i%8,Math.floor(i/8),r.sequence,false,goldAt(r,placedAt,human.game.goldClaim)),undefined,path,placedAt);
   const bot=r.players[1];
   const players=[{...human,game:applied},r.attack?{...bot,game:freezeRival(bot.game,animation)}:bot];
   const outcome=botOutcome(applied,players[1].game,r.target,r.mode==='time');return {...r,players,...outcome,endReason:outcome.finished?(r.mode!=='time'&&players.some(p=>p.game.score>=r.target)?'target':'no_moves'):undefined,end:outcome.finished?Date.now():null}});}
  else if(room){if(room.coop)moving.current=true;setConnection('syncing');setRoom(r=>r?{...r,myTurn:r.coop?false:r.myTurn,nextPlayer:r.coop?(r.nextPlayer??0)+1<r.players.length?(r.nextPlayer??0)+1:0:r.nextPlayer,players:r.players.map(p=>r.coop||p.id===id?{...p,game:animation.game}:p)}:r);queue.current!.enqueue({path,round:room.round??1,slot,x:i%8,y:Math.floor(i/8),score:current.score,revision:room.coop?room.revision:undefined,after:animation.game,committed:(score)=>tasks.record({...questMove(animation),points:Math.max(0,score-current.score)})});}
  else{const began=started||Date.now();
   if(!started)setStarted(began);
   if(endless)persistRun(animation.game.over?null:{game:animation.game,seed,started:began});
   setLocal(animation.game);if(soloFinished(animation.game,activeMode,goal))setEnded(Date.now());}
  setEffect({...animation,key:performance.now()});audio.current?.play(animation.cleared.length?'clear':'place',animation.game.streak);vibrate(animation.allClear?[30,35,55]:animation.cleared.length?[15,25,20]:10);setSelected(null);setHover(null);
 }

 const {publish:publishPointer,remote:partnerPointer}=usePartnerPointer({id,code,coop:!!room?.coop,canSend:!!room?.coop&&enabled,canWatch:!!room?.coop&&!room.myTurn&&!finished&&!!room.start&&countdown===0,round:room?.round??1,revision:room?.revision??0});
 const beforeFinish=useBeforeFinish(resultKey,finished,{xp:rating?.xp,balance:wallet.balance});
 const paidHints=useHints(wallet,'solo-'+seed,game);
 const {boardRef,drag,begin:beginDrag,update:updateDrag,end:endDrag,cancel:cancelDrag}=useDrag(game,enabled&&!paidHints.pending||hinting&&!!room?.coop&&!room.myTurn&&!signalBusy,(i,slot,path)=>{if(hinting)void sendSignal('placement',i,slot);else place(i,slot,path)},setSelected,setHover,publishPointer,controls);
 const advice=!room&&enabled?paidHints.move:null;

 function startPractice(next:TrainingMode,run:ReturnType<typeof readEndless>){
  const nextSeed=run?.seed??randomSeed();
  setSeed(nextSeed);setLocal(run?.game??fresh(nextSeed,true));
  setStarted(run?.started??0);setTrainingMode(next);
  setSoloRules({mode:next,duration,target});
 }
 async function reset(intent:'auto'|'new'|'resume'='auto'){if(purchasing.current)return false;if(room&&!room.bot&&room.endReason!=='expired'&&room.endReason!=='unavailable'){setBusy(true);try{if(room.dailyDate)await queue.current?.whenIdle();const result=await api({action:'resign',code,round:room.round??1});acceptRoom(result);if(!room.coop&&!room.teamBattle&&!room.race&&result.players.length===2&&result.winner&&playedResult.current!==resultKey){playedResult.current=resultKey;audio.current?.play(result.winner==='you'?'win':'lose');}void refreshRating();}catch(e){setToast((e as Error).message);setBusy(false);return false;}}setSoloRules(null);botSession.current++;setupWorker.current?.terminate();queue.current?.cancel();queue.current=null;liveGame.current=null;generation.current++;moving.current=false;setBusy(false);cancelDrag();setEffect(null);setEnded(0);
 const next=intent==='new'?trainingMode:room||intent==='resume'?'endless':activeMode;
 const resume=intent==='resume'||(intent==='auto'&&!!room);
 if(next==='endless'&&!resume)persistRun(null);
 startPractice(next,resume?savedRun:null);
 if(intent==='auto'&&!room&&soloRules)setSoloRules(soloRules);
 setRoom(null);roomSnapshot.current=null;setCode('');setSelected(null);setModal('');history.replaceState(null,'',location.pathname);return true}
 async function leaveForMode(){const next=pendingMode;setPendingMode('');if(await reset()&&next)setModal(next)}
 function returnToMatch(){if(!recovery)return;const {code:roomCode,room:found}=recovery;setCode(roomCode);acceptRoom(found,true);setRecovery(null);setModal('');history.replaceState(null,'','?room='+roomCode)}
 async function declineReturn(){if(!recovery)return;const {code:roomCode,room:found}=recovery;if(found.finished){localStorage.removeItem('block-active-room');setRecovery(null);return;}setBusy(true);try{await api({action:'resign',code:roomCode,round:found.round??1});localStorage.removeItem('block-active-room');setRecovery(null);void refreshRating();setToast(!found.start?'Комната закрыта.':found.coop||found.race||found.teamBattle?'Вы покинули матч.':'Вы покинули матч. Засчитано поражение.')}catch(e){setToast((e as Error).message)}finally{setBusy(false)}}
 useEffect(()=>{if(!room?.rematchClosed||!room.finished||!code)return;const leaver=room.players.find(p=>p.left&&p.id!==id);if(!leaver)return;void reset().then(ok=>{if(ok)setToast(leaver.name+' отказался от реванша. Комната закрыта.')})},[room?.rematchClosed,room?.finished,code,id]);
 async function setRoyaleBots(royaleBots:number){
  if(!room?.royale||!room.isHost||busy||room.start!==null)return;
  setBusy(true);
  try{acceptRoom(await api({action:'royale-bots',code,round:room.round??1,royaleBots}))}
  catch(e){setToast((e as Error).message)}finally{setBusy(false)}
 }
 async function setReady(ready:boolean){setBusy(true);try{acceptRoom(await api({action:'ready',code,round:room?.round??1,ready}));}catch(e){setToast((e as Error).message)}finally{setBusy(false)}}
 async function rematch(ready:boolean){if(searching||!room?.finished||!code)return;setBusy(true);generation.current++;try{acceptRoom(await api({action:'rematch',code,round:room.round??1,ready}));}catch(e){setToast((e as Error).message)}finally{setBusy(false)}}
 function teamTotal(team:number){return room?.players.filter(p=>p.team===team).reduce((sum,p)=>sum+p.game.score,0)??0;}
 async function chooseTeam(team:number){setBusy(true);try{acceptRoom(await api({action:'team',code,round:room?.round??1,team}));}catch(e){setToast((e as Error).message)}finally{setBusy(false)}}
 function teamTable(){if(room?.start!=null)return <TeamOverview key={room.round} room={room} id={id} now={now+clockOffset.current}/>;return <><h2>{room?.finished?'Итоги команд':'Команды'}</h2><p>{room?.botLevel?'Игроки против ботов · '+BOT_LEVELS[room.botLevel].name+(room.attack||room.gold?' · '+modName(room):''):'Общий счёт команды — сумма очков её игроков. Для старта в командах должно быть поровну участников.'}</p>{[0,1].map(team=><section className="team-card" key={team}><h3>{team===0?'🔵 Синие':room?.botSize?'🟠 Боты':'🟠 Оранжевые'} · {teamTotal(team).toLocaleString('ru')} очк.</h3>{room?.players.filter(p=>p.team===team).map(p=><div className="team-member" key={p.id}><span><Mini p={p}/>{roomName(p,id)}{p.withdrawn?(p.id===id?' · вышли':' · вышел'):p.game.over?' · закончилось место на поле':''}</span><b>{p.game.score.toLocaleString('ru')}</b></div>)}{room&&!room.botSize&&!room.start&&!room.finished&&<button className="secondary" disabled={busy||me?.team===team||room.players.filter(p=>p.team===team).length>=5} onClick={()=>chooseTeam(team)}>{me?.team===team?'Ваша команда':'Выбрать команду'}</button>}</section>)}</>}
 function raceTable(){
  const reserved=room?.royale&&room.start===null?room.royaleBots??0:0;
  return <><h2>{room?.royale?'Королевская битва':room?.finished?'Итоги гонки':'Участники гонки'}</h2><p>{room?.royale?ROYALE_LIMIT-openSeats(room):room?.players.length} из {room?.royale?ROYALE_LIMIT:10} · Дружеская игра</p><div className="leader-scroll"><table className="leader-table"><thead><tr><th>№</th><th>Игрок</th><th>Очки</th></tr></thead><tbody>{[...(room?.players??[])].sort((a,b)=>(a.place??1)-(b.place??1)).map(p=><tr key={p.id} className={p.id===id?'leader-self':''}><td>{room?.start?p.place:'—'}</td><th scope="row"><span><Mini p={p}/>{roomName(p,id)}</span><small>{p.outReason?exitLabels[p.outReason]:p.withdrawn?'Вышел':p.out?'Выбыл':p.game.over?'Закончилось место на поле':room?.finished?'Финиш':room?.start?'Играет':'Готов'}</small></th><td><b>{p.game.score.toLocaleString('ru')}</b></td></tr>)}{Array.from({length:reserved},(_,i)=><tr key={'bot-'+i}><td>—</td><th scope="row">Бот {i+1} · {strengths[strength(room!.seed,i)].name}</th><td>Готов</td></tr>)}</tbody></table></div></>}
 async function copy(){try{await navigator.clipboard.writeText(location.origin+'/?room='+code);setToast('Ссылка скопирована. Отправьте её другу!')}catch{setToast('Код комнаты: '+code)}}
 async function prepareSearch(){if(!room)return;if(!room.finished)throw Error('Сначала заверши матч');await reset();if(roomSnapshot.current)throw Error('Не удалось выйти из комнаты');}
 const canSignal=!!room?.coop&&!finished&&!!room.start&&countdown===0;
 const canHint=canSignal&&!room?.myTurn;
 useEffect(()=>{setHinting(false);setSelected(null);setHover(null)},[code,room?.round,room?.revision,room?.myTurn,finished]);
 async function sendSignal(kind:string,cell?:number,slot=selected){
  if(!canSignal||signalBusy)return;
  if(kind==='placement'&&(!canHint||slot===null||cell===undefined||game.pieces[slot]===null))return;
  if(kind==='placement'&&!fits(game.board,game.pieces[slot!]!,cell!%8,Math.floor(cell!/8))){setToast('Здесь фигура не помещается. Выбери свободное место.');return;}
  setSignalBusy(true);
  try{const response=await api({action:'signal',code,round:room?.round??1,revision:room?.revision??0,kind,...(kind==='placement'?{slot,x:cell!%8,y:Math.floor(cell!/8)}:{})});acceptRoom(response);if(kind==='placement'){setHinting(false);setSelected(null);setHover(null);setToast('Место показано напарнику');}}
  catch(e){setToast((e as Error).message)}finally{setSignalBusy(false);}
 }
 const visibleSignals=canSignal?room?.signals?.filter(s=>s.round===(room.round??1)&&s.revision===(room.revision??0)&&s.expires>now+clockOffset.current)??[]:[];
 const friendSignals=visibleSignals.filter(s=>s.actor!==room?.players.findIndex(p=>p.id===id));
 const friendSignal=[...friendSignals].reverse().find(s=>s.kind!=='placement')??friendSignals.find(s=>s.kind==='placement');
 const hintCellColors=Array.from({length:64},()=>[] as string[]);
 for(const signal of visibleSignals)if(signal.kind==='placement'&&signal.shape!==undefined)for(const [dx,dy] of SHAPES[signal.shape]){const x=signal.x!+dx,y=signal.y!+dy;if(x>=0&&x<8&&y>=0&&y<8)hintCellColors[y*8+x].push(hintColors[signal.actor%hintColors.length]);}
 const signalText=friendSignal?friendSignal.kind==='nice'?'Отлично!':friendSignal.kind==='wait'?'Подожди!':friendSignal.kind==='placement'?`Сюда · фигура ${(friendSignal.slot??0)+1}`:'Сюда!':'';
 const valid=selected!==null&&hover!==null&&game.pieces[selected]!==null&&fits(game.board,game.pieces[selected]!,hover%8,Math.floor(hover/8));
 const ghost=valid?SHAPES[game.pieces[selected!]!].map(([x,y])=>(Math.floor(hover!/8)+y)*8+hover!%8+x):[];
 const otherStar=goldAt(room,now+clockOffset.current,opponent?.game.goldClaim);
 const star=goldAt(room,now+clockOffset.current,game.goldClaim);
 const preview=valid&&!hinting?resolvePlacement(game,room?.seed??seed,selected!,hover!%8,Math.floor(hover!/8),room?.sequence,true,star):null;
 const watch=useRoyaleWatch(room,id,resultKey);
 const viewing=!effect?watch.selected:undefined;
 const displayBoard=game.board;
 function matchSettings(locked=false,training=false){
  const selectedMode=locked?activeMode:training?trainingMode:mode;
  const selectedDuration=locked?limit:duration,selectedGoal=locked?goal:target;
  return <div className="match-settings"><div className="targets rule-tabs">{training&&<button disabled={locked||busy} className={selectedMode==='endless'?'chosen':''} onClick={()=>setTrainingMode('endless')}>Без конца</button>}<button disabled={locked||busy} className={selectedMode==='score'?'chosen':''} onClick={()=>training?setTrainingMode('score'):setMode('score')}>До очков</button><button disabled={locked||busy} className={selectedMode==='time'?'chosen':''} onClick={()=>training?setTrainingMode('time'):setMode('time')}>На время</button></div>{selectedMode==='endless'?<p>Без цели и таймера. Набирай очки, пока есть место для фигур.</p>:<><div className="section-label">{selectedMode==='time'?'ДЛИТЕЛЬНОСТЬ':'ЦЕЛЬ ПО ОЧКАМ'}</div><div className={'targets '+(selectedMode==='score'?'score-targets':'')}>{(selectedMode==='time'?[30,60,120]:[1000,3000,5000,10000]).map(n=><button key={n} disabled={locked||busy} className={(selectedMode==='time'?selectedDuration:selectedGoal)===n?'chosen':''} onClick={()=>selectedMode==='time'?setDuration(n):setTarget(n)}>{selectedMode==='time'?(n===30?'30 сек':n===60?'1 мин':'2 мин'):n.toLocaleString('ru')}</button>)}</div></>}</div>;
 }



 useEffect(()=>{
  if(!android?.gameReady)return;
  android.gameReady();
  const check=()=>android?.checkGame?.();
  window.addEventListener('online',check);
  const timer=setInterval(()=>{if(!document.hidden)check()},15*60*1000);
  return()=>{clearInterval(timer);window.removeEventListener('online',check)};
 },[]);
 useEffect(()=>{
  if(!android?.applyGame||room||modal||searching||busy||drag||finished)return;
  if(started&&(!endless||readEndless()?.game.score!==game.score))return;
  const apply=()=>android?.applyGame?.();
  window.addEventListener('game-resume',apply);
  return()=>window.removeEventListener('game-resume',apply);
 },[room,modal,searching,busy,drag,finished,started,endless,game.score]);
 return <HintWallet.Provider value={wallet}><Viewer.Provider value={rating?.publicId}><main className="compact-app"><Messenger id={id} countdown={countdown}/><LevelUp id={id} xp={rating?.xp}/><header><a className="brand" href="/" onClick={e=>{if(room){e.preventDefault();setModal('leave')}}}><span className="brand-icon"><Blocks size={25}/></span>block<span>race</span><small>ONLINE</small></a><div className="header-right"><button className="rating-badge" aria-label="Таблица лидеров по рейтингу" onClick={()=>setModal('leaderboard')}><Trophy size={17}/>{rating?.rating??'…'}</button><span className="tag">Блоки. Скорость. Победа.</span>{id&&<SharedProfile viewer={id} countdown={countdown}/>}<QuickMusic blocked={!!modal||!!countdown}/><BellButton id={id} open={modal==='inbox'} click={()=>setModal('inbox')}/><button className="avatar" data-frame={wallet.frame} onClick={()=>setModal('profile')} aria-label="Профиль и имя игрока"><Face id={id} name={name}/></button></div></header>
 <nav className="game-nav" aria-label="Управление игрой"><Lobby activity={finished?'':!room?'solo':room.bot?'bot':room.dailyDate?'daily':room.coop?'coop':room.teamBattle?'team':room.royale?'royale':room.race?'race':room.ranked?'ranked':room.attack||room.gold?'attack':'create'} id={id} name={name} available={!room||room.finished} switching={busy} onPrepareInvitation={prepareInvitation} roomCode={code} inviteRoom={room?.isHost&&!room.dailyDate&&!room.finished&&room.start===null&&(room.royale?openSeats(room)>0:room.players.length<(room.botSize??((room.race||room.teamBattle||room.coop)?10:2)))?room:undefined} open={modal==='online'} onOpen={()=>setModal(searching?'online':'menu')} onBack={goBack} onClose={()=>setModal('')} onNotice={setToast} onMatch={enterInvitedMatch} onSearching={setSearching} onPrepareSearch={prepareSearch}/><PassButton pass={wallet.pass} open={()=>{cancelDrag();setModal('pass')}}/><QuestButton tasks={tasks} open={()=>{cancelDrag();setModal('quests')}}/><button className="nav-button" aria-label="Настройки" title="Настройки" onClick={()=>{cancelDrag();setModal('settings')}}><Settings size={19}/></button>{code&&!room?.dailyDate&&<button className="nav-button" aria-label="Скопировать ссылку на комнату" onClick={copy}><Copy size={17}/></button>}<MobileBalance value={wallet.balance} open={compact=>{cancelDrag();setModal(compact?'balance':'shop')}}/></nav>
 <div className="arena">
 <section className="game-area"><div className="game-top"><div><span className="live-dot"/>{room?.dailyDate?'ЕЖЕДНЕВНОЕ ИСПЫТАНИЕ':room?.coop?'ТОВАРИЩЕСТВО':room?.botSize?'ПРОТИВ БОТОВ '+room.botSize+'×'+room.botSize:room?.teamBattle?'КОМАНДНЫЙ БОЙ':room?.royale?'БИТВА':room?.race?'ДРУЖЕСКАЯ ГОНКА':room?.bot?(room.attack||room.gold?'БОТ'+(room.attack?' ❄':'')+(room.gold?' ★':''):'ДУЭЛЬ С БОТОМ'):room?.gold?(room.attack?'❄ + ★':'★ ЗОЛОТО'):room?.attack?'❄ ЗАМОРОЗКА':room?.ranked?'РЕЙТИНГОВАЯ ДУЭЛЬ':room?'ОНЛАЙН-ДУЭЛЬ':'ТРЕНИРОВКА'}</div>{room&&!room.bot&&<RoomChat key={code+":"+(room.round??1)} messages={room.chat??[]} title={room.dailyDate?"Чат испытания дня":"Чат комнаты"} playerIndex={room.players.findIndex(p=>p.id===id)} onSend={async text=>{const response=await api({action:"chat",code,round:room.round??1,text});setRoom(prev=>prev&&prev.seed===response.seed&&prev.round===response.round?{...prev,chat:response.chat}:prev)}}/>}{room&&!room.bot&&room.endReason!=="expired"&&room.endReason!=="unavailable"&&<span className={"connection-status "+connection} role="status" aria-live="polite"><i/>{connection==="reconnecting"?"Нет сети":ping===null?"…":ping+" мс"}</span>}<span className="timer" aria-label={endless?'Без ограничения времени':undefined}>{endless?'∞':String(Math.floor(clockSeconds/60)).padStart(2,'0')+':'+String(clockSeconds%60).padStart(2,'0')}</span><button className="icon" aria-label="Новая игра" onClick={()=>setModal('leave')}><RotateCcw size={18}/></button></div><div className={'score-line '+(duel?'has-bot':'')}><div><span>{preview&&drag?<em className="move-value">+{preview.gained}{preview.allClear?' · Всё поле':preview.cleared.length?' · Линий '+(preview.rows.length+preview.cols.length):' очк.'}</em>:room?.attack&&game.frozen?<em className="ice-count">❄ Бонусы ×½ · {game.frozen}</em>:room?.coop?'ОБЩИЙ СЧЁТ':'ВАШ СЧЁТ'}</span><strong className="animated-score"><AnimatedScore key={resultKey} value={game.score}/></strong>{duel&&<small className="bot-match-goal">{timed?limit+' сек':'Цель '+goal.toLocaleString('ru')}</small>}</div>{duel&&room&&opponent?<div className="bot-mini-hud"><div className="bot-mini-score"><span>{room.bot?BOT_LEVELS[room.bot].name+' бот':<><Mini p={opponent}/>{opponent.name}</>}</span><b><AnimatedScore key={resultKey+':opponent'} value={opponent.game.score}/></b><small>{opponent.game.over?'Закончилось место на поле':room.attack&&opponent.game.frozen?<em className="ice-count">❄ ×½ · {opponent.game.frozen}</em>:room.bot?'Очки бота':opponent.rating!=null?<Rank rating={opponent.rating}/>:'Очки соперника'}</small></div><div data-skin={opponent.appearance?.skin??"default"} className="bot-board bot-mini-board" role="img" aria-label={(room.bot?'Поле бота':'Поле соперника')+': занято '+opponent.game.board.filter(Boolean).length+' из 64 клеток'}>{opponent.game.board.map((cell,i)=><i key={i} className={'c'+cell+(otherStar?.cell===i?' mini-star':'')}/>)}<OpponentArt key={opponent.id} player={opponent}/>{room.bot&&botPointer&&!finished&&<div className="partner-pointer-layer bot-pointer-layer"><BotDrag key={botPointer.key} point={botPointer}/></div>}</div></div>:<div className={'goal '+(!room||room.coop?'training-goal':'')}>{room?.royale?<span>{room.finished?'Финиш':room.start?'До выбывания':'Игроки'} <b>{room.finished?'':room.start?Math.max(0,30*((room.cuts??0)+1)-elapsed)+' с':(ROYALE_LIMIT-openSeats(room))+'/'+ROYALE_LIMIT}</b></span>:endless?<span>{room?.dailyDate?'Испытание дня':'Бесконечная игра'}</span>:<><Flag size={17}/><span>{timed?'На время':'Цель'} <b>{timed?(limit===30?'30 сек':limit===60?'1 мин':'2 мин'):goal.toLocaleString('ru')}</b></span></>}{room?.coop&&room.players.length>=2&&<small className="training-record">★ Рекорд команды: {Math.max(room.coopBest??0,game.score).toLocaleString('ru')}</small>}{!room&&(endless||timed)&&<small className="training-record">★ Рекорд{timed?' · '+limit+' сек':''}: {trainingBest?trainingBest.toLocaleString('ru')+' очк.':'—'}{endless&&wallet.balance!==null&&<button className="coin-counter" title="Магазин" aria-label={'Магазин · монет '+wallet.balance} disabled={busy} onClick={()=>{cancelDrag();setModal('shop')}}>🪙 {wallet.balance.toLocaleString('ru')}</button>}</small>}</div>}</div><div className="progress" style={{visibility:endless||room?.royale?'hidden':undefined}}><i style={{width:(timed?Math.min(100,(limit-clockSeconds)/limit*100):Math.min(100,(room?.teamBattle?teamTotal(me?.team??0):game.score)/goal*100))+'%'}}/></div>
 {!duel&&!room?.bot&&<div className="opponent-strip">{room?.dailyDate?<><span>Одна попытка · одинаковые фигуры для всех</span><button className="text-button" onClick={()=>setModal('daily')}>Рейтинг →</button></>:room?.coop?<><span className={room.myTurn?'coop-turn':''}>{!room.start?'Ждём игроков':finished?'Совместный результат':room.myTurn?'Ваш ход':<>Ход: <Mini p={room.players[room.nextPlayer??0]}/>{room.players[room.nextPlayer??0]?.name??"напарник"}</>}</span><button className="text-button" onClick={()=>setModal('coopplayers')}>{room.players.filter(p=>!p.left).length}/10</button><button className="text-button" disabled={!canSignal} onClick={()=>{if(hinting){setHinting(false);setSelected(null);setHover(null)}else{cancelDrag();setModal('coophelp')}}}>{hinting?'Отмена подсказки':'Подсказать'}</button></>:room?.teamBattle?<><span className="team-hud">🔵 {teamTotal(0).toLocaleString('ru')} · 🟠 {teamTotal(1).toLocaleString('ru')}</span><button className="text-button" onClick={()=>setModal('teams')}>Команды →</button></>:room?.race?<><span>{room.royale&&!room.start?'В комнате · '+(ROYALE_LIMIT-openSeats(room))+' / '+ROYALE_LIMIT:room.royale&&room.start?'В игре · '+room.players.filter(p=>!p.out).length+' / '+room.players.length:room.start?`Ваше место: ${me?.place??1} / ${room.players.length}`:`В комнате: ${room.players.length} / 10`}</span><button className="text-button" onClick={()=>setModal('raceboard')}>Участники →</button></>:<span>{room?'Ожидаем подключения друга':searching?'Ищем соперника · можно тренироваться':(game.protection??0)>0?'Защита серии · осталось ходов: '+game.protection:game.streak?'Следующий ход без линии прервёт серию':'Собирай линии и освобождай поле'}</span>}{!room&&enabled&&<button className="coach-button" aria-pressed={!!advice} disabled={paidHints.disabled} onClick={paidHints.ask}>{paidHints.label}</button>}</div>}
 {hinting&&<div className="hint-mode-banner" role="status"><b>РЕЖИМ ПОДСКАЗКИ</b><span>Перетащи фигуру на поле и отпусти</span></div>}
 <div data-pulse={String((effect?.appearance??fx).pulse)} className={'board-wrap '+(room?.attack&&game.frozen?'frost ':'')+(hinting?'hint-mode ':'')+(effect?.allClear?'celebrate all-clear':effect?.cleared.length?'celebrate':'')}>{viewing?<div className="board watch-board" data-skin={viewing.appearance?.skin??'default'} role="img" aria-label={'Поле · '+viewing.name}>
  {viewing.game.board.map((cell,i)=><div key={i} className={'cell c'+cell}/>)}
  <OpponentArt key={viewing.id} player={viewing}/>
 </div>:<div ref={boardRef} className="board" onPointerLeave={()=>{if(!drag)setHover(null)}}>{displayBoard.map((cell,i)=><button key={i} aria-label={`Строка ${Math.floor(i/8)+1}, столбец ${i%8+1}${star?.cell===i?', золотая клетка':''}${cell?', занят':''}`} className={'cell c'+cell+(advice?.cells.includes(i)?' advice':'')+(star?.cell===i?' gold-cell':'')+(hintCellColors[i].length?' partner-hint':'')+(ghost.includes(i)?' ghost c'+(game.pieces[selected!]!%5+1):'')+(preview?.cleared.includes(i)?' line-preview':'')+(effect?.placed.includes(i)&&!effect.cleared.includes(i)?' landing':'')} style={{'--delay':(i%8+Math.floor(i/8))*12+'ms',...(hintCellColors[i].length?{backgroundColor:hintCellColors[i][0]+'99',boxShadow:hintCellColors[i].map((color,index)=>`inset 0 0 0 ${3+index*3}px ${color}`).join(',')}:{} )} as CSSProperties} onPointerEnter={()=>{if(!drag)setHover(i)}} onClick={e=>{if(!hinting&&e.detail===0)void place(i)}}>{star?.cell===i&&<span className="gold-star" aria-hidden="true">★<small>{star.seconds}</small></span>}</button>)}</div>}
 {friendSignal&&<div className="coop-signal-message" role="status"><Mini p={room?.players[friendSignal.actor]}/>{room?.players[friendSignal.actor]?.id===id?'Вы':room?.players[friendSignal.actor]?.name}: {signalText}</div>}
 {partnerPointer&&<div className="partner-pointer-layer"><PartnerDrag key={partnerPointer.revision+':'+partnerPointer.slot+':'+partnerPointer.shape} point={partnerPointer} label={<><Mini p={room?.coop?room.players[room.nextPlayer??0]:opponent}/>{room?.coop?room.players[room.nextPlayer??0]?.name:opponent?.name}</>}/></div>}
 {effect&&<div {...effectAttributes(effect.appearance??fx)} className="effects-layer" aria-hidden="true" key={effect.key}>
  {effect.cleared.length>0&&<ComboBurst streak={effect.game.streak}/>}
  <MoveVisual effect={effect} look={effect.appearance??fx}/>
  {effect.cleared.length>0&&<div className={'combo '+(effect.allClear?'perfect-clear':'')}><b>{effect.allClear?'ПОЛНАЯ ОЧИСТКА!':effect.rows.length+effect.cols.length>1?'ЛИНИЙ: '+(effect.rows.length+effect.cols.length):'ЛИНИЯ!'}</b><span>+{effect.gained}</span><small>{effect.goldBonus>0&&<b className="gold-bonus">★ +{effect.goldBonus} </b>}{room?.attack?<span>❄ Заморозка · ходов +{Math.min(5,2+effect.rows.length+effect.cols.length)}</span>:effect.allClear?'Бонус +'+effect.allClearBonus+' за пустое поле · +'+effect.clearBonus+' за очистку':'Бонус за очистку +'+effect.clearBonus}{effect.streakBonus>0&&<><br/>Серия ×{effect.game.streak} · ещё +{effect.streakBonus}</>}{effect.rows.length+effect.cols.length>1&&<><br/>🛡 Защита серии +{effect.rows.length+effect.cols.length-1}</>}</small></div>}
 </div>}{room&&!room.start&&!room.finished&&(room.coop||room.race||room.teamBattle)?<ReadyOverlay royale={room.royale} royaleBots={room.royaleBots} onBots={setRoyaleBots} botSize={room.botSize} botLabel={room.botLevel?BOT_LEVELS[room.botLevel].name+(room.attack?" ❄":"")+(room.gold?" ★":""):undefined} players={room.players} id={id} code={code} coop={room.coop} race={room.race} teamBattle={room.teamBattle} busy={busy} isHost={room.isHost} onReady={setReady} onCopy={copy} onInvite={()=>setModal('online')} onTeams={()=>setModal('teams')}/>:room&&!room.start&&!room.finished&&<div className="board-overlay"><Users size={36}/><h2>Ждём соперника</h2><p>Отправь другу ссылку на комнату</p><button className="primary" onClick={copy}><Copy size={17}/> Пригласить друга</button><span className="room-code">{code}</span><button className="text-button" onClick={()=>setModal('online')}>Пригласить игроков онлайн →</button></div>}{countdown>0&&<div className="board-overlay"><span className="countdown">{countdown}</span><p>Приготовьтесь! Начинаем вместе</p></div>}{finished&&!effect&&<div className={'board-overlay result-overlay '+((room?.race||room?.teamBattle)?'race-overlay':'')}><Trophy size={44} color="var(--lime)"/><h2>{room?.endReason==='expired'?'Срок комнаты истёк':room?.endReason==='unavailable'?'Матч недоступен':room?.endReason==='cancelled'?'Матч отменён':room?.dailyDate?'Испытание завершено':room?.coop?(game.over?'Закончилось место на поле':'Партия завершена'):room?.teamBattle?(room.winner==='you'?'Ваша команда победила!':room.winner?'Победила другая команда':'Командная ничья!'):room?.royale&&room.winner==='you'?'Вы победили!':room?.race?`Вы заняли ${me?.place??1}-е место`:room?.botError?'Не удалось продолжить матч':room?room.winner==='you'?'Вы победили!':room.winner?'Вы проиграли':'Ничья!':timed&&expired?'Время вышло!':game.score>=goal&&!timed&&!endless?'Цель достигнута!':'Закончилось место на поле'}</h2>{room?.ranked&&me?.accuracy!=null&&opponent?<AccuracyResult me={me} rival={opponent} bonus={room.accuracyBonus} won={room.winner==='you'}/>:<p>{room?.teamBattle?<>🔵 {teamTotal(0).toLocaleString('ru')} : {teamTotal(1).toLocaleString('ru')} 🟠<br/>Вы: {game.score.toLocaleString('ru')}</>:room?.coop?'Общий счёт · '+game.score.toLocaleString('ru'):<>Вы: {game.score.toLocaleString('ru')}{opponent&&!room?.race&&<> · {room?.bot?'Бот':opponent.name}: {opponent.game.score.toLocaleString('ru')}</>}</>}</p>}<Results key={resultKey} before={beforeFinish} xp={rating?.xp} balance={wallet.balance} rating={room?.ranked?me?.rating??rating?.rating:undefined} delta={me?.ratingDelta} tasks={tasks.progress} review={game.review} open={()=>setModal('quests')}/>{(game.review||room?.players.some(p=>p.game.review))&&<button className="text-button" onClick={()=>setModal('review')}>Разбор партии →</button>}{room&&<p className="end-reason">{resultReason(room,id)}</p>}{room?.coop&&room.players.length>=2&&<p className="rating-result">Рекорд команды: {Math.max(room.coopBest??0,game.score).toLocaleString('ru')} очков</p>}{room?.teamBattle&&<button className="text-button" onClick={()=>setModal('teams')}>Итоги команд →</button>}{room?.race&&<button className="text-button" onClick={()=>setModal('raceboard')}>Все результаты →</button>}{!room&&(endless||timed)&&<p className="rating-result">Рекорд{timed?' за '+limit+' сек':''}: {trainingBest.toLocaleString('ru')} очков</p>}{!room&&endless&&game.over&&<ContinueRun balance={wallet.balance} used={game.revived} busy={busy} buy={buyChance} retry={!!savedRun?.pending}/>}
{room&&!room.bot&&!room.coop&&!room.unrewarded&&!room.dailyDate&&!me?.left&&(room.race?me?.place===1&&!me.withdrawn:room.winner==='you')&&<small className="gold-amount">+{room.winCoins??coins.win} монет</small>}
{room?.unrewarded&&<p className="rating-result">Лимит односторонних дуэлей · без опыта, монет и изменения рейтинга</p>}{room&&!room.bot&&room.players.length>=2&&room.endReason!=='expired'&&room.endReason!=='unavailable'?<RematchPanel players={room.players.filter(p=>!p.cpu)} id={id} round={room.round??1} busy={busy||searching} onReady={rematch} onLeave={reset}/>:room?.bot?<><button className="primary" disabled={busy} onClick={()=>startBot(true)}>{busy?'Готовим фигуры…':'Реванш'}</button><button className="text-button" disabled={busy} onClick={()=>openMode('bot')}>Изменить правила</button></>:<button className="primary" disabled={busy} onClick={()=>room?.dailyDate?setModal('daily'):reset()}>{room?.dailyDate?'Таблица испытания':'Ещё одна игра'}</button>}</div>}{expired&&!finished&&!room?.bot&&room&&<div className="board-overlay"><h2>Время вышло!</h2><p>Получаем итоговый счёт с сервера…</p></div>}{!viewing&&game.over&&!expired&&!finished&&!effect&&(room?.teamBattle?<TeamWatch room={room} id={id} now={now+clockOffset.current}/>:<div className="board-overlay"><h2>{me?.out?'Вы выбыли':'Закончилось место на поле'}</h2><p>{room?.royale?'Ваше место · '+me?.place:room?.race?'Ждём финиша гонки':'Ждём результата соперника'}</p></div>)}</div>
 <div className="tray">{viewing?<WatchControls {...watch}/>:game.pieces.map((shape,s)=><button key={s} disabled={shape===null||(!enabled&&!(hinting&&canHint))||(hinting&&signalBusy)} aria-label={'Выбрать фигуру '+(s+1)} className={'piece-slot '+(advice?.slot===s?'advised ':'')+(hinting?'hint-slot ':'')+(selected===s?'selected':'')+(drag?.slot===s?' dragging':'')+(partnerPointer?.slot===s?' partner-held':'')} onPointerDown={e=>beginDrag(e,s)} onPointerMove={updateDrag} onPointerUp={endDrag} onPointerCancel={cancelDrag} onLostPointerCapture={()=>{if(drag)cancelDrag()}} onClick={e=>{if(!hinting&&e.detail===0)setSelected(selected===s?null:s)}}>{shape!==null?<div className="shape" style={trayStyle(shape)}>{SHAPES[shape].map(([x,y],j)=><i key={j} className={'c'+(shape%5+1)} style={{gridColumn:x+1,gridRow:y+1}}/>)}</div>:<span className="used">✓</span>}</button>)}</div><p className="board-hint">{viewing?'Наблюдение · ваше место — '+me?.out:!room&&paidHints.error&&!advice?paidHints.error:advice?'Фигура №'+(advice.slot+1)+' · перетащи на выделенные клетки':!hinting&&!finished&&!!game.streak?<span className="combo-state" role="status">
 <b>Серия ×{game.streak}{game.protectedMove&&!drag?' сохранена':''}</b>
 {preview&&drag&&!preview.cleared.length?<strong>{preview.game.protectedMove?'🛡 Защита −1 · серия останется':'Серия прервётся'}</strong>:<>
 · за линию +{Math.min(100,game.streak*10)/(game.frozen?2:1)}
 <strong title="Осталось ходов без очистки">🛡 {game.protection??0}</strong></>}
 </span>:hinting?'Подсказка: отпусти фигуру на подходящем месте — она останется в лотке':drag?'Отпусти фигуру на подсвеченном месте':selected!==null?'Перетащи фигуру на свободное место':'Перетащи фигуру на поле · Собери строку или столбец'}</p></section>
 </div>
 {drag&&<div className={'drag-piece'+(hinting?' hint-drag':'')} aria-hidden="true" style={{left:drag.left,top:drag.top,gridTemplateColumns:`repeat(${drag.width}, ${drag.board.cell}px)`,gridTemplateRows:`repeat(${drag.height}, ${drag.board.cell}px)`,gap:drag.board.step-drag.board.cell}}>{SHAPES[drag.shape].map(([x,y],j)=><i key={j} className={'c'+(drag.shape%5+1)} style={{gridColumn:x+1,gridRow:y+1}}/>)}</div>}
 {recovery&&<div className="recovery-backdrop"><section className="recovery-card" role="dialog" aria-modal="true" aria-label="Возвращение в матч"><h2>{recovery.room.finished?'Матч завершился без вас':'Вернуться в матч?'}</h2><p>{recovery.room.coop?'Товарищество':recovery.room.teamBattle?'Командный бой':recovery.room.royale?'Королевская битва':recovery.room.race?'Гонка':recovery.room.attack||recovery.room.gold?modName(recovery.room):recovery.room.ranked?'Рейтинговая дуэль':'Дружеская дуэль'} · комната <span className="room-code">{recovery.code}</span></p>{recovery.room.finished?<><p>{resultReason(recovery.room,id)} Ваш счёт: {recovery.room.players.find(p=>p.id===id)?.game.score.toLocaleString('ru')??'—'}. {recovery.room.winner==='you'?'Победа!':recovery.room.winner?'Поражение.':'Матч завершён.'}</p>{recovery.room.ranked&&recovery.room.players.length===2&&recovery.room.players[0].accuracy!=null&&<AccuracyResult me={recovery.room.players.find(p=>p.id===id)!} rival={recovery.room.players.find(p=>p.id!==id)!} bonus={recovery.room.accuracyBonus} won={recovery.room.winner==='you'}/>}</>:<p>{recovery.room.start?'Игра уже идёт. Можно продолжить с сохранённого состояния.':'Комната ещё ожидает начала игры.'}</p>}<div className="recovery-actions"><button className="primary" disabled={busy} onClick={returnToMatch}>{recovery.room.finished?'Посмотреть итог':'Вернуться в игру'}</button><button className="secondary" disabled={busy} onClick={()=>void declineReturn()}>{recovery.room.finished?'Закрыть':recovery.room.coop||recovery.room.race||recovery.room.teamBattle?'Покинуть матч':recovery.room.start?'Отказаться · поражение':'Закрыть комнату'}</button></div></section></div>}{room?.royale&&room.start!==null&&<EliminationFeed key={resultKey} players={room.players} id={id}/>}{toast&&<div className="toast" role="status">{toast}</div>}{modal&&modal!=='online'&&<div className="modal-backdrop" onClick={goBack}><section ref={modalPanel} className={'modal '+(modal==='leaderboard'||modal==='stats'?'leader-modal':'')} role="dialog" aria-modal="true" aria-label={modal==='balance'?'Баланс монет':modal==='quests'?'Задания дня и недели':modal.startsWith('shop')?'Магазин':modal==='review'?'Разбор партии':modal==='raceboard'?'Участники гонки':modal==='leaderboard'?'Таблица лидеров':modal==='updates'?'Что нового':modal==='referrals'?'Пригласи друга':modal==='stats'?'Статистика и история':'Настройки игры'} onClick={e=>e.stopPropagation()}><button className="close icon" aria-label="Закрыть" onClick={goBack}><X/></button>{modal==='review'?<MatchReview players={room&&!room.coop?room.players:[{id,name:room?'Команда':'Вы',game}]} id={id}/>:modal==='stats'?<><button className="text-button" onClick={goBack}>← Назад</button><Statistics id={id} records={records}/></>:modal==='daily'?<><h2>Испытание дня</h2><p>+{coins.daily} монет за участие · {dailyInfo?.day??'Загружаем…'} · у всех одна последовательность фигур. Одна попытка до конца игры или выхода. Результат сохраняется. Новое испытание — в 00:00 UTC.</p>{dailyInfo?.own&&<p className="rating-notice">Ваш результат: {dailyInfo.own.score.toLocaleString('ru')} · место {dailyInfo.own.rank}{dailyInfo.own.finished?' · попытка завершена':''}</p>}{dailyInfo&&!dailyInfo.own&&<button className="primary" disabled={busy} onClick={startDaily}>Начать испытание</button>}{dailyInfo?.own&&!dailyInfo.own.finished&&room?.dailyDate!==dailyInfo.day&&<button className="primary" disabled={busy} onClick={startDaily}>Продолжить попытку</button>}<div className="leader-scroll"><table className="leader-table"><thead><tr><th>№</th><th>Игрок</th><th>Очки</th></tr></thead><tbody>{dailyInfo?.leaders.map((p,i)=><tr key={i}><td>{i+1}</td><th scope="row"><Mini p={p}/>{p.publicId&&p.publicId===rating?.publicId?'Вы':p.name}</th><td>{p.score.toLocaleString('ru')}</td></tr>)}</tbody></table></div></>:modal==='coopplayers'?<><h2>Товарищи · {room?.players.filter(p=>!p.left).length}/10</h2><p>Ходят по очереди на общем поле.</p><div className="leader-scroll">{room?.players.map((p,i)=><div className="team-member" key={i}><span>{i+1}. <Mini p={p}/>{roomName(p,id)}{p.left?(p.id===id?' · вышли':' · вышел'):room.nextPlayer===i&&!room.finished?(p.id===id?' · ваш ход':' · ходит'):''}</span></div>)}</div>{room?.isHost&&room.players.length<10&&(room.revision??0)===0&&<button className="secondary" onClick={()=>setModal('online')}>Пригласить игроков онлайн</button>}</>:modal==='coophelp'?<CoopHelp canHint={canHint} disabled={!canSignal||signalBusy} onReaction={kind=>{void sendSignal(kind);setModal('')}} onPlacement={()=>{cancelDrag();setSelected(null);setHover(null);setHinting(true);setModal('')}}/>:modal==='music'||modal==='effects'?<><button className="text-button" onClick={goBack}>← Назад</button>{modal==='music'?<Music/>:<Effects owned={wallet.owned} preview={key=>setModal('shop:'+key)}/>}</>:modal==='updates'?<Updates back={goBack}/>:modal==='settings'?<><h2>Настройки</h2><div className="game-settings">
 <button className="secondary" onClick={()=>setModal('controls')}><SlidersHorizontal size={19}/> Чувствительность и подъём ›</button>
 <button className="secondary" aria-pressed={sound} onClick={toggleSound}>{sound?<Volume2 size={19}/>:<VolumeX size={19}/>}Звуки игры · {sound?'Вкл':'Выкл'}</button>
 <Haptics/>
 <UpdatesButton open={()=>setModal('updates')}/>
 <button className="secondary" onClick={()=>setModal('music')}>♫ Фоновая музыка ›</button>
 <button className="secondary" onClick={()=>setModal('effects')}><Sparkles size={18}/> Эффекты ›</button>
 <button className="secondary" onClick={()=>setModal('rules')}><CircleHelp size={19}/> Правила игры ›</button>
 </div></>:modal==='controls'?<ControlSettings value={controls} onChange={updateControls} onClose={goBack}/>:modal==='teams'?teamTable():modal==='raceboard'?raceTable():modal==='leaderboard'?<Leaderboard id={id}/>:modal==='duels'?<><h2>Дуэли</h2><div className="mode-grid"><button onClick={()=>openMode('bot')}><Zap size={21}/><b>С ботом</b><small>Три сложности</small><ModeCount mode="bot"/></button><button onClick={()=>openMode('create')}><Users size={21}/><b>С другом</b><small>Без рейтинга</small><ModeCount mode="create"/></button><button onClick={()=>openMode('attack')}><Zap size={21}/><b>Дуэль с модификациями</b><small>Заморозка и золотые клетки</small><ModeCount mode="attack"/></button><button onClick={()=>openMode('ranked')}><Trophy size={21}/><b>На рейтинг</b><small>База +{rating?.nextPrize??25} · поражение −{loss}</small><ModeCount mode="ranked"/></button></div><button className="secondary" onClick={goBack}>← Назад</button></>:modal==='menu'?<><h2>Играть</h2><button className="secondary" onClick={()=>setModal('online')}><Users size={17}/> Онлайн · игроки и быстрый поиск</button><div className="mode-grid"><button onClick={()=>openMode('solo')}><Zap size={21}/><b>Тренировка</b><small>Играй в своём темпе</small><ModeCount mode="solo"/></button><button onClick={()=>openMode('daily')}><Trophy size={21}/><b>Испытание дня</b><small>Одна попытка · общий рейтинг</small><ModeCount mode="daily"/></button><button onClick={()=>setModal('duels')}><Users size={21}/><b>Дуэли</b><small>С другом, ботом или на рейтинг</small><ModeCount mode="duels"/></button><button onClick={()=>openMode('royale')}><Trophy size={21}/><b>Королевская битва</b><small>2–25 · с друзьями и ботами</small><ModeCount mode="royale"/></button><button onClick={()=>openMode('race')}><Flag size={21}/><b>Гонка</b><small>От 2 до 10 друзей</small><ModeCount mode="race"/></button><button onClick={()=>openMode('team')}><Users size={21}/><b>Командный бой</b><small>С игроками или против ботов</small><ModeCount mode="team"/></button><button onClick={()=>openMode('coop')}><Users size={21}/><b>Товарищество</b><small>Общее поле · по очереди</small><ModeCount mode="coop"/></button></div><button className="secondary" onClick={()=>openMode('join')}><LinkIcon size={17}/> Войти по коду</button></>:modal==='solo'?<><h2>Тренировка</h2><p>Бесконечная игра сохраняется после каждого хода в этом браузере.</p>{matchSettings(false,true)}{trainingMode==='endless'&&savedRun?<><button className="primary" disabled={busy} onClick={()=>reset('resume')}>Продолжить · {savedRun.game.score.toLocaleString('ru')} очк.</button><button className="secondary" disabled={busy} onClick={()=>setModal('replaceRun')}>Начать заново</button></>:<button className="primary" disabled={busy} onClick={()=>reset('new')}>Начать тренировку</button>}</>:modal==='inbox'?<Inbox id={id} daily={()=>openMode('daily')}/>:modal==='balance'?<div className="balance-popup"><h2>Баланс монет</h2><Gold value={wallet.balance}/>{wallet.error&&<button className="text-button" onClick={()=>wallet.refresh()}>{wallet.error} · Обновить</button>}<button className="primary" onClick={()=>setModal('shop')}>Открыть магазин</button></div>:modal==='pass'?<BattlePass wallet={wallet}/>:modal==='quests'?<DailyQuests tasks={tasks} shop={()=>setModal('shop')}/>:modal.startsWith('shop')?<Shop account={id} initial={modal.split(':')[1]} wallet={wallet} name={name} back={goBack}/>:modal==='referrals'?<Referrals id={id} back={goBack}/>:modal==='profile'?<><AvatarEditor id={id} name={name} frame={wallet.frame}/>{rating?.showcase&&<EditHonors pass={wallet.owned.includes('pulsar')} id={id} value={rating.showcase} mask={rating.badges??0} done={showcase=>setRating(prev=>prev?{...prev,showcase}:prev)}/>}{rating?.xp!=null&&<Level xp={rating.xp}/>}{rating&&<AverageAccuracy data={rating}/>}<Calendar state={login}/><button className="secondary" onClick={()=>setModal('referrals')}>🎁 Пригласить друга за монеты</button><button className="secondary" onClick={()=>setModal('stats')}>Статистика и история</button><details className="account-panel"><summary>Изменить имя</summary><label>Имя для игроков онлайн<input aria-label="Имя для игроков онлайн" maxLength={20} value={name} onChange={e=>setName(e.target.value)}/></label><button className="secondary" onClick={()=>{const n=name.trim()||'Игрок';setName(n);localStorage.setItem('block-name',n);void refreshRating(n);setModal('')}}>Сохранить имя</button></details><details className="account-panel"><summary>Темы, скины и рамки</summary><AppearancePanel wallet={wallet} id={id} name={name} preview={key=>setModal('shop:'+key)}/></details><Account id={id} playing={!!room&&!room.finished&&!room.bot}/><ShopButton open={()=>setModal('shop')}/><Wallet wallet={wallet}/><Progress {...progress} record={records.endless} ranked={rating?.rankedWins} prize={rating?.nextPrize}/><ShareProfile publicId={rating?.publicId}/><FriendList viewer={id}/><MyConnections id={id}/><button className="secondary" onClick={()=>setModal('leaderboard')}><Trophy size={17}/> Таблица лидеров</button><strong className="rating-number">{rating?.rating??'…'}</strong>{rating&&<Rank details rating={rating.rating}/>}<p>На рейтинг · Победы: {rating?.wins??0} · Поражения: {rating?.losses??0} · Ничьи: {rating?.draws??0}</p><p>Старт — 1000. База за первую победу — 25 Эло. Каждая следующая подряд приносит на 5% больше, до 50 Эло. Базовая награда за первую победу — 25 монет, за каждую следующую подряд на 5 больше, до 50.</p><p>Если до матча средняя точность соперника выше вашей, победа даёт на 20% больше Эло и монет (до 50 Эло). Если у соперника нет средней и он сделал меньше трёх ходов или сыграл с точностью ниже 20%, награда уменьшается на 40%.</p><p>До 1100 Эло включительно поражение стоит 25 Эло. За каждые 40 пунктов выше 1100 штраф растёт на 1, до 35 при 1500 и выше. Рейтинг не опускается ниже нуля.</p><p>Поражение или ничья в рейтинге прерывают серию. Остальные режимы её не меняют.</p><p> Рекорды тренировок, достижения и профиль сохранены в этом браузере. Очистка данных сайта или другой браузер создадут новый профиль.</p><button className="primary" onClick={()=>openMode('ranked')}>Играть на рейтинг</button></>:modal==='rankedjoin'?<><h2>Матч на рейтинг</h2><p>Друг приглашает в рейтинговую дуэль. {rankedTerms}.</p><p>{joinInfo?.mode==='time'?'На время: '+joinInfo.duration+' сек':'Цель: '+joinInfo?.target.toLocaleString('ru')+' очков'}</p><p>После входа второго игрока начнётся матч. Сдача считается поражением.</p><button className="primary" disabled={busy} onClick={()=>connect('join',true)}>{busy?'Подключаемся…':'Войти и играть на рейтинг'}</button><button className="secondary" onClick={()=>setModal('')}>Отмена</button></>:modal==='bot'?<><h2>Дуэль с ботом</h2><p>Одинаковые фигуры и правила для обоих игроков.</p><div className="bot-levels">{(Object.keys(BOT_LEVELS) as Difficulty[]).map(level=><button key={level} className={difficulty===level?'chosen':''} onClick={()=>setDifficulty(level)}><b>{BOT_LEVELS[level].name}</b><span>{BOT_LEVELS[level].description}</span></button>)}</div>{matchSettings()}<details className="bot-mods"><summary>Модификации · {botMods.attack||botMods.gold?modName(botMods):'выключены'}</summary><Modifiers optional value={botMods} onChange={setBotMods}/></details><button className="primary" disabled={busy||!id} onClick={()=>startBot()}>{busy?'Готовим фигуры…':'Начать дуэль'}</button></>:modal==='rules'?<><button className="text-button" onClick={goBack}>← Назад</button><h2>Как играть</h2><p>Зажми фигуру пальцем или мышью, перетащи на поле и отпусти. Собранные полностью строки и столбцы исчезают. Если фигура не помещается, она вернётся в лоток.</p><p>За размещение даётся по одному очку за клетку, за каждую очищенную линию — 100. Очистка добавляет 50 очков, полностью пустое поле — ещё 500.</p><p>Каждая следующая очистка в серии даёт ещё 10 очков бонуса, максимум 100. За две линии сразу получаешь один ход защиты 🛡, за три — два и так далее. Защита копится. Ход без очистки тратит одну защиту, а если её нет, серия заканчивается.</p><p>В тренировке можно играть бесконечно, до цели или на время. В товариществе до 10 игроков ходят по очереди на общем поле и могут показывать места для фигур. Товарищество, гонка и командный бой начинаются после подтверждения готовности всеми участниками. В дружеских и рейтинговых дуэлях соперники получают одинаковые фигуры. Гонка и командный бой допускают до 10 участников.</p><p>Испытание дня даёт всем одну заранее подготовленную последовательность фигур. Попытка одна: после завершения или выхода результат остаётся в таблице, а новое испытание откроется завтра.</p><button className="primary" onClick={goBack}>Понятно</button></>:modal==='replaceRun'?<><h2>Начать заново?</h2><p>Сохранённая партия на {savedRun?.game.score.toLocaleString('ru')} очк. будет удалена. Рекорд останется.</p><button className="primary" onClick={()=>reset('new')}>Начать новую партию</button><button className="secondary" onClick={goBack}>Отмена</button></>:modal==='leave'?<><h2>Начать заново?</h2><p>{room?.dailyDate?'Выход завершит сегодняшнюю попытку. Набранные очки останутся в таблице.':room?.coop?'Вы покинете общее поле; если останется меньше двух игроков, партия завершится. При обычном закрытии вкладки можно вернуться по той же ссылке.':room?.teamBattle?'Вы выйдете из боя. Набранные очки останутся у команды; остальные продолжат игру.':room?.royale?'Вы покинете битву. Оставшиеся игроки продолжат матч.':room?.race?'Вы выйдете из гонки. Остальные продолжат играть; до старта право запуска перейдёт следующему участнику.':room?.ranked&&!room.finished?(room.players.length===2?'При выходе засчитается поражение. Вы потеряете '+loss+' Эло.':'Комната будет отменена без изменения рейтинга.'):room?.bot?'Текущая дуэль завершится. Бот остановится.':room?'Выход завершит дуэль: сопернику будет засчитана победа.':endless&&savedRun?'Текущая партия будет удалена. Рекорд останется.':'Начнётся новая одиночная тренировка.'}</p><button className="primary" disabled={busy} onClick={()=>void leaveForMode()}>{pendingMode?'Выйти и выбрать режим':room?.ranked&&!room.finished?'Подтвердить выход':'Новая тренировка'}</button><button className="secondary" onClick={()=>setModal('')}>Продолжить игру</button></>:<><div className="modal-symbol"><Users size={29}/></div><h2>{modal==='coop'?'Товарищество':modal==='team'?'Командный бой':modal==='royale'?'Королевская битва':modal==='race'?'Гонка с друзьями':modal==='join'?'Войти в комнату':modal==='attack'?'Дуэль с модификациями':modal==='ranked'?'Дуэль на рейтинг':'Обычная дуэль с другом'}</h2>{modal==='team'&&<>
  <div className="targets rule-tabs team-tabs">{[false,true].map(cpu=><button key={String(cpu)} aria-pressed={teamBots===cpu} className={teamBots===cpu?'chosen':''} onClick={()=>setTeamBots(cpu)}>{cpu?'Против ботов':'Против игроков'}</button>)}</div>
  {teamBots&&<>
   <div className="section-label">РАЗМЕР КОМАНД</div>
   <div className="targets team-sizes">{[2,3,4,5].map(n=><button key={n} aria-pressed={n===botSize} className={n===botSize?'chosen':''} onClick={()=>setBotSize(n)}>{n}×{n}</button>)}</div>
   <div className="section-label">СЛОЖНОСТЬ БОТОВ</div>
   <div className="targets team-levels">{(Object.keys(BOT_LEVELS) as Difficulty[]).map(l=><button key={l} aria-pressed={teamLevel===l} className={teamLevel===l?'chosen':''} onClick={()=>setTeamLevel(l)}>{BOT_LEVELS[l].name}</button>)}</div>
  </>}
 </>}{modal==='attack'&&<Modifiers value={mods} onChange={setMods}/>}<p>{modal==='attack'?'Можно включить оба правила. Без рейтинга.':modal==='coop'?'От 2 до 10 игроков по очереди ставят фигуры на общее поле. Счёт, лоток и серия общие. Игра начнётся, когда все нажмут «Я готов».':vsBots?'Игроков в команде вместе с вами — '+botSize+'. Пригласи друзей в комнату. Когда все будут готовы, боты присоединятся автоматически. Без рейтинга.':modal==='team'?'Две равные команды: от 1 на 1 до 5 на 5. Каждый играет на своём поле; очки команды складываются. До старта можно выбрать команду. Цель по очкам общая для команды, время — общее для всех. Без рейтинга.':modal==='royale'?'2–25 участников. В комнате можно добавить ботов пяти уровней сложности, в том числе вместе с друзьями. Каждые 30 секунд выбывает последний по очкам. При равенстве выше тот, кто набрал очки раньше, затем — кто раньше вошёл. Нет места на поле — выбываешь сразу. Побеждает последний оставшийся. Без рейтинга.':modal==='race'?'От 2 до 10 игроков. Отправь друзьям ссылку. Гонка начнётся, когда все нажмут «Я готов». Рейтинг не меняется.':modal==='join'?'Введи код комнаты, который прислал друг.':'Создай комнату и отправь другу ссылку. Матч начнётся через 5 секунд после его входа.'}</p>{modal==='ranked'&&<p className="rating-notice">{rankedTerms}. Сдача после подключения соперника считается поражением.</p>}{modal==='create'&&<p>Этот матч не влияет на рейтинг.</p>}<label>Ваш ник<input maxLength={20} value={name} onChange={e=>setName(e.target.value)}/></label>{modal==='join'?<label>Код комнаты<input placeholder="Например, A1B2C3D4" maxLength={8} value={join} onChange={e=>setJoin(e.target.value.toUpperCase())}/></label>:modal!=='coop'&&modal!=='royale'?<>{matchSettings()}</>:null}{vsBots&&<details className="bot-mods"><summary>Модификации · {teamMods.attack||teamMods.gold?modName(teamMods):'выключены'}</summary><Modifiers optional value={teamMods} onChange={setTeamMods}/>{teamMods.attack&&<small>Каждый атакует соперника под тем же номером. Если тот выбыл, атака переходит к активному сопернику.</small>}</details>}<button disabled={busy||!name.trim()||(modal==='attack'&&!mods.gold&&!mods.attack)||(modal==='join'&&join.trim().length!==8)} className="primary" onClick={()=>connect(modal==='join'?'join':'create')}>{busy?'Подключаемся…':modal==='join'?'Войти в комнату':modal==='ranked'?'Создать рейтинговую комнату':'Создать комнату'}</button></>}</section></div>}
 {promptIdle&&<div className="recovery-backdrop idle-backdrop"><section className="recovery-card" role="alertdialog" aria-modal="true" aria-labelledby="idle-title">
  <h2 id="idle-title">Вы ещё тут?</h2>
  <p>{idleSeconds?('Автоматический выход из '+(room?.start?'матча':'комнаты')+' через '+idleSeconds+' сек.'):'Проверяем состояние комнаты…'}</p>
  {connection==='reconnecting'&&<p>Проверяем связь с сервером…</p>}
  <div className="recovery-actions"><button autoFocus className="primary" disabled={confirming||!idleSeconds} onClick={confirmHere}>{confirming?'Подтверждаем…':'Я здесь'}</button></div>
 </section></div>}
 </main></Viewer.Provider></HintWallet.Provider>
}

