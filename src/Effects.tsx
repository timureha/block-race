import {useState,type CSSProperties} from 'react';
const key='br-fx';
function load(){
 const base={shape:'blocks',amount:3,color:'auto',sweep:true,pulse:true};
 try{return {...base,...JSON.parse(localStorage.getItem(key)||'{}')} as typeof base}catch{return base}
}
export const fx=load();
function apply(){
 const b=document.body;
 b.dataset.shape=fx.shape;b.dataset.tint=fx.color;b.dataset.sweep=String(fx.sweep);b.dataset.pulse=String(fx.pulse);
 b.style.setProperty('--fx-color',fx.color);
}
apply();
export function Effects(){
 const [n,tick]=useState(0);
 function set(change:Partial<typeof fx>){
  Object.assign(fx,change);apply();tick(n+1);try{localStorage.setItem(key,JSON.stringify(fx))}catch{}
 }
 return <section className="preferences">
 <h2>Очистка линий</h2>
 <button className="fx-demo" onClick={()=>tick(n+1)} key={n}>Проверить эффект
 {Array.from({length:fx.amount*6},(_,i)=><i key={i} className={'spark c'+(i%5+1)} style={{left:10+i%6*15+'%',top:'50%','--dx':Math.cos(i*5)*45+'px','--dy':Math.sin(i*5)*55+'px'} as CSSProperties}/>)}
 <i className="line-sweep row-sweep"/></button>
 <div>Частицы<select aria-label="Частицы" value={fx.shape} onChange={e=>set({shape:e.target.value})}><option value="blocks">Квадраты</option><option value="stars">Звёзды</option><option value="dots">Пузырьки</option><option value="paper">Конфетти</option></select></div>
 <label>Количество · {['Выкл','Мало','Средне','Обычно','Много'][fx.amount]}<input type="range" min="0" max="4" value={fx.amount} onChange={e=>set({amount:+e.target.value})}/></label>
 <div>Цвет<button aria-pressed={fx.color==='auto'} onClick={()=>set({color:'auto'})}>Как у блоков</button><input aria-label="Цвет частиц" type="color" value={fx.color==='auto'?'#adff67':fx.color} onChange={e=>set({color:e.target.value})}/></div>
 <button aria-pressed={fx.sweep} onClick={()=>set({sweep:!fx.sweep})}>Вспышка линии · {fx.sweep?'Вкл':'Выкл'}</button>
 <button aria-pressed={fx.pulse} onClick={()=>set({pulse:!fx.pulse})}>Пульсация поля · {fx.pulse?'Вкл':'Выкл'}</button>
 </section>
}