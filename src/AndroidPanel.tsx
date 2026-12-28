import {useEffect,useState} from 'react';
import {android} from './android';

export function AndroidPanel({linked}:{linked:boolean}){
 const [status,setStatus]=useState(()=>android?.gameStatus?.());
 useEffect(()=>{
  const update=()=>setStatus(android?.gameStatus?.());
  window.addEventListener('game-update',update);
  return()=>window.removeEventListener('game-update',update);
 },[]);
 const [newer,setNewer]=useState(false),[info,setInfo]=useState('');
 async function check(){
  if(!android)return;
  setInfo('Проверяем обновления…');
  try{
   const r=await fetch('/android-version.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});
   const {code,version}=await r.json();
   if(!Number.isInteger(code))throw Error();
   setNewer(code>android.version());
   setInfo(code>android.version()?'Доступна версия APK '+version:'APK '+version+' · последняя версия');
  }catch{setInfo('Не удалось проверить обновления. Проверь соединение.')}
 }
 useEffect(()=>{if(android)void check()},[]);
 return <>{!android&&<a href="/BlockRace.apk" download className="apk-install">Установить на Android · APK ↓</a>}
 <details className="account-panel" open={newer||!!android&&!linked&&!localStorage.getItem('br-transfer-read')} onToggle={e=>{if(!e.currentTarget.open)localStorage.setItem('br-transfer-read','1')}}>
  <summary>{android?'Приложение Android':'Как перенести прогресс в приложение'}{newer?' · Есть обновление':''}</summary>
  <p>{android?(linked?'Для переноса на другое устройство сначала нажми «Сохранить сейчас» в аккаунте.':'Уже играл на сайте? Привяжи там профиль к логину, затем здесь открой «Аккаунт» → «Войти». Не создавай второй аккаунт.'):
   (linked?'Нажми «Сохранить сейчас» в аккаунте и войди в приложении с тем же логином.':'До установки открой «Аккаунт» → «Привязать этот профиль». В приложении выбери «Войти» с тем же логином. Гостевой прогресс автоматически не переносится.')}</p>
  {android?<><p role="status">{info}</p>
   <p>{status==='pending'?'Обновление скачано. Оно установится при следующем запуске игры.':status==='checking'?'Проверяем файлы игры…':status==='offline'?'Обновление недоступно. Сохранённая версия работает офлайн.':status==='current'?'Автообновление включено. Игра обновлена.':'Игра обновляется автоматически.'}</p>
   <button type="button" onClick={()=>{if(newer)android?.download();else{android?.checkGame?.();void check()}}}>{newer?'Скачать обновление':'Проверить обновления'}</button></>:
   <small>Установи APK и подтверди установку в Android. Игровые обновления загрузятся автоматически.</small>}
 </details></>
}
