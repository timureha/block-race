import type {Difficulty} from './bot.ts';

export const ROYALE_LIMIT=25;
export const strengths=[
 {name:'Лёгкий',delay:3200},
 {name:'Умеренный',delay:2500},
 {name:'Средний',delay:1800},
 {name:'Продвинутый',delay:1400},
 {name:'Сложный',delay:1000}
] as const;

// A shuffled starting point and a coprime stride spread small groups across tiers.
export function strength(seed:number,index:number){
 return (seed%5+index*2)%5;
}
export function botDecision(tier:number,rng=Math.random):Difficulty{
 if(tier===0||tier===1&&rng()<.5)return 'easy';
 if(tier===4||tier===3&&rng()<.5)return 'hard';
 return 'medium';
}
// Quantize independent reaction times to shared half-second server ticks.
export function reaction(tier:number,rng=Math.random){
 const delay=strengths[tier].delay+(rng()-.5)*600;
 return 500*Math.max(1,Math.floor(delay/500+rng()));
}
export function openSeats(room:{royale?:boolean;royaleBots?:number;players:unknown[];start?:number|null}){
 return ROYALE_LIMIT-room.players.length-(room.start==null?room.royaleBots??0:0);
}

export type ExitReason='score'|'slower'|'joined'|'space'|'idle'|'left'|'empty';
export const exitLabels:Record<ExitReason,string>={
 score:'Меньше всего очков',slower:'При равном счёте набрал очки позже',
 joined:'При равенстве показателей вошёл позже',space:'Закончилось место на поле',
 idle:'Бездействие',left:'Покинул матч',empty:'Все игроки покинули матч'
};
