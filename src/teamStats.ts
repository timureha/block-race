import type {Game} from './game.ts';

import type {StyledPlayer} from './playerStyle.ts';
export type Member=StyledPlayer & {id:string;name:string;team?:0|1;game:Game;withdrawn?:boolean;left?:boolean};
export function stillPlaying(p:Member){return !p.left&&!p.withdrawn&&!p.game.over}
export function spectators(players:Member[],id:string){
 const side=players.find(p=>p.id===id)?.team;
 const active=players.filter(p=>p.id!==id&&stillPlaying(p));
 return [...active.filter(p=>p.team===side),...active.filter(p=>p.team!==side)];
}
export function teamSummary(players:Member[],team:number){
 const members=players.filter(p=>p.team===team);
 const score=members.reduce((total,p)=>total+p.game.score,0);
 const peak=Math.max(0,...members.filter(p=>!p.left&&!p.withdrawn).map(p=>p.game.score));
 return {score,active:members.filter(stillPlaying).length,rows:members.map(p=>({
  p,percent:score?Math.round(p.game.score*100/score):0,
  leader:peak>0&&!p.left&&!p.withdrawn&&p.game.score===peak
 }))};
}
