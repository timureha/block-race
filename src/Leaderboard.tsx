import {PlayerLink,type Participant} from './PlayerLink';
import {useEffect,useState} from 'react';
import {Trophy,RefreshCw} from 'lucide-react';
import {Rank} from './Rank';

type Entry=Participant&{place:number;name:string;rating:number;wins:number;losses:number;draws:number;self:number};
type Standings={players:Entry[];me:Entry|null;total:number};

export function Leaderboard({id}:{id:string}){
 const [data,setData]=useState<Standings|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[reload,setReload]=useState(0);
 useEffect(()=>{
  if(!id)return;
  let active=true,inFlight=false;const controller=new AbortController();
  async function load(){
   if(inFlight)return;inFlight=true;setLoading(true);
   try{
    const response=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+id},body:JSON.stringify({action:'leaderboard'}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])});
    const result=await response.json();if(!response.ok)throw Error(result.error||'Не удалось загрузить рейтинг');
    if(active){setData(result as Standings);setError('');}
   }catch{if(active)setError('Не удалось обновить таблицу. Проверь подключение и попробуй снова.');}
   finally{inFlight=false;if(active)setLoading(false);}
  }
  void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},10000);
  return()=>{active=false;controller.abort();clearInterval(timer)};
 },[id,reload]);
 function row(p:Entry,key:string){return <tr key={key} className={p.self?'leader-self':''}><td className={p.place<=3?'leader-medal':''}>{p.place}</td><th scope="row"><span><PlayerLink viewer={id} player={p}/>{!!p.self&&<small>ты</small>}</span><small>{p.wins} побед · {p.losses} пораж. · {p.draws} нич.</small></th><td><b>{p.rating.toLocaleString('ru')}</b><Rank rating={p.rating}/></td></tr>}
 return <>
  <h2 className="leader-title"><Trophy size={23}/> Лидеры</h2>
  <p>Топ-100 по рейтингу. Попади в таблицу после первой завершённой рейтинговой дуэли.</p>
  <div className="leader-toolbar"><span>{data?`Игроков: ${data.total}`:'Загружаем рейтинг…'}</span><button className="icon" aria-label="Обновить таблицу лидеров" disabled={loading||!id} onClick={()=>setReload(n=>n+1)}><RefreshCw size={17}/></button></div>
  {error&&<p role="status" className="leader-error">{error}</p>}
  {data&&data.players.length===0?<p>Пока нет результатов. Сыграй с другом на рейтинг — стань первым!</p>:data&&<div className="leader-scroll"><table className="leader-table"><thead><tr><th scope="col">№</th><th scope="col">Игрок</th><th scope="col">Рейтинг</th></tr></thead><tbody>{data.players.map((p,i)=>row(p,p.publicId??String(i)))}</tbody></table></div>}
  {data?.me&&!data.players.some(p=>p.self)&&<><p className="leader-own-label">Твоё место</p><table className="leader-table" aria-label="Твоё место в рейтинге"><tbody>{row(data.me,'me')}</tbody></table></>}
  <p className="leader-footnote">Победа +25–50 · поражение от −25 до −35 · ничья 0. При одинаковом рейтинге место общее. Обновление каждые 10 секунд.</p>
 </>;
}
