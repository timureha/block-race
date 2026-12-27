import {useEffect,useState} from 'react';
import type {TrainingRecords} from './records';
import {readBotHistory,type BotRecord} from './botHistory';

type Entry={code:string;round:number;mode:string;score:number;opponentScore:number;place:number|null;players:number;result:string;ended:number;reason:string|null};
type Data={totals:{matches:number;totalScore:number;bestScore:number;wins:number;losses:number;draws:number};modes:{mode:string;matches:number}[];history:Entry[]};
const modes:Record<string,string>={attack:'Дуэль с атаками',friendly:'Дружеская дуэль',ranked:'Рейтинговая дуэль',race:'Гонка',team:'Командный бой',coop:'Товарищество',daily:'Испытание дня'};
const outcome=(e:Entry)=>e.result==='win'?'Победа':e.result==='loss'?'Поражение':e.result==='draw'?'Ничья':e.result==='left'?'Выход':e.place?`${e.place}-е место`:'Завершено';

export function Statistics({id,records}:{id:string;records:TrainingRecords}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState('');
 const [botHistory,setBotHistory]=useState<BotRecord[]>([]);
 useEffect(()=>{try{setBotHistory(readBotHistory(localStorage.getItem('block-bot-history:'+id)))}catch{setBotHistory([])}},[id]);
 useEffect(()=>{if(!id)return;let active=true;fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},body:JSON.stringify({action:'history'}),signal:AbortSignal.timeout(8000)}).then(async response=>{const value=await response.json();if(!response.ok)throw Error(value.error||'Не удалось загрузить историю');if(active)setData(value as Data)}).catch(e=>{if(active)setError((e as Error).message)});return()=>{active=false}},[id]);
 return <><h2>Статистика и история</h2>{error?<p role="status">{error}</p>:!data?<p role="status">Загружаем результаты…</p>:<>
  <div className="stats-grid"><div><b>{data.totals.matches+botHistory.length}</b><span>матчей</span></div><div><b>{data.totals.wins+botHistory.filter(e=>e.result==='win').length}</b><span>побед</span></div><div><b>{Math.max(data.totals.bestScore,...botHistory.map(e=>e.score)).toLocaleString('ru')}</b><span>лучший счёт</span></div><div><b>{(data.totals.totalScore+botHistory.reduce((sum,e)=>sum+e.score,0)).toLocaleString('ru')}</b><span>всего очков</span></div></div>
  <p>Онлайн: {data.totals.matches} · С ботом: {botHistory.length} · Поражения: {data.totals.losses+botHistory.filter(e=>e.result==='loss').length} · Ничьи: {data.totals.draws+botHistory.filter(e=>e.result==='draw').length}</p>
  <p>{data.modes.map(m=>`${modes[m.mode]??m.mode}: ${m.matches}`).join(' · ')||'Онлайн-матчей пока нет'}</p>
  <h3>Рекорды тренировки</h3><p>Бесконечная: {records.endless.toLocaleString('ru')} · 30 сек: {records.timed[30]?.toLocaleString('ru')??0} · 1 мин: {records.timed[60]?.toLocaleString('ru')??0} · 2 мин: {records.timed[120]?.toLocaleString('ru')??0}</p>
  <h3>Последние матчи</h3><div className="match-history">{data.history.length===0&&botHistory.length===0?<p>Сыграй первый матч — результат появится здесь.</p>:[...data.history.map(e=>({key:e.code+':'+e.round,ended:e.ended,title:modes[e.mode]??e.mode,result:outcome(e)+(e.round>1?` · раунд ${e.round}`:''),score:e.score})),...botHistory.map(e=>({key:e.key,ended:e.ended,title:'Бот · '+e.difficulty,result:e.result==='win'?'Победа':e.result==='loss'?'Поражение':'Ничья',score:e.score}))].sort((a,b)=>b.ended-a.ended).slice(0,50).map(e=><article key={e.key}><div><b>{e.title}</b><small>{new Date(e.ended).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</small></div><div><span>{e.result}</span><strong>{e.score.toLocaleString('ru')} очк.</strong></div></article>)}</div>
 </>}</>;
}
