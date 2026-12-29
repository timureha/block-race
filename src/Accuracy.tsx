import './accuracy.css';

export type Aim={ratingDelta?:number;accuracy?:number;accuracyMoves?:number;accuracyBefore?:number|null};
export type AccuracyProfile={averageAccuracy?:number|null;accuracyMatches?:number};
const percent=(n:number)=>n.toLocaleString('ru',{maximumFractionDigits:1})+'%';
export function AverageAccuracy({data}:{data:AccuracyProfile}){
 return <details className="accuracy-info"><summary>Средняя точность <b>{data.averageAccuracy==null?'—':percent(data.averageAccuracy)}</b></summary>
 <p>Учтено рейтинговых партий: {data.accuracyMatches??0}. Для средней нужно сделать хотя бы три хода за партию. Каждая такая партия имеет одинаковый вес.</p>
 <p>Оценка учитывает очистки, свободное место и возможности для остальных фигур. Отсчёт начался с обновления точности.</p>
 </details>
}
type Side=Aim&{name:string;game:{score:number}};
export function AccuracyResult({me,rival,bonus,won}:{me:Side;rival:Side;bonus?:number;won:boolean}){
 const side=(p:Side,label:string)=><div>
  <span title={label}>{label}</span><b>{p.game.score.toLocaleString('ru')}</b>
  <strong>{p.accuracyMoves?percent(p.accuracy??0):'0%'}</strong>
 </div>;
 return <section className="accuracy-result">
  <div><small>Игрок</small><small>Очки</small><small>Точность</small></div>
  {side(me,'Вы')}{side(rival,rival.name)}
  {won&&bonus===20&&<small>Бонус +20%{me.ratingDelta===50?' · лимит 50 Эло':''} · Средняя до матча: вы {percent(me.accuracyBefore!)}, соперник {percent(rival.accuracyBefore!)}</small>}
  {won&&bonus===-40&&<small>−40% · Нет средней у соперника · {(rival.accuracyMoves??0)<3?'меньше трёх ходов':'точность ниже 20%'}</small>}
 </section>
}
