import {renderDefeatSignal} from './defeat-signal.mjs?v=749';
import {checkerFoley} from "./checker-audio.mjs?v=hit-tray1";
export const SOUND_KEYS=['intro','dice','checker','checkerHit','checkerBearOff','matchRequest','victory','defeat','timerWarning'];
export const DEFAULTS=Object.freeze(Object.fromEntries(SOUND_KEYS.map(k=>[k,k==='intro'?9:50])));
const pref=k=>'nardino-sound-v1:'+k;
const cache=new Map();
const clamp=v=>Math.min(100,Math.max(0,Math.round(v)));
export const volumeGain=n=>clamp(Number(n)||0)/100;
export function volumePercent(k){
 try{const raw=localStorage.getItem(pref(k));if(raw===null&&k==='chessMove'&&localStorage.getItem('nardino-chess-sound')==='off')return 0;if(raw!==null&&raw.trim()!==''&&Number.isFinite(+raw))return clamp(+raw);}catch{}
 return cache.get(k)??DEFAULTS[k]??50;
}
export function saveVolume(k,n){
 if(!SOUND_KEYS.includes(k)||!Number.isFinite(+n))return;
 const v=clamp(+n);cache.set(k,v);
 try{localStorage.setItem(pref(k),String(v));}catch{}
 if(useLabMedia&&labNodes.has(k))queueScaledLabVolume(k,v);
}
const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
// Cache-busted imports can coexist on the same page. Keep one context and unlock
// handler so a gesture captured by one consumer also enables all the others.
const sharedKey=Symbol.for('nardino.audio.engine.v2');
const engine=globalThis[sharedKey]??=( {
 ctx:null, primed:false, preloaded:false, gestures:false,
 preview:null, previewGain:null, previewKey:null, previewToken:0,
 ready:new Map(), pending:new Map()
});
const {ready,pending}=engine;
const TONES={
 matchRequest:[[523.25,0,.23,.10],[659.25,.14,.23,.10],[783.99,.28,.23,.10]]
};
function synthesize(tones){
 const rate=engine.ctx.sampleRate,length=Math.ceil(Math.max(...tones.map(([,on,len])=>on+len))*rate);
 const buffer=engine.ctx.createBuffer(1,length,rate),samples=buffer.getChannelData(0);
 for(const [hz,on,len,peak] of tones){
  const start=Math.round(on*rate),end=Math.min(length,start+Math.round(len*rate)),attack=.013;
  for(let i=start;i<end;i++){
   const t=(i-start)/rate,env=t<attack?t/attack:Math.exp(-6*(t-attack)/(len-attack));
   samples[i]+=Math.sin(2*Math.PI*hz*t)*peak*env;
  }
 }
 let peak=0;
 for(const sample of samples)peak=Math.max(peak,Math.abs(sample));
 if(peak>0)for(let i=0;i<samples.length;i++)samples[i]*=.52/peak;
 return buffer;
}
// iOS WebAudio can run silently after an interruption; use media elements
// for the original Preview effects there, without changing the stored clips.
const useLabMedia=location.pathname.endsWith('/backgammon-board-lab.html')&&typeof globalThis.Audio==='function'&&
 (/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1));
