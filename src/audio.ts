export type SoundName='clear'|'win'|'lose';

/** Buffers load once; playback never delays a move or a server request. */
export class GameAudio {
 private context:AudioContext;
 private buffers=new Map<SoundName,AudioBuffer>();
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
  for(const name of ['clear','win','lose'] as const){
   const loading=fetch('/sounds/'+name+'.mp3',{signal:AbortSignal.any([this.abort.signal,AbortSignal.timeout(8000)])})
    .then(r=>{if(!r.ok)throw Error(r.status===404?'Не найден звук '+name+'.mp3. Загрузи файл в public/sounds и выполни деплой.':'Не удалось загрузить '+name+'.mp3 (HTTP '+r.status+').');return r.arrayBuffer()})
    .then(data=>this.context.decodeAudioData(data))
    .then(buffer=>{if(!this.disposed)this.buffers.set(name,buffer)})
    .catch(error=>{if(!this.disposed)this.errors.set(name,error instanceof Error&&error.message.includes('.mp3')?error.message:'Не удалось прочитать '+name+'.mp3. Проверь аудиофайл.');});
   this.loads.set(name,loading);
  }
 }
 setEnabled(enabled:boolean){this.enabled=enabled;if(!enabled)this.stop();}
 unlock(){if(this.enabled&&!this.disposed&&this.context.state!=='running'&&this.context.state!=='closed')void this.context.resume().catch(()=>{});}
 play(name:SoundName){void this.start(name,false);}
 preview(name:SoundName){void this.start(name,true);}
 private warn(message:string,force=false){if(!this.disposed&&(force||message!==this.reported)){this.reported=message;this.notify(message)}}
 private async start(name:SoundName,preview:boolean){
  if(!this.enabled||this.disposed)return;
  const request=++this.request,started=Date.now();
  // Resume synchronously from the click/touch handler, before awaiting downloads.
  const resume=this.context.state!=='running'?this.context.resume():Promise.resolve();
  try{await Promise.all([resume,this.loads.get(name)]);}catch{if(request===this.request)this.warn('Браузер заблокировал звук. Нажми «Проверить звуки» в профиле.',preview);return;}
  if(this.disposed||!this.enabled||request!==this.request)return;
  const error=this.errors.get(name);if(error){this.warn(error,preview);return;}
  if(this.context.state!=='running'){this.warn('Звук приостановлен браузером. Нажми кнопку проверки ещё раз.',preview);return;}
  // A delayed download must not replay an old game event.
  if(!preview&&Date.now()-started>1500)return;
  const buffer=this.buffers.get(name);if(!buffer)return;
  this.stopSources();
  const source=this.context.createBufferSource(),gain=this.context.createGain();
  source.buffer=buffer;gain.gain.value=name==='clear'?.8:1;
  source.connect(gain);gain.connect(this.context.destination);this.sources.add(source);
  source.onended=()=>{this.sources.delete(source);source.disconnect();gain.disconnect()};
  source.start();
 }
 private stopSources(){for(const source of this.sources){try{source.stop()}catch{}}this.sources.clear();}
 stop(){this.request++;this.stopSources();}
 dispose(){this.disposed=true;this.abort.abort();this.stop();void this.context.close().catch(()=>{});}
}
