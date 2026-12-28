import {Moon,Sun,Zap,Orbit,Waves,Flower2,Flame} from 'lucide-react';
import {AppearancePicker,type PickerProps} from './AppearancePicker';
const icons={dark:Moon,light:Sun,neon:Zap,space:Orbit,lagoon:Waves,sakura:Flower2,ember:Flame};
try{
 const saved=localStorage.getItem('block-theme-v1');
 if(saved&&Object.hasOwn(icons,saved))document.body.dataset.theme=saved;
}catch{}

export function Themes(props:PickerProps){
 return <AppearancePicker {...props} category="theme" icon={item=>{
  const Icon=icons[item.id as keyof typeof icons]??Moon;
  return <Icon size={22} strokeWidth={2} aria-hidden="true"/>
 }}/>
}
