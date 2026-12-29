import {Mini} from './Avatar';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowUp,MessageCircle,X,Smile} from 'lucide-react';

export type ChatMessage={id:string;round:number;actor:number;mine?:boolean;name:string;publicId?:string;text:string;time:number};

const reactions=['👍','🔥','👏','😂','😮','🤝'];
export function RoomChat({messages,playerIndex,onSend,title='Чат комнаты'}:{messages:ChatMessage[];playerIndex:number;onSend:(text:string)=>Promise<void>;title?:string}){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(''),[sending,setSending]=useState(false),[error,setError]=useState(''),[seen,setSeen]=useState(0);
 const [picker,setPicker]=useState(false),[bubble,setBubble]=useState<ChatMessage|string|null>(null);
 const last=messages.at(-1),lastId=useRef(last?.id);
 useEffect(()=>{
  if(!last||last.id===lastId.current)return;
  lastId.current=last.id;
  if(reactions.includes(last.text))setBubble(last);
 },[last]);
 useEffect(()=>{if(bubble){const t=setTimeout(()=>setBubble(null),2300);return()=>clearTimeout(t)}},[bubble]);
 async function react(text:string){
  if(sending)return;
  setSending(true);setPicker(false);
  try{await onSend(text)}catch(e){setBubble((e as Error).message)}finally{setSending(false)}
 }
 const bottom=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(open){setSeen(messages.length);bottom.current?.scrollIntoView({block:'end'})}},[open,messages.length]);
 async function submit(event:FormEvent){event.preventDefault();const text=draft.trim();if(!text||sending)return;setSending(true);setError('');try{await onSend(text);setDraft('')}catch(e){setError((e as Error).message)}finally{setSending(false)}}
 return <>{bubble&&<span className="reaction-bubble" role="status">{typeof bubble==='string'?bubble:<><Mini p={bubble}/>{(bubble.mine??bubble.actor===playerIndex)?'Вы':bubble.name} {bubble.text}</>}</span>}
 <button className="icon react-toggle" aria-label="Быстрые реакции" aria-expanded={picker} onClick={()=>setPicker(!picker)}><Smile size={17}/></button>
 {picker&&<><button className="reaction-away" aria-label="Закрыть реакции" onClick={()=>setPicker(false)}/><div className="reaction-picker">{reactions.map(emoji=><button key={emoji} disabled={sending} onClick={()=>react(emoji)}>{emoji}</button>)}</div></>}
 <button className="icon chat-toggle" aria-label={title+(!open&&messages.length>seen?', новые сообщения':'')} onClick={()=>setOpen(true)}><MessageCircle size={18}/>{!open&&messages.length>seen&&<i>{Math.min(9,messages.length-seen)}</i>}</button>{open&&<div className="chat-backdrop" onClick={()=>setOpen(false)}><section className="chat-panel" role="dialog" aria-modal="true" aria-label={title} onClick={e=>e.stopPropagation()}><header><b>{title}</b><button className="icon" aria-label="Закрыть чат" onClick={()=>setOpen(false)}><X size={18}/></button></header><div className="chat-messages" aria-live="polite">{messages.length?messages.map(message=><div key={message.id} className={'chat-message'+(message.mine??message.actor===playerIndex?' own':'')}><small><Mini p={message}/>{(message.mine??message.actor===playerIndex)?'Вы':message.name} · {new Date(message.time).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})}</small><span>{message.text}</span></div>):<p>Пока нет сообщений. Напиши первым.</p>}<div ref={bottom}/></div><form onSubmit={submit}><input aria-label="Сообщение" maxLength={200} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Сообщение…"/><button className="chat-send" type="submit" aria-label="Отправить сообщение" disabled={!draft.trim()||sending}><ArrowUp size={19}/></button></form>{error&&<small className="chat-error">{error}</small>}</section></div>}</>;
}
