export type SoundName='clear'|'win'|'lose';

/** Buffers load once; playback never delays a move or a server request. */
export class GameAudio {
 private context:AudioContext;
 private buffers=new Map<SoundName,AudioBuffer>();
 private sources=new Set<AudioBufferSourceNode>();
 private enabled=true;
 private disposed=false;
 private abort=new AbortController();
 constructor(){
  this.context=new AudioContext();
  for(const name of ['clear','win','lose'] as const){
   void fetch('/sounds/'+name+'.mp3',{signal:this.abort.signal})
    .then(r=>{if(!r.ok)throw Error('Sound unavailable');return r.arrayBuffer()})
    .then(data=>this.context.decodeAudioData(data))
    .then(buffer=>{if(!this.disposed)this.buffers.set(name,buffer)})
    .catch(()=>{});
  }
 }
 setEnabled(enabled:boolean){this.enabled=enabled;if(!enabled)this.stop();}
 unlock(){if(this.enabled&&!this.disposed&&this.context.state==='suspended')void this.context.resume().catch(()=>{});}
 play(name:SoundName){
  const buffer=this.buffers.get(name);
  // Never replay an old event after a slow download or a blocked autoplay attempt.
  if(!this.enabled||this.disposed||!buffer||this.context.state!=='running')return;
  this.stop();
  const source=this.context.createBufferSource(),gain=this.context.createGain();
  source.buffer=buffer;gain.gain.value=name==='clear'?.65:.8;
  source.connect(gain);gain.connect(this.context.destination);this.sources.add(source);
  source.onended=()=>{this.sources.delete(source);source.disconnect();gain.disconnect()};
  source.start();
 }
 stop(){for(const source of this.sources){try{source.stop()}catch{}}this.sources.clear();}
 dispose(){this.disposed=true;this.abort.abort();this.stop();void this.context.close().catch(()=>{});}
}
