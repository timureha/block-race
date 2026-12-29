import {useState,type CSSProperties} from 'react';
const key='br-fx';
function load(){
 const base={motion:'classic',range:1,shape:'blocks',amount:3,color:'auto',sweep:true,pulse:true};
 try{return {...base,...JSON.parse(localStorage.getItem(key)||'{}')} as typeof base}catch{return base}
}
export const fx=load();
function apply(){
 const b=document.body;
 b.dataset.motion=fx.motion;b.dataset.shape=fx.shape;b.dataset.tint=fx.color;b.dataset.sweep=String(fx.sweep);b.dataset.pulse=String(fx.pulse);
 b.style.setProperty('--fx-color',fx.color);
}
apply();
export function Particles({cells,colors}:{cells:number[];colors:readonly number[]}){
 return <>{cells.map(i=>{
 const x=i%8,y=Math.floor(i/8),left=(x+.5)*12.5+'%',top=(y+.5)*12.5+'%';
 const tint=fx.color==='auto'?['','#70ff63','#b483ff','#ffcf77','#70f7f3','#ff747a'][colors[i]]:fx.color;
 const delay=(x+y)*8+'ms';
 return <span key={i}>
 {fx.motion!=='classic'&&<i className="fx-core" style={{left,top,color:tint,animationDelay:delay}}/>}
 {Array.from({length:fx.amount},(_,n)=>{
  const angle=i*2.39+n*6.283/fx.amount,d=(36+(i*31+n*17)%42)*fx.range;
  const dx=fx.motion==='classic'?((i*17+n*41)%100-50)*fx.range:Math.cos(angle)*d;
  const dy=fx.motion==='classic'?(-25-(i*11+n*29)%65)*fx.range:Math.sin(angle)*d;
  return <i key={n} className={'spark c'+colors[i]} style={{left,top,'--dx':dx+'px','--dy':dy+'px','--delay':delay,'--rot':angle+'rad',color:tint} as CSSProperties}/>
 })}
 </span>
 })}</>
}
const sample=Array.from({length:8},(_,i)=>24+i);
const palette=Array.from({length:64},(_,i)=>i%5+1);
const presets=[
 {motion:'classic',shape:'blocks',label:'Классика'},
 {motion:'blast',shape:'stars',label:'Сверхновая'},
 {motion:'laser',shape:'paper',label:'Лазер'},
 {motion:'gravity',shape:'dots',label:'Воронка'}
];
export function Effects(){
 const [n,tick]=useState(0);
 function set(change:Partial<typeof fx>){
  Object.assign(fx,change);apply();tick(n+1);try{localStorage.setItem(key,JSON.stringify(fx))}catch{}
 }
 return <section className="preferences">
 <h2>Очистка линий</h2>
 <button className="fx-demo" aria-label="Повторить эффект" onClick={()=>tick(n+1)}>
 <span key={n} className="fx-sample">{sample.map(i=><i key={i} className={'fx-tile c'+palette[i]} style={{left:(i%8)*12.5+'%'}}/>)}<Particles cells={sample} colors={palette}/><i className="line-sweep row-sweep"/></span>
 <small>Нажми для повтора</small></button>
 <div className="fx-presets">{presets.map(p=><button key={p.motion} aria-pressed={fx.motion===p.motion} onClick={()=>set({motion:p.motion,shape:p.shape})}>{p.label}</button>)}</div>
 <label>Размах · {Math.round(fx.range*100)}%<input type="range" min=".4" max="1.8" step=".1" value={fx.range} onChange={e=>set({range:+e.target.value})}/></label>
 <div>Частицы<select aria-label="Частицы" value={fx.shape} onChange={e=>set({shape:e.target.value})}><option value="blocks">Квадраты</option><option value="stars">Звёзды</option><option value="dots">Пузырьки</option><option value="paper">Конфетти</option></select></div>
 <label>Количество · {['Выкл','Мало','Средне','Обычно','Много'][fx.amount]}<input type="range" min="0" max="4" value={fx.amount} onChange={e=>set({amount:+e.target.value})}/></label>
 <div>Цвет<button aria-pressed={fx.color==='auto'} onClick={()=>set({color:'auto'})}>Как у блоков</button><input aria-label="Цвет частиц" type="color" value={fx.color==='auto'?'#adff67':fx.color} onChange={e=>set({color:e.target.value})}/></div>
 <button aria-pressed={fx.sweep} onClick={()=>set({sweep:!fx.sweep})}>Вспышка линии · {fx.sweep?'Вкл':'Выкл'}</button>
 <button aria-pressed={fx.pulse} onClick={()=>set({pulse:!fx.pulse})}>Пульсация поля · {fx.pulse?'Вкл':'Выкл'}</button>
 </section>
}