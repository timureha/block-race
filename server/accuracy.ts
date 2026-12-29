import {rankedCoins,rankedPrize} from '../src/streaks.ts';
export {moveAccuracy} from '../src/coach.ts';
export type AccuracyRun={sum:number;moves:number;prior:number|null};
export function matchAccuracy(run:AccuracyRun){
 return run.moves?Math.round(run.sum*10/run.moves)/10:0;
}
export function prizes(streak:number,winner:AccuracyRun,rival:AccuracyRun){
 const adjustment=rival.prior===null&&(rival.moves<3||matchAccuracy(rival)<20)?-40:
  winner.prior!==null&&rival.prior!==null&&rival.prior>winner.prior?20:0;
 const adjust=(value:number)=>Math.round(value*(100+adjustment)/100);
 return {adjustment,elo:Math.min(50,adjust(rankedPrize(streak))),coins:adjust(rankedCoins(streak))};
}
