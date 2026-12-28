import {AppearancePicker,type PickerProps} from './AppearancePicker';
try{document.body.dataset.skin=localStorage.getItem('block-skin')??'default'}catch{}

export function Skins(props:PickerProps){
 return <AppearancePicker {...props} category="skin" icon={()=>
  <span aria-hidden="true"><i className="c1"/><i className="c2"/><i className="c3"/></span>
 }/>
}
