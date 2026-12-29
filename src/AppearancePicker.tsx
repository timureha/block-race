import {Rarity} from './Extras';
import {trophies,trophy} from './levels';
import type {ReactNode} from 'react';
import {LockKeyhole,Check} from 'lucide-react';
import {badges} from './badges';
import {catalog,free,type Item,type Category} from './catalog';

export type PickerProps={owned:string[];active:string;busy:boolean;choose:(item:Item)=>void};
export function AppearancePicker({owned,active,busy,choose,category,icon}:PickerProps&{category:Category;icon:(item:Item)=>ReactNode}){
 const count=owned.filter(id=>trophy(id)).length;
 const options=[...free,...catalog,...trophies.slice(0,count+1)].filter(i=>i.category===category);

 const unlocked=(i:Item)=>(!i.pass&&!i.price&&i.badge===undefined&&!trophy(i.id))||owned.includes(i.id);

 const title=category==='theme'?'Темы оформления':category==='skin'?'Скины блоков':'Рамки профиля';
 return <section className="appearance">
  <h3>{title}<small>{options.filter(unlocked).length} / {options.length}</small></h3>
  <div className={category+'-picker'} role="group" aria-label={title}>
   {options.map(item=>{
    const locked=!unlocked(item),selected=!locked&&active===item.id;
    const label=locked&&item.pass?'Пульсар · уровень 50 боевого пропуска':trophy(item.id)?item.name+' · уровень '+item.id.slice(6):locked&&item.badge!==undefined?item.name+' · '+badges[item.badge][1]:locked?item.name+' · закрыто · цена '+item.price+' монет · примерить бесплатно':item.name;
    return <button type="button" key={item.id} data-skin={category==='skin'?item.id:undefined}
     title={label} aria-label={label}
     disabled={busy||locked&&!!trophy(item.id)} aria-pressed={selected} onClick={()=>choose(item)}>
     {icon(item)}{item.name}<Rarity item={item}/>{trophy(item.id)&&<small>Ур. {item.id.slice(6)}</small>}
     {locked?<LockKeyhole className="item-mark" size={14} aria-hidden="true"/>:selected?<Check className="item-mark" size={14} aria-hidden="true"/>:null}
    </button>
   })}
  </div>
 </section>
}
