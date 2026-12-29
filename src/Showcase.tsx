import {useState} from 'react';
import {Award,Check,LockKeyhole,Pin,ChevronLeft,ChevronRight} from 'lucide-react';
import {badges} from './badges';
import {titles,type Showcase,type RatingPoint} from './profileAwards';
import './Showcase.css';

export function Honors({value}:{value:Showcase}){
 return <div className="honors">
  {value.title!==null&&<strong><Award size={16}/>{titles[value.title]}</strong>}
  {!!value.pins.length&&<div>{value.pins.map(i=><span key={i} title={badges[i][1]}>★ {badges[i][0]}</span>)}</div>}
 </div>
}

export function EditHonors({id,value,mask,done,pass}:{pass:boolean;id:string;value:Showcase;mask:number;done:(v:Showcase)=>void}){
 const [draft,set]=useState<Showcase|null>(null),[error,report]=useState(''),[busy,wait]=useState(false);
 const [tab,choose]=useState<'title'|'pins'>('title');
 if(!draft)return <><Honors value={value}/><button className="text-button edit-honors" onClick={()=>{set(value);report('')}}><Award size={16}/> Титул и витрина</button></>;
 const {title,pins}=draft;
 async function save(){
  if(busy)return;
  wait(true);report('');
  try{
   const res=await fetch('/api/room',{method:'POST',headers:{authorization:'Bearer '+id,'Content-Type':'application/json'},body:JSON.stringify({action:'showcase',showcase:{title,pins}}),signal:AbortSignal.timeout(12000)});
   const data=await res.json();
   if(!res.ok){report(data.error||'Не удалось сохранить выбор.');return}
   done(data);set(null);
  }catch{report('Проверьте подключение и попробуйте ещё раз.')}finally{wait(false)}
 }
 const naming=tab==='title';
 return <section className="honor-picker">
  <Honors value={draft}/>
  <div className="honor-tabs">
   <button aria-pressed={naming} onClick={()=>choose('title')}>Титул</button>
   <button aria-pressed={!naming} onClick={()=>choose('pins')}>Витрина · {pins.length}/3</button>
  </div>
  <p>{naming?'Титул виден под ником. Нажмите ещё раз, чтобы снять его.':'Закрепите до трёх достижений в порядке выбора.'}</p>
  <div className="honor-list">{(naming?[...badges,['Боевой пропуск','Уровень 50']]:badges).map(([name,task],i)=>{
   const selected=naming?title===i:pins.includes(i),locked=i===10?!pass:!(mask&(1<<i));
   return <button key={i} disabled={busy||locked||(!naming&&!selected&&pins.length===3)} aria-pressed={selected}
    onClick={()=>set(naming?{pins,title:selected?null:i}:{title,pins:selected?pins.filter(n=>n!==i):[...pins,i]})}>
    <span><b>{naming?titles[i]:name}</b><small>{naming?'«'+name+'» · ':''}{task}</small></span>
    {locked?<LockKeyhole size={14}/>:selected?naming?<Check size={17}/>:<b>№{pins.indexOf(i)+1}</b>:naming?<Award size={16}/>:<Pin size={15}/>}
   </button>
  })}</div>
  {error&&<p role="alert">{error}</p>}
  <div className="honor-tabs"><button disabled={busy} onClick={()=>set(null)}>Отмена</button><button disabled={busy} className="primary" onClick={save}>{busy?'Сохраняем…':'Сохранить'}</button></div>
 </section>
}

const signed=(n:number)=>n>0?'+'+n:String(n);
export function RatingChart({points,rating}:{points:RatingPoint[];rating:number}){
 const [limit,range]=useState(10),[pick,select]=useState<number|null>(null);
 if(!points.length)return <section className="elo-chart"><strong>Рейтинг · {rating} Эло</strong><p>График появится после первой рейтинговой дуэли с момента обновления.</p></section>;
 const list=points.slice(-limit),start=list[0].rating-list[0].delta;
 const values=[start,...list.map(p=>p.rating)],n=list.length;
 const index=Math.min(pick??n,n),point=list[index-1];
 const min=Math.min(...values),max=Math.max(...values),pad=Math.max(10,Math.round((max-min)/7));
 const x=(i:number)=>8+i/n*284,y=(v:number)=>8+(max+pad-v)/(max-min+pad*2)*92;
 const path=values.map((v,i)=>x(i)+','+y(v)).join(' ');
 const net=rating-start;
 return <section className="elo-chart">
  <div className="elo-top"><strong>{rating} Эло <span className={net<0?'elo-loss':'elo-rise'}>{signed(net)}</span></strong>
   {points.length>10&&<div>{[10,25,50].filter((v,i)=>!i||points.length>[10,25][i-1]).map(v=><button key={v} aria-pressed={limit===v} onClick={()=>{range(v);select(null)}}>{Math.min(v,points.length)}</button>)}</div>}
  </div>
  <small>Последние дуэли · {n} · от {min} до {max} Эло</small>
  <svg viewBox="0 0 300 108" role="img" aria-label={'Рейтинг от '+start+' до '+rating+' Эло'} onClick={e=>{
   const rect=e.currentTarget.getBoundingClientRect();
   select(Math.max(0,Math.min(n,Math.round(((e.clientX-rect.left)/rect.width*300-8)*n/284))));
  }}>
   <defs><linearGradient id="elo-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".32"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
   {[18,54,90].map(v=><path key={v} d={'M8 '+v+'h284'} stroke="currentColor" opacity=".18" strokeDasharray="3 4"/>)}
   <polygon points={'8,108 '+path+' 292,108'} fill="url(#elo-fill)"/>
   <polyline points={path} stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" fill="none"/>
   <path d={'M'+x(index)+' 4V105'} stroke="currentColor" opacity=".55"/>
   {values.map((v,i)=><circle key={i} cx={x(i)} cy={y(v)} r={i===index?5:n<=10?3:1.7} fill="currentColor" stroke="var(--panel)" strokeWidth="1.2"/>)}
  </svg>
  <div className="elo-step"><button aria-label="Назад по графику" disabled={!index} onClick={()=>select(index-1)}><ChevronLeft size={17}/></button>
   <div aria-live="polite"><b>{values[index]} Эло {point&&'('+signed(point.delta)+')'}</b>
    <small>{point?new Date(point.ended).toLocaleDateString('ru',{day:'numeric',month:'short'})+' · '+point.opponent:'До начала периода'}</small></div>
   <button aria-label="Вперёд по графику" disabled={index===n} onClick={()=>select(index+1)}><ChevronRight size={17}/></button>
  </div>
 </section>
}
