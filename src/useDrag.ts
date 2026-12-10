import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {SHAPES,type Game} from './game';
import {dragPosition,boardPoint,DEFAULT_DRAG_SETTINGS,type DragSettings,type DragPoint,type BoardGeometry} from './drag';
type Drag={settings:DragSettings;origin:{x:number;y:number};slot:number;shape:number;pointer:number;touch:boolean;width:number;height:number;board:BoardGeometry;left:number;top:number};
export function useDrag(game:Game,enabled:boolean,onDrop:(index:number,slot:number)=>void,onSelect:(slot:number|null)=>void,onHover:(index:number|null)=>void,onPointer?:(point:DragPoint|null)=>void,settings:DragSettings=DEFAULT_DRAG_SETTINGS){
 const notify=useRef(onPointer);notify.current=onPointer;
 const boardRef=useRef<HTMLDivElement>(null),active=useRef<Drag|null>(null);
 const [drag,setDrag]=useState<Drag|null>(null);
 function cancel(){if(active.current)notify.current?.(null);active.current=null;setDrag(null);onSelect(null);onHover(null);}
 useEffect(()=>{const stop=()=>cancel();const key=(e:KeyboardEvent)=>{if(e.key==='Escape')cancel()};window.addEventListener('blur',stop);window.addEventListener('resize',stop);window.addEventListener('keydown',key);return()=>{window.removeEventListener('blur',stop);window.removeEventListener('resize',stop);window.removeEventListener('keydown',key)}},[]);
 useEffect(()=>{if(!enabled&&active.current)cancel()},[enabled]);
 function begin(e:PointerEvent<HTMLButtonElement>,slot:number){
  if(!enabled||active.current||!e.isPrimary||e.button!==0)return;
  const shape=game.pieces[slot];if(shape===null||shape===undefined)return;
  const cells=boardRef.current?.querySelectorAll('button');if(!cells?.length)return;
  const first=cells[0].getBoundingClientRect(),second=cells[1].getBoundingClientRect();
  const board={left:first.left,top:first.top,cell:first.width,step:second.left-first.left};
  const width=Math.max(...SHAPES[shape].map(p=>p[0]))+1,height=Math.max(...SHAPES[shape].map(p=>p[1]))+1,touch=e.pointerType==='touch';
  const position=dragPosition(e.clientX,e.clientY,width,height,touch,board,undefined,settings);
  e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
  active.current={settings:{...settings},origin:{x:e.clientX,y:e.clientY},slot,shape,pointer:e.pointerId,touch,width,height,board,left:position.left,top:position.top};
  setDrag(active.current);onSelect(slot);onHover(position.index);notify.current?.(boardPoint(e.clientX,e.clientY,slot,board,position));
 }
 function update(e:PointerEvent<HTMLButtonElement>){const d=active.current;if(!d||d.pointer!==e.pointerId)return;e.preventDefault();const p=dragPosition(e.clientX,e.clientY,d.width,d.height,d.touch,d.board,d.origin,d.settings);active.current={...d,left:p.left,top:p.top};setDrag(active.current);onHover(p.index);notify.current?.(boardPoint(e.clientX,e.clientY,d.slot,d.board,p));}
 function end(e:PointerEvent<HTMLButtonElement>){const d=active.current;if(!d||d.pointer!==e.pointerId)return;const p=dragPosition(e.clientX,e.clientY,d.width,d.height,d.touch,d.board,d.origin,d.settings);cancel();if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);if(p.index!==null)onDrop(p.index,d.slot);}
 return {boardRef,drag,begin,update,end,cancel};
}
