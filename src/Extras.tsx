import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {weekPrizes,type CalendarState} from './calendar';
import {levelCoins,progress,trophies} from './levels';
import type {Item} from './catalog';
import './extras.css';

const release='royale-watch-1';
export function Updates({back}:{back:()=>void}){
 useEffect(()=>{localStorage.setItem('br-news',release)},[]);
 return <div className="news"><button className="text-button" onClick={back}>← Настройки</button>
  <h2>Что нового</h2>
  <h3>Наблюдение за битвой</h3>
  <p>После выбывания переключайся между полями игроков и ботов. Причины выбывания остаются в таблице участников.</p>
  <h3>Королевская битва</h3>
  <p>До 25 участников. Создатель комнаты выбирает количество ботов до старта. Боты пяти уровней сложности играют вместе с людьми. Каждые 30 секунд выбывает последний по очкам. В профиле соперника сравни показатели дуэлей. У взаимного друга можно смотреть сетевой матч.</p>
  <h3>Тренер и разбор ошибок</h3>
  <p>В тренировке и при переигровке доступны две подсказки по 20 монет. Повторный показ на том же ходу бесплатный. В разборе сравни свой ход с вариантом тренера или переиграй позицию без влияния на результаты.</p>
  <h3>Бесплатный боевой пропуск</h3>
  <p>Листай дорожку из 50 уровней. На 35-м — «Лагуна», на 50-м — «Пульсар» и титул «Повелитель звёзд». Награды за задания теперь нужно забирать вручную. Поиск соперника и список игроков теперь в меню «Играть».</p>
  <h3>Избранное в магазине</h3>
  <p>Нажми на сердечко в карточке предмета, чтобы сохранить его на устройстве. Фильтр «Хватает монет» покажет, что можно купить прямо сейчас.</p>
  <h3>Больше монет</h3>
  <p>За все задания дня можно получить 55 монет, за задания недели — 230. Цены не изменились. Крестик возвращает на предыдущую страницу.</p>
  <h3>Личные сообщения</h3>
  <p>Откройте «Онлайн» → «Друзья» и нажмите на значок чата рядом с другом. Написать можно и из его профиля. Сообщения доступны взаимным друзьям, даже если получатель сейчас не в сети.</p>
  <h3>Точность в рейтинге</h3>
  <p>После дуэли сравните точность обоих игроков. Средняя доступна в профиле, а точность отдельных партий — в истории. За победу над игроком с более высокой средней положен бонус 20% к базовой награде.</p>
  <h3>Титулы и график Эло</h3>
  <p>В профиле выберите титул и закрепите до трёх достижений. В статистике нажмите на точку графика, чтобы увидеть соперника и изменение рейтинга за дуэль. График учитывает партии с этого обновления.</p>
  <h3>Неделя наград</h3>
  <p>Заходи каждый день и получи 150 монет за неделю. Календарь доступен в профиле.</p>
  <p>Повышение уровня и серии из 5, 10, 15 и 20 очисток получили особые анимации. В магазине и профиле появилась редкость предметов.</p>
  <p>Повторные быстрые сдачи и повторяющиеся односторонние дуэли могут не приносить опыт, монеты и рейтинг. В одной сети можно активировать до трёх приглашений за сутки.</p>
  <h3>Приглашения и уровни</h3>
  <p>В профиле можно поделиться кодом друга. За активацию оба игрока получают по 40 монет. Каждый новый уровень приносит 10 монет, каждый пятый открывает рамку.</p>
  <h3>Оформление игроков</h3>
  <p>На мини-полях видны скины соперников, а в товариществе эффекты зависят от автора хода.</p>
 </div>
}
export function UpdatesButton({open}:{open:()=>void}){
 return <button className="secondary" onClick={open}>Что нового {localStorage.getItem('br-news')!==release&&<small className="new-mark">Новое</small>} ›</button>
}

export function Rarity({item}:{item:Item}){
 const index=item.pass||item.badge!==undefined||item.id.startsWith('level-')?4:item.price>=90?3:item.price>=60?2:item.price>0?1:0;
 return <span className={'rarity tier-'+index}>{['Обычный','Редкий','Эпический','Легендарный','Эксклюзив'][index]}</span>
}

