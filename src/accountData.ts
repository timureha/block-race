import {readRecords} from './records.ts';
import {readBotHistory,addBotHistory,writeBotHistory} from './botHistory.ts';
export const globals=['block-name','block-theme-v1','block-skin','block-endless-v1'];
export const fields=[...globals,'block-records:','block-badges:','block-bot-history:','block-outfits:','block-quests:'];
export type Data=Record<string,string|null>;
export function mergeData(old:Data,patch:Data){
 const data={...old};
 for(const k of fields){
  const value=patch[k];
  if(typeof value!=='string'&&value!==null)continue;
  if(k==='block-records:'){
   const a=readRecords(old[k]),b=readRecords(value);
   a.endless=Math.max(a.endless,b.endless);
   for(const t of [30,60,120])a.timed[t]=Math.max(a.timed[t],b.timed[t]);
   data[k]=JSON.stringify(a);
  }else if(k==='block-badges:'){
   const dates=JSON.parse(old[k]||'[]'),incoming=JSON.parse(value||'[]');
   if(Array.isArray(incoming))incoming.slice(0,128).forEach((v,i)=>{if(Number.isSafeInteger(v)&&v>0&&!dates[i])dates[i]=v});
   data[k]=JSON.stringify(dates);
  }else if(k==='block-bot-history:'){
   data[k]=writeBotHistory(readBotHistory(value).reduce(addBotHistory,readBotHistory(old[k])));
  }else data[k]=value;
 }
 return data;
}
