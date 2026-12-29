import {useEffect,useState} from 'react';
import {Music2,Shuffle,Pause,Play,SkipBack,SkipForward,Trash2} from 'lucide-react';
import {android} from './android';
import './preferences.css';

type Track={key:string;name:string};
type List={name:string;tracks:Track[]};
const storage='br-music-v1';
const defaults={lists:[{name:'Моя музыка',tracks:[]} as List],list:0,index:0,volume:.35,repeat:'list'};
function restore():typeof defaults{
 try{return JSON.parse(localStorage.getItem(storage)||'null')||defaults}catch{return defaults}
}
const state=restore(),audio=new Audio();
audio.volume=state.volume;
let serial=0,url='',current='',error='',loading=false;
const list=()=>state.lists[state.list];
function update(){
 try{localStorage.setItem(storage,JSON.stringify(state))}catch{error='Не удалось сохранить плейлист'}
 window.dispatchEvent(new Event('music-state'));
}
function file(key:string,action:'get'|'delete'|'put',blob?:Blob){
 return new Promise<Blob|undefined>((resolve,reject)=>{
  const db=indexedDB.open('block-race-audio',1);
  db.onupgradeneeded=()=>db.result.createObjectStore('songs');
  db.onerror=()=>reject(db.error);
  db.onsuccess=()=>{
   const t=db.result.transaction('songs',action==='get'?'readonly':'readwrite'),s=t.objectStore('songs');
   const r=action==='get'?s.get(key):action==='put'?s.put(blob!,key):s.delete(key);
   t.oncomplete=()=>resolve(action==='get'?r.result:undefined);
   t.onabort=()=>reject(t.error);db.result.close();
  };
 });
}
function stop(){
 serial++;audio.pause();audio.removeAttribute('src');audio.load();
 if(url)URL.revokeObjectURL(url);
 current=url=error='';
}
async function play(index:number){
 const tracks=list().tracks;
 if(!tracks.length)return;
 state.index=(index+tracks.length)%tracks.length;
 const song=tracks[state.index];
 error='';
 if(current!==song.key)stop();
 const ticket=++serial;
 try{
  if(!url){
   const b=await file(song.key,'get');
   if(ticket!==serial)return;
   if(!b)throw Error();
   current=song.key;url=URL.createObjectURL(b);audio.src=url;
  }
  await audio.play();
 }catch{if(ticket===serial){stop();error='Не удалось воспроизвести. Проверь формат или добавь файл заново.'}}
 update();
}
audio.onended=()=>{
 if(state.repeat==='one')void play(state.index);
 else if(state.index+1<list().tracks.length||state.repeat==='list')void play(state.index+1);
 else{stop();state.index=0;update()}
};
audio.onpause=audio.onplay=()=>update();
async function add(files:File[]){
 if(!files.length||loading)return;
 loading=true;error='';update();
 const target=list();
 try{
  for(const f of files){
   if(!f.type.startsWith('audio/')&&!/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(f.name)){error='Выбери аудиофайл';continue}
   const key=crypto.randomUUID();
   await file(key,'put',new Blob([await f.arrayBuffer()],{type:f.type||'audio/mpeg'}));
   target.tracks.push({key,name:f.name.replace(/\.[^.]+$/,'')});update();
  }
 }catch{error='Не удалось сохранить музыку. Проверь свободное место.'}
 finally{loading=false;update()}
}
function change(i:number){stop();state.list=i;state.index=0;update()}
async function remove(i:number){
 const songs=list().tracks;
 if(i===state.index)stop();
 if(i<state.index)state.index--;
 const [song]=songs.splice(i,1);
 if(state.index>=songs.length)state.index=0;
 update();await file(song.key,'delete').catch(()=>{});
}
function shuffle(){
 const songs=list().tracks,playing=songs[state.index],before=songs.slice();
 for(let i=songs.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [songs[i],songs[j]]=[songs[j],songs[i]];
 }
 if(songs.every((s,i)=>s===before[i]))songs.push(songs.shift()!);
 state.index=songs.indexOf(playing);update();
}
const clock=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function Controls(){
 const [mixed,mark]=useState(false);
 useEffect(()=>{if(!mixed)return;const t=setTimeout(()=>mark(false),1400);return()=>clearTimeout(t)},[mixed]);
 const [,draw]=useState(0);
 useEffect(()=>{
  const repaint=()=>draw(x=>x+1);
  const events=['timeupdate','durationchange','emptied','seeked'];
  events.forEach(e=>audio.addEventListener(e,repaint));
  return()=>events.forEach(e=>audio.removeEventListener(e,repaint));
 },[]);
 const duration=Number.isFinite(audio.duration)?audio.duration:0;
 const t=duration?audio.currentTime:0;
 return <><b>{mixed?'Порядок перемешан':list().tracks[state.index]?.name}</b>
 <div className="seek-song">{clock(t)}<input aria-label="Перемотка" type="range" min="0" max={duration||1} step=".01" disabled={!duration} value={t} onChange={e=>{audio.currentTime=+e.target.value;draw(x=>x+1)}}/>{clock(duration)}</div>
 <div className="deck">
 <button aria-label="Назад на трек" onClick={()=>{mark(false);void play(state.index-1)}}><SkipBack/></button>
 <button className="primary" aria-label={audio.paused?'Воспроизвести':'Пауза'} onClick={()=>audio.paused?void play(state.index):audio.pause()}>{audio.paused?<Play/>:<Pause/>}</button>
 <button aria-label="Следующий трек" onClick={()=>{mark(false);void play(state.index+1)}}><SkipForward/></button>
 <button disabled={list().tracks.length<2||loading} aria-label="Перемешать плейлист" title="Перемешать плейлист" onClick={()=>{shuffle();mark(true)}}><Shuffle size={20}/></button>
 </div></>
}
export function QuickMusic({blocked}:{blocked:boolean}){
 const [open,show]=useState(false),[,refresh]=useState(0);
 useEffect(()=>{
  const updateView=()=>refresh(x=>x+1);
  const dismiss=(e:PointerEvent)=>{if(!(e.target as Element)?.closest?.('.quick-music'))show(false)};
  window.addEventListener('music-state',updateView);
  document.addEventListener('pointerdown',dismiss,true);
  return()=>{window.removeEventListener('music-state',updateView);document.removeEventListener('pointerdown',dismiss,true)};
 },[]);
 useEffect(()=>{if(blocked)show(false)},[blocked]);
 if(!list().tracks.length)return null;
 return <div className="quick-music">
 <button className="icon" aria-expanded={open} aria-label="Плеер" onClick={()=>show(!open)}><Music2 size={18}/></button>
 {open&&!blocked&&<section className="preferences quick-deck"><Controls/>{error&&<small>{error}</small>}</section>}
 </div>
}
export function Music(){
 const [,render]=useState(0),[name,setName]=useState('');
 useEffect(()=>{const refresh=()=>render(x=>x+1);window.addEventListener('music-state',refresh);return()=>window.removeEventListener('music-state',refresh)},[]);
 const songs=list().tracks;
 return <section className="preferences">
 <h2>Фоновая музыка</h2>
 <div><select aria-label="Плейлист" value={state.list} disabled={loading} onChange={e=>change(+e.target.value)}>
 {state.lists.map((p,i)=><option value={i} key={i}>{p.name} ({p.tracks.length})</option>)}</select>
 {state.lists.length>1&&<button disabled={loading} aria-label="Удалить плейлист" onClick={()=>{
 if(!confirm('Удалить плейлист «'+list().name+'» и его треки из игры?'))return;
 const [old]=state.lists.splice(state.list,1);change(0);old.tracks.forEach(t=>void file(t.key,'delete').catch(()=>{}))
 }}><Trash2 size={17}/></button>}</div>
 <form onSubmit={e=>{e.preventDefault();if(!name.trim()||loading)return;state.lists.push({name:name.trim(),tracks:[]});change(state.lists.length-1);setName('')}}>
 <input aria-label="Название плейлиста" placeholder="Новый плейлист" maxLength={36} value={name} onChange={e=>setName(e.target.value)}/>
 <button disabled={!name.trim()||loading}>Создать</button></form>
 {android&&android.version()<5?<button onClick={()=>android?.download()}>Обновить APK для выбора музыки</button>:<label className="photo-file">{loading?'Сохраняем…':'+ Добавить музыку'}<input hidden disabled={loading} type="file" accept="audio/*" multiple onChange={e=>{void add(Array.from(e.target.files||[]));e.target.value=''}}/></label>}
 {error&&<small role="alert">{error}</small>}
 {songs.length>0&&<Controls/>}
 <label>Громкость · {Math.round(state.volume*100)}%<input type="range" min="0" max="1" step=".01" value={state.volume} onChange={e=>{audio.volume=state.volume=+e.target.value;update()}}/></label>
 <div>Повтор<select aria-label="Повтор" value={state.repeat} onChange={e=>{state.repeat=e.target.value;update()}}><option value="off">Выключен</option><option value="one">Один трек</option><option value="list">Весь плейлист</option></select></div>
 <section className="song-list">{songs.map((song,i)=><div key={song.key}><button aria-pressed={i===state.index} onClick={()=>play(i)}>{i+1}. {song.name}</button><button aria-label={'Удалить '+song.name} onClick={()=>remove(i)}>×</button></div>)}</section>
 <small>Музыка хранится только на этом устройстве. После перезапуска нажми ▶ для воспроизведения.</small>
 </section>
}
