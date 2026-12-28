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
async function request(id:string,action:string,sub?:PushSubscription,types?:Category[]){
 const res=await fetch('/api/push',{method:'POST',headers:{Authorization:'Bearer '+id,'Content-Type':'application/json'},body:JSON.stringify({action,sub,types}),signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error();
 return res.json();
}
let chain=Promise.resolve();
export function syncPush(id:string,on:boolean,types=preferences()){
 const task=chain.then(async()=>{
  const sw=await registration();
  let sub=await sw.pushManager.getSubscription();
  if(!on){
   remote=false;
   if(sub){
    try{await request(id,'remove',sub)}finally{await sub.unsubscribe()}
   }
   return;
  }
  const {key}=await request(id,'key');
  const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
  const old=sub?.options.applicationServerKey;
  if(sub&&old&&(old.byteLength!==bytes.length||new Uint8Array(old).some((b,i)=>b!==bytes[i]))){
   await sub.unsubscribe();sub=null;
  }
  sub??=await sw.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
  await request(id,'save',sub,types);
  remote=true;
 });
 chain=task.catch(()=>{remote=false});
 return task;
}
