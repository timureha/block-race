import {android} from './android';
import {useState} from 'react';

const supported=android?android.haptics():typeof navigator.vibrate==='function';
let enabled=true;
try{enabled=localStorage.getItem('block-vibration')!=='off'}catch{}

export function vibrate(pattern:number|number[]){
 if(!supported||!enabled||document.hidden)return;
 try{if(android)android.pulse(Array.isArray(pattern)?pattern[0]>=30?3:2:pattern===24?0:1);else navigator.vibrate(pattern)}catch{}
}

export function Haptics(){
 const [on,setOn]=useState(enabled);
 if(!supported)return <button type="button" className="secondary" disabled style={{height:"auto",minHeight:42,whiteSpace:"normal",lineHeight:1.3,padding:"8px 12px",opacity:0.8}}>Вибрация недоступна в этом браузере</button>;
 return <button type="button" className="secondary" aria-pressed={on} onClick={()=>{
  enabled=!on;setOn(enabled);
  try{localStorage.setItem('block-vibration',enabled?'on':'off')}catch{}
  vibrate(24);
 }}>Вибрация · {on?'Вкл':'Выкл'}</button>
}
