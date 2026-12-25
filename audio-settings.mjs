import {checkerFoley} from "./checker-audio.mjs?v=hit-tray1";
export const SOUND_KEYS=['intro','dice','checker','checkerHit','checkerBearOff','cards','cardPlay','cardCollect','handScore','chipPlace','chipAllIn','chipCollect','pokerCheck','pokerFold','chessMove','chessCheck','chessMate','matchRequest'];
export const DEFAULTS=Object.freeze(Object.fromEntries(SOUND_KEYS.map(k=>[k,20])));
const pref=k=>'nardino-sound-v1:'+k;
const cache=new Map();
const clamp=v=>Math.min(100,Math.max(0,Math.round(v)));
export function volumePercent(k){
 try{const raw=localStorage.getItem(pref(k));if(raw===null&&k==='chessMove'&&localStorage.getItem('nardino-chess-sound')==='off')return 0;if(raw!==null&&raw.trim()!==''&&Number.isFinite(+raw))return clamp(+raw);}catch{}
 return cache.get(k)??DEFAULTS[k]??20;
}
export function saveVolume(k,n){
 if(!SOUND_KEYS.includes(k)||!Number.isFinite(+n))return;
 const v=clamp(+n);cache.set(k,v);
 try{localStorage.setItem(pref(k),String(v));}catch{}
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
 matchRequest:[[523.25,0,.23,.10],[659.25,.14,.23,.10],[783.99,.28,.23,.10]],
 chessCheck:[[470,0,.095,.072]],
 chessMate:[[392,0,.17,.062],[330,.12,.32,.062]]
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
const labNodes=new Map();
let labLoading;
const labOn=()=>document.documentElement.dataset.labGameSound==='on';
function loadLabMedia(){
 if(!useLabMedia||labLoading)return;
 labLoading=import('./backgammon-play/tray-foley.mjs?v=84').then(({trayRecording,hitRecording,rollRecording})=>{
  for(const [key,url] of Object.entries({dice:'data:audio/mpeg;base64,'+rollRecording,
   checkerHit:'data:audio/mpeg;base64,'+hitRecording,checkerBearOff:'data:audio/wav;base64,'+trayRecording,
   checker:new URL('./audio/foley/checker.mp3',import.meta.url).href})){
   const node=new globalThis.Audio();node.preload='auto';node.src=url;labNodes.set(key,{node,url,token:0,armed:false,priming:false});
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
  const {node,url}=slot,token=++slot.token;
  slot.priming=true;
  node.src='data:audio/wav;base64,'+btoa('RIFF'+String.fromCharCode(196,0,0,0)+'WAVEfmt '+String.fromCharCode(16,0,0,0,1,0,1,0,64,31,0,0,128,62,0,0,2,0,16,0)+'data'+String.fromCharCode(160,0,0,0)+'\0'.repeat(160));
  const finish=ok=>{if(slot.token!==token)return;node.pause();node.src=url;slot.priming=false;slot.armed=ok;};
  try{Promise.resolve(node.play()).then(()=>finish(true),()=>finish(false));}catch{finish(false);}
 }
}
export function stopPreviewGameSounds(rearm=false){
 for(const slot of labNodes.values()){
  ++slot.token;slot.node.pause();if(slot.priming){slot.priming=false;slot.node.src=slot.url;}
  if(rearm)slot.armed=false;
 }
}
function playLabEffect(slot,volume,onBlocked){
 const {node,url}=slot,token=++slot.token;
 if(slot.priming){slot.priming=false;node.src=url;}
 const blocked=()=>{if(slot.token===token&&labOn()&&!document.hidden){slot.armed=false;onBlocked();}};
 try{node.currentTime=0;node.volume=volume;Promise.resolve(node.play()).then(()=>{if(slot.token===token)slot.armed=true;},blocked);}
 catch{blocked();}
 return ()=>{if(slot.token===token){++slot.token;node.pause();}};
}
function loadSample(k){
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
 const name=k==='intro'?'./intro-final/assets/impact.mp3':'./audio/foley/'+k+'.mp3';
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
 const soundVolume=()=>{const current=volumePercent(k);return isLab&&document.documentElement.dataset.labGameSound==='on'&&!current?(DEFAULTS[k]??20):current;};
 const muted=()=>isLab&&document.documentElement.dataset.labGameSound==='off';
 if(document.hidden||muted()||!SOUND_KEYS.includes(k)||!soundVolume())return null;
 const slot=labNodes.get(k);
 if(slot){
  let stopFallback=null;
  const stopMedia=playLabEffect(slot,soundVolume()/100,()=>{stopFallback=playThroughContext(k,soundVolume,muted,maxDelayMs);});
  return ()=>{stopMedia();stopFallback?.();};
 }
 return playThroughContext(k,soundVolume,muted,maxDelayMs);
}
function playThroughContext(k,soundVolume,muted,maxDelayMs){
 let source=null,cancelled=false;
 const stop=()=>{cancelled=true;if(source)try{source.stop();}catch{}};
 const started=performance.now();
 const start=clip=>{if(!cancelled&&!document.hidden&&!muted())source=playBuffer(clip,soundVolume()/100,null);};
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
export function gameSound(k){void playCancellableGameSound(k);}
export function gameSoundInSync(k){void playCancellableGameSound(k,120);}
function clearPreview(){const s=engine.preview;engine.preview=null;engine.previewGain=null;engine.previewKey=null;if(s)try{s.stop();}catch{}}
export function stopPreview(){++engine.previewToken;clearPreview();}
export async function previewSound(k,n,restart=true){
 const v=clamp(+n)/100;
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
