import {useState,type ReactNode} from 'react';
import {LockKeyhole,Check} from 'lucide-react';
import {catalog,free,type Item} from './catalog';

export type PickerProps={owned:string[];preview:(key:string)=>void};
export function AppearancePicker({owned,preview,category,icon}:PickerProps&{category:'skin'|'theme';icon:(item:Item)=>ReactNode}){
 const options=[...free,...catalog].filter(i=>i.category===category);
 const [active,setActive]=useState(document.body.dataset[category]??options[0].id);
 const unlocked=(i:Item)=>!i.price||owned.includes(i.id);
 function choose(item:Item){
  if(!unlocked(item)){preview(item.id);return}
  document.body.dataset[category]=item.id;
  setActive(item.id);
  try{localStorage.setItem(category==='theme'?'block-theme-v1':'block-skin',item.id)}catch{}
 }
 const title=category==='theme'?'Темы оформления':'Скины блоков';
 return <section className="appearance">
  <h3>{title}<small>{options.filter(unlocked).length} / {options.length}</small></h3>
  <div className={category+'-picker'} role="group" aria-label={title}>
   {options.map(item=>{
    const locked=!unlocked(item),selected=!locked&&active===item.id;
    const label=locked?item.name+' · закрыто · цена '+item.price+' монет · примерить бесплатно':item.name;
    return <button type="button" key={item.id} data-skin={category==='skin'?item.id:undefined}
     title={locked?'Заперто · '+item.price+' монет · примерить бесплатно':item.name} aria-label={label}
     aria-pressed={selected} onClick={()=>choose(item)}>
     {icon(item)}{item.name}
     {locked?<LockKeyhole className="item-mark" size={14} aria-hidden="true"/>:selected?<Check className="item-mark" size={14} aria-hidden="true"/>:null}
    </button>
   })}
  </div>
 </section>
}
