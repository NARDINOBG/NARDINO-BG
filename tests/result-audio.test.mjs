import test from 'node:test';
import assert from 'node:assert/strict';
import {renderDefeatSignal,DEFEAT_STEP,DEFEAT_DURATION,DEFEAT_NOTE_DURATION} from '../defeat-signal.mjs';
test('five softened descending notes are slow and overlap, with no silent gap',()=>{
 const rate=48000,x=renderDefeatSignal(rate);
 assert.ok(DEFEAT_DURATION>2.2&&DEFEAT_DURATION<2.4);
 assert.equal(x.length,Math.ceil(rate*DEFEAT_DURATION));
 assert.ok(DEFEAT_NOTE_DURATION>DEFEAT_STEP);
 for(let n=1;n<5;n++){
  const i=Math.round(n*DEFEAT_STEP*rate),part=x.slice(i-400,i+400);
  const rms=Math.sqrt(part.reduce((a,b)=>a+b*b,0)/part.length);
  assert.ok(rms>.003,'connected envelope around note '+n);
 }
 assert.ok(Math.max(...x.map(Math.abs))<.12);
});
test('the original cheer retries after failed playback and is recorded only once after success',async()=>{
 globalThis.location={pathname:'/backgammon-online/match.html'};
 globalThis.document={hidden:false,addEventListener(){},documentElement:{dataset:{}}};
 const data=new Map();globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 let starts=0,fetches=0;
 class MockContext{
  state='running';sampleRate=48000;destination={};
  createBuffer(n,length,rate){const d=new Float32Array(length);return {numberOfChannels:n,length,sampleRate:rate,getChannelData:()=>d};}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
  createBufferSource(){return {buffer:null,connect(){},disconnect(){},start(){if(this.buffer?.length>1)starts++;}};}
  decodeAudioData(){return Promise.resolve(this.createBuffer(1,2000,48000));}
 }
 globalThis.AudioContext=MockContext;
 globalThis.fetch=async()=>{fetches++;if(fetches<=2)throw Error('temporary network issue');return {ok:true,arrayBuffer:async()=>new ArrayBuffer(100)};};
 const {playVictory,playDefeat}=await import('../backgammon-play/match-result.mjs');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(await playVictory(null,'won-room'),false);
 assert.equal(data.has('nardino-crowd-victory:won-room'),false);
 assert.equal(await playVictory(null,'won-room'),true);
 assert.equal(data.get('nardino-crowd-victory:won-room'),'1');
 assert.equal(starts,1);
 assert.equal(await playVictory(null,'won-room'),true);
 assert.equal(starts,1);
 assert.equal(await playDefeat(null,'lost-room'),true);
 assert.equal(starts,2);
});
