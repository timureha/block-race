import {useState} from 'react';

const supported=typeof navigator.vibrate==='function';
let enabled=true;
try{enabled=localStorage.getItem('block-vibration')!=='off'}catch{}

export function vibrate(pattern:number|number[]){
 if(!supported||!enabled||document.hidden)return;
 try{navigator.vibrate(pattern)}catch{}
}

export function Haptics(){
 const [on,setOn]=useState(enabled);
 if(!supported)return null;
 return <button type="button" className="secondary" aria-pressed={on} onClick={()=>{
  enabled=!on;setOn(enabled);
  try{localStorage.setItem('block-vibration',enabled?'on':'off')}catch{}
  vibrate(24);
 }}>Вибрация · {on?'Вкл':'Выкл'}</button>
}
