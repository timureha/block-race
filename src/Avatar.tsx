import {useEffect,useRef,useState} from 'react';
import {Camera} from 'lucide-react';
import {android} from './android';
import './avatar.css';

const icons=['🦊','🐼','🐸','🐱','👾','🚀','⚡','🐙'];
const colors=['#d56439','#52667a','#21866c','#ce9029','#7443ce','#2066b4','#c14365','#a243ad'];
function preset(i:number){
 const c=document.createElement('canvas');c.width=c.height=192;
 const ctx=c.getContext('2d')!,g=ctx.createLinearGradient(0,0,120,190);
 g.addColorStop(0,colors[i]);g.addColorStop(1,'#13162c');ctx.fillStyle=g;ctx.fillRect(0,0,192,192);
 ctx.font='110px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(icons[i],96,102);
 return c.toDataURL('image/jpeg',.88);
}
const cache=new Map<string,{url:string,time:number,frame?:string}>();
function data(blob:Blob){return new Promise<string>((resolve,reject)=>{
 const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(blob);
})}
const pending=new Map<string,Promise<{url:string,frame:string}>>();
function lookup(key:string,id?:string,player?:string){
 const existing=pending.get(key);
 if(existing)return existing;
 const task=fetch('/api/avatar'+(player?'?player='+encodeURIComponent(player):''),{headers:id?{authorization:'Bearer '+id}:{}})
 .then(async r=>{
  if(!r.ok||r.status!==204&&r.headers.get('content-type')!=='image/jpeg')throw Error();
  return {url:r.status===204?'':await data(await r.blob()),frame:r.headers.get('X-Frame')||'none'};
 }).finally(()=>pending.delete(key));
 pending.set(key,task);return task;
}
export function Mini({p}:{p?:{name:string;publicId?:string}}){
 return p?.publicId?<Face mini name={p.name} player={p.publicId}/>:null;
}
export function Face({id,player,name,mini}:{id?:string;player?:string;name:string;mini?:boolean}){
 const key=player||'mine:'+id;
 const [src,set]=useState(''),[rim,setRim]=useState('none');
 useEffect(()=>{
  if(!id&&!player)return;
  let alive=true;
  const stored='br-avatar:'+id;
  function refresh(){
   const item=cache.get(key);
   setRim(item?.frame||'none');set(item?.url||(id?localStorage.getItem(stored):'')||'');
   if(item&&Date.now()-item.time<30000)return;
   const start=Date.now();
   lookup(key,id,player).then(({url,frame})=>{
     if((cache.get(key)?.time??0)>start)return;
     cache.set(key,{time:start,url,frame});
     if(alive){set(url);setRim(frame)}
     if(id)try{localStorage.setItem(stored,url)}catch{}
    }).catch(()=>{});
  }
  refresh();window.addEventListener('avatar-change',refresh);window.addEventListener('online',refresh);
  const timer=setInterval(()=>{if(!document.hidden)refresh()},45000);
  return()=>{alive=false;clearInterval(timer);window.removeEventListener('avatar-change',refresh);window.removeEventListener('online',refresh)};
 },[key,id,player]);
 const content=src?<img className="face-image" alt="" src={src}/>:<>{name[0]?.toUpperCase()||'?'}</>;
 return mini?<i aria-hidden="true" data-frame={rim} className="face-mini">{content}</i>:content;
}
export function AvatarEditor({id,name,frame}:{id:string;name:string;frame:string}){
 const [open,show]=useState(false),[choice,choose]=useState(-1),[photo,setPhoto]=useState<HTMLImageElement|null>(null);
 const [zoom,scale]=useState(1),[pos,move]=useState([0,0]),[error,report]=useState(''),[busy,wait]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null),drag=useRef<number[]|null>(null);
 const [samples]=useState(()=>icons.map((_,i)=>preset(i)));
 const ratio=photo?192/Math.min(photo.width,photo.height)*zoom:1;
 const w=(photo?.width||0)*ratio,h=(photo?.height||0)*ratio;
 const clamp=(v:number,d:number)=>Math.max((192-d)/2,Math.min((d-192)/2,v));
 useEffect(()=>{
  if(!photo||!canvas.current)return;
  const ctx=canvas.current.getContext('2d')!;ctx.fillStyle='#192330';ctx.fillRect(0,0,192,192);
  ctx.drawImage(photo,(192-w)/2+clamp(pos[0],w),(192-h)/2+clamp(pos[1],h),w,h);
 },[pos,w,h,photo,open]);
 async function load(file:File){
  report('');
  if(file.size>15*1024*1024||!/^image\/(jpeg|png|webp|avif|gif)$/.test(file.type)){report('Выбери JPG, PNG или WebP до 15 МБ.');return}
  const img=new Image(),url=URL.createObjectURL(file);
  try{img.src=url;await img.decode();choose(-1);scale(1);move([0,0]);setPhoto(img)}
  catch{report('Не удалось открыть фото. Попробуй JPG или PNG.')}finally{URL.revokeObjectURL(url)}
 }
 async function save(){
  wait(true);report('');
  try{
   const url=photo?canvas.current!.toDataURL('image/jpeg',.84):samples[choice];
   const blob=Uint8Array.from(atob(url.split(',')[1]),c=>c.charCodeAt(0));
   const r=await fetch('/api/avatar',{method:'POST',headers:{authorization:'Bearer '+id,'Content-Type':'image/jpeg'},body:blob});
   if(!r.ok){report(r.status===429?'Подожди пару секунд и повтори.':'Не удалось сохранить. Проверь подключение и вход в аккаунт.');return}
   cache.set('mine:'+id,{time:Date.now(),url});
   try{localStorage.setItem('br-avatar:'+id,url)}catch{}
   window.dispatchEvent(new Event('avatar-change'));show(false);setPhoto(null);choose(-1);requestAnimationFrame(()=>document.querySelector('.avatar-edit')?.scrollIntoView({block:'nearest'}));
  }catch{report('Не удалось сохранить фото. Проверь соединение.')}finally{wait(false)}
 }
 return <section className="avatar-edit">
 <button className="identity" aria-expanded={open} onClick={()=>show(!open)}>
 <span className="portrait" data-frame={frame}><Face id={id} name={name}/></span><b>{name}</b><Camera size={19}/>{open?'Свернуть':'Аватар'}</button>
 {open&&<><div className="face-list">{samples.map((url,i)=><button key={i} aria-label={'Аватар '+icons[i]} aria-pressed={choice===i} onClick={()=>{choose(i);setPhoto(null);report('')}}><img src={url} alt=""/></button>)}</div>
 {android&&android.version()<4?<button className="secondary" onClick={()=>android?.download()}>Обновить APK для загрузки фото</button>:<label className="photo-file">Выбрать фото<input hidden type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f)void load(f);e.target.value=''}}/></label>}
 {photo&&<><canvas width={192} height={192} ref={canvas} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current=[e.clientX,e.clientY,clamp(pos[0],w),clamp(pos[1],h)]}} onLostPointerCapture={()=>drag.current=null} onPointerMove={e=>{const d=drag.current;if(!d)return;const k=192/e.currentTarget.clientWidth;move([clamp(d[2]+(e.clientX-d[0])*k,w),clamp(d[3]+(e.clientY-d[1])*k,h)])}}/>
 <label>Масштаб · {Math.round(100*zoom)}%<input type="range" min="1" max="4" step=".01" value={zoom} onChange={e=>{const z=+e.target.value;move([clamp(pos[0],w)*z/zoom,clamp(pos[1],h)*z/zoom]);scale(z)}}/></label><small>Перетащи фото, чтобы выбрать область.</small></>}
 <p>Аватар виден всем игрокам.</p>{error&&<p role="alert">{error}</p>}
 <button className="primary" disabled={busy||!photo&&choice<0} onClick={save}>{busy?'Сохраняем…':'Сохранить аватар'}</button></>}
 </section>
}
