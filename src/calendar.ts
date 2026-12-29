export const weekPrizes=[10,10,15,15,20,30,50] as const;
export type CalendarState={day:number;claimed:boolean;date:string;paid?:number[]};
