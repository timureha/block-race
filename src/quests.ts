import type {Placement} from './game.ts';

export const utcDay=(time=Date.now())=>new Date(time).toISOString().slice(0,10);
export const bonus=10;
export type QuestMove={cells:number;lines:number;points:number};
export function questMove(p:Placement):QuestMove{
 return {cells:p.placed.length,lines:p.rows.length+p.cols.length,points:p.gained};
}
export function dailyGoals(day:string){
 const n=Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
 return [
  n%2?{label:'Поставь 15 фигур',goal:15,add:()=>1}:{label:'Займи фигурами 60 клеток',goal:60,add:(p:QuestMove)=>p.cells},
  n%3?{label:'Очисти 6 линий',goal:6,add:(p:QuestMove)=>p.lines}:{label:'Очисти линии за 5 разных ходов',goal:5,add:(p:QuestMove)=>Number(p.lines>0)},
  Math.floor(n/2)%2?{label:'Набери 1 000 очков',goal:1000,add:(p:QuestMove)=>p.points}:{label:'Очисти 2 линии одним ходом',goal:1,add:(p:QuestMove)=>Number(p.lines>=2)}
 ].map((g,i)=>({...g,reward:[10,15,20][i]}));
}
export const weeklyBonus=40;
export function weekStart(day:string){
 const d=new Date(day+'T00:00:00Z');
 return utcDay(d.getTime()-((d.getUTCDay()+6)%7)*86400000);
}
export function weeklyGoals(monday:string){
 const n=Math.floor(Date.parse(monday+'T00:00:00Z')/604800000);
 return [
  n%2?{label:'Поставь 150 фигур',goal:150,add:()=>1}:{label:'Займи фигурами 600 клеток',goal:600,add:(p:QuestMove)=>p.cells},
  Math.floor(n/2)%2?{label:'Очисти 60 линий',goal:60,add:(p:QuestMove)=>p.lines}:{label:'Очисти линии за 45 разных ходов',goal:45,add:(p:QuestMove)=>Number(p.lines>0)},
  Math.floor(n/3)%2?{label:'Набери 10 000 очков',goal:10000,add:(p:QuestMove)=>p.points}:{label:'10 раз очисти две или больше линий за ход',goal:10,add:(p:QuestMove)=>Number(p.lines>=2)}
 ].map((g,i)=>({...g,reward:[40,60,90][i]}));
}
export type Progress={day:string;counts:number[]};
export type Tracker=Progress&{week:Progress};
function merge(day:string,weekly:boolean,values:(Progress|null|undefined)[]):Progress{
 return {day,counts:(weekly?weeklyGoals:dailyGoals)(day).map(({goal},i)=>Math.min(goal,Math.max(0,...values.map(v=>v?.day===day&&Number.isSafeInteger(v.counts?.[i])?v.counts[i]:0))))};
}
export function combine(day:string,...values:(Progress|null|undefined)[]){
 return merge(day,false,values);
}
export function tracker(day:string,...values:((Progress&{week?:Progress})|null|undefined)[]):Tracker{
 return {...combine(day,...values),week:merge(weekStart(day),true,values.map(v=>v?.week))};
}
export function ahead(a:Tracker,b:Tracker){
 return a.counts.some((v,i)=>v>b.counts[i])||a.week.counts.some((v,i)=>v>b.week.counts[i]);
}
export function advance(before:Progress,move:QuestMove,weekly=false){
 const day=before.day;
 return {day,counts:(weekly?weeklyGoals:dailyGoals)(day).map((g,i)=>Math.min(g.goal,before.counts[i]+g.add(move)))};
}
export function earned(p:Progress,weekly=false){
 const rewards=(weekly?weeklyGoals:dailyGoals)(p.day).map((g,i)=>p.counts[i]>=g.goal?g.reward:0);
 return [...rewards,rewards.every(Boolean)?(weekly?weeklyBonus:bonus):0];
}
