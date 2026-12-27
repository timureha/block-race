export type BoardGeometry={left:number;top:number;cell:number;step:number};
export const DRAG_GAIN=1.52;
export type DragSettings={gain:number;touchLift:number;mouseLift:number};
export const DEFAULT_DRAG_SETTINGS:DragSettings={gain:DRAG_GAIN,touchLift:80,mouseLift:44};
export const DRAG_LIMITS={gain:{min:.75,max:2.5,step:.01},touchLift:{min:0,max:160,step:2},mouseLift:{min:0,max:120,step:2}};
export const DRAG_STORAGE_KEY='block-drag-settings';
export function readDragSettings(raw:string|null):DragSettings{
 let saved:Partial<DragSettings>;try{saved=JSON.parse(raw??'{}');if(!saved||typeof saved!=='object'||Array.isArray(saved))return {...DEFAULT_DRAG_SETTINGS};}catch{return {...DEFAULT_DRAG_SETTINGS};}
 const result={...DEFAULT_DRAG_SETTINGS};
 for(const key of Object.keys(result) as (keyof DragSettings)[]){const value=saved[key],{min,max,step}=DRAG_LIMITS[key];if(typeof value==='number'&&Number.isFinite(value))result[key]=Number((Math.round(Math.min(max,Math.max(min,value))/step)*step).toFixed(2));}
 return result;
}
export function dragPosition(clientX:number,clientY:number,width:number,height:number,touch:boolean,board:BoardGeometry,origin?:{x:number;y:number},settings:DragSettings=DEFAULT_DRAG_SETTINGS){
 if(origin){clientX=origin.x+(clientX-origin.x)*settings.gain;clientY=origin.y+(clientY-origin.y)*settings.gain;}
 const pixelWidth=(width-1)*board.step+board.cell;
 const pixelHeight=(height-1)*board.step+board.cell;
 const left=clientX-pixelWidth/2;
 // Lift the whole piece above a finger so the landing shadow stays visible.
 const top=clientY-(touch?pixelHeight+settings.touchLift:pixelHeight/2+settings.mouseLift);
 const x=Math.round((left-board.left)/board.step), y=Math.round((top-board.top)/board.step);
 return {left,top,x,y,index:x>=0&&y>=0&&x+width<=8&&y+height<=8?y*8+x:null};
}

export type DragPoint={x:number;y:number;slot:number;figureX?:number;figureY?:number};
export function boardPoint(clientX:number,clientY:number,slot:number,board:BoardGeometry,figure?:{left:number;top:number}):DragPoint{
 const extent=board.step*7+board.cell;
 return {x:(clientX-board.left)/extent,y:(clientY-board.top)/extent,slot,...(figure?{figureX:(figure.left-board.left)/extent,figureY:(figure.top-board.top)/extent}:{})};
}

export type DragPose={x:number;y:number;figureX:number;figureY:number};
// Frame-rate independent smoothing, with no overshoot or invented motion between packets.
export function smoothDragPose(current:DragPose,target:DragPose,elapsedMs:number):DragPose{
 const alpha=-Math.expm1(-Math.max(0,Math.min(elapsedMs,50))/45);
 return {x:current.x+(target.x-current.x)*alpha,y:current.y+(target.y-current.y)*alpha,figureX:current.figureX+(target.figureX-current.figureX)*alpha,figureY:current.figureY+(target.figureY-current.figureY)*alpha};
}

// Keep the preview stable near grid boundaries and forgive small misses.
export function snapTarget(x:number,y:number,previous:number|null,fits:(x:number,y:number)=>boolean){
 if(previous!==null){
  const col=previous%8,row=Math.floor(previous/8);
  if(Math.abs(x-col)<=.58&&Math.abs(y-row)<=.58&&fits(col,row))return previous;
 }
 let best:number|null=null,distance=.86**2;
 for(let row=Math.max(0,Math.floor(y));row<=Math.min(7,Math.ceil(y));row++){
  for(let col=Math.max(0,Math.floor(x));col<=Math.min(7,Math.ceil(x));col++){
   const delta=(x-col)**2+(y-row)**2;
   if(delta<=distance&&fits(col,row)){best=row*8+col;distance=delta}
  }
 }
 return best;
}
