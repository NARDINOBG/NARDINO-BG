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
let ctx, preview, previewGain, previewKey, previewToken=0;
const ready=new Map(),pending=new Map();
const TONES={
 matchRequest:[[523.25,0,.23,.10],[659.25,.14,.23,.10],[783.99,.28,.23,.10]],
 chessCheck:[[470,0,.095,.072]],
 chessMate:[[392,0,.17,.062],[330,.12,.32,.062]]
};
function synthesize(tones){
 const rate=ctx.sampleRate,length=Math.ceil(Math.max(...tones.map(([,on,len])=>on+len))*rate);
 const buffer=ctx.createBuffer(1,length,rate),samples=buffer.getChannelData(0);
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
function loadSample(k){
 if(ready.has(k))return Promise.resolve(ready.get(k));
 if(pending.has(k))return pending.get(k);
 if(!SOUND_KEYS.includes(k)||k==='chessMove'||!ctx)return Promise.resolve(null);
 if(k==='checkerHit'||k==='checkerBearOff'){const sample=checkerFoley(ctx,k);ready.set(k,sample);return Promise.resolve(sample);}
 if(TONES[k]){const sample=synthesize(TONES[k]);ready.set(k,sample);return Promise.resolve(sample);}
 const name=k==='intro'?'./intro-final/assets/impact.mp3':'./audio/foley/'+k+'.mp3';
 const work=fetch(new URL(name,import.meta.url)).then(r=>r.ok?r.arrayBuffer():null)
  .then(b=>b&&ctx.decodeAudioData(b)).then(b=>{if(b)ready.set(k,b);return b;})
  .catch(()=>null).finally(()=>pending.delete(k));
 pending.set(k,work);return work;
}
export const audioActive=()=>ctx?.state==='running';
export function prepareAudio(preload=true){
 if(!Audio)return Promise.resolve(false);
 try{
  if(!ctx){
   ctx=new Audio();
   if(preload)for(const k of SOUND_KEYS)if(k!=='intro'&&k!=='chessMove')void loadSample(k);
  }
  return ctx.state==='running'?Promise.resolve(true):ctx.resume().then(()=>ctx.state==='running').catch(()=>false);
 }catch{return Promise.resolve(false);}
}
function playBuffer(b,v,key){
 if(!b||ctx?.state!=='running'||v<=0)return;
 const source=ctx.createBufferSource(),out=ctx.createGain();
 source.buffer=b;out.gain.value=v;source.connect(out);out.connect(ctx.destination);
 if(key){preview=source;previewGain=out.gain;previewKey=key;}
 source.onended=()=>{if(preview===source){preview=null;previewGain=null;previewKey=null;}source.disconnect();out.disconnect();};
 source.start(0,0,key?Math.min(b.duration,2.7):b.duration);
 return source;
}
export function playCancellableGameSound(k){
 let source=null,cancelled=false;
 const stop=()=>{cancelled=true;if(source)try{source.stop();}catch{}};
 if(document.hidden||!ctx||!SOUND_KEYS.includes(k)||!volumePercent(k))return null;
 const started=performance.now();
 const start=clip=>{if(!cancelled&&!document.hidden)source=playBuffer(clip,volumePercent(k)/100,null);};
 if(ctx.state==='running'&&ready.has(k)){start(ready.get(k));return stop;}
 void Promise.all([prepareAudio(false),loadSample(k)]).then(([ok,clip])=>{
  if(ok&&performance.now()-started<380)start(clip);
 });
 return stop;
}
export function gameSound(k){void playCancellableGameSound(k);}
function clearPreview(){const s=preview;preview=null;previewGain=null;previewKey=null;if(s)try{s.stop();}catch{}}
export function stopPreview(){++previewToken;clearPreview();}
export async function previewSound(k,n,restart=true){
 const v=clamp(+n)/100;
 if(!v){stopPreview();return;}
 if(!restart&&preview&&previewKey===k){previewGain.value=v;return;}
 const token=++previewToken;clearPreview();
 if(!await prepareAudio()||token!==previewToken)return;
 const clip=await loadSample(k);
 if(token===previewToken)playBuffer(clip,v,k);
}
export function installGameAudio(){
 // Browser policies require one genuine gesture before any effect can play.
 for(const type of ['pointerdown','touchend','keydown','click'])document.addEventListener(type,prepareAudio,{capture:true,passive:true});
}
