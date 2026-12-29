import {useEffect,useState} from 'react';
import {Eye} from 'lucide-react';
import './spectator.css';

const modes:Record<string,string>={royale:'Королевская битва',race:'Гонка',coop:'Товарищество',team:'Командный бой',teamBots:'Команда против ботов',friendly:'Дружеская дуэль',ranked:'На рейтинг',mixed:'Обе модификации',gold:'Золотые клетки',attack:'Заморозка'};
type Live={board:number[];score:number;skin?:string;mode:string;elapsed:number;over:boolean};
export function Spectator({viewer,peer}:{viewer:string;peer:string}){
 const [active,toggle]=useState(false),[game,set]=useState<Live|null>(null),[status,message]=useState('');
 useEffect(()=>{
  if(!active)return;
  const controller=new AbortController();
  let timer=0,seen=false;
  async function poll(){
   if(!document.hidden)try{
    const response=await fetch('/api/room',{method:'POST',headers:{authorization:'Bearer '+viewer,'Content-Type':'application/json'},body:JSON.stringify({action:'watch',publicId:peer}),signal:controller.signal});
    if(controller.signal.aborted)return;
    if(response.status===403){set(null);message('Просмотр недоступен');return}
    if(!response.ok)throw Error();
    const {live}=await response.json();
    if(controller.signal.aborted)return;
    set(live);
    if(!live){message(seen?'Трансляция завершена':'Сейчас нет доступного сетевого матча');return}
    seen=true;message('');
   }catch{if(!controller.signal.aborted)message('Восстанавливаем соединение…')}
   if(!controller.signal.aborted)timer=window.setTimeout(poll,1000);
  }
  void poll();
  return ()=>{controller.abort();clearTimeout(timer)};
 },[active,peer,viewer]);
 return <section className="spectator">
  <button className="secondary" aria-expanded={active} onClick={()=>{set(null);message('Подключение…');toggle(!active)}}><Eye size={16}/> {active?'Закрыть просмотр':'Смотреть матч друга'}</button>
  {active&&status&&<p role="status">{status}</p>}
  {active&&game&&<>
   <div className="review-caption"><span>{modes[game.mode]??'Матч'} · {Math.floor(game.elapsed/60)}:{String(game.elapsed%60).padStart(2,'0')}</span><b>{game.score} очк.</b></div>
   <div data-skin={game.skin??'default'} className="review-board" aria-label="Поле друга">{game.board.map((c,i)=><i key={i} className={'c'+c}/>)}</div>
   <small>{game.over?'Игрок закончил игру':'В прямом эфире · обновление раз в секунду'}</small>
  </>}
 </section>
}

export type DuelStats={mode:string;games:number;mine:number;theirs:number;best:number;rivalBest:number;wins:number;losses:number;accuracy:number|null;rivalAccuracy:number|null};
export function PersonalStats({rows}:{rows:DuelStats[]}){
 return <div className="duel-details">{rows.map(r=><details key={r.mode}>
  <summary>{modes[r.mode]} · {r.games} игр · {Math.round(r.wins/r.games*100)}% побед</summary>
  <table><thead><tr><th>Показатель</th><th>Вы</th><th>Соперник</th></tr></thead><tbody>
   <tr><td>Победы</td><td>{r.wins}</td><td>{r.losses}</td></tr>
   <tr><td>Средний счёт</td><td>{r.mine}</td><td>{r.theirs}</td></tr>
   <tr><td>Лучший счёт</td><td>{r.best}</td><td>{r.rivalBest}</td></tr>
   {r.mode==='ranked'&&<tr><td>Точность</td><td>{r.accuracy===null?'—':r.accuracy+'%'}</td><td>{r.rivalAccuracy===null?'—':r.rivalAccuracy+'%'}</td></tr>}
  </tbody></table>
 </details>)}</div>
}
