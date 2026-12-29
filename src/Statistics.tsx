import {RatingChart} from './Showcase';
import type {RatingPoint} from './profileAwards';
import {PlayerLink,type Participant} from './PlayerLink';
import {useEffect,useState} from 'react';
import {MatchReview,type ReplayPlayer} from './MatchReview';
import type {TrainingRecords} from './records';
import {BOT_LEVELS,type Difficulty} from './bot';
import {modName} from './Modifiers';
import {botStats,readBotHistory,type BotRecord} from './botHistory';

type Entry={accuracy?:number;participants?:Participant[];replay?:number;code:string;round:number;mode:string;score:number;opponentScore:number;place:number|null;players:number;result:string;ended:number;reason:string|null};
type Data={points?:RatingPoint[];rating:number;totals:{matches:number;totalScore:number;bestScore:number;wins:number;losses:number;draws:number};modes:{mode:string;matches:number}[];history:Entry[]};
const modes:Record<string,string>={attack:'Заморозка',gold:'Золотые клетки',mixed:'Заморозка + золото',friendly:'Дружеская дуэль',ranked:'Рейтинговая дуэль',royale:'Королевская битва',race:'Гонка',team:'Командный бой',teamBots:'Команда против ботов',coop:'Товарищество',daily:'Испытание дня'};
const outcome=(e:Entry)=>e.result==='win'?'Победа':e.result==='loss'?'Поражение':e.result==='draw'?'Ничья':e.result==='left'?'Выход':e.place?`${e.place}-е место`:'Завершено';

