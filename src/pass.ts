export const step=3;
export const rewards=Array.from({length:50},(_,i)=>i===49?250:i===29?150:(i+1)%5===0?75:15+5*Math.floor(i/5));
export type PassState={points:number;level:number;claimed:number};
export function passState(points:number,claimed:number):PassState{
 const level=Math.min(rewards.length,Math.max(claimed,Math.floor(points/step)));
 return {points:Math.min(step*rewards.length,Math.max(points,claimed*step)),level,claimed};
}
