import {coins} from './prices.ts';

export function rankedPrize(previousWins:number){
 return Math.min(50,Math.round(25*Math.pow(1.05,Math.min(previousWins,15))));
}

export function rankedPenalty(rating:number){
 return Math.min(35,25+Math.floor(Math.max(0,rating-1100)/40));
}

export function rankedCoins(previousWins:number){
 return Math.min(30,coins.win+3*Math.max(0,previousWins));
}

// Preserve existing badge indices in saved profiles.
export const rankedMilestones=[{index:6,wins:2},{index:8,wins:3},{index:7,wins:5}];
