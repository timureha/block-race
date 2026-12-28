import {Haptics} from './Haptics';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {useDrag} from './useDrag';
import type {Game} from './game';
import {DEFAULT_DRAG_SETTINGS,DRAG_LIMITS,type DragSettings} from './drag';

const demo:Game={board:Array(64).fill(0),pieces:[0],score:0,turn:0,over:false};
const ignore=()=>{};
function DragTest({settings}:{settings:DragSettings}){
 const [landed,mark]=useState<number|null>(null);
 const {boardRef,drag,begin,update,end,cancel}=useDrag(demo,true,mark,ignore,ignore,undefined,settings);
 useEffect(()=>{
  if(landed===null)return;
  const timer=setTimeout(()=>mark(null),550);
  return ()=>clearTimeout(timer);
 },[landed]);
 return <section className="drag-test" aria-label="Проверка управления">
  <div ref={boardRef} className="test-grid" aria-hidden="true">
   {demo.board.map((_,i)=><button type="button" key={i} tabIndex={-1}
    className={'cell'+(drag?.target===i?' ghost c1':landed===i?' landed':'')}/>)}
  </div>
  <button type="button" className="test-grip" aria-label="Пробный блок"
   onPointerDown={e=>{mark(null);begin(e,0)}} onPointerMove={update} onPointerUp={end}
   onPointerCancel={cancel} onLostPointerCapture={cancel} onContextMenu={e=>e.preventDefault()}>
   <span className="shape" style={{opacity:drag?0:1}}><i className="c1"/></span>
  </button>
  <small>{landed!==null?'Блок вернулся. Попробуй ещё раз!':'Перетащи блок на поле и отпусти'}</small>
  {drag&&createPortal(<div aria-hidden="true" className="drag-piece" style={{zIndex:10000,left:drag.left,top:drag.top,width:drag.board.cell,height:drag.board.cell}}><i className="c1"/></div>,document.body)}
 </section>
}

export function ControlSettings({value,onChange,onClose}:{value:DragSettings;onChange:(next:DragSettings)=>void;onClose:()=>void}){
 const fields:{key:keyof DragSettings;label:string;hint:string}[]=[
  {key:'gain',label:'Чувствительность',hint:'Выше значение — меньше движений нужно, чтобы дотянуться до края поля.'},
  {key:'touchLift',label:'Подъём над пальцем',hint:'Расстояние от пальца до нижнего края фигуры.'},
  {key:'mouseLift',label:'Подъём над курсором',hint:'Расстояние от курсора до центра фигуры.'},
 ];
 return <><h2>Управление</h2><Haptics/><DragTest settings={value}/>
  <div className="control-settings">{fields.map(({key,label,hint})=><label title={hint} key={key} htmlFor={'drag-'+key}>
   <span>{label}<output htmlFor={'drag-'+key}>{key==='gain'?value[key].toFixed(2).replace('.',',')+'×':value[key]+' px'}</output></span>
   <input id={'drag-'+key} type="range" {...DRAG_LIMITS[key]} value={value[key]} onChange={e=>onChange({...value,[key]:Number(e.target.value)})}/>
   
  </label>)}</div>
  <div className="test-actions"><button className="secondary" onClick={()=>onChange({...DEFAULT_DRAG_SETTINGS})}>Сбросить</button>
  <button className="primary" onClick={onClose}>Готово</button></div>
 </>;
}
