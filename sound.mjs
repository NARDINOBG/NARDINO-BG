import {t} from './language.mjs?v=academy-locale';
export function tableSound(control){
 const preference='nardino-hokm-muted';
 let muted=false, audio, output, noise;
 let pullClip;
 const pullFile=fetch(new URL('./audio/card-pull.mp3',import.meta.url))
  .then(response=>response.ok?response.arrayBuffer():null)
  .catch(()=>null);
 try{muted=localStorage.getItem(preference)==='true';}catch{}

 function paint(){
  control.setAttribute('aria-pressed',String(!muted));
  control.textContent=muted?'🔇':'🔊';
  control.title=muted?t("روشن کردن صدای بازی"):t("قطع صدای بازی");
 }
 function unlock(){
  if(muted)return;
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   if(!audio){
    audio=new Audio();
    output=audio.createGain();
    output.connect(audio.destination);
    pullFile.then(async bytes=>{
     if(bytes)pullClip=await audio.decodeAudioData(bytes);
    }).catch(()=>{});
    noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.24),audio.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
   }
   if(audio.state!=='running')audio.resume().catch(()=>{});
  }catch{}
 }
 control.onclick=()=>{
  muted=!muted;
  if(output)output.gain.value=muted?0:1;
  try{localStorage.setItem(preference,String(muted));}catch{}
  paint();
  unlock();
 };
 paint();
 document.addEventListener('languagechange',paint);
 document.addEventListener('pointerup',unlock);
 document.addEventListener('keydown',unlock);
 document.addEventListener('click',unlock);

 function start(){
  return !muted&&audio?.state==='running'?audio.currentTime:null;
 }
 function envelope(now,attack,length,volume,hold=0){
  const gain=audio.createGain();
  gain.gain.setValueAtTime(.0001,now);
  gain.gain.exponentialRampToValueAtTime(volume,now+attack);
  if(hold)gain.gain.setValueAtTime(volume,now+attack+hold);
  gain.gain.exponentialRampToValueAtTime(.0001,now+length);
  gain.connect(output);
  return gain;
 }
 function paper({pitch,end=pitch,volume,length,attack=.004}){
  const now=start();
  if(now===null)return;
  const source=audio.createBufferSource(), filter=audio.createBiquadFilter();
  source.buffer=noise;
  filter.type='bandpass';
  filter.Q.value=.8;
  filter.frequency.setValueAtTime(pitch,now);
  filter.frequency.exponentialRampToValueAtTime(end,now+length);
  source.connect(filter);
  filter.connect(envelope(now,attack,length,volume));
  source.start(now,Math.random()*.06);
  source.stop(now+length);
 }
 function tone(pitch,length,volume,attack,hold){
  const now=start();
  if(now===null)return;
  const source=audio.createOscillator();
  source.type='sine';
  source.frequency.value=pitch;
  source.connect(envelope(now,attack,length,volume,hold));
  source.start(now);
  source.stop(now+length);
 }
 function pull(){
  const now=start();
  if(now===null)return;
  if(!pullClip){
   paper({pitch:2900,end:1000,length:.105,attack:.012,volume:.23});
   return;
  }
  const source=audio.createBufferSource();
  source.buffer=pullClip;
  source.connect(output);
  source.start(now);
 }
 return {
  pull,
  handPoint:()=>tone(523.25,.88,.10,.035,.27),
  clock:seconds=>tone(880+(3-seconds)*130,.18,.16,.012)
 };
}
