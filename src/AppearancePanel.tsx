import {trophy} from './levels';
import {useEffect,useRef,useState} from 'react';
import {BookmarkPlus,Trash2} from 'lucide-react';
import {AppearancePicker} from './AppearancePicker';
import {Themes} from './Themes';
import {Skins} from './Skins';
import {catalog,free,type Item,type Category} from './catalog';
import type {useWallet} from './Wallet';

type Look=Record<Category,string>;
const items=[...free,...catalog];
const categories:Category[]=['theme','skin','frame'];
function valid(look:Look){
 return categories.every(category=>category==='frame'&&trophy(look.frame)||items.some(i=>i.category===category&&i.id===look?.[category]));
}
function same(a:Look,b:Look){
 return categories.every(category=>a[category]===b[category]);
}
function load(key:string):Look[]{
 try{
  const saved=JSON.parse(localStorage.getItem(key)??'[]');
  return Array.isArray(saved)?saved.filter(valid).slice(0,3):[];
 }catch{return []}
}

export function AppearancePanel({wallet,id,name,preview}:{wallet:ReturnType<typeof useWallet>;id:string;name:string;preview:(key:string)=>void}){
 const key='block-outfits:'+id;
 const [looks,setLooks]=useState(()=>load(key));
 const [theme,setTheme]=useState(document.body.dataset.theme??'dark');
 const [skin,setSkin]=useState(document.body.dataset.skin??'default');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const current={theme,skin,frame:wallet.frame};
 const owns=(i:Item)=>(!i.pass&&!i.price&&i.badge===undefined)||wallet.owned.includes(i.id);
 const available=(look:Look)=>categories.every(category=>category==='frame'&&trophy(look.frame)&&wallet.owned.includes(look.frame)||items.some(i=>i.category===category&&i.id===look[category]&&owns(i)));
 function store(next:Look[]){
  try{localStorage.setItem(key,JSON.stringify(next));setLooks(next);setError('')}
  catch{setError('Браузер не смог сохранить комплекты.')}
 }
 async function apply(look:Look){
  if(busy||same(look,current))return;
  setError('');
  if(!available(look)){setError('Проверь, что все предметы комплекта открыты.');return}
  if(look.frame!==wallet.frame){
   setBusy(true);
   try{
    const reply=await wallet.request({action:'frame',item:look.frame});
    if(!reply.paid)throw Error();
   }catch{setError('Не удалось сменить рамку. Проверь подключение.');return}
   finally{setBusy(false)}
  }
  if(!mounted.current)return;
  document.body.dataset.theme=look.theme;
  document.body.dataset.skin=look.skin;
  setTheme(look.theme);setSkin(look.skin);
  try{
   localStorage.setItem('block-theme-v1',look.theme);
   localStorage.setItem('block-skin',look.skin);
  }catch{setError('Оформление изменено только до перезагрузки.')}
 }
 function choose(item:Item){
  if(trophy(item.id)&&!wallet.owned.includes(item.id))return;
  if(!owns(item)){preview(item.id);return}
  void apply({...current,[item.category]:item.id});
 }
 const picker={owned:wallet.owned,busy,choose};
 const duplicate=looks.some(look=>same(look,current));
 return <>
  <Themes {...picker} active={theme}/>
  <Skins {...picker} active={skin}/>
  <AppearancePicker {...picker} active={wallet.frame} category="frame" icon={item=>
   <span className="portrait" data-frame={item.id} aria-hidden="true">{name[0]?.toUpperCase()||'?'}</span>
  }/>
  {busy&&<small role="status">Сохраняем рамку…</small>}
  {error&&<p role="alert">{error}</p>}
  <details className="outfits social-list">
   <summary>Мои комплекты · {looks.length} / 3</summary>
   <small>Сохрани тему, блоки и рамку вместе в этом браузере.</small>
   {looks.map((look,index)=>{
    const label=categories.map(category=>items.find(i=>i.id===look[category])!.name).join(' · ');
    return <div key={label}>
     <button className="wear" disabled={busy||!available(look)} aria-pressed={same(current,look)} onClick={()=>apply(look)}>
      <span className="portrait" data-frame={look.frame} aria-hidden="true">{name[0]?.toUpperCase()||'?'}</span>
      <span>{label}</span>
     </button>
     <button className="icon" aria-label={'Удалить комплект '+label} disabled={busy} onClick={()=>store(looks.filter((_,i)=>i!==index))}><Trash2 size={16}/></button>
    </div>
   })}
   {looks.length<3&&<button className="secondary" disabled={busy||duplicate||!available(current)} onClick={()=>store([...looks,current])}><BookmarkPlus size={16}/>{duplicate?'Комплект сохранён':'Сохранить текущий вид'}</button>}
  </details>
 </>
}
