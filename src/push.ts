import {android} from './android';
export const labels={friend:'Заявки и дружба',invite:'Приглашения в игру',badge:'Достижения',daily:'Испытание дня',idle:'Вы ещё тут?',result:'Результаты матчей'};
export type Category=keyof typeof labels;
export const all=Object.keys(labels) as Category[];
export function preferences():Category[]{
 try{const saved=JSON.parse(localStorage.getItem('push-types')??'null');if(Array.isArray(saved))return all.filter(k=>saved.includes(k))}catch{}
 return all;
}
export async function registration(){
 if(!('serviceWorker' in navigator))throw Error();
 return navigator.serviceWorker.register('/alerts.js').then(()=>navigator.serviceWorker.ready);
}
export let remote=false;
export let durable=false;
function status(connected:boolean,persistent=false){
 remote=connected;durable=persistent;
 window.dispatchEvent(new Event('push-status'));
}
export async function testPush(id:string){
 const sub=await (await registration()).pushManager.getSubscription();
 if(!sub){status(false);throw Error('Подключи уведомления заново.')}
 const received=new Set<string>();
 let confirm=()=>{};
 const receive=(event:MessageEvent)=>{
  if(typeof event.data?.delivered==='string'){
   received.add(event.data.delivered);confirm();
  }
 };
 navigator.serviceWorker.addEventListener('message',receive);
 try{
  const {tag}=await request(id,'test',sub);
  if(!received.has(tag))await new Promise<void>(resolve=>{
   const timer=setTimeout(resolve,7000);
   confirm=()=>{if(received.has(tag)){clearTimeout(timer);resolve()}};
  });
  return received.has(tag);
 }
 catch(e){
  if(e instanceof Response){
   if(e.status===429)throw Error('Повторная проверка доступна через 30 секунд.');
   if(e.status===404||e.status===403){status(false);throw Error('Подключи уведомления заново.')}
  }
  throw Error('Сервис не подтвердил отправку. Попробуй подключиться заново.');
 }finally{navigator.serviceWorker.removeEventListener('message',receive)}
}
async function request(id:string,action:string,sub?:PushSubscription,types?:Category[]){
 const res=await fetch('/api/push',{method:'POST',headers:{Authorization:'Bearer '+id,'Content-Type':'application/json'},body:JSON.stringify({action,sub,types}),signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw res;
 return res.json();
}
let chain=Promise.resolve();
export function syncPush(id:string,on:boolean,types=preferences()){
 if(android){android.daily(on&&types.includes('daily'));return Promise.resolve()}
 const task=chain.then(async()=>{
  const sw=await registration();
  let sub=await sw.pushManager.getSubscription();
  if(!on){
   status(false);
   if(sub){
    try{await request(id,'remove',sub)}finally{await sub.unsubscribe()}
   }
   return;
  }
  const {key,durable:persistent}=await request(id,'key');
  const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const old=sub?.options.applicationServerKey;
  if(sub&&old&&(old.byteLength!==bytes.length||new Uint8Array(old).some((b,i)=>b!==bytes[i]))){
   await sub.unsubscribe();sub=null;
  }
  sub??=await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
  await request(id,'save',sub,types);
  status(true,persistent);
 });
 chain=task.catch(()=>status(false));
 return task;
}
