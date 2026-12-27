import {useState} from 'react';
const themes={dark:'Тёмная',light:'Светлая',neon:'Неон',space:'Космос'};
const key='block-theme-v1';
try{
 const saved=localStorage.getItem(key);
 if(saved&&Object.hasOwn(themes,saved))document.body.dataset.theme=saved;
}catch{}

export function Themes(){
 const [active,setActive]=useState(document.body.dataset.theme??'dark');
 function select(theme:string){
  document.body.dataset.theme=theme;
  setActive(theme);
  try{localStorage.setItem(key,theme)}catch{}
 }
 return <div className="theme-picker" role="group" aria-label="Тема оформления">
  {Object.entries(themes).map(([id,title])=><button type="button" key={id} onClick={()=>select(id)} aria-pressed={active===id}>
   <i className={'palette-'+id}/>{title}
  </button>)}
 </div>
}
