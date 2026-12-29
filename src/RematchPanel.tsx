import {roomName} from './Viewer';
import {Mini} from './Avatar';
type Participant={id:string;name:string;publicId?:string;rematchReady?:boolean;left?:boolean};
export function RematchPanel({players,id,round,busy,onReady,onLeave}:{players:Participant[];id:string;round:number;busy:boolean;onReady:(ready:boolean)=>void;onLeave:()=>void}){
 const me=players.find(p=>p.id===id),ready=players.filter(p=>p.rematchReady&&!p.left).length,left=players.filter(p=>p.left);
 return <div className="rematch-panel">
  <p className="rematch-status" role="status">Партия {round} · Готовы {ready} из {players.length}</p>
  <button className="primary" disabled={busy||!!me?.left} onClick={()=>onReady(!me?.rematchReady)}>{busy?'Обновляем…':me?.rematchReady?'Готов · отменить': 'Реванш в этой комнате'}</button>
  <small>{left.length?<>Ждём возвращения: {left.map(p=><span key={p.id}><Mini p={p}/>{roomName(p,id)} </span>)}</>:me?.rematchReady?'Ждём остальных. Когда все будут готовы, начнётся отсчёт.':'Тот же режим и команды. Новые фигуры, общий старт.'}</small>
  <button className="text-button" disabled={busy} onClick={onLeave}>Отказаться от реванша</button>
 </div>;
}
