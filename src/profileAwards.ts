// Title indices match the permanent achievement bits in badges.ts.
export const titles=['Мастер чистоты','Архитектор','Мастер комбо','Первооткрыватель','Покоритель высот','Золотоискатель','Двойной удар','На волне','Элита лиги','Гроза ботов'] as const;
export type Showcase={title:number|null;pins:number[]};
export type RatingPoint={rating:number;delta:number;ended:number;opponent:string};
export function validShowcase(data:unknown,mask:number):data is Showcase{
 if(!data||typeof data!=='object')return false;
 const {title,pins}=data as Partial<Showcase>;
 const earned=(i:unknown)=>typeof i==='number'&&Number.isInteger(i)&&i>=0&&i<titles.length&&!!(mask&(1<<i));
 return (title===null||earned(title))&&Array.isArray(pins)&&pins.length<=3&&new Set(pins).size===pins.length&&pins.every(earned);
}
