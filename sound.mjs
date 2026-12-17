import {prepareAudio,gameSound} from './audio-settings.mjs?v=sound-menu-1';
import {t} from './language.mjs?v=academy-locale';
export function tableSound(control){
 const preference='nardino-hokm-muted';
 let muted=false, audio, output;
 try{muted=localStorage.getItem(preference)==='true';}catch{}

 function paint(){
  control.setAttribute('aria-pressed',String(!muted));
  control.textContent=muted?'🔇':'🔊';
  control.title=muted?t("روشن کردن صدای بازی"):t("قطع صدای بازی");
 }
 function unlock(){
  if(muted)return;
  void prepareAudio();
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   if(!audio){
    audio=new Audio();
    output=audio.createGain();
    output.connect(audio.destination);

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
 document.addEventListener('pointerdown',unlock,{capture:true,passive:true});
 document.addEventListener('pointerup',unlock,{capture:true,passive:true});
 document.addEventListener('keydown',unlock,true);
 document.addEventListener('click',unlock,true);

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
 return {
  pull:()=>{if(!muted)gameSound('cards');},
  effect:key=>{if(!muted)gameSound(key);},
  handPoint:()=>{if(!muted)gameSound('handScore');},
  clock:seconds=>tone(880+(3-seconds)*130,.18,.16,.012)
 };
}
