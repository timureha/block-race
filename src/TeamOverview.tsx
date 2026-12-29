import {roomName} from './Viewer';
import {OpponentArt} from './Effects';
import {Mini} from './Avatar';
import {useState} from 'react';
import {ChevronLeft,ChevronRight,Crown} from 'lucide-react';
import {goldAt} from './gold';
import {spectators,stillPlaying,teamSummary,type Member} from './teamStats';

type Props={room:{players:Member[];finished:boolean;botSize?:number;start:number|null;gold?:boolean;seed:number};id:string;now:number};
const fmt=(n:number)=>n.toLocaleString('ru');
const side=(p:Member)=>p.team===0?'🔵':'🟠';
function Board({p,star}:{p:Member;star?:number}){
 return <span aria-hidden="true" data-skin={p.appearance?.skin??"default"} className="review-board scout-grid">{p.game.board.map((cell,i)=>
  <i key={i} className={'c'+cell+(star===i?' replay-star':'')}/>) }<OpponentArt key={p.id} player={p}/></span>
}
function Viewer({p,room,now,id,list,select}:{p:Member;list:Member[];select:(id:string)=>void}&Props){
 const star=stillPlaying(p)?goldAt(room,now,p.game.goldClaim):null;
 const shift=(d:number)=>select(list[(list.indexOf(p)+d+list.length)%list.length].id);
 return <div className="scout-view">
  <div className="scout-heading"><span>{side(p)} <Mini p={p}/>{roomName(p,id)}</span><b>{fmt(p.game.score)} очк.</b></div>
  <div className="scout-stage">
   <button aria-label="Предыдущее поле" disabled={list.length<2} onClick={()=>shift(-1)}><ChevronLeft/></button>
   <Board p={p} star={star?.cell}/>
   <button aria-label="Следующее поле" disabled={list.length<2} onClick={()=>shift(1)}><ChevronRight/></button>
  </div>
  <small>{p.left||p.withdrawn?'Вышел из матча':p.game.over?'Закончилось место на поле':room.finished?'Итоговое поле':'Свободно клеток · '+p.game.board.filter(c=>!c).length}
   {star&&' · ★ '+star.seconds+' с'}{!!p.game.frozen&&!room.finished&&' · ❄ ×½ ('+p.game.frozen+')'}</small>
 </div>
}

export function TeamWatch(props:Props){
 const [watch,setWatch]=useState('');
 const list=spectators(props.room.players,props.id);
 const p=list.find(p=>p.id===watch)??list[0];
 return <div className="board-overlay scout-overlay">
  <small>Закончилось место на поле</small>
  {p?<Viewer {...props} p={p} list={list} select={setWatch}/>:<p>Ждём результата матча</p>}
 </div>
}

export function TeamOverview(props:Props){
 const {room,id}=props;
 const [watch,setWatch]=useState('');
 const current=room.players.find(p=>p.id===watch);
 const teams=[teamSummary(room.players,0),teamSummary(room.players,1)];
 const mine=room.players.find(p=>p.id===id)?.team??0;
 const diff=teams[mine].score-teams[1-mine].score;
 return <>
  <h2>{room.finished?'Итоги команд':'Поля команд'}</h2>
  <div className="scout-tally"><b>🔵 {fmt(teams[0].score)}</b>
   <small>{diff===0?'Поровну':(diff>0?'Ведём на ':'Отстаём на ')+fmt(Math.abs(diff))}</small>
   <b>{fmt(teams[1].score)} 🟠</b></div>
  {current?<><Viewer {...props} p={current} list={room.players} select={setWatch}/>
   <button className="secondary" onClick={()=>setWatch('')}>Все поля</button></>:<>
   <div className="scout-teams">{teams.map(({rows,active},team)=><section key={team}>
    <h3>{team===0?'Синие':room.botSize?'Боты':'Оранжевые'} {!room.finished&&<small>· {active}/{rows.length}</small>}</h3>
    {rows.map(({p,percent,leader})=><button key={p.id} className="scout-row" aria-label={'Посмотреть поле · '+roomName(p,id)} onClick={()=>setWatch(p.id)}>
     <Board p={p}/>
     <span><strong>{leader&&rows.length>1&&<Crown size={13} aria-label="Лидер команды"/>}<Mini p={p}/>{roomName(p,id)}</strong>
      <b>{fmt(p.game.score)}</b><small>{p.withdrawn||p.left?'Вышел':!room.finished&&p.game.over?'Вне игры':percent+'%'}</small>
     </span>
    </button>)}
   </section>)}</div>
   <p className="scout-help">Нажми на поле, чтобы увеличить. Процент показывает вклад в счёт команды.</p>
  </>}
 </>
}
