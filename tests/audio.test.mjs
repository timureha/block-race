import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GameAudio} from '../src/audio.ts';
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('audio preloads the supplied files, waits for interaction and obeys mute and disposal',async t=>{
 const requested=[],played=[],stopped=[],rates=[];let context;
 class FakeAudioContext {
  state='suspended';destination={};
  constructor(){context=this}
  async decodeAudioData(data){return {name:data}}
  async resume(){this.state='running'}
  async close(){this.state='closed'}
  createGain(){return {gain:{value:1},connect(){},disconnect(){}}}
  createBufferSource(){const node={playbackRate:{value:1,maxValue:3e38},buffer:null,connect(){},disconnect(){},start(){played.push(this.buffer.name);rates.push(this.playbackRate.value)},stop(){stopped.push(this.buffer.name);this.onended?.()}};return node}
 }
 const original=globalThis.AudioContext;globalThis.AudioContext=FakeAudioContext;t.after(()=>{if(original)globalThis.AudioContext=original;else delete globalThis.AudioContext});
 t.mock.method(globalThis,'fetch',async url=>{requested.push(url);return {ok:true,arrayBuffer:async()=>url}});
 const audio=new GameAudio();await tick();
 assert.deepEqual(requested.sort(),['/sounds/achievement.mp3','/sounds/clear.mp3','/sounds/coins.mp3','/sounds/countdown1.mp3','/sounds/countdown2.mp3','/sounds/lose.mp3','/sounds/place.mp3','/sounds/win.mp3']);
 audio.play('place');assert.equal(played.length,0);await tick();
 audio.play('win');await tick();
 assert.deepEqual(played,['/sounds/place.mp3','/sounds/win.mp3']);assert.deepEqual(stopped,['/sounds/place.mp3']);
 audio.setEnabled(false);audio.play('lose');assert.equal(played.length,2);assert.ok(stopped.includes('/sounds/win.mp3'));
 audio.setEnabled(true);audio.play('lose');await tick();assert.equal(played.at(-1),'/sounds/lose.mp3');
 audio.beep();await tick();assert.equal(played.at(-1),'/sounds/countdown1.mp3');
 audio.beep(true);await tick();assert.equal(played.at(-1),'/sounds/countdown2.mp3');
 audio.play('win');audio.play('achievement');audio.play('coins');await tick();
 assert.deepEqual(played.slice(-3),['/sounds/win.mp3','/sounds/achievement.mp3','/sounds/coins.mp3']);
 for(const [name,n] of [['clear',1],['clear',2],['place',2],['clear',3],['clear',1]]){audio.play(name,n);await tick()}
 assert.deepEqual(rates.slice(-5),[1,1.05,1,1.05**2,1]);
 audio.dispose();audio.play('clear');assert.equal(played.length,13);assert.equal(context.state,'closed');
});

test('unavailable audio never breaks gameplay or queues stale sounds',async t=>{
 const original=globalThis.AudioContext;globalThis.AudioContext=class {state='running';async close(){} decodeAudioData(){throw Error('invalid MP3')}};
 t.after(()=>{if(original)globalThis.AudioContext=original;else delete globalThis.AudioContext});
 t.mock.method(globalThis,'fetch',async()=>({ok:false}));
 const audio=new GameAudio();audio.play('clear');await tick();assert.doesNotThrow(()=>audio.play('win'));audio.dispose();
});

test('playback reports a missing filename and HTTP error instead of failing silently',async t=>{
 const original=globalThis.AudioContext;globalThis.AudioContext=class {state='running';async close(){}};
 t.after(()=>{if(original)globalThis.AudioContext=original;else delete globalThis.AudioContext});
 t.mock.method(globalThis,'fetch',async()=>({ok:false,status:404}));
 const notices=[],audio=new GameAudio(message=>notices.push(message));
 audio.play('clear');await tick();
 assert.equal(notices.length,1);assert.ok(notices[0].includes('clear.mp3'));assert.ok(notices[0].includes('public/sounds'));
 audio.dispose();
});

test('muting cancels playback waiting for mobile audio activation',async t=>{
 const original=globalThis.AudioContext;let resume,plays=0;
 globalThis.AudioContext=class {
  state='interrupted';destination={};
  resume(){return new Promise(resolve=>{resume=()=>{this.state='running';resolve()}})}
  async decodeAudioData(data){return data}
  async close(){}
  createGain(){return {gain:{value:1},connect(){},disconnect(){}}}
  createBufferSource(){return {connect(){},disconnect(){},start(){plays++},stop(){}}}
 };
 t.after(()=>{if(original)globalThis.AudioContext=original;else delete globalThis.AudioContext});
 t.mock.method(globalThis,'fetch',async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}));
 const audio=new GameAudio();await tick();
 audio.play('clear');audio.setEnabled(false);resume();await tick();assert.equal(plays,0);
 audio.setEnabled(true);audio.play('clear');await tick();assert.equal(plays,1);
 audio.dispose();
});
