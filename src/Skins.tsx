import {useState} from 'react';

const choices={default:'Стандарт',classic:'Классика',bright:'Яркие'};
const key='block-skin';
try{document.body.dataset.skin=localStorage.getItem(key)??'default'}catch{}

export function Skins(){
 const [skin,setSkin]=useState(document.body.dataset.skin??'default');
 function choose(id:string){
  setSkin(id);
  document.body.dataset.skin=id;
  try{localStorage.setItem(key,id)}catch{}
 }
 return <div className="skin-picker" role="group" aria-label="Текстуры блоков">
  {Object.entries(choices).map(([id,label])=><button type="button" key={id} data-skin={id} aria-pressed={id===skin} onClick={()=>choose(id)}>
   <span aria-hidden="true"><i className="c1"/><i className="c2"/><i className="c3"/></span>{label}
  </button>)}
 </div>
}
