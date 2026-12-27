export function rankedPrize(previousWins:number){
 return Math.min(50,Math.round(25*Math.pow(1.05,Math.min(previousWins,15))));
}

export type Run={wins:number[];stop:number};
export function winRun(results:Iterable<{ended:number;result:string}>):Run{
 const wins:number[]=[];
 for(const item of results){
  if(item.result==='finished')continue;
  if(item.result!=='win')return {wins,stop:item.ended};
  wins.push(item.ended);
 }
 return {wins,stop:0};
}

export function combinedWins(a:Run,b:Run){
 return a.wins.filter(t=>t>b.stop).length+b.wins.filter(t=>t>a.stop).length;
}
