import {joinAlarmPreviewSource} from './backgammon-online/join-media-alarm.mjs?v=534';
import {trayRecording,hitRecording,rollRecording} from './backgammon-play/tray-foley.mjs?v=84';

export function createMacSoundPreview(){
 if(typeof globalThis.Audio!=='function')return null;
 const assets={
  intro:new URL('./intro-final/assets/impact.mp3',import.meta.url).href,
  victory:new URL('./audio/nardino-crowd-win.mp3',import.meta.url).href,
  matchRequest:joinAlarmPreviewSource(100),
  dice:'data:audio/mpeg;base64,'+rollRecording,
  checker:new URL('./audio/foley/checker.mp3',import.meta.url).href,
  checkerHit:'data:audio/mpeg;base64,'+hitRecording,
  checkerBearOff:'data:audio/wav;base64,'+trayRecording
 };
 const clips=new Map();
 let current=null,revision=0,cap=0;
 for(const [key,url] of Object.entries(assets)){
  const clip=new globalThis.Audio();
  clip.preload='auto';clip.src=url;
  clips.set(key,clip);
 }
 function stop(){
  ++revision;clearTimeout(cap);cap=0;
  current?.pause();current=null;
 }
 function play(key,percent,fallback){
  const clip=clips.get(key),volume=Math.max(0,Math.min(100,percent))/100;
  if(!volume){stop();return;}if(!clip){stop();fallback?.();return;}
  // While the slider is moving, adjust the already playing sample instead of
  // repeatedly restarting it. When it finishes the next deliberate change plays it again.
  if(current===clip&&!clip.paused&&!clip.ended){clip.volume=volume;return;}
  stop();current=clip;const token=revision;
  const failed=()=>{
   if(token!==revision)return;
   current=null;fallback?.();
  };
  try{
   clip.volume=volume;clip.currentTime=0;
   // Called directly from input/change; Safari can reject a play deferred behind a fetch.
   Promise.resolve(clip.play()).then(()=>{
    if(token!==revision)return;
    if(key==='intro')cap=setTimeout(()=>{if(token===revision)stop();},2700);
   },failed);
  }catch{failed();}
 }
 return {play,stop};
}
