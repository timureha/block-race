export type TrainingRecords={endless:number;timed:Record<number,number>};
const validScore=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:0;
export function readRecords(raw:string|null):TrainingRecords{
 try{const value=JSON.parse(raw??'{}');return {endless:validScore(value?.endless),timed:{30:validScore(value?.timed?.[30]),60:validScore(value?.timed?.[60]),120:validScore(value?.timed?.[120])}};}
 catch{return {endless:0,timed:{30:0,60:0,120:0}};}
}
export function updateRecord(records:TrainingRecords,mode:string,duration:number,score:number):TrainingRecords{
 if(!Number.isSafeInteger(score)||score<0)return records;
 if(mode==='endless'&&score>records.endless)return {...records,endless:score};
 if(mode==='time'&&[30,60,120].includes(duration)&&score>(records.timed[duration]??0))return {...records,timed:{...records.timed,[duration]:score}};
 return records;
}
