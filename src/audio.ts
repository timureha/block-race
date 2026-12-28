export type SoundName='achievement'|'coins'|'place'|'clear'|'win'|'lose'|'countdown1'|'countdown2';

/** Buffers load once; playback never delays a move or a server request. */
export class GameAudio {
 private context:AudioContext;
 private buffers=new Map<SoundName,AudioBuffer>();
 private rewards=new Set<AudioBufferSourceNode>();
 private epoch=0;
 private sources=new Set<AudioBufferSourceNode>();
 private enabled=true;
 private loads=new Map<SoundName,Promise<void>>();
 private errors=new Map<SoundName,string>();
 private request=0;
 private reported='';
 private disposed=false;
 private abort=new AbortController();
 private notify:(message:string)=>void;
 constructor(notify:(message:string)=>void=()=>{}){
  this.notify=notify;
  const AudioConstructor=globalThis.AudioContext||(globalThis as typeof globalThis & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!AudioConstructor)throw Error('Этот браузер не поддерживает звук игры');
  this.context=new AudioConstructor();
  for(const name of ['achievement','coins','place','clear','win','lose','countdown1','countdown2'] as const){
   const loading=fetch('/sounds/'+name+'.mp3',{signal:AbortSignal.any?.([this.abort.signal,AbortSignal.timeout(8000)])??this.abort.signal})
    .then(r=>{if(!r.ok)throw Error(r.status===404?'Не найден звук '+name+'.mp3. Загрузи файл в public/sounds и выполни деплой.':'Не удалось загрузить '+name+'.mp3 (HTTP '+r.status+').');return r.arrayBuffer()})
    .then(data=>this.context.decodeAudioData(data))
    .then(buffer=>{if(!this.disposed)this.buffers.set(name,buffer)})
    .catch(error=>{if(!this.disposed)this.errors.set(name,error instanceof Error&&error.message.includes('.mp3')?error.message:'Не удалось прочитать '+name+'.mp3. Проверь аудиофайл.');});
   this.loads.set(name,loading);
  }
 }
 setEnabled(enabled:boolean){this.enabled=enabled;if(!enabled)this.stop();}
 unlock(){if(this.enabled&&!this.disposed&&this.context.state!=='running'&&this.context.state!=='closed')void this.context.resume().catch(()=>{});}
 play(name:SoundName,streak=1){void this.start(name,streak);}
 beep(final=false){this.play(final?'countdown2':'countdown1');}
 private warn(message:string){if(!this.disposed&&message!==this.reported){this.reported=message;this.notify(message)}}
 private async start(name:SoundName,streak:number){
  if(!this.enabled||this.disposed)return;
  const reward=name==='coins'||name==='achievement',epoch=this.epoch;
  const request=reward?this.request:++this.request,started=Date.now();
  // Resume synchronously from the click/touch handler, before awaiting downloads.
  const resume=this.context.state!=='running'?this.context.resume():Promise.resolve();
  try{await Promise.all([resume,this.loads.get(name)]);}catch{if(request===this.request)this.warn('Браузер заблокировал звук. Выключи и снова включи динамик.');return;}
  if(this.disposed||!this.enabled||epoch!==this.epoch||(!reward&&request!==this.request))return;
  const error=this.errors.get(name);if(error){this.warn(error);return;}
  if(this.context.state!=='running'){this.warn('Звук приостановлен браузером. Коснись экрана или включи динамик ещё раз.');return;}
  // A delayed download must not replay an old game event.
  if(Date.now()-started>1500)return;
  const buffer=this.buffers.get(name);if(!buffer)return;
  if(!reward)this.stopSources();
  const source=this.context.createBufferSource(),gain=this.context.createGain();
  if(name==='clear'&&streak>1)source.playbackRate.value=Math.min(source.playbackRate.maxValue,1.05**Math.max(0,streak-1));
  source.buffer=buffer;gain.gain.value=reward?.75:name==='place'?.65:name==='clear'?.8:1;
  source.connect(gain);gain.connect(this.context.destination);const pool=reward?this.rewards:this.sources;pool.add(source);
  source.onended=()=>{pool.delete(source);source.disconnect();gain.disconnect()};
  source.start();
 }
 private stopSources(){for(const source of this.sources){try{source.stop()}catch{}}this.sources.clear();}
 stop(){this.epoch++;this.request++;this.stopSources();for(const source of this.rewards)try{source.stop()}catch{}this.rewards.clear()}
 dispose(){this.disposed=true;this.abort.abort();this.stop();void this.context.close().catch(()=>{});}
}
