import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {Mini} from './Avatar';
import {exitLabels,type ExitReason} from './royale';
import type {Game} from './game';
import type {StyledPlayer} from './playerStyle';

type Player=StyledPlayer & {id:string;publicId?:string;name:string;game:Game;out?:number;outReason?:ExitReason;place?:number;left?:boolean};
type Match={royale?:boolean;start:number|null;finished:boolean;players:Player[]};

export function useRoyaleWatch(room:Match|null,id:string,key:string){
 const [choice,choose]=useState({key:'',id:''});
 const active=room?.royale&&room.start!==null&&!room.finished&&room.players.some(p=>p.id===id&&p.out);
 const list=active?room.players.filter(p=>!p.out&&!p.left&&!p.game.over):[];
 const selected=list.find(p=>choice.key===key&&p.id===choice.id)??list.reduce<Player|undefined>(
  (top,p)=>!top||(p.place??99)<(top.place??99)?p:top,undefined);
 // Keep the new target when the leader changes or the previous target drops out.
 useEffect(()=>{
  if(selected&&(choice.key!==key||choice.id!==selected.id))choose({key,id:selected.id});
 },[key,selected?.id,choice]);
 return {selected,list,select:(id:string)=>choose({key,id})};
}

export function WatchControls({selected:p,list,select}:ReturnType<typeof useRoyaleWatch>){
 if(!p)return null;
 const shift=(d:number)=>select(list[(list.indexOf(p)+d+list.length)%list.length].id);
 return <div className="royale-watch">
  <button aria-label="Предыдущий участник" onClick={()=>shift(-1)}><ChevronLeft/></button>
  <div>
   <label><Mini p={p}/><select aria-label="За кем наблюдать" value={p.id} onChange={e=>select(e.target.value)}>
    {list.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
   </select></label>
   <strong>{p.place}-е место · {p.game.score.toLocaleString('ru')} очк.</strong>
  </div>
  <button aria-label="Следующий участник" onClick={()=>shift(1)}><ChevronRight/></button>
 </div>
}

type Notice={name:string;publicId?:string;out:number;reason:ExitReason;mine:boolean};
export function EliminationFeed({players,id}:{players:Player[];id:string}){
 const seen=useRef(new Set<string>());
 const [queue,set]=useState<Notice[]>([]);
 useEffect(()=>{
  const fresh:Notice[]=[];
  for(const p of players){
   if(!p.out||!p.outReason||seen.current.has(p.id))continue;
   seen.current.add(p.id);
   fresh.push({name:p.name,publicId:p.publicId,out:p.out,reason:p.outReason,mine:p.id===id});
  }
  if(fresh.length)set(q=>[...q,...fresh.sort((a,b)=>b.out-a.out)]);
 },[players,id]);
 const notice=queue[0];
 useEffect(()=>{
  if(!notice)return;
  const timer=setTimeout(()=>set(q=>q.slice(1)),3000);
  return ()=>clearTimeout(timer);
 },[notice]);
 return notice?<div className="royale-exit" role="status" key={notice.out}>
  <span><Mini p={notice}/><b>{notice.mine?'Вы':notice.name}</b> · {notice.out}-е место</span>
  <small>{notice.mine?'Вы выбыли':'Выбывание'} · {exitLabels[notice.reason]}</small>
 </div>:null;
}
