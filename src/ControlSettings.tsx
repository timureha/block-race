import {DEFAULT_DRAG_SETTINGS,DRAG_LIMITS,type DragSettings} from './drag';

export function ControlSettings({value,onChange,onClose}:{value:DragSettings;onChange:(next:DragSettings)=>void;onClose:()=>void}){
 const fields:{key:keyof DragSettings;label:string;hint:string}[]=[
  {key:'gain',label:'Чувствительность',hint:'Выше значение — меньше движений нужно, чтобы дотянуться до края поля.'},
  {key:'touchLift',label:'Подъём над пальцем',hint:'Расстояние от пальца до нижнего края фигуры.'},
  {key:'mouseLift',label:'Подъём над курсором',hint:'Расстояние от курсора до центра фигуры.'},
 ];
 return <><h2>Управление</h2><p>Настрой перетаскивание под себя. Значения сохраняются на этом устройстве.</p>
  <div className="control-settings">{fields.map(({key,label,hint})=><label key={key} htmlFor={'drag-'+key}>
   <span>{label}<output htmlFor={'drag-'+key}>{key==='gain'?value[key].toFixed(2).replace('.',',')+'×':value[key]+' px'}</output></span>
   <input id={'drag-'+key} type="range" {...DRAG_LIMITS[key]} value={value[key]} onChange={e=>onChange({...value,[key]:Number(e.target.value)})}/>
   <small>{hint}</small>
  </label>)}</div>
  <button className="secondary" onClick={()=>onChange({...DEFAULT_DRAG_SETTINGS})}>Вернуть стандартные</button>
  <button className="primary" onClick={onClose}>Готово · попробовать на поле</button>
 </>;
}
