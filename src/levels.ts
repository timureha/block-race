import type {Item} from './catalog.ts';

export const maxLevel=500;
export const levelCoins=10;
export function progress(xp:number){
 let level=1,remaining=xp,cost=100;
 while(remaining>=cost&&level<maxLevel){remaining-=cost;cost+=25;level++}
 return {level,remaining,cost};
}

const names=['Полярная звезда','Коралловый риф','Северный ветер','Солнечная буря','Аметист','Лунная пыль','Горизонт','Малахит','Магма','Затмение'];
export const trophies:Item[]=Array.from({length:maxLevel/5},(_,i)=>({
 id:'level-'+(i+1)*5,category:'frame',price:0,name:names[i%10]+(i>=10?' '+(1+Math.floor(i/10)):'')
}));
export const trophy=(id:unknown)=>trophies.find(t=>t.id===id);