export function useLogin(id:string){
 const [data,set]=useState<CalendarState>(),[error,fail]=useState(false),[attempt,retry]=useState(0);
 useEffect(()=>{
  if(!id)return;
  let alive=true,busy=false,day='';
  const controller=new AbortController();
  async function check(){
   const today=new Date().toISOString().slice(0,10);
   if(document.hidden||busy||day===today)return;
   busy=true;
   try{
    const call=async(action:string)=>{
     const response=await fetch('/api/wallet',{method:'POST',headers:{authorization:'Bearer '+id,'Content-Type':'application/json'},body:JSON.stringify({action}),signal:typeof AbortSignal.any==='function'?AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]):controller.signal});
     if(!response.ok)throw Error();
     return response.json();
    };
    let login:CalendarState=await call('calendar');
    if(!login.claimed&&alive){
     login=(await call('claim-login')).login;
     if(alive)window.dispatchEvent(new Event('coins-earned'));
    }
    if(alive){day=today;set(login);fail(false)}
   }catch{if(alive)fail(true)}finally{busy=false}
  }
  void check();
  const timer=setInterval(check,60000);
  document.addEventListener('visibilitychange',check);
  window.addEventListener('online',check);
  return()=>{alive=false;controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',check);window.removeEventListener('online',check)};
 },[id,attempt]);
 return {data,error,retry:()=>{fail(false);retry(a=>a+1)}};
}
export function Calendar({state}:{state:ReturnType<typeof useLogin>}){
 const {data,error,retry}=state;
 const day=data?.day??0;
 return <details className="login-week">
  <summary>Награды за вход <b>{error?'Нет связи':day?'День '+day+' · +'+(data?.paid?.[day-1]??weekPrizes[day-1])+' 🪙':'…'}</b></summary>
  <div>{weekPrizes.map((amount,i)=><span key={i} className={day===i+1?'today':day>i?'taken':''}><small>{i+1}</small><b>+{data?.paid?.[i]??amount}</b>{day>i?'✓':'·'}</span>)}</div>
  <p>Монеты начисляются автоматически. После пропуска или седьмого дня цикл начинается заново. Новый день в 00:00 UTC.</p>
  {error&&<button className="secondary" onClick={retry}>Повторить</button>}
 </details>
}
export function LevelUp({xp,id}:{xp?:number;id:string}){
 const [reward,set]=useState<{level:number;gain:number;frame?:Item}>();
 const level=progress(xp??0).level;
 useEffect(()=>{
  if(!id||xp==null)return;
  const key='br-level-seen:'+id;
  const last=Number(localStorage.getItem(key));
  if(level<=last)return;
  localStorage.setItem(key,String(level));
  if(last>0)set({level,gain:(level-last)*levelCoins,frame:Math.floor(level/5)>Math.floor(last/5)?trophies[Math.floor(level/5)-1]:undefined});
 },[level,id,xp]);
 useEffect(()=>{if(reward){const t=setTimeout(()=>set(undefined),3200);return()=>clearTimeout(t)}},[reward]);
 if(!reward)return null;
 return createPortal(<aside key={reward.level} className="level-up" role="status">
  <strong>★ Уровень {reward.level}</strong><b>+{reward.gain} 🪙</b>
  {reward.frame&&<span><i className="portrait" data-frame={reward.frame.id}>★</i> Рамка «{reward.frame.name}»</span>}
 </aside>,document.body)
}
export function ComboBurst({streak}:{streak:number}){
 const name=({5:'Искра',10:'Разряд',15:'Буря',20:'Сверхновая'} as Record<number,string>)[streak];
 if(!name)return null;
 return <div className={'combo-burst combo-'+streak}>
  {Array.from({length:streak+5},(_,i)=><i key={i} style={{transform:'rotate('+360*i/(streak+5)+'deg)'}}/>)}
  <b>{name} ×{streak}</b>
 </div>
}