export function Statistics({id,records}:{id:string;records:TrainingRecords}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState('');
 const [replaysOnly,setReplaysOnly]=useState(false);
 const [players,show]=useState<ReplayPlayer[]|null>(null);
 const [loading,setLoading]=useState(false),[notice,setNotice]=useState('');
 async function loadReplay(entry:Entry){
  setLoading(true);setNotice('');
  try{
   const res=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},
    body:JSON.stringify({action:'replay',code:entry.code,round:entry.round}),signal:AbortSignal.timeout(8000)});
   if(!res.ok)throw Error();
   show((await res.json()).players);
  }catch{setNotice('Не удалось открыть повтор. Попробуй ещё раз.')}
  finally{setLoading(false)}
 }
 const [botHistory,setBotHistory]=useState<BotRecord[]>([]);
 useEffect(()=>{try{setBotHistory(readBotHistory(localStorage.getItem('block-bot-history:'+id)))}catch{setBotHistory([])}},[id]);
 useEffect(()=>{if(!id)return;let active=true;fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},body:JSON.stringify({action:'history'}),signal:AbortSignal.timeout(8000)}).then(async response=>{const value=await response.json();if(!response.ok)throw Error(value.error||'Не удалось загрузить историю');if(active)setData(value as Data)}).catch(e=>{if(active)setError((e as Error).message)});return()=>{active=false}},[id]);
 const [search,setSearch]=useState('');
 const normalize=(text:string)=>text.trim().toLowerCase().replaceAll('ё','е');
 const query=normalize(search);
 const matches=data?[...data.history.map(e=>({participants:e.participants??[],open:e.replay?()=>loadReplay(e):null,key:e.code+':'+e.round,ended:e.ended,title:(modes[e.mode]??e.mode)+(e.accuracy!=null?' · точность '+e.accuracy.toLocaleString('ru')+'%':''),result:outcome(e)+(e.round>1?` · раунд ${e.round}`:''),score:e.score})),...botHistory.map(e=>({participants:[] as Participant[],open:e.replay?.some(p=>p.game.review)?()=>show(e.replay!):null,key:e.key,ended:e.ended,title:'Бот · '+(BOT_LEVELS[e.difficulty as Difficulty]?.name??e.difficulty)+(e.attack||e.gold?' · '+modName(e):''),result:e.result==='win'?'Победа':e.result==='loss'?'Поражение':'Ничья',score:e.score}))]
  .filter(e=>(!replaysOnly||e.open)&&[e.title,e.result,...e.participants.map(p=>p.name)].some(t=>normalize(t).includes(query)))
  .sort((a,b)=>b.ended-a.ended).slice(0,50):[];
 const wins=matches.filter(m=>m.result.startsWith('Победа')).length;
 return <>{players&&<><MatchReview players={players} id="you"/><button className="secondary" data-nav-back onClick={()=>show(null)}>← К истории</button></>}<div hidden={!!players}><h2>Статистика и история</h2>{error?<p role="status">{error}</p>:!data?<p role="status">Загружаем результаты…</p>:<>
  {data.points&&<RatingChart points={data.points} rating={data.rating}/>}
  <div className="stats-grid"><div><b>{data.totals.matches+botHistory.length}</b><span>матчей</span></div><div><b>{data.totals.wins+botHistory.filter(e=>e.result==='win').length}</b><span>побед</span></div><div><b>{Math.max(data.totals.bestScore,...botHistory.map(e=>e.score)).toLocaleString('ru')}</b><span>лучший счёт</span></div><div><b>{(data.totals.totalScore+botHistory.reduce((sum,e)=>sum+e.score,0)).toLocaleString('ru')}</b><span>всего очков</span></div></div>
  <p>Онлайн: {data.totals.matches} · С ботом: {botHistory.length} · Поражения: {data.totals.losses+botHistory.filter(e=>e.result==='loss').length} · Ничьи: {data.totals.draws+botHistory.filter(e=>e.result==='draw').length}</p>
  <p>{data.modes.map(m=>`${modes[m.mode]??m.mode}: ${m.matches}`).join(' · ')||'Онлайн-матчей пока нет'}</p>
  {botHistory.length>0&&<details className="bot-mods"><summary>Дуэли с ботом · {botHistory.length}</summary>
  <div className="bot-stats"><span>Уровень</span><span>Победы / игры</span><span>Рекорд</span>
  {(Object.keys(BOT_LEVELS) as Difficulty[]).map(level=>{
   const stats=botStats(botHistory,level);
   return <div key={level}><b>{BOT_LEVELS[level].name}</b><span>{stats.wins} / {stats.matches}</span><b>{stats.matches?stats.best.toLocaleString('ru'):'—'}</b></div>
  })}</div><small>По последним 50 дуэлям с ботом на этом устройстве.</small></details>}
  <h3>Рекорды тренировки</h3><p>Бесконечная: {records.endless.toLocaleString('ru')} · 30 сек: {records.timed[30]?.toLocaleString('ru')??0} · 1 мин: {records.timed[60]?.toLocaleString('ru')??0} · 2 мин: {records.timed[120]?.toLocaleString('ru')??0}</p>
  <div className="history-title"><h3>Последние матчи</h3><button aria-pressed={replaysOnly} onClick={()=>setReplaysOnly(!replaysOnly)}>С повтором</button></div>{(notice||loading)&&<p role="status">{loading?"Открываем повтор…":notice}</p>}<input type="search" aria-label="Поиск по истории" placeholder="Игрок, режим или результат" value={search} onChange={e=>setSearch(e.target.value)}/>
  {(query||replaysOnly)&&<div className="history-summary"><small>Матчей {matches.length} · Побед {wins}</small><button className="text-button" onClick={()=>{setSearch('');setReplaysOnly(false)}}>Сбросить</button></div>}
  <div className="match-history">{replaysOnly&&!data.history.some(e=>e.replay)&&!botHistory.some(e=>e.replay?.some(p=>p.game.review))?<p>Записей пока нет.</p>:data.history.length===0&&botHistory.length===0?<p>Сыграй первый матч — результат появится здесь.</p>:matches.length===0?<p>Нет подходящих матчей. Измени запрос или фильтр.</p>:matches.map(e=><article key={e.key}><div><b>{e.title}</b><small>{new Date(e.ended).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</small></div><div><span>{e.result}</span><strong>Вы · {e.score.toLocaleString('ru')} очк.</strong></div>{e.participants.length>0&&<div className="history-players">{e.participants.map(p=><PlayerLink key={p.publicId} viewer={id} player={p}/>)}</div>}{e.open&&<button className="replay-open" disabled={loading} onClick={e.open}>▶ Смотреть повтор</button>}</article>)}</div>
 </>}</div></>;
}
