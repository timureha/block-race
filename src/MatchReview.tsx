import {Practice} from './Practice';
import {inspect,position} from './position';
import {Viewer,roomName} from './Viewer';
import {useContext} from 'react';
import {Mini} from './Avatar';
import {analyzeReplay} from './replayAnalysis';
import {decodePath} from './trace';
import {useEffect,useMemo,useState,useRef,useLayoutEffect} from 'react';
import {ChevronLeft,ChevronRight,Pause,Play} from 'lucide-react';
import {SHAPES,type Game} from './game';
import {frameBoard,type Review} from './review';

export type ReplayPlayer={id:string;name:string;publicId?:string;game:Pick<Game,'score'|'review'>};
type Player=ReplayPlayer;
export function MatchReview({players,id}:{players:Player[];id:string}){
 const [index,select]=useState(()=>Math.max(0,players.findIndex(p=>p.id===id)));
 const player=players[index];
 return <div className="match-review">
  <h2><Mini p={player}/>Разбор партии</h2>
  {players.length>1&&<select aria-label="Чьё поле показать" value={index} onChange={e=>select(Number(e.target.value))}>
   {players.map((p,i)=><option key={i} value={i}>{roomName(p,id)} · {p.game.score.toLocaleString('ru')} очк.</option>)}
  </select>}
  {player?.game.review?.frames.length?<Replay key={index} review={player.game.review}/>:<p>Нет записанных ходов</p>}
 </div>
}

