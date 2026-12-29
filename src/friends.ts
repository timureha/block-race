import {useSyncExternalStore} from 'react';
import {notify} from './notifications';

export type Person={name:string;publicId:string};
type Contact=Person&{unread?:number;sent:number;received:number;push?:number};
export type Social={contacts:Contact[];events:(Person&{seq:number;at:number;mutual:number})[];day:string;dailyPlayed:boolean};
export type Online={name:string;friendId:string;activity?:string;invitable?:boolean;available:boolean;id:string};
let state={contacts:[] as Contact[],players:[] as Online[],invite:null as null|((id:string)=>void)};
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
export function useSocial(){return useSyncExternalStore(subscribe,()=>state)}
export function publish(update:Partial<typeof state>){
 state={...state,...update};
 listeners.forEach(fn=>fn());
}
export function receiveSocial(id:string,data:Social){
 if(!data)return;
 publish({contacts:data.contacts});
 for(const e of [...data.events].reverse()){
  notify(id,'friend-'+e.seq+'-'+e.at,e.mutual?'Теперь вы друзья · '+e.name:'Заявка в друзья · '+e.name,e.at,e);
 }
 if(!data.dailyPlayed)notify(id,'daily-'+data.day,'Доступно новое испытание дня');
}
let pending=false;
export async function friendship(id:string,publicId:string,add:boolean){
 if(pending)return;
 pending=true;
 try{
  const r=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},body:JSON.stringify({action:'friend',publicId,add}),signal:AbortSignal.timeout(8000)});
  const data=await r.json();
  if(!r.ok)throw Error(data.error);
  receiveSocial(id,data);
 }catch(e){window.dispatchEvent(new CustomEvent('friend-error',{detail:(e as Error).message}))}
 finally{pending=false}
}
export const activities:Record<string,string>={solo:'Тренировка',daily:'Испытание дня',create:'Дуэль',bot:'С ботом',attack:'Модификации',ranked:'На рейтинг',team:'Командный бой',coop:'Товарищество',race:'Гонка',royale:'Королевская битва'};
