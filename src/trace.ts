export type Sample={x:number;y:number;t:number};
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const coord=(v:number)=>Math.min(4095,Math.max(0,Math.round((v+4)*256)));
const pair=(n:number)=>alphabet[n>>6]+alphabet[n&63];
export function sample(path:Sample[],x:number,y:number,t:number,final=false){
 const prev=path.at(-1);
 if(prev&&!final&&t-prev.t<40)return;
 if(path.length>=48)path.splice(0,path.length,...path.filter((_,i)=>i%2===0));
 path.push({x,y,t});
}
// Fixed-width 12-bit values keep mobile and multiplayer recordings small.
export function encodePath(points:Sample[]){
 const start=points[0]?.t??0;
 return points.map(p=>pair(Math.min(4095,Math.max(0,Math.round((p.t-start)/8))))+pair(coord(p.x))+pair(coord(p.y))).join('');
}
export function validPath(raw:unknown):raw is string{
 return typeof raw==='string'&&raw.length>=12&&raw.length<=288&&raw.length%6===0&&/^[A-Za-z0-9_-]+$/.test(raw);
}
export function decodePath(raw?:string){
 const points:Sample[]=[];
 if(!validPath(raw))return points;
 const read=(i:number)=>alphabet.indexOf(raw[i])*64+alphabet.indexOf(raw[i+1]);
 for(let i=0;i<raw.length;i+=6){
  const t=read(i)*8;
  if(i===0?t!==0:t<points.at(-1)!.t)return [];
  points.push({x:read(i+2)/256-4,y:read(i+4)/256-4,t});
 }
 return points;
}
