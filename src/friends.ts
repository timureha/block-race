import {useSyncExternalStore} from 'react';

const key='block-friends-v1';
type Friends=Record<string,string>;
function read():Friends{
 try{
  const raw=JSON.parse(localStorage.getItem(key)??'{}');
  return Object.fromEntries(Object.entries(raw).filter(([,name])=>typeof name==='string')) as Friends;
 }catch{return {}}
}
let current=read();
const listeners=new Set<()=>void>();
function publish(next:Friends){
 current=next;
 listeners.forEach(fn=>fn());
}
function sync(event:StorageEvent){
 if(event.key===key||event.key===null)publish(read());
}
function subscribe(fn:()=>void){
 listeners.add(fn);
 window.addEventListener('storage',sync);
 return ()=>{listeners.delete(fn);if(!listeners.size)window.removeEventListener('storage',sync)};
}
export function useFriends(){return useSyncExternalStore(subscribe,()=>current)}
function save(next:Friends){
 try{localStorage.setItem(key,JSON.stringify(next))}catch{}
 publish(next);
}
export function toggleFriend({friendId,name}:{friendId:string;name:string}){
 const next={...current};
 if(Object.hasOwn(next,friendId))delete next[friendId];
 else next[friendId]=name;
 save(next);
}
export function refreshNames(players:{friendId:string;name:string}[]){
 const renamed=players.filter(p=>Object.hasOwn(current,p.friendId)&&current[p.friendId]!==p.name);
 if(renamed.length)save({...current,...Object.fromEntries(renamed.map(p=>[p.friendId,p.name]))});
}
