export type BotRecord={attack?:boolean;gold?:boolean;replay?:import('./MatchReview').ReplayPlayer[];key:string;ended:number;difficulty:string;score:number;botScore:number;result:'win'|'loss'|'draw'};
export function readBotHistory(raw:string|null):BotRecord[]{try{const data=JSON.parse(raw??'[]');if(!Array.isArray(data))return [];return data.filter((item):item is BotRecord=>item&&typeof item.key==='string'&&Number.isSafeInteger(item.ended)&&Number.isSafeInteger(item.score)&&Number.isSafeInteger(item.botScore)&&['win','loss','draw'].includes(item.result)&&typeof item.difficulty==='string').slice(0,50)}catch{return []}}
export function addBotHistory(list:BotRecord[],entry:BotRecord){if(list.some(item=>item.key===entry.key))return list;return [entry,...list].sort((a,b)=>b.ended-a.ended).slice(0,50)}

export function botStats(history:BotRecord[],difficulty:string){
 const rounds=history.filter(m=>m.difficulty===difficulty);
 return {
  matches:rounds.length,
  wins:rounds.filter(m=>m.result==='win').length,
  best:Math.max(0,...rounds.map(m=>m.score))
 };
}
