import {useEffect,useState} from 'react';
import {ChevronLeft,ChevronRight,Pause,Play} from 'lucide-react';
import type {Game} from './game';
import {frameBoard,type Review} from './review';

export type ReplayPlayer={id:string;name:string;game:Pick<Game,'score'|'review'>};
type Player=ReplayPlayer;
export function MatchReview({players,id}:{players:Player[];id:string}){
 const [index,select]=useState(()=>Math.max(0,players.findIndex(p=>p.id===id)));
 const player=players[index];
 return <div className="match-review">
  <h2>Разбор партии</h2>
  {players.length>1&&<select aria-label="Чьё поле показать" value={index} onChange={e=>select(Number(e.target.value))}>
   {players.map((p,i)=><option key={i} value={i}>{p.id===id?'Ты':p.name} · {p.game.score.toLocaleString('ru')} очк.</option>)}
  </select>}
  {player?.game.review?<Replay key={index} review={player.game.review}/>:<p>Нет записанных ходов</p>}
 </div>
}

function Replay({review}:{review:Review}){
 const {moves,frames,lines,bestStreak,bestGain}=review;
 const last=frames.length-1;
 const [step,setStep]=useState(last);
 const [playing,play]=useState(false);
 const [after,setAfter]=useState(true);
 const frame=frames[step];
 const count=frame.rows.length+frame.cols.length;
 function seek(i:number){setStep(i);setAfter(false)}
 useEffect(()=>{
  if(!playing)return;
  const timer=setTimeout(()=>{
   if(!after&&count)setAfter(true);
   else if(step<last)seek(step+1);
   else play(false);
  },after?520:920);
  return ()=>clearTimeout(timer);
 },[playing,step,after,count,last]);
 return <>
  <div className="review-stats">{[['Ходы',moves],['Линии',lines],['Макс. серия',bestStreak],['Лучший ход','+'+bestGain]].map(([label,n])=><div key={label}><b>{n}</b>{label}</div>)}</div>
  <div className="review-caption"><span>Ход {moves-last+step} {frame.actor&&'· '+frame.actor}</span><b>{!!frame.goldBonus&&<span className="gold-bonus">★ +{frame.goldBonus} · </span>}+{frame.gain} → {frame.score}</b></div>
  <div className="review-board" role="img" aria-label={'Поле на ходу '+(moves-last+step)}>
   {frameBoard(frame,after).map((cell,i)=><i key={i} className={'c'+cell+(frame.gold===i&&(!after||!frame.goldBonus)?' replay-star':'')+(cell&&frame.placed.includes(i)?' latest':'')}/>)}
  </div>
  <div className="review-phase">{count?<button onClick={()=>{play(false);setAfter(!after)}}>Линий {count} · {after?'До очистки':'После очистки'} ↗</button>:'Белым выделена фигура'}</div>
  <div className="review-controls">
   <button aria-label="Предыдущий ход" disabled={!step} onClick={()=>{play(false);seek(step-1)}}><ChevronLeft/></button>
   <button onClick={()=>{if(!playing&&step===last)seek(0);play(!playing)}}>{playing?<Pause size={16}/>:<Play size={16}/>}{playing?'Пауза':'Повтор'}</button>
   <button aria-label="Следующий ход" disabled={step===last} onClick={()=>{play(false);seek(step+1)}}><ChevronRight/></button>
  </div>
  <div className="review-dots">{frames.map((_,i)=><button key={i} aria-current={i===step?'step':undefined} aria-label={'Ход '+(moves-last+i)} onClick={()=>{play(false);seek(i)}}/>)}</div>
 </>;
}
