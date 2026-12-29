import {catalog} from './catalog';
import {useEffect,useState,type CSSProperties} from 'react';
const key=()=> 'br-fx:'+(localStorage.getItem('block-profile')||sessionStorage.getItem('block-player')||'guest');
function load(){
 const base={landing:'plain',full:'gold',motion:'classic',range:1,shape:'blocks',amount:3,color:'auto',sweep:true,pulse:true};
 try{return {...base,...JSON.parse(localStorage.getItem(key())||localStorage.getItem('br-fx')||'{}')} as typeof base}catch{return base}
}
export const fx=load();
function apply(){
 const b=document.body;
 b.dataset.motion=fx.motion;b.dataset.shape=fx.shape;b.dataset.tint=fx.color;b.dataset.sweep=String(fx.sweep);b.dataset.pulse=String(fx.pulse);
 b.style.setProperty('--fx-color',fx.color);
}
apply();
export function Particles({cells,colors,rows=[],cols=[],choice=fx.motion}:{cells:number[];colors:readonly number[];rows?:number[];cols?:number[];choice?:string}){
 if(['laser','prismwave','voltage'].includes(choice))return <Beams rows={rows} cols={cols} choice={choice}/>;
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
type Slot='landing'|'motion'|'full';
export const slotNames={landing:'Установка',motion:'Линии',full:'Всё поле'};
export function equipEffect(slot:Slot,id:string){
 fx[slot]=id;
 if(slot==='motion')fx.shape=presets.find(p=>p.motion===id)?.shape??'stars';
 apply();try{localStorage.setItem(key(),JSON.stringify(fx))}catch{}
}
export function Landing({cells,choice}:{cells:number[];choice:string}){
 if(choice==='plain')return null;
 return <>{cells.map(i=><i key={i} className={'impact '+choice} style={{left:(i%8+.5)*12.5+'%',top:(Math.floor(i/8)+.5)*12.5+'%'}}/>)}</>
}
export function FullClear({choice}:{choice:string}){
 if(choice==='gold')return <div className="all-clear-rays"/>;
 if(choice==='aurora')return <div className="polar"/>;
 return <div className={'full-fx '+choice}>{Array.from({length:36},(_,i)=>{
  const fire=choice==='fireworks',group=Math.floor(i/12),a=i*Math.PI/6;
  return <i key={i} style={{left:fire?[23,73,48][group]+'%':(i*37%100)+'%',top:fire?[28,32,68][group]+'%':'-10%',color:fire?'hsl('+[180,325,52][group]+' 100% 68%)':'#ffc53d','--x':Math.cos(a)*34+'cqw','--y':Math.sin(a)*34+'cqw',animationDelay:(fire?group*130:i*47%320)+'ms'} as CSSProperties}/>
 })}</div>
}
function Beams({rows,cols,choice}:{rows:number[];cols:number[];choice:string}){
 return <>{[rows,cols].map((lines,axis)=>lines.map(line=>
 <span key={axis+'-'+line} className={'beam '+choice} style={{transform:axis?'rotate(90deg)':'none',left:axis?(line-3.5)*12.5+'%':0,top:axis?'50%':(line+.5)*12.5+'%',color:fx.color==='auto'?'#66efff':fx.color}}>
 {choice==='voltage'?<svg viewBox="0 0 400 60" preserveAspectRatio="none"><path d="M0 30L44 24 36 39 105 12 95 32 173 23 141 48 244 16 216 36 310 25 284 41 365 22 358 35 400 30" fill="none" stroke="currentColor" strokeWidth="5"/></svg>:<b/>}
 {Array.from({length:8*fx.amount},(_,i)=>[-1,1].map(sign=><i key={i+':'+sign} style={{left:(i+.5)*100/(8*fx.amount)+'%', '--jump':sign*(10+Math.abs(Math.sin((i+.5)*Math.PI/(8*fx.amount)))*30)*fx.range+'px',animationDelay:Math.abs(i+.5-4*fx.amount)*7+'ms'} as CSSProperties}/>))}
 </span>))}</>
}
const placements=[19,27,28,29];
export function EffectDemo({slot,choice,shop=false}:{slot:Slot;choice:string;shop?:boolean}){
 const [n,tick]=useState(0);
 useEffect(()=>{if(!shop)return;const t=setInterval(()=>tick(x=>x+1),1900);return()=>clearInterval(t)},[shop]);
 return <span className={'fx-stage '+slot} key={n}>
 {slot==='full'?<FullClear choice={choice}/>:<span className="fx-sample">
 {(slot==='motion'?sample:placements).map(i=><i key={i} className={'fx-tile c'+(slot==='landing'?2:palette[i])} style={{left:(i%8)*12.5+'%',top:Math.floor(i/8)*12.5+'%'}}/>)}
 {slot==='landing'?<Landing cells={placements} choice={choice}/>:<><Particles cells={sample} colors={palette} choice={choice} rows={[3]} cols={[]}/>{choice!=='laser'&&<i className="line-sweep row-sweep"/>}</>}
 </span>}
 </span>
}
const options={
 landing:[['plain','Классика'],['ripple','Круги'],['flash','Контур']],
 motion:presets.map(p=>[p.motion,p.label]).concat([['echo','Эхо']]),
 full:[['gold','Зарево'],['aurora','Сияние']]
};
export function Effects({owned,preview}:{owned:string[];preview:(id:string)=>void}){
 const [slot,tab]=useState<Slot>('motion');
 const [n,tick]=useState(0);
 function set(change:Partial<typeof fx>){
  Object.assign(fx,change);apply();tick(n+1);try{localStorage.setItem(key(),JSON.stringify(fx))}catch{}
 }
 return <section className="preferences">
 <h2>Эффекты</h2>
 <div className="effect-tabs">{(Object.keys(slotNames) as Slot[]).map(k=><button key={k} aria-pressed={slot===k} onClick={()=>tab(k)}>{slotNames[k]}</button>)}</div>
 <button className="fx-demo" aria-label="Повторить эффект" onClick={()=>tick(n+1)}>
 <EffectDemo key={slot+n} slot={slot} choice={fx[slot]}/>
 <small>Нажми для повтора</small></button>
 <div className="fx-presets">{[...options[slot],...catalog.filter(i=>i.slot===slot).map(i=>[i.id,i.name])].map(([id,label])=>{
  const item=catalog.find(i=>i.id===id),locked=item&&!owned.includes(id);
  return <button key={id} aria-pressed={fx[slot]===id} onClick={()=>{if(locked)return preview(id);equipEffect(slot,id);tick(n+1)}}>{label}{locked&&<small>{item.badge!==undefined?'★ За достижение':item.price+' 🪙'}</small>}</button>
 })}</div>
 {slot==='motion'&&<>
 <label>Размах · {Math.round(fx.range*100)}%<input type="range" min=".4" max="1.8" step=".1" value={fx.range} onChange={e=>set({range:+e.target.value})}/></label>
 {!['laser','voltage','prismwave'].includes(fx.motion)&&<div>Частицы<select aria-label="Частицы" value={fx.shape} onChange={e=>set({shape:e.target.value})}><option value="blocks">Квадраты</option><option value="stars">Звёзды</option><option value="dots">Пузырьки</option><option value="paper">Конфетти</option></select></div>}
 <label>Количество · {['Выкл','Мало','Средне','Обычно','Много'][fx.amount]}<input type="range" min="0" max="4" value={fx.amount} onChange={e=>set({amount:+e.target.value})}/></label>
 <div>Цвет<button aria-pressed={fx.color==='auto'} onClick={()=>set({color:'auto'})}>Как у блоков</button><input aria-label="Цвет частиц" type="color" value={fx.color==='auto'?'#adff67':fx.color} onChange={e=>set({color:e.target.value})}/></div>
 {fx.motion!=='laser'&&<button aria-pressed={fx.sweep} onClick={()=>set({sweep:!fx.sweep})}>Вспышка линии · {fx.sweep?'Вкл':'Выкл'}</button>}
 <button aria-pressed={fx.pulse} onClick={()=>set({pulse:!fx.pulse})}>Пульсация поля · {fx.pulse?'Вкл':'Выкл'}</button>
 </>}
 </section>
}