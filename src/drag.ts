export type BoardGeometry={left:number;top:number;cell:number;step:number};
export const DRAG_GAIN=1.45;
export function dragPosition(clientX:number,clientY:number,width:number,height:number,touch:boolean,board:BoardGeometry,origin?:{x:number;y:number}){
 if(origin){clientX=origin.x+(clientX-origin.x)*DRAG_GAIN;clientY=origin.y+(clientY-origin.y)*DRAG_GAIN;}
 const pixelWidth=(width-1)*board.step+board.cell;
 const pixelHeight=(height-1)*board.step+board.cell;
 const left=clientX-pixelWidth/2;
 // Lift the whole piece above a finger so the landing shadow stays visible.
 const top=clientY-(touch?pixelHeight+44:pixelHeight/2+18);
 const x=Math.round((left-board.left)/board.step), y=Math.round((top-board.top)/board.step);
 return {left,top,x,y,index:x>=0&&y>=0&&x+width<=8&&y+height<=8?y*8+x:null};
}
