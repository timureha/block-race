type Flags={attack:boolean;gold:boolean};
export const initialMods={attack:true,gold:false};
export function modName(m:Partial<Flags>){
 return m.attack&&m.gold?'Заморозка + золотые клетки':m.gold?'Золотые клетки':'Заморозка';
}
export function Modifiers({value,onChange,optional=false}:{optional?:boolean;value:Flags;onChange:(m:Flags)=>void}){
 return <div className="duel-mods">
  <label><input type="checkbox" checked={value.attack} onChange={e=>onChange({...value,attack:e.target.checked})}/>
   <span><b>❄ Заморозка</b>Очистка линии вдвое снижает бонусы соперника на 3 хода. Ещё по ходу за каждую дополнительную линию, максимум 5.</span></label>
  <label><input type="checkbox" checked={value.gold} onChange={e=>onChange({...value,gold:e.target.checked})}/>
   <span><b>★ Золотые клетки</b>Каждые 10 секунд появляется звезда. Очисти её строку или столбец за 5 секунд и получи +200 очков{value.attack?' (под заморозкой +100)':''}.</span></label>
  {!optional&&!value.attack&&!value.gold&&<small role="status">Выбери хотя бы одну модификацию</small>}
 </div>
}
