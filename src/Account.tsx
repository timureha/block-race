import {useState} from 'react';
import {fields,globals,mergeData,type Data} from './accountData';
import {syncPush} from './push';

const store=localStorage,profile='block-profile',guest='br-guest';
const current=()=>store.getItem(profile)||sessionStorage.getItem('block-player')||'';
const key=(id:string,k:string)=>k.endsWith(':')?k+id:k;
const read=(id:string):Data=>Object.fromEntries(fields.map(k=>[k,store.getItem(key(id,k))]));
const put=(k:string,v:string|null)=>v==null?store.removeItem(k):store.setItem(k,v);
const write=(id:string,data:Data)=>fields.forEach(k=>put(key(id,k),data[k]));
let login='',locked=false,warning='',active='',baseline:Data={},switching=false;
async function request(action:string,id:string,args:object={}){
 const body=JSON.stringify({action,...args});
 const response=await fetch('/api/account',{method:'POST',headers:{Authorization:'Bearer '+id,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(18000),keepalive:body.length<24000});
 const result=await response.json();
 if(!response.ok)throw Error(result.error||'Сервис входа недоступен');
 return result;
}
function patch(id:string,base:Data){
 const data=read(id);
 return Object.fromEntries(fields.filter(k=>data[k]!==base[k]).map(k=>[k,data[k]]));
}
function remember(id:string,data:Data){
 baseline=data;
 store.setItem('br-base:'+id,JSON.stringify(data));
}
let chain=Promise.resolve();
function sync(){
 const id=active;
 chain=chain.catch(()=>{}).then(async()=>{
  if(!id||id!==current()||switching)return;
  const delta=patch(id,baseline);
  if(!Object.keys(delta).length)return;
  await request('sync',id,{data:delta});
  if(current()===id)remember(id,{...baseline,...delta});
  warning='';
 });
 return chain;
}
export async function prepareAccount(){
 window.addEventListener('storage',e=>{if(e.key===profile&&e.oldValue&&e.newValue!==e.oldValue)location.reload()});
 const id=current();
 if(!id||!store.getItem('br-linked:'+id))return;
 locked=true;
 try{
  const result=await request('status',id);
  if(!result.login||current()!==id)return;
  const saved=store.getItem('br-base:'+id);
  const local=saved?patch(id,JSON.parse(saved)):read(id);
  const data=mergeData(result.data,local);
  write(id,data);
  remember(id,result.data);
  login=result.login;active=id;locked=false;
  const update=()=>void sync().catch(()=>{warning='Есть несохранённые изменения. Повторим автоматически.'});
  setInterval(update,12000);
  window.addEventListener('pagehide',update);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)update()});
 }catch{warning='Сессия истекла или сервер недоступен.'}
}
const extra=['block-active-room','block-friends-v1','block-alerts'];
function change(id:string){
 sessionStorage.setItem('block-player',id);store.setItem(profile,id);
 location.replace(location.pathname);
}
function restoreGuest(){
 const saved=JSON.parse(store.getItem(guest)||'{}');
 const id=saved.id||Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
 for(const k of [...globals,...extra])put(k,saved[k]);
 store.removeItem(guest);change(id);
}
export function Account({id,playing}:{id:string;playing:boolean}){
 const [mode,setMode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function run(action:string,form?:FormData){
  if(busy||playing||current()!==id)return;
  setBusy(true);setError('');
  try{
   if(action==='logout'||action==='guest'){
    if(action==='logout')await sync();
    switching=true;
    if(store.getItem('block-alerts')==='true')await syncPush(id,false).catch(()=>{});
    if(action==='logout')await request('logout',id);
    restoreGuest();return;
   }
   const register=action==='register';
   if(register&&store.getItem(guest)&&!locked)store.removeItem(guest);
   if(!register&&!locked)store.setItem(guest,JSON.stringify({id,...Object.fromEntries([...globals,...extra].map(k=>[k,store.getItem(k)]))}));
   const result=await request(action,id,{login:form!.get('login'),password:form!.get('password'),data:register?read(id):undefined});
   if(result.id!==id){
    if(store.getItem('block-alerts')==='true')await syncPush(id,false).catch(()=>{});
    extra.forEach(k=>store.removeItem(k));
   }
   store.setItem('br-linked:'+result.id,'1');
   const previous=store.getItem('br-base:'+result.id);
   const pending=result.id===id&&previous?patch(id,JSON.parse(previous)):{};
   write(result.id,mergeData(result.data,pending));
   remember(result.id,result.data);
   change(result.id);
  }catch(e){switching=false;setError(e instanceof Error?e.message:'Ошибка подключения');setBusy(false)}
 }
 return <details className="account-panel">
  <summary>{login?'Аккаунт · '+login:locked?'Войти заново':'Аккаунт · вход и регистрация'}</summary>
  {playing?<p>Смена профиля доступна после выхода из матча.</p>:<>
   {login?<><p>Для игры на другом устройстве войди с тем же логином и паролем.</p><button disabled={busy} onClick={()=>void run('logout')}>Выйти из аккаунта</button></>:<>
    {!locked&&<p>Привяжи текущий прогресс к логину. Вход в другой аккаунт сохранит гостевой профиль на этом устройстве отдельно.</p>}
    <div>{!locked&&<button disabled={busy} onClick={()=>setMode('register')}>Привязать этот профиль</button>}
    <button disabled={busy} onClick={()=>setMode('login')}>Войти</button>
    {locked&&<button disabled={busy} onClick={()=>void run('guest')}>Играть как гость</button>}</div>
    {mode&&<form onSubmit={e=>{e.preventDefault();void run(mode,new FormData(e.currentTarget))}}>
     <label>Логин<input required name="login" autoCapitalize="none" autoComplete="username" minLength={3} maxLength={32} placeholder="Латиница, цифры, _ или -"/></label>
     <label>Пароль<input required name="password" type="password" autoComplete={mode==='register'?'new-password':'current-password'} minLength={10} maxLength={128} placeholder="От 10 символов"/></label>
     {mode==='register'&&<small>Сохрани пароль. Восстановления по почте пока нет.</small>}
     <button disabled={busy} type="submit">{busy?'Подожди…':mode==='register'?'Создать аккаунт':'Войти в аккаунт'}</button>
    </form>}
   </>}
  </>}
  {(error||warning)&&<p role="alert">{error||warning}</p>}
 </details>
}
