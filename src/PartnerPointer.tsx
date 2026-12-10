import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {MousePointer2} from 'lucide-react';
import type {DragPoint} from './drag';

type RemotePoint=DragPoint & {revision:number;seq:number;ttl:number};
type Options={id:string;code:string;coop:boolean;canSend:boolean;canWatch:boolean;revision:number};
let sequence=Date.now()*1000;
const nextSequence=()=>sequence=Math.max(sequence+1,Date.now()*1000);

export function usePartnerPointer(options:Options){
 const latest=useRef(options);latest.current=options;
 const point=useRef<DragPoint|null>(null),version=useRef(0);
 const [remote,setRemote]=useState<(RemotePoint & {until:number})|null>(null);
 function publish(next:DragPoint|null){point.current=latest.current.canSend?next:null;version.current++;}
 useEffect(()=>{
  if(!options.canSend&&point.current){point.current=null;version.current++;}
  if(!options.canWatch)setRemote(null);
 },[options.canSend,options.canWatch,options.revision]);
 useEffect(()=>{
  point.current=null;setRemote(null);version.current++;
  if(!options.coop||!options.code||!options.id)return;
  let stopped=false,sending=false,reading=false,sentVersion=version.current,wasActive=false,lastSent=0;
  const controller=new AbortController();
  const request=async(body:object,release=false)=>{
   const response=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+options.id},body:JSON.stringify({code:options.code,...body}),keepalive:release,signal:release?AbortSignal.timeout(1500):AbortSignal.any([controller.signal,AbortSignal.timeout(1500)])});
   if(!response.ok)throw Error('Pointer unavailable');return response.json();
  };
  async function tick(){
   const o=latest.current;
   const p=o.canSend?point.current:null,v=version.current;
   if(!sending&&((p&&(v!==sentVersion||Date.now()-lastSent>=300))||(!p&&wasActive))){
    sending=true;wasActive=!!p;sentVersion=v;lastSent=Date.now();
    try{await request({action:'pointer',active:!!p,revision:o.revision,pointerSeq:nextSequence(),slot:p?.slot,pointerX:p?.x,pointerY:p?.y});}
    catch{if(!stopped){sentVersion=-1;if(!p)wasActive=true;}}
    finally{sending=false;}
   }
   if(o.canWatch&&!reading){
    reading=true;
    try{const data=await request({action:'pointer-read'});if(!stopped){const p=data.pointer as RemotePoint|null;setRemote(p&&p.revision===latest.current.revision&&latest.current.canWatch?{...p,until:Date.now()+p.ttl}:null);}}
    catch{if(!stopped)setRemote(null);}finally{reading=false;}
   }
   if(!stopped)setRemote(p=>p&&p.until<=Date.now()?null:p);
  }
  const timer=setInterval(()=>void tick(),100);void tick();
  return()=>{stopped=true;clearInterval(timer);controller.abort();point.current=null;
   if(wasActive)void request({action:'pointer',active:false,pointerSeq:nextSequence()},true).catch(()=>{});
  };
 },[options.id,options.code,options.coop]);
 return {publish,remote:options.canWatch&&remote?.revision===options.revision?remote:null};
}

export function PointerArrow({x,y,label,bot=false}:{x:number;y:number;label?:string;bot?:boolean}){
 return <span aria-hidden="true" className={'partner-pointer '+(bot?'bot-pointer':'')} style={{left:x*100+'%',top:y*100+'%','--pointer-x':x*100+'%','--pointer-y':y*100+'%'} as CSSProperties}><MousePointer2 fill="currentColor"/>{label&&<small>{label}</small>}</span>;
}
