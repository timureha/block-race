import {Rarity} from './Extras';
import {useLayoutEffect,useRef,useState} from 'react';
import {Heart,ShoppingBag,Check,ChevronRight,ArrowLeft} from 'lucide-react';
import {EffectDemo,equipEffect,fx,slotNames} from './Effects';
import {badges} from './badges';
import {catalog,free,findItem,type Category,type Item} from './catalog';
import {Gold,type useWallet} from './Wallet';
import './shopArt';
import './shop.css';

const tabs={skin:'Блоки',theme:'Темы',frame:'Рамки',effect:'Эффекты',mine:'Мои'};
const defaults:Record<Category,string>={skin:'default',theme:'dark',frame:'none'};
const storage={skin:'block-skin',theme:'block-theme-v1'};


export function ShopButton({open}:{open:()=>void}){
 return <button className="shop-link" onClick={open}>
  <ShoppingBag size={22}/>
  <span><b>Магазин</b><small>Блоки, темы и рамки</small></span><ChevronRight size={19}/>
 </button>
}
function Sample({item,name}:{item:Item;name:string}){
 if(item.slot)return <EffectDemo slot={item.slot} choice={item.id} shop/>;
 if(item.category==='frame')return <span className="portrait" data-frame={item.id}>{name[0]?.toUpperCase()||'?'}</span>;
 if(item.category==='theme')return <span className="scene" data-scene={item.id}><i/><i/><i/></span>;
 return <span className="shop-pieces" data-skin={item.id}>{[1,1,3,3,3,1,2,2,3,4,5,5,2,4,4].map((c,i)=><i key={i} className={'c'+c}/>)}</span>
}
export function Shop({account,wallet,name,back,initial}:{account:string;initial?:string;wallet:ReturnType<typeof useWallet>;name:string;back:()=>void}){
 const selected=findItem(initial);
 const [tab,setTab]=useState<keyof typeof tabs>(selected?.category??'skin');
 const [preview,select]=useState<Item|null>(selected??null);
 const [busy,setBusy]=useState(false),[message,report]=useState('');
 const current=useRef({theme:document.body.dataset.theme??defaults.theme,skin:document.body.dataset.skin??defaults.skin});
 const owns=(i:Item)=>(!i.pass&&!i.price&&i.badge===undefined)||wallet.owned.includes(i.id);
 const active=(i:Item)=>i.category==='effect'?!!i.slot&&fx[i.slot]===i.id:i.id===(i.category==='frame'?wallet.frame:current.current[i.category]);
 const storageKey='shop-favorites:'+account;
 const [favorites,saveFavorites]=useState<string[]>(()=>{
  try{
   const ids=JSON.parse(localStorage.getItem(storageKey)??'[]');
   return Array.isArray(ids)?[...catalog,...free].filter(i=>ids.includes(i.id)).map(i=>i.id):[];
  }catch{return []}
 });
 const [savedOnly,setSavedOnly]=useState(false),[affordable,setAffordable]=useState(false);
 function toggleFavorite(id:string){
  const next=favorites.includes(id)?favorites.filter(k=>k!==id):[...favorites,id];
  saveFavorites(next);
  try{localStorage.setItem(storageKey,JSON.stringify(next));report('')}
  catch{report('Не удалось сохранить избранное на устройстве')}
 }
 const list=savedOnly?[...catalog,...free].filter(i=>favorites.includes(i.id)):
  tab==='mine'?[...catalog.filter(owns),...free]:catalog.filter(i=>i.category===tab);
 const items=affordable?list.filter(i=>!owns(i)&&i.badge===undefined&&i.price>0&&wallet.balance!==null&&i.price<=wallet.balance):list;
 const owned=preview&&owns(preview);
 const short=preview&&!owned&&wallet.balance!==null?preview.price-wallet.balance:0;
 const fromList=useRef(false),scroll=useRef(0);
 const root=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{const modal=root.current?.closest('.modal');if(modal)modal.scrollTop=preview?0:scroll.current},[preview,tab]);
 const mounted=useRef(false);
 useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 useLayoutEffect(()=>{
  if(!preview||preview.category==='effect'||preview.category==='frame')return;
  const category=preview.category;
  document.body.dataset[category]=preview.id;
  return()=>{document.body.dataset[category]=current.current[category]};
 },[preview]);
 async function apply(item:Item){
  if(busy||(item.pass||item.badge!==undefined)&&!owns(item))return;
  report('');setBusy(true);
  try{
   if(!owns(item)||item.category==='frame'){
    const result=await wallet.request({action:owns(item)?'frame':'buy',item:item.id});
    if(!result.paid){report('Проверь баланс и наличие предмета в коллекции.');return}
   }
   if(!mounted.current)return;
   if(item.category==='effect'&&item.slot)equipEffect(item.slot,item.id);
   else if(item.category!=='frame'&&item.category!=='effect'){
    current.current[item.category]=item.id;
    document.body.dataset[item.category]=item.id;
    try{localStorage.setItem(storage[item.category],item.id)}catch{}
   }
   select(null);report('Выбрано «'+item.name+'»');
  }catch{report('Проверь связь и повтори запрос. Повторно монеты не спишутся.')}
  finally{setBusy(false)}
 }
 return <div className="shop" ref={root}>
  <button className="text-button shop-back" onClick={back} disabled={busy}><ArrowLeft size={15}/> Назад</button>
  <div className="shop-heading"><h2><ShoppingBag size={21}/> Магазин</h2><Gold value={wallet.balance}/></div>
  <div className="shop-tabs">{(Object.keys(tabs) as (keyof typeof tabs)[]).map(t=><button key={t} aria-pressed={!savedOnly&&tab===t} disabled={busy} onClick={()=>{scroll.current=0;setSavedOnly(false);if(t==='mine')setAffordable(false);setTab(t);select(null);report('')}}>{tabs[t]}</button>)}</div>
  {wallet.error&&<button className="text-button" onClick={()=>wallet.refresh()}>Обновить баланс и покупки</button>}
  {message&&<p role="status">{message}</p>}
  {preview?<div className="fitting">
   <div className="shop-art"><Sample item={preview} name={name}/></div>
   <h3>{preview.name}</h3>
   <button className="shop-save" aria-pressed={favorites.includes(preview.id)} onClick={()=>toggleFavorite(preview.id)}><Heart size={16} fill={favorites.includes(preview.id)?'currentColor':'none'}/>{favorites.includes(preview.id)?'В избранном':'В избранное'}</button><Rarity item={preview}/>
   <p>{preview.slot?slotNames[preview.slot]+' · Только визуальный эффект':preview.category==='frame'?'Рамку увидят другие игроки в вашем профиле.':preview.category==='theme'?'Примерка темы действует до закрытия окна.':'Так будут выглядеть фигуры на вашем поле.'}</p>
   {preview.badge!==undefined&&<p>Награда за «{badges[preview.badge][0]}» · {badges[preview.badge][1]}</p>}
   {!owned&&!preview.pass&&preview.badge===undefined&&wallet.balance!==null&&<p>{short>0?'Не хватает '+short+' монет':'После покупки останется '+(wallet.balance-preview.price)+' монет'}</p>}
   <button className="primary" disabled={busy||(!owned&&(!!preview.pass||preview.badge!==undefined))||short>0||(!owned&&wallet.balance===null)||active(preview)&&!!owned} onClick={()=>apply(preview)}>
    {busy?'Сохраняем…':owned?active(preview)?'Уже выбрано':'Применить':preview.pass?'Уровень 50 боевого пропуска':preview.badge!==undefined?'Только за достижение':<>Купить и применить <Gold value={preview.price}/></>}
   </button>
   <button className="text-button" data-nav-back={fromList.current||busy?true:undefined} disabled={busy} onClick={()=>{select(null);report('')}}>Назад к списку</button>
  </div>:<>
   <div className="shop-filters">
    <button aria-pressed={savedOnly} onClick={()=>{setSavedOnly(!savedOnly);if(tab==='mine')setAffordable(false);report('')}}><Heart size={14}/> Избранное · {favorites.length}</button>
    {(savedOnly||tab!=='mine')&&<button aria-pressed={affordable} onClick={()=>setAffordable(!affordable)}>Хватает монет</button>}
   </div>
   <p>{!items.length?savedOnly&&!favorites.length?'Открой предмет и нажми «В избранное», чтобы сохранить его здесь.':wallet.balance===null?'Проверяем баланс…':'Пока нет доступных покупок. Отключи фильтр, чтобы увидеть всё.':savedOnly?'Избранное из всех категорий на этом устройстве':tab==='mine'?'Открыто '+catalog.filter(owns).length+' из '+catalog.length+' · стандартные варианты доступны всегда':'Нажми на предмет для примерки. Покупки бессрочные.'}</p>
   <div className="shop-grid">{items.map(item=><button className="shop-item" key={item.id} aria-pressed={active(item)} onClick={()=>{fromList.current=true;scroll.current=root.current?.closest('.modal')?.scrollTop??0;select(item);report('')}}>
    <span className="shop-art"><Sample item={item} name={name}/></span>
    <b>{favorites.includes(item.id)&&<Heart size={12} fill="currentColor"/>} {item.name}</b><Rarity item={item}/>
    {active(item)&&owns(item)?<small><Check size={14}/> Выбрано</small>:owns(item)?<small>Применить</small>:item.pass?<small>Пропуск · 50</small>:item.badge!==undefined?<small>★ За достижение</small>:<Gold value={item.price}/>}
   </button>)}</div>
  </>}
 </div>
}
