import type {Placement} from './game.ts';

const options={
 skin:['default','classic','bright','jelly','prism','arcade','nova','circuit','pulsar'],
 landing:['plain','ripple','flash','orbit','runes'],
 full:['gold','aurora','fireworks','treasure'],
 motion:['classic','blast','laser','gravity','echo','prismwave','voltage'],
 shape:['blocks','stars','dots','paper']
};
export function appearance(input:unknown){
 const v=(input&&typeof input==='object'?input:{}) as Record<string,unknown>;
 const pick=(key:keyof typeof options)=>options[key].find(x=>x===v[key])??options[key][0];
 return {skin:pick('skin'),landing:pick('landing'),full:pick('full'),motion:pick('motion'),shape:pick('shape'),
  amount:typeof v.amount==='number'&&Number.isInteger(v.amount)&&v.amount>=0&&v.amount<=4?v.amount:3,
  range:typeof v.range==='number'&&v.range>=.4&&v.range<=1.8?v.range:1,
  color:typeof v.color==='string'&&/^#[a-f0-9]{6}$/i.test(v.color)?v.color:'auto',
  sweep:v.sweep!==false,pulse:v.pulse!==false};
}
// Separate cosmetic stream so spectators agree without affecting pieces or AI.
export function botStyle(seed:number,index:number){
 let state=(seed^Math.imul(index+1,0x9e3779b9))>>>0;
 function pick(list:string[]){
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return list[Math.floor(state/4294967296*list.length)];
 }
 return appearance({skin:pick(options.skin),landing:pick(options.landing.slice(1)),
  motion:pick(options.motion),full:pick(options.full),shape:pick(options.shape)});
}
export function moveArt(p:Placement){
 const {placed,cleared,rows,cols,allClear}=p;
 return {seq:p.game.score,placed,cleared,rows,cols,allClear,beforeClear:cleared.length?p.beforeClear:[]};
}
export type StyledPlayer={appearance?:ReturnType<typeof appearance>;art?:ReturnType<typeof moveArt>};
