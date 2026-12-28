import {useEffect,useState} from 'react';
import {android} from './android';

export function AndroidPanel({linked}:{linked:boolean}){
 const [newer,setNewer]=useState(false),[info,setInfo]=useState('');
 async function check(){
  if(!android)return;
  setInfo('Проверяем обновления…');
  try{
   const r=await fetch('/android-version.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});
   const {code,version}=await r.json();
   if(!Number.isInteger(code))throw Error();
   setNewer(code>android.version());
   setInfo(code>android.version()?'Доступна версия '+version:'Установлена последняя версия');
  }catch{setInfo('Не удалось проверить обновления. Проверь соединение.')}
 }
 useEffect(()=>{if(android)void check()},[]);
 return <details className="account-panel" open={newer||!!android&&!linked&&!localStorage.getItem('br-transfer-read')} onToggle={e=>{if(!e.currentTarget.open)localStorage.setItem('br-transfer-read','1')}}>
  <summary>{android?'Приложение Android':'Скачать для Android'}{newer?' · Есть обновление':''}</summary>
  <p>{android?(linked?'Для переноса на другое устройство сначала нажми «Сохранить сейчас» в аккаунте.':'Уже играл на сайте? Привяжи там профиль к логину, затем здесь открой «Аккаунт» → «Войти». Не создавай второй аккаунт.'):
   (linked?'Нажми «Сохранить сейчас» в аккаунте и войди в приложении с тем же логином.':'До установки открой «Аккаунт» → «Привязать этот профиль». В приложении выбери «Войти» с тем же логином. Гостевой прогресс автоматически не переносится.')}</p>
  {android?<><p role="status">{info}</p><button type="button" onClick={()=>newer?android?.download():void check()}>{newer?'Скачать обновление':'Проверить обновления'}</button></>:
   <a style={{color:'inherit'}} href="/BlockRace.apk" download>Скачать Block Race · APK</a>}
 </details>
}
