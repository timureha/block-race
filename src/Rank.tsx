import {Shield} from 'lucide-react';

const ranks=[
 {min:0,name:'Бронза',color:'#efad80'},
 {min:1100,name:'Серебро',color:'#d2dbe6'},
 {min:1200,name:'Золото',color:'#ffcf69'},
 {min:1300,name:'Платина',color:'#85e5c4'},
 {min:1400,name:'Алмаз',color:'#85dfff'},
 {min:1500,name:'Мастер',color:'#d7a4ff'}
];

export function Rank({rating,details=false}:{rating:number;details?:boolean}){
 const index=ranks.filter(rank=>rating>=rank.min).length-1;
 const rank=ranks[index],next=ranks[index+1];
 const badge=<span className="rank-badge" style={{color:rank.color}}>
  <Shield size={12} fill="currentColor"/>{rank.name}
 </span>;
 if(!details)return badge;
 const base=Math.max(1000,rank.min);
 return <div className="rank-details">
  {badge}
  {next?<><progress aria-label="Прогресс до следующего звания" value={Math.max(0,rating-base)} max={next.min-base} style={{accentColor:rank.color}}/>
   <small>До звания «{next.name}» ещё {next.min-rating} очк.</small></>:<small>Высшее звание</small>}
 </div>;
}