const labNodes=new Map(),labScaleTimers=new Map();
let labLoading;
const labOn=()=>document.documentElement.dataset.labGameSound==='on';
function loadLabMedia(){
 if(!useLabMedia||labLoading)return;
 labLoading=import('./backgammon-play/tray-foley.mjs?v=84').then(({trayRecording,hitRecording,rollRecording})=>{
  for(const [key,url] of Object.entries({dice:'data:audio/mpeg;base64,'+rollRecording,
   checkerHit:'data:audio/mpeg;base64,'+hitRecording,checkerBearOff:'data:audio/wav;base64,'+trayRecording,
   checker:new URL('./audio/foley/checker.mp3',import.meta.url).href})){
   const node=new globalThis.Audio();node.preload='auto';node.src=url;labNodes.set(key,{node,url,originalURL:url,scaledPercent:100,loadingPercent:null,token:0,armed:false,priming:false});
   void prepareScaledLabVolume(key,volumePercent(key));
  }
 }).catch(()=>{labLoading=null;});
}
export function waitForPreviewMedia(){
 if(!useLabMedia)return null;
 loadLabMedia();
 return Promise.race([labLoading,new Promise(resolve=>setTimeout(resolve,650))]);
}
// 10 ms of silent PCM. Unlock each element inside the device's trusted touch;
// only after the silent play settles, switch it back to the same approved clip.
function armLabMedia(){
 if(!useLabMedia||!labOn())return;
 loadLabMedia();
 for(const slot of labNodes.values()){
  if(slot.armed||slot.priming)continue;
  const {node}=slot,token=++slot.token;
  slot.priming=true;
  node.src='data:audio/wav;base64,'+btoa('RIFF'+String.fromCharCode(196,0,0,0)+'WAVEfmt '+String.fromCharCode(16,0,0,0,1,0,1,0,64,31,0,0,128,62,0,0,2,0,16,0)+'data'+String.fromCharCode(160,0,0,0)+'\0'.repeat(160));
  const finish=ok=>{if(slot.token!==token)return;node.pause();node.src=slot.url;slot.priming=false;slot.armed=ok;};
  try{Promise.resolve(node.play()).then(()=>finish(true),()=>finish(false));}catch{finish(false);}
 }
}
export function stopPreviewGameSounds(rearm=false){
 for(const slot of labNodes.values()){
  ++slot.token;slot.node.pause();if(slot.priming){slot.priming=false;slot.node.src=slot.url;}
  if(rearm)slot.armed=false;
 }
}
// Encode the gain in the actual PCM samples, because mobile Safari may
// ignore HTMLMediaElement.volume. A 50% slider is then exactly 0.5 amplitude.
export function pcmScaledURL(buffer,volume){
 const channels=buffer.numberOfChannels,rate=buffer.sampleRate,frames=buffer.length;
 const bytes=new ArrayBuffer(44+frames*channels*2),view=new DataView(bytes);
 const word=(at,value)=>{for(let i=0;i<value.length;i++)view.setUint8(at+i,value.charCodeAt(i));};
 word(0,'RIFF');view.setUint32(4,bytes.byteLength-8,true);word(8,'WAVE');word(12,'fmt ');
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);
 view.setUint32(24,rate,true);view.setUint32(28,rate*channels*2,true);view.setUint16(32,channels*2,true);
 view.setUint16(34,16,true);word(36,'data');view.setUint32(40,frames*channels*2,true);
 const source=Array.from({length:channels},(_,c)=>buffer.getChannelData(c)),amp=volumeGain(volume);
 let offset=44;
 for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){view.setInt16(offset,Math.round(Math.max(-1,Math.min(1,source[c][i]*amp))*32767),true);offset+=2;}
 return URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
}
function queueScaledLabVolume(key,percent){
 clearTimeout(labScaleTimers.get(key));
 labScaleTimers.set(key,setTimeout(()=>{labScaleTimers.delete(key);void prepareScaledLabVolume(key,percent);},65));
}
async function prepareScaledLabVolume(key,percent){
 const slot=labNodes.get(key);
 if(!slot||slot.scaledPercent===percent||slot.loadingPercent===percent||!percent)return;
 slot.loadingPercent=percent;
 let url;
 try{
  if(percent===100)url=slot.originalURL;
  else{
   if(!engine.ctx&&Audio)engine.ctx=new Audio();
   const clip=await loadSample(key);if(!clip)return;
   url=pcmScaledURL(clip,percent);
  }
  if(volumePercent(key)!==percent){if(url!==slot.originalURL)URL.revokeObjectURL(url);return;}
  const old=slot.url;slot.url=url;slot.scaledPercent=percent;
  if(!slot.priming){slot.node.pause();slot.node.src=url;}
  if(old&&old!==slot.originalURL&&old!==url)URL.revokeObjectURL(old);
 }catch{if(url&&url!==slot.originalURL)URL.revokeObjectURL(url);}
 finally{if(slot.loadingPercent===percent)slot.loadingPercent=null;}
}
function playLabEffect(slot,volume,onBlocked){
 const {node,url}=slot,token=++slot.token;
 if(slot.priming){slot.priming=false;node.src=url;}
 const blocked=()=>{if(slot.token===token&&labOn()&&!document.hidden){slot.armed=false;onBlocked();}};
 try{node.currentTime=0;node.volume=1;Promise.resolve(node.play()).then(()=>{if(slot.token===token)slot.armed=true;},blocked);}
 catch{blocked();}
 return ()=>{if(slot.token===token){++slot.token;node.pause();}};
}
function warningSample(key){
 const rate=engine.ctx.sampleRate;
 if(key==='defeat'){
  const samples=renderDefeatSignal(rate),buffer=engine.ctx.createBuffer(1,samples.length,rate);
  buffer.getChannelData(0).set(samples);return buffer;
 }
 const len=.19,attack=.018,peak=.018,buffer=engine.ctx.createBuffer(1,Math.ceil(rate*.2),rate),data=buffer.getChannelData(0);
 for(let i=0;i<Math.ceil(len*rate);i++){
  const t=i/rate,env=t<attack?.0001*Math.pow(peak/.0001,t/attack):peak*Math.pow(.0001/peak,(t-attack)/(len-attack));
  data[i]=Math.sin(2*Math.PI*740*(i+1)/rate)*env;
 }
 return buffer;
}
function loadSample(k){
 if(k==='defeat'&&engine.ctx){
  const sample=engine.defeatCue749??=warningSample(k);
  ready.set(k,sample);return Promise.resolve(sample);
 }
 if(ready.has(k))return Promise.resolve(ready.get(k));
 if(pending.has(k))return pending.get(k);
 if(!SOUND_KEYS.includes(k)||k==='chessMove'||!engine.ctx)return Promise.resolve(null);
 if((k==='checkerBearOff'||k==='checkerHit'||k==='dice')&&location.pathname.endsWith('/backgammon-board-lab.html')){
  const work=import('./backgammon-play/tray-foley.mjs?v=84')
   .then(({trayRecording,hitRecording,rollRecording})=>engine.ctx.decodeAudioData(Uint8Array.from(atob(k==='dice'?rollRecording:k==='checkerHit'?hitRecording:trayRecording),c=>c.charCodeAt(0)).buffer))
   .catch(async()=>{
    if(k!=='dice')return checkerFoley(engine.ctx,k);
    const response=await fetch(new URL('./audio/foley/dice.mp3',import.meta.url));
    return response.ok?engine.ctx.decodeAudioData(await response.arrayBuffer()):null;
   })
   .then(sample=>{if(sample)ready.set(k,sample);return sample;})
   .catch(()=>null).finally(()=>pending.delete(k));
  pending.set(k,work);return work;
 }
 if(k==='checkerHit'||k==='checkerBearOff'){const sample=checkerFoley(engine.ctx,k);ready.set(k,sample);return Promise.resolve(sample);}
 if(TONES[k]){const sample=synthesize(TONES[k]);ready.set(k,sample);return Promise.resolve(sample);}
 if(k==='defeat'||k==='timerWarning'){const sample=warningSample(k);ready.set(k,sample);return Promise.resolve(sample);}
 const name=k==='intro'?'./intro-final/assets/impact.mp3':k==='victory'?'./audio/nardino-crowd-win.mp3':'./audio/foley/'+k+'.mp3';
 const work=fetch(new URL(name,import.meta.url)).then(r=>r.ok?r.arrayBuffer():null)
  .then(b=>b&&engine.ctx.decodeAudioData(b)).then(b=>{if(b)ready.set(k,b);return b;})
  .catch(()=>null).finally(()=>pending.delete(k));
 pending.set(k,work);return work;
}
export function warmGameSounds(keys){
 if(!Audio)return;
 try{if(!engine.ctx)engine.ctx=new Audio();for(const key of keys)void loadSample(key);}catch{}
}
export const audioActive=()=>engine.ctx?.state==='running';
export function prepareAudio(preload=true){
 if(!Audio)return Promise.resolve(false);
 try{
  if(!engine.ctx)engine.ctx=new Audio();
  const context=engine.ctx;
  // Do both calls in the trusted event's call stack; an await before resume
  // can lose Safari's user activation, particularly on touchscreens.
  const allowed=context.state==='running'?Promise.resolve(true):
   Promise.resolve(context.resume()).then(()=>context.state==='running',()=>false);
  if(!engine.primed&&globalThis.navigator?.userActivation?.isActive!==false){
   const source=context.createBufferSource();
   source.buffer=context.createBuffer(1,1,context.sampleRate);
   source.connect(context.destination);
   source.onended=()=>source.disconnect();
   source.start();
   engine.primed=true;
  }
  if(preload&&!engine.preloaded){
   engine.preloaded=true;
   for(const k of SOUND_KEYS)if(k!=='intro'&&k!=='chessMove')void loadSample(k);
  }
  return allowed;
 }catch{return Promise.resolve(false);}
}
function playBuffer(b,v,key){
 if(!b||engine.ctx?.state!=='running'||v<=0)return;
 const source=engine.ctx.createBufferSource(),out=engine.ctx.createGain();
 source.buffer=b;out.gain.value=v;source.connect(out);out.connect(engine.ctx.destination);
 if(key){engine.preview=source;engine.previewGain=out.gain;engine.previewKey=key;}
 source.onended=()=>{if(engine.preview===source){engine.preview=null;engine.previewGain=null;engine.previewKey=null;}source.disconnect();out.disconnect();};
 source.start(0,0,key?Math.min(b.duration,2.7):b.duration);
 return source;
}
export function playCancellableGameSound(k,maxDelayMs=3000){
 const isLab=location.pathname.endsWith('/backgammon-board-lab.html');
 const soundVolume=()=>volumePercent(k);
 const muted=()=>isLab&&document.documentElement.dataset.labGameSound==='off';
 if(document.hidden||muted()||!SOUND_KEYS.includes(k)||!soundVolume())return null;
 const slot=labNodes.get(k);
 if(slot){
  const percent=soundVolume();
  if(slot.scaledPercent!==percent){void prepareScaledLabVolume(k,percent);return playThroughContext(k,soundVolume,muted,maxDelayMs);}
  let stopFallback=null;
  const stopMedia=playLabEffect(slot,volumeGain(percent),()=>{stopFallback=playThroughContext(k,soundVolume,muted,maxDelayMs);});
  return ()=>{stopMedia();stopFallback?.();};
 }
 return playThroughContext(k,soundVolume,muted,maxDelayMs);
}
function playThroughContext(k,soundVolume,muted,maxDelayMs){
 let source=null,cancelled=false;
 const stop=()=>{cancelled=true;if(source)try{source.stop();}catch{}};
 const started=performance.now();
 const start=clip=>{if(!cancelled&&!document.hidden&&!muted())source=playBuffer(clip,volumeGain(soundVolume()),null);};
 if(engine.ctx?.state==='running'&&ready.has(k)){start(ready.get(k));return stop;}
 const allowed=prepareAudio(false);
 if(!engine.ctx)return null;
 // Cold MP3 fetch/decode can legitimately take longer than 380ms. Alerts are
 // synthesized locally and can still be stopped immediately by their caller.
 void Promise.all([allowed,loadSample(k)]).then(([ok,clip])=>{
  if(ok&&performance.now()-started<maxDelayMs)start(clip);
 });
 return stop;
}
// Result sounds must use the same frame/context that was unlocked by trusted
// game touches. Keep a media fallback for browsers that interrupt WebAudio.
function primeResultMedia(){
 if(typeof globalThis.Audio!=='function'||engine.resultMediaArmed||engine.resultMediaPriming||engine.resultMediaURL)return;
 const node=engine.resultMedia??=new globalThis.Audio();
 engine.resultMediaPriming=true;
 const generation=engine.resultMediaGeneration??0;
 node.src='data:audio/wav;base64,'+btoa('RIFF'+String.fromCharCode(196,0,0,0)+'WAVEfmt '+String.fromCharCode(16,0,0,0,1,0,1,0,64,31,0,0,128,62,0,0,2,0,16,0)+'data'+String.fromCharCode(160,0,0,0)+'\0'.repeat(160));
 const finish=ok=>{engine.resultMediaPriming=false;if((engine.resultMediaGeneration??0)!==generation)return;node.pause();engine.resultMediaArmed=ok;};
 try{Promise.resolve(node.play()).then(()=>finish(true),()=>finish(false));}catch{finish(false);}
}
export function installResultAudio(){
 if(engine.resultGestures||!Audio)return;
 engine.resultGestures=true;
 const prime=event=>{if(event.isTrusted){void prepareAudio(false);warmGameSounds(['victory','defeat']);primeResultMedia();}};
 for(const type of ['pointerdown','pointerup','touchend','keydown','click'])document.addEventListener(type,prime,{capture:true,passive:true});
 // Fetch/decode the original cheer before the result appears; no duplicate fetch.
 warmGameSounds(['victory','defeat']);
}
export async function playResultClip(key,preferredContext){
 const percent=volumePercent(key);
 if(!percent)return true; // intentional silent setting
 if(document.hidden||!['victory','defeat'].includes(key))return false;
 try{
  if(!engine.ctx&&Audio)engine.ctx=preferredContext||new Audio();
  const resume=prepareAudio(false);
  let loadTimer;
  const clip=await Promise.race([loadSample(key),new Promise(resolve=>{loadTimer=setTimeout(()=>resolve(null),2200);})]).finally(()=>clearTimeout(loadTimer));
  if(!clip||document.hidden)return false;
  await Promise.race([resume,new Promise(resolve=>setTimeout(resolve,650))]);
  const context=engine.ctx?.state==='running'?engine.ctx:preferredContext?.state==='running'?preferredContext:null;
  if(context){
   try{
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=clip;gain.gain.value=volumeGain(percent);
    source.connect(gain);gain.connect(context.destination);
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start();return true;
   }catch{}
  }
  if(typeof globalThis.Audio!=='function')return false;
  const player=engine.resultMedia??=new globalThis.Audio();
  engine.resultMediaGeneration=(engine.resultMediaGeneration??0)+1;
  if(engine.resultMediaURL)URL.revokeObjectURL(engine.resultMediaURL);
  const url=pcmScaledURL(clip,percent);engine.resultMediaURL=url;
  const release=()=>{if(engine.resultMediaURL===url){URL.revokeObjectURL(url);engine.resultMediaURL=null;}};
  player.onended=release;player.onerror=release;
  player.src=url;player.volume=1;player.currentTime=0;
  let mediaTimer;
  try{
   await Promise.race([Promise.resolve(player.play()),new Promise((_,reject)=>{mediaTimer=setTimeout(()=>reject(new Error('audio start timeout')),1000);})]);
   engine.resultMediaArmed=true;return true;
  }catch{try{player.pause();}catch{}release();return false;}
  finally{clearTimeout(mediaTimer);}
 }catch{return false;}
}
export function gameSound(k){void playCancellableGameSound(k);}
export function gameSoundInSync(k){void playCancellableGameSound(k,120);}
function clearPreview(){const s=engine.preview;engine.preview=null;engine.previewGain=null;engine.previewKey=null;if(s)try{s.stop();}catch{}}
export function stopPreview(){++engine.previewToken;clearPreview();}
export async function previewSound(k,n,restart=true){
 const v=volumeGain(n);
 if(!v){stopPreview();return;}
 if(!restart&&engine.preview&&engine.previewKey===k){engine.previewGain.value=v;return;}
 const token=++engine.previewToken;clearPreview();
 if(!await prepareAudio()||token!==engine.previewToken)return;
 const clip=await loadSample(k);
 if(token===engine.previewToken)playBuffer(clip,v,k);
}
export function installGameAudio(){
 if(engine.gestures)return;
 engine.gestures=true;
 loadLabMedia();
 if(useLabMedia){
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPreviewGameSounds(true);});
  globalThis.addEventListener('pageshow',e=>{if(e.persisted)stopPreviewGameSounds(true);});
 }
 const prime=event=>{if(event.isTrusted){armLabMedia();void prepareAudio(true);}};
 for(const type of ['pointerdown','pointerup','touchend','keydown','click'])
  document.addEventListener(type,prime,{capture:true,passive:true});
}