import {useState} from 'react';
import {Moon,Sun,Zap,Orbit} from 'lucide-react';
import {findItem} from './catalog';
const icons={dark:Moon,light:Sun,neon:Zap,space:Orbit};
const themes={dark:'Тёмная',light:'Светлая',neon:'Неон',space:'Космос'};
const key='block-theme-v1';
try{
 const saved=localStorage.getItem(key);
 if(saved&&(Object.hasOwn(themes,saved)||findItem(saved)?.category==='theme'))document.body.dataset.theme=saved;
}catch{}

export function Themes(){
 const [active,setActive]=useState(document.body.dataset.theme??'dark');
 function select(theme:string){
  document.body.dataset.theme=theme;
  setActive(theme);
  try{localStorage.setItem(key,theme)}catch{}
 }
 return <div className="theme-picker" role="group" aria-label="Тема оформления">
  {Object.entries(themes).map(([id,title])=>{const Icon=icons[id as keyof typeof icons];return <button type="button" key={id} onClick={()=>select(id)} aria-pressed={active===id}>
   <Icon size={22} strokeWidth={2} aria-hidden="true"/>{title}
  </button>})}
 </div>
}
