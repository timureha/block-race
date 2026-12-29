import {ROYALE_LIMIT} from './royale';
import {roomName} from './Viewer';
import {Mini} from './Avatar';
import {Copy,Users} from 'lucide-react';

type Player={id:string;name:string;publicId?:string;ready?:boolean;left?:boolean;team?:0|1};
type Props={royaleBots?:number;onBots:(count:number)=>void;botSize?:number;botLabel?:string;players:Player[];id:string;code:string;coop?:boolean;teamBattle?:boolean;royale?:boolean;race?:boolean;busy:boolean;isHost?:boolean;onReady:(ready:boolean)=>void;onCopy:()=>void;onInvite:()=>void;onTeams:()=>void};

export function ReadyOverlay({royaleBots=0,onBots,botSize,botLabel,players,id,code,coop,teamBattle,royale,race,busy,isHost,onReady,onCopy,onInvite,onTeams}:Props){
 const active=players.filter(p=>!p.left),waiting=active.filter(p=>!p.ready),me=active.find(p=>p.id===id);
 const total=active.length+royaleBots;
 const balanced=!!botSize||!teamBattle||active.filter(p=>p.team===0).length===active.filter(p=>p.team===1).length;
 return <div className={'board-overlay ready-overlay'+(royale?' royale-lobby':'')} role="status">
  <Users size={30}/><h2>{botSize?'Против ботов · '+botSize+'×'+botSize:coop?'Товарищество':teamBattle?'Командный бой':royale?'Королевская битва':race?'Гонка':'Ожидание игроков'}</h2>
  {royale&&<div className="royale-config">
   <strong>Люди · {active.length}</strong>
   {isHost?<label>Боты
    <select aria-label="Количество ботов" disabled={busy} value={royaleBots} onChange={e=>onBots(Number(e.target.value))}>
     {Array.from({length:ROYALE_LIMIT-active.length+1},(_,n)=><option value={n} key={n}>{n}</option>)}
    </select>
   </label>:<strong>Боты · {royaleBots}</strong>}
   <span>Мест · {ROYALE_LIMIT-total}</span>
  </div>}
  {royale&&royaleBots>0&&<small>Разная сложность · боты готовы автоматически</small>}
  {botSize&&<small>{botLabel} · Игроки {active.length}/{botSize}</small>}
  <p>{botSize&&active.length<botSize?'Свободных мест · '+(botSize-active.length):total<2?royale?'Добавь ботов или пригласи друзей':'Пригласи ещё хотя бы одного игрока':!balanced?'Для старта нужно поровну игроков в командах':waiting.length?`Не готовы: ${waiting.length} из ${active.length}`:'Все готовы. Начинаем…'}</p>
  <div className="ready-players">{active.map(p=><div key={p.id} className={p.ready?'is-ready':''}><span><Mini p={p}/>{roomName(p,id)}{teamBattle?` · ${p.team===0?'🔵':'🟠'}`:''}</span><b>{p.ready?'Готов':'Не готов'}</b></div>)}</div>
  {waiting.length>0&&active.length>=2&&<small>Ждём: {waiting.map((p,i)=><span key={p.id}>{i?', ':''}<Mini p={p}/>{roomName(p,id)}</span>)}</small>}
  <button className="primary" disabled={busy||!me} onClick={()=>onReady(!me?.ready)}>{me?.ready?'Отменить готовность':'Я готов'}</button>
  <div className="ready-actions"><button className="text-button" onClick={onCopy}><Copy size={15}/> Код {code}</button>{isHost&&total<(royale?ROYALE_LIMIT:botSize??10)&&<button className="text-button" onClick={onInvite}>Пригласить онлайн</button>}{teamBattle&&!botSize&&<button className="text-button" onClick={onTeams}>Выбрать команду</button>}</div>
 </div>;
}
