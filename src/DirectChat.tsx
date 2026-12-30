import {badgeCount} from './badgeCount';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowUp,MessageCircle,X} from 'lucide-react';
import {Mini} from './Avatar';
import {useSocial,type Person} from './friends';
import './direct.css';

type Message={seq:number;mine:boolean;text:string;at:number};
export function MessageButton({peer,count=0,compact=false}:{peer:Person;count?:number;compact?:boolean}){
 return <button type="button" className={compact?'dm-short':'secondary dm-open'} aria-label={'Написать · '+peer.name}
  onClick={()=>window.dispatchEvent(new CustomEvent('direct-chat',{detail:peer}))}>
  <MessageCircle size={18}/>{!compact&&'Написать'}{count>0&&<sup>{badgeCount(count)}</sup>}
 </button>
}
export function Messenger({id,countdown}:{id:string;countdown:number}){
 const [peer,set]=useState<Person>();
 useEffect(()=>{
  const show=(event:Event)=>set((event as CustomEvent<Person>).detail);
  window.addEventListener('direct-chat',show);
  return()=>window.removeEventListener('direct-chat',show);
 },[]);
 useEffect(()=>{set(undefined)},[id]);
 useEffect(()=>{if(countdown>0)set(undefined)},[countdown]);
 return peer&&id?createPortal(<Thread key={id+peer.publicId} id={id} peer={peer} close={()=>set(undefined)}/>,document.body):null;
}
function Thread({id,peer,close}:{id:string;peer:Person;close:()=>void}){
 const [items,set]=useState<Message[]>([]),[draft,change]=useState(''),[busy,wait]=useState(false);
 const [loaded,ready]=useState(false),[error,fail]=useState(''),[sendError,warn]=useState(''),[blocked,block]=useState(false);
 const box=useRef<HTMLDialogElement>(null),list=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 const cursor=useRef(0),seen=useRef(0),pinned=useRef(true),retry=useRef({nonce:'',text:''});
 const {players,contacts}=useSocial();
 const contact=contacts.find(p=>p.publicId===peer.publicId);
 const online=players.some(p=>p.friendId===peer.publicId);
 const person=contact??peer;
 async function request(text?:string){
  const sending=text!==undefined;
  const response=await fetch('/api/room',{method:'POST',headers:{authorization:'Bearer '+id,'Content-Type':'application/json'},
   body:JSON.stringify({action:sending?'message-send':'messages',publicId:peer.publicId,after:cursor.current,seen:seen.current,text,nonce:sending?retry.current.nonce:undefined}),
   signal:AbortSignal.timeout(10000)});
  const data=await response.json();
  if(response.status===403){block(true);set([]);return}
  if(!response.ok)throw Error(data.error||'Не удалось загрузить переписку.');
  if(!Array.isArray(data.messages))throw Error('Обновите игру.');
  const added=(data.messages as Message[]).filter(m=>m.seq>cursor.current);
  if(sending)pinned.current=true;
  if(added.length){
   cursor.current=added[added.length-1].seq;
   set(old=>[...old,...added].slice(-200));
  }
  ready(true);fail('');
 }
 useEffect(()=>{
  const el=box.current!;el.showModal();
  return()=>el.close();
 },[]);
 useEffect(()=>{
  if(blocked)return;
  let active=true,reading=false;
  async function poll(){
   if(reading||!active||document.hidden)return;
   reading=true;
   try{await request()}catch{if(active)fail('Нет связи. Переподключаемся…')}finally{reading=false}
  }
  void poll();
  const timer=setInterval(poll,1700);
  document.addEventListener('visibilitychange',poll);
  return()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',poll)};
 },[blocked]);
 function checkRead(){
  const el=list.current;
  if(!el)return;
  pinned.current=el.scrollHeight-el.scrollTop-el.clientHeight<30;
  if(pinned.current&&!document.hidden&&cursor.current>seen.current){
   const last=cursor.current,previous=seen.current;
   seen.current=last;
   // A quick close should still acknowledge the visible messages.
   if(items.some(m=>!m.mine&&m.seq>previous)){
    void fetch('/api/room',{method:'POST',headers:{authorization:'Bearer '+id,'Content-Type':'application/json'},
     body:JSON.stringify({action:'message-read',publicId:peer.publicId,seen:last,after:last}),keepalive:true}).catch(()=>{});
   }
  }
 }
 useLayoutEffect(()=>{
  const el=list.current;
  if(el&&pinned.current){el.scrollTop=el.scrollHeight;checkRead()}
 },[items]);
 useEffect(()=>{
  document.addEventListener('visibilitychange',checkRead);
  return()=>document.removeEventListener('visibilitychange',checkRead);
 },[items]);
 async function send(){
  const text=draft.trim();
  if(!text||busy||blocked)return;
  if(retry.current.text!==text)retry.current={text,nonce:Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16).padStart(8,'0')).join('')};
  wait(true);warn('');
  try{
   await request(text);
   retry.current={text:'',nonce:''};change(d=>d.trim()===text?'':d);
  }catch(e){warn(e instanceof Error&&e.name==='Error'?e.message:'Связь прервалась. Повторите отправку.')}
  finally{wait(false)}
 }
 return <dialog className="dm-window" aria-label="Личные сообщения" ref={box} onCancel={close} onClick={e=>{
  if(e.target!==e.currentTarget)return;
  const r=e.currentTarget.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
 }}>
  <div className="dm-top"><Mini p={person}/><div><b>{person.name}</b><small>{online?'В сети':'Не в сети'} · Личный чат</small></div>
   <button aria-label="Закрыть переписку" onClick={close}><X size={20}/></button></div>
  <div ref={list} className="dm-log" role="log" onScroll={checkRead}>
   {blocked?<p>Переписка доступна только взаимным друзьям.</p>:!loaded?<p>Загружаем…</p>:!items.length?<p>Начните разговор с другом. Здесь сохраняются последние 200 сообщений.</p>:
    items.map((m,i)=><div key={m.seq}>
     {(!i||new Date(items[i-1].at).toDateString()!==new Date(m.at).toDateString())&&<time>{new Date(m.at).toLocaleDateString('ru',{day:'numeric',month:'long',year:'numeric'})}</time>}
     <div className={m.mine?'dm-bubble own':'dm-bubble'}><small>{m.mine?'Вы':person.name} · {new Date(m.at).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})}</small><span dir="auto">{m.text}</span></div>
    </div>)}
  </div>
  {!blocked&&(error||sendError)&&<small role="alert">{sendError||error}</small>}
  {!blocked&&<form onSubmit={e=>{e.preventDefault();input.current?.focus();void send()}}>
   <input ref={input} aria-label="Личное сообщение" autoComplete="off" maxLength={500} placeholder="Сообщение…" value={draft} onChange={e=>{change(e.target.value);warn('')}}/>
   <button type="submit" disabled={!draft.trim()||busy} aria-label="Отправить другу"><ArrowUp size={21}/></button>
  </form>}
 </dialog>
}
