import type {ReactNode} from 'react';
import {LockKeyhole,Check} from 'lucide-react';
import {badges} from './badges';
import {catalog,free,type Item,type Category} from './catalog';

export type PickerProps={owned:string[];active:string;busy:boolean;choose:(item:Item)=>void};
export function AppearancePicker({owned,active,busy,choose,category,icon}:PickerProps&{category:Category;icon:(item:Item)=>ReactNode}){
 const options=[...free,...catalog].filter(i=>i.category===category);

 const unlocked=(i:Item)=>(!i.price&&i.badge===undefined)||owned.includes(i.id);

 const title=category==='theme'?'Темы оформления':category==='skin'?'Скины блоков':'Рамки профиля';
 return <section className="appearance">
  <h3>{title}<small>{options.filter(unlocked).length} / {options.length}</small></h3>
  <div className={category+'-picker'} role="group" aria-label={title}>
   {options.map(item=>{
    const locked=!unlocked(item),selected=!locked&&active===item.id;
    const label=locked&&item.badge!==undefined?item.name+' · '+badges[item.badge][1]:locked?item.name+' · закрыто · цена '+item.price+' монет · примерить бесплатно':item.name;
    return <button type="button" key={item.id} data-skin={category==='skin'?item.id:undefined}
     title={label} aria-label={label}
     disabled={busy} aria-pressed={selected} onClick={()=>choose(item)}>
     {icon(item)}{item.name}
     {locked?<LockKeyhole className="item-mark" size={14} aria-hidden="true"/>:selected?<Check className="item-mark" size={14} aria-hidden="true"/>:null}
    </button>
   })}
  </div>
 </section>
}