function Replay({review}:{review:Review}){
 const viewer=useContext(Viewer);
 const {moves,frames,lines,bestStreak,bestGain}=review;
 const last=frames.length-1;
 const [step,setStep]=useState(0);
 const [moving,setMoving]=useState(false);
 const progress=useRef(0);
 const layer=useRef<HTMLSpanElement>(null);
 const [playing,play]=useState(false);
 const [after,setAfter]=useState(false);
 const [speed,setSpeed]=useState(1);
 const [compare,setCompare]=useState(false);
 const {alternatives,peak}=useMemo(()=>analyzeReplay(review),[review]);
 const original=frames[step];
 const [practice,train]=useState(false);
 const start=useMemo(()=>position(original),[original]);
 const advice=useMemo(()=>playing?null:inspect(original),[playing,original]);
 const option=alternatives[step]??advice;
 const frame=compare&&option?{...original,...option}:original;
 const misses=useMemo(()=>alternatives.flatMap((item,i)=>item?[{i,delta:item.delta??0}]:[]).sort((a,b)=>b.delta-a.delta),[alternatives]);
 const first=moves-last;
 const count=frame.rows.length+frame.cols.length;
 const x=Math.min(...frame.placed.map(i=>i%8)),y=Math.min(...frame.placed.map(i=>i>>3));
 const path=useMemo(()=>decodePath(original.path),[original]);
 const duration=Math.max(80,path.at(-1)?.t??420);
 const next=frames[step+1];
 const gap=next?.at&&original.at?Math.max(0,next.at-original.at):0;
 const rest=gap?Math.min(4000,Math.max(50,gap-(decodePath(next.path).at(-1)?.t??420))):450;
 function seek(i:number,animate=false){progress.current=0;setMoving(animate);setStep(i);setAfter(false);setCompare(false)}
 useLayoutEffect(()=>{
  if(!moving||!playing||!layer.current)return;
  const points=path.length?path:[{t:0,x:3,y:7.7},{t:duration*.55,x:(3+x)/2,y:(7.7+y)/2}];
  const keys=[...points,{x,y,t:duration+45}].map(p=>({offset:p.t/(duration+45),transform:'translate('+p.x*100+'%,'+p.y*100+'%)'}));
  const motion=layer.current.animate(keys,{duration:duration+45,fill:'both'});
  motion.currentTime=progress.current;motion.playbackRate=speed;
  motion.onfinish=()=>{progress.current=0;setMoving(false)};
  return ()=>{motion.onfinish=null;motion.pause()};
 },[moving,playing,step,speed,path,duration,x,y]);
 function toggle(){
  if(playing){
   const anim=layer.current?.getAnimations()[0];
   if(anim)progress.current=Number(anim.currentTime??0);
  }else if(!moving)seek(step===last?0:step,true);
  play(!playing);
 }
 function jump(i:number){play(false);seek(i)}
 useEffect(()=>{
  if(!playing||moving)return;
  const timer=setTimeout(()=>{
   if(!after&&count)setAfter(true);
   else if(step<last)seek(step+1,true);
   else play(false);
  },(count?(after?Math.max(25,rest*.35):Math.max(65,rest*.65)):rest)/speed);
  return ()=>clearTimeout(timer);
 },[playing,step,after,count,last,speed,moving,rest]);
 if(practice&&start)return <Practice initial={start.game} known={!!start.known} back={()=>train(false)}/>;
 return <>
  <div className="review-stats">{[['Ходы',moves],['Линии',lines],['Макс. серия',bestStreak],['Лучший ход','+'+bestGain]].map(([label,n])=><div key={label}><b>{n}</b>{label}</div>)}</div>
  <div className="review-caption"><span>Ход {first+step}/{moves} {frame.actor&&'· '+(frame.actorKey&&frame.actorKey===viewer?.slice(0,16)?'Вы':frame.actor)}</span><b>{moving?frame.score-frame.gain:compare?'Вариант · '+(alternatives[step]?.delta?'+'+(original.gain+alternatives[step]!.delta)+' очк.':'линий '+count):<>{!!frame.goldBonus&&<span className="gold-bonus">★ +{frame.goldBonus} · </span>}+{frame.gain} → {frame.score}</>}</b></div>
  <div className={'review-board'+(compare?' alternative':'')} role="img" aria-label={'Поле на ходу '+(moves-last+step)}>
   {frameBoard(frame,after).map((cell,i)=>moving&&frame.placed.includes(i)?0:cell).map((cell,i)=><i key={i} className={'c'+cell+(frame.gold===i&&(!after||(!frame.rows.includes(i>>3)&&!frame.cols.includes(i%8)))?' replay-star':'')+(cell&&frame.placed.includes(i)?' latest':'')}/>)}
   {moving&&<span className="replay-layer"><span ref={layer} className="replay-motion">
    {frame.placed.map(i=><i key={i} className={'c'+frame.board[i]} style={{left:((i%8-x)*100)+'%',top:(((i>>3)-y)*100)+'%'}}/>)}
   </span></span>}
  </div>
  {!playing&&start?.known&&<div className="review-tray" aria-label="Набор перед ходом">{start.game.pieces.map((shape,i)=>
   <div key={i} className={(compare?option?.slot??start.action.slot:start.action.slot)===i?'focus-piece':''}>
    {i+1}{shape===null?' —':<span className="shape" style={{gridTemplateColumns:'repeat('+(1+Math.max(...SHAPES[shape].map(p=>p[0])))+',7px)',gridAutoRows:'7px'}}>
     {SHAPES[shape].map(([x,y],j)=><i key={j} className={'c'+(shape%5+1)} style={{gridColumn:x+1,gridRow:y+1}}/>)}
    </span>}
   </div>)}</div>}
  {!playing&&<div className="coach-note">
   {alternatives[step]?.delta?'Фигура №'+(alternatives[step]!.slot!+1)+' могла принести ещё '+alternatives[step]!.delta+' очк. за этот ход.':alternatives[step]?'Можно было убрать ещё '+(alternatives[step]!.rows.length+alternatives[step]!.cols.length-original.rows.length-original.cols.length)+' лин. этой же фигурой.':
   advice?(advice.delta>0?'Фигура №'+(advice.slot+1)+' принесла бы ещё '+advice.delta+' очк.':'Фигура №'+(advice.slot+1)+' оставляет более выгодное продолжение по оценке тренера.'):'Явного улучшения не найдено.'}
   {start&&<button className="text-button" onClick={()=>{play(false);setMoving(false);setCompare(false);train(true)}}>Переиграть с хода {first+step} →</button>}
  </div>}
  <div className="review-phase">{moving?(path.length?'Перетаскивание':'Анимация хода'):count?<button onClick={()=>{play(false);setAfter(!after)}}>Линий {count} · {after?'До очистки':'После очистки'} ↗</button>:'Белым выделена фигура'}</div>
  <div className="review-tools">
   <button onClick={()=>jump(peak)} title="Самый результативный ход в записи">Пик +{frames[peak].gain} · ход {first+peak}</button>
   <button aria-label={'Скорость повтора '+speed+'×'} onClick={()=>{
    const anim=layer.current?.getAnimations()[0];
    if(anim)progress.current=Number(anim.currentTime??0);
    setSpeed(speed===1?2:speed===2?4:speed===4?0.5:1)
   }}>{String(speed).replace('.',',')}×</button>
   {option&&<button aria-pressed={compare} onClick={()=>{play(false);setMoving(false);setAfter(false);setCompare(!compare)}}>{compare?'Вернуть ход':'Показать вариант'}</button>}
  </div>
  <div className="review-controls">
   <button aria-label="Предыдущий ход" disabled={!step} onClick={()=>{play(false);seek(step-1)}}><ChevronLeft/></button>
   <button onClick={toggle}>{playing?<Pause size={16}/>:<Play size={16}/>}{playing?'Пауза':'Повтор'}</button>
   <button aria-label="Следующий ход" disabled={step===last} onClick={()=>{play(false);seek(step+1)}}><ChevronRight/></button>
  </div>
  {frames.length>12?<div className="review-seek">
   <button onClick={()=>jump(0)} aria-label="Первый ход">|‹</button>
   <input type="range" min={0} max={last} value={step} aria-label="Ход повтора" aria-valuetext={String(first+step)} onChange={e=>jump(Number(e.target.value))}/>
   <button onClick={()=>jump(last)} aria-label="Последний ход">›|</button>
  </div>:<div className="review-dots">{frames.map((_,i)=><button key={i} className={alternatives[i]?'has-option':''} aria-current={i===step?'step':undefined} aria-label={'Ход '+(first+i)+(alternatives[i]?', есть вариант':'')} onClick={()=>{play(false);seek(i)}}/>)}</div>}
  <div className="review-note">{first>1?'В записи ходы '+first+'–'+moves+'. ':''}
   {compare&&'Показан альтернативный ход. Результат партии не меняется.'}
   {misses.length>0&&<details><summary>Упущенные возможности · {misses.length}</summary>
    <p>Разница за один ход. Вариант с большим числом очков не всегда лучше для всей партии.</p>
    <div className="misses">{misses.map(({i,delta})=><button key={i} onClick={e=>{jump(i);setCompare(true);e.currentTarget.closest('.match-review')?.querySelector('.review-caption')?.scrollIntoView({block:'start'})}}>Ход {first+i} · {delta?'+'+delta:'больше линий'}</button>)}</div>
   </details>}
  </div>
 </>;
}
