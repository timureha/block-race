import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {MousePointer2} from 'lucide-react';
import {smoothDragPose,type DragPoint,type DragPose} from './drag';
import {SHAPES} from './game';

type RemotePoint=DragPoint & {shape?:number;round?:number;revision:number;seq:number;ttl:number};
type BotPoint={shape:number;figureX:number;figureY:number;x:number;y:number;};
type Options={id:string;code:string;coop:boolean;canSend:boolean;canWatch:boolean;round:number;revision:number};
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
    try{await request({action:'pointer',active:!!p,round:o.round,revision:o.revision,pointerSeq:nextSequence(),slot:p?.slot,pointerX:p?.x,pointerY:p?.y,figureX:p?.figureX,figureY:p?.figureY});}
    catch{if(!stopped){sentVersion=-1;if(!p)wasActive=true;}}
    finally{sending=false;}
   }
   if(o.canWatch&&!reading){
    reading=true;
    try{const data=await request({action:'pointer-read'});if(!stopped){const p=data.pointer as RemotePoint|null;setRemote(p&&(p.round??1)===latest.current.round&&p.revision===latest.current.revision&&latest.current.canWatch?{...p,until:Date.now()+p.ttl}:null);}}
    catch{if(!stopped)setRemote(null);}finally{reading=false;}
   }
   if(!stopped)setRemote(p=>p&&p.until<=Date.now()?null:p);
  }
  const timer=setInterval(()=>void tick(),100);void tick();
  return()=>{stopped=true;clearInterval(timer);controller.abort();point.current=null;
   if(wasActive)void request({action:'pointer',active:false,round:options.round,pointerSeq:nextSequence()},true).catch(()=>{});
  };
 },[options.id,options.code,options.coop,options.round]);
 return {publish,remote:options.canWatch&&(remote?.round??1)===options.round&&remote?.revision===options.revision?remote:null};
}

export function PointerArrow({x,y,label,bot=false}:{x:number;y:number;label?:React.ReactNode;bot?:boolean}){
 return <span aria-hidden="true" className={'partner-pointer '+(bot?'bot-pointer':'')} style={{left:x*100+'%',top:y*100+'%','--pointer-x':x*100+'%','--pointer-y':y*100+'%'} as CSSProperties}><MousePointer2 fill="currentColor"/>{label&&<small>{label}</small>}</span>;
}

export function PartnerDrag({point,label}:{point:RemotePoint;label?:React.ReactNode}){
 const target:DragPose={x:point.x,y:point.y,figureX:point.figureX??point.x,figureY:point.figureY??point.y};
 const shown=useRef(target),[pose,setPose]=useState(target);
 useEffect(()=>{
  let frame=0,stopped=false,last=performance.now();
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick=(now:number)=>{
   if(stopped)return;
   const next=reduced?target:smoothDragPose(shown.current,target,now-last);last=Math.max(last,now);
   const close=Math.max(Math.abs(next.x-target.x),Math.abs(next.y-target.y),Math.abs(next.figureX-target.figureX),Math.abs(next.figureY-target.figureY))<.0005;
   shown.current=close?target:next;setPose(shown.current);
   if(!close)frame=requestAnimationFrame(tick);
  };
  frame=requestAnimationFrame(tick);
  return()=>{stopped=true;cancelAnimationFrame(frame)};
 },[point.x,point.y,point.figureX,point.figureY]);
 const shape=point.shape===undefined?undefined:SHAPES[point.shape];
 return <div className="partner-motion">
  {shape&&point.figureX!==undefined&&point.figureY!==undefined&&<div aria-hidden="true" className="partner-drag-piece" style={{left:pose.figureX*100+'%',top:pose.figureY*100+'%',gridTemplateColumns:`repeat(${Math.max(...shape.map(p=>p[0]))+1},var(--partner-cell))`,gridTemplateRows:`repeat(${Math.max(...shape.map(p=>p[1]))+1},var(--partner-cell))`}}>{shape.map(([x,y],i)=><i key={i} className={'c'+(point.shape!%5+1)} style={{gridColumn:x+1,gridRow:y+1}}/>)}</div>}
  <PointerArrow x={pose.x} y={pose.y} label={label}/>
 </div>;
}

export function BotDrag({point}:{point:BotPoint}){
 const target:DragPose={x:point.x,y:point.y,figureX:point.figureX,figureY:point.figureY};
 const shown=useRef(target),[pose,setPose]=useState(target);
 useEffect(()=>{let frame=0,stopped=false,last=performance.now();const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;const tick=(now:number)=>{if(stopped)return;const next=reduced?target:smoothDragPose(shown.current,target,now-last);last=Math.max(last,now);const close=Math.max(Math.abs(next.x-target.x),Math.abs(next.y-target.y),Math.abs(next.figureX-target.figureX),Math.abs(next.figureY-target.figureY))<.0005;shown.current=close?target:next;setPose(shown.current);if(!close)frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);return()=>{stopped=true;cancelAnimationFrame(frame)}},[point.x,point.y,point.figureX,point.figureY]);
 const shape=SHAPES[point.shape];return <div aria-hidden="true" className="partner-motion bot-motion" style={{'--bot-from-x':(0.5-point.x)*100+'%','--bot-from-y':(1.05-point.y)*100+'%'} as CSSProperties}><div className="partner-drag-piece bot-drag-piece" style={{left:'calc('+pose.figureX+' * (100% + var(--bot-gap)))',top:'calc('+pose.figureY+' * (100% + var(--bot-gap)))',gridTemplateColumns:`repeat(${Math.max(...shape.map(p=>p[0]))+1},var(--partner-cell))`,gridTemplateRows:`repeat(${Math.max(...shape.map(p=>p[1]))+1},var(--partner-cell))`}}>{shape.map(([x,y],i)=><i key={i} className={'c'+(point.shape%5+1)} style={{gridColumn:x+1,gridRow:y+1}}/> )}</div><PointerArrow x={pose.x} y={pose.y} bot/></div>;
}
