import {analyzeReplay} from './replayAnalysis';
import {useEffect,useMemo,useState} from 'react';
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
  {player?.game.review?.frames.length?<Replay key={index} review={player.game.review}/>:<p>Нет записанных ходов</p>}
 </div>
}

function Replay({review}:{review:Review}){
 const {moves,frames,lines,bestStreak,bestGain}=review;
 const last=frames.length-1;
 const [step,setStep]=useState(last);
 const [playing,play]=useState(false);
 const [after,setAfter]=useState(true);
 const [speed,setSpeed]=useState(1);
 const [compare,setCompare]=useState(false);
 const {alternatives,peak}=useMemo(()=>analyzeReplay(review),[review]);
 const option=alternatives[step],original=frames[step];
 const frame=compare&&option?{...original,...option}:original;
 const missed=alternatives.filter(Boolean).length;
 const first=moves-last;
 const count=frame.rows.length+frame.cols.length;
 function seek(i:number){setStep(i);setAfter(false);setCompare(false)}
 function jump(i:number){play(false);seek(i)}
 useEffect(()=>{
  if(!playing)return;
  const timer=setTimeout(()=>{
   if(!after&&count)setAfter(true);
   else if(step<last)seek(step+1);
   else play(false);
  },(after?520:920)/speed);
  return ()=>clearTimeout(timer);
 },[playing,step,after,count,last,speed]);
 return <>
  <div className="review-stats">{[['Ходы',moves],['Линии',lines],['Макс. серия',bestStreak],['Лучший ход','+'+bestGain]].map(([label,n])=><div key={label}><b>{n}</b>{label}</div>)}</div>
  <div className="review-caption"><span>Ход {moves-last+step} {frame.actor&&'· '+frame.actor}</span><b>{compare?'Вариант · линий '+count:<>{!!frame.goldBonus&&<span className="gold-bonus">★ +{frame.goldBonus} · </span>}+{frame.gain} → {frame.score}</>}</b></div>
  <div className={'review-board'+(compare?' alternative':'')} role="img" aria-label={'Поле на ходу '+(moves-last+step)}>
   {frameBoard(frame,after).map((cell,i)=><i key={i} className={'c'+cell+(frame.gold===i&&(!after||(!frame.rows.includes(i>>3)&&!frame.cols.includes(i%8)))?' replay-star':'')+(cell&&frame.placed.includes(i)?' latest':'')}/>)}
  </div>
  <div className="review-phase">{count?<button onClick={()=>{play(false);setAfter(!after)}}>Линий {count} · {after?'До очистки':'После очистки'} ↗</button>:'Белым выделена фигура'}</div>
  <div className="review-tools">
   <button onClick={()=>jump(peak)} title="Самый результативный ход в записи">Пик +{frames[peak].gain} · ход {first+peak}</button>
   <button aria-label={'Скорость повтора '+speed+'×'} onClick={()=>setSpeed(speed===1?2:speed===2?0.5:1)}>{String(speed).replace('.',',')}×</button>
   {option&&<button aria-pressed={compare} onClick={()=>{play(false);setAfter(false);setCompare(!compare)}}>{compare?'Вернуть ход':'Больше линий · '+(option.rows.length+option.cols.length)}</button>}
  </div>
  <div className="review-controls">
   <button aria-label="Предыдущий ход" disabled={!step} onClick={()=>{play(false);seek(step-1)}}><ChevronLeft/></button>
   <button onClick={()=>{if(!playing&&step===last)seek(0);else if(compare)seek(step);play(!playing)}}>{playing?<Pause size={16}/>:<Play size={16}/>}{playing?'Пауза':'Повтор'}</button>
   <button aria-label="Следующий ход" disabled={step===last} onClick={()=>{play(false);seek(step+1)}}><ChevronRight/></button>
  </div>
  <div className="review-dots">{frames.map((_,i)=><button key={i} className={alternatives[i]?'has-option':''} aria-current={i===step?'step':undefined} aria-label={'Ход '+(first+i)+(alternatives[i]?', можно очистить больше линий':'')} onClick={()=>{play(false);seek(i)}}/>)}</div>
  <div className="review-note">{first>1?'В записи ходы '+first+'–'+moves+'. ':''}
   {compare?'Та же фигура в другой позиции. Результат партии не меняется.':missed>0?'Оранжевым отмечены ходы, где можно было очистить больше линий.':''}
  </div>
 </>;
}
