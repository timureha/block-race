import type {Placement} from './game.ts';

export const utcDay=(time=Date.now())=>new Date(time).toISOString().slice(0,10);
export const bonus=5;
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
 ].map((g,i)=>({...g,reward:5*(i+1)}));
}
export type Progress={day:string;counts:number[]};
export function combine(day:string,...values:(Progress|null|undefined)[]):Progress{
 return {day,counts:dailyGoals(day).map(({goal},i)=>Math.min(goal,Math.max(0,...values.map(v=>v?.day===day&&Number.isSafeInteger(v.counts?.[i])?v.counts[i]:0))))};
}
export function advance(before:Progress,move:QuestMove){
 const day=before.day;
 return {day,counts:dailyGoals(day).map((g,i)=>Math.min(g.goal,before.counts[i]+g.add(move)))};
}
export function earned(p:Progress){
 const rewards=dailyGoals(p.day).map((g,i)=>p.counts[i]>=g.goal?g.reward:0);
 return [...rewards,rewards.every(Boolean)?bonus:0];
}
