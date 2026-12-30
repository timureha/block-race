import {android} from './android';
import {preferences,remote,type Category} from './push';
import type {Person} from './friends';
export type Notice={key:string;text:string;at:number;person?:Person};
export function read<T>(key:string,fallback:T):T{
 try{return JSON.parse(localStorage.getItem(key)??'null')??fallback}catch{return fallback}
}
export function write(key:string,value:unknown){
 try{localStorage.setItem(key,JSON.stringify(value))}catch{}
}
export function inbox(id:string){return read<Notice[]>('inbox:'+id,[])}
export const enabled=()=>(android?android.permitted():typeof Notification!=='undefined'&&Notification.permission==='granted')&&read('block-alerts',false as boolean);
async function show(text:string,tag:string){
 if(!enabled()||document.visibilityState==='visible')return;
 const type=tag.split('-')[0] as Category;
 if(!preferences().includes(type)||remote)return;
 if(android){if(type!=='daily')android.notifyGame(tag,text);return}
 const options={body:text,tag,icon:'/icon-192.png',data:{type,until:Date.now()+60000}};
 try{
  if('serviceWorker' in navigator){
   await navigator.serviceWorker.register('/alerts.js');
   const worker=await navigator.serviceWorker.ready;
   if(!document.hidden)return;
   await worker.showNotification('Block Race',options);
   return;
  }
 }catch{}
 if(!document.hidden)return;
 try{const n=new Notification('Block Race',options);n.onclick=()=>{window.focus();n.close()}}catch{}
}
const processed=new Set<string>();
export function notify(id:string,key:string,text:string,at=Date.now(),person?:Person,system=true){
 if(!id||processed.has(id+key))return;
 processed.add(id+key);
 const seen=read<string[]>('notice-keys:'+id,[]);
 if(seen.includes(key))return;
 write('notice-keys:'+id,[key,...seen].slice(0,1000));
 const item={key,text,at,person:person?{publicId:person.publicId,name:person.name}:undefined};
 write('inbox:'+id,[item,...inbox(id)].sort((a,b)=>b.at-a.at).slice(0,100));
 window.dispatchEvent(new Event('inbox-update'));
 if(system&&Date.now()-at<120000)void show(text,key);
}
