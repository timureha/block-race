import {useCallback,useLayoutEffect,useRef,useState} from 'react';

type Page={name:string;scroll:number;details:boolean[];tab:number};
const fresh=(name:string):Page=>({name,scroll:0,details:[],tab:-1});

export function useModalHistory(){
 const [page,show]=useState(()=>fresh(''));
 const current=useRef(page),stack=useRef<Page[]>([]);
 const panel=useRef<HTMLElement>(null);
 const open=useCallback((name:string)=>{
  if(!name)stack.current=[];
  if(current.current.name===name)return;
  const root=panel.current;
  if(name&&current.current.name)stack.current.push({
   name:current.current.name,scroll:root?.scrollTop??0,
   details:Array.from(root?.querySelectorAll('details')??[],d=>d.open),
   tab:Array.from(root?.querySelectorAll('[data-nav-tab]')??[]).findIndex(b=>b.getAttribute('aria-pressed')==='true')
  });
  show(current.current=fresh(name));
 },[]);
 const back=useCallback(()=>{
  const nested=panel.current?.querySelector<HTMLButtonElement>('[data-nav-back]');
  if(nested){nested.click();return}
  show(current.current=stack.current.pop()??fresh(''));
 },[]);
 useLayoutEffect(()=>{
  const root=panel.current;
  if(!root)return;
  root.querySelectorAll('details').forEach((d,i)=>{if(i in page.details)d.open=page.details[i]});
  const tab=root.querySelectorAll<HTMLButtonElement>('[data-nav-tab]')[page.tab];
  if(tab&&tab.getAttribute('aria-pressed')!=='true')tab.click();
  root.scrollTop=page.scroll;
  if(!page.scroll)return;
  const frame=requestAnimationFrame(()=>{root.scrollTop=page.scroll});
  return ()=>cancelAnimationFrame(frame);
 },[page]);
 return [page.name,open,back,panel] as const;
}
