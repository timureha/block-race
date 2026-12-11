export type CoopSignal={kind:string;actor:number;shape?:number;slot?:number;x?:number;y?:number;round:number;revision:number;expires:number};

export function CoopHelp({canHint,disabled,onReaction,onPlacement}:{canHint:boolean;disabled:boolean;onReaction:(kind:string)=>void;onPlacement:()=>void}){
 return <><h2>Подсказать напарнику</h2><p>Сообщение видно на общем поле несколько секунд. Решение о ходе остаётся за напарником.</p><div className="coop-reactions"><button className="secondary" disabled={disabled} onClick={()=>onReaction('nice')}>👍 Отлично!</button><button className="secondary" disabled={disabled} onClick={()=>onReaction('wait')}>✋ Подожди!</button></div><button className="primary" disabled={disabled||!canHint} onClick={onPlacement}>↗ Сюда — показать место</button><p>{canHint?'Выбери фигуру в лотке, затем нажми на клетку её верхнего левого угла. Напарник увидит контур фигуры.':'Место для фигуры можно подсказать во время хода напарника.'}</p></>;
}
