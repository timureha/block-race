import {Copy,Users} from 'lucide-react';

type Player={id:string;name:string;ready?:boolean;left?:boolean;team?:0|1};
type Props={players:Player[];id:string;code:string;coop?:boolean;teamBattle?:boolean;race?:boolean;busy:boolean;isHost?:boolean;onReady:(ready:boolean)=>void;onCopy:()=>void;onInvite:()=>void;onTeams:()=>void};

export function ReadyOverlay({players,id,code,coop,teamBattle,race,busy,isHost,onReady,onCopy,onInvite,onTeams}:Props){
 const active=players.filter(p=>!p.left),waiting=active.filter(p=>!p.ready),me=active.find(p=>p.id===id);
 const balanced=!teamBattle||active.filter(p=>p.team===0).length===active.filter(p=>p.team===1).length;
 return <div className="board-overlay ready-overlay" role="status">
  <Users size={30}/><h2>{coop?'Товарищество':teamBattle?'Командный бой':race?'Гонка':'Ожидание игроков'}</h2>
  <p>{active.length<2?'Пригласи ещё хотя бы одного игрока':!balanced?'Для старта нужно поровну игроков в командах':waiting.length?`Не готовы: ${waiting.length} из ${active.length}`:'Все готовы. Начинаем…'}</p>
  <div className="ready-players">{active.map(p=><div key={p.id} className={p.ready?'is-ready':''}><span>{p.name}{p.id===id?' · ты':''}{teamBattle?` · ${p.team===0?'🔵':'🟠'}`:''}</span><b>{p.ready?'Готов':'Не готов'}</b></div>)}</div>
  {waiting.length>0&&active.length>=2&&<small>Ждём: {waiting.map(p=>p.name).join(', ')}</small>}
  <button className="primary" disabled={busy||!me} onClick={()=>onReady(!me?.ready)}>{me?.ready?'Отменить готовность':'Я готов'}</button>
  <div className="ready-actions"><button className="text-button" onClick={onCopy}><Copy size={15}/> Код {code}</button>{isHost&&active.length<10&&<button className="text-button" onClick={onInvite}>Пригласить онлайн</button>}{teamBattle&&<button className="text-button" onClick={onTeams}>Выбрать команду</button>}</div>
 </div>;
}
