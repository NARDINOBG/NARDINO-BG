import {volumePercent,saveVolume} from '../audio-settings.mjs?v=chess5';

let context=null,activePreview=[],previewRequest=0,lastPreview=-Infinity;
const Constructor=globalThis.AudioContext||globalThis.webkitAudioContext;
export async function prepareSound(){
 if(!Constructor||volumePercent('chessMove')===0)return false;
 try{
  context??=new Constructor();
  if(context.state!=='running')await context.resume();
  if(context.state==='running')document.dispatchEvent(new Event('chesssoundchange'));
  return context.state==='running';
 }catch{return false;}
}
export function installChessAudio(){
 for(const name of ['pointerdown','touchend','keydown','click']){
  document.addEventListener(name,prepareSound,{capture:true,passive:true});
 }
}
function notes(volume,count=1){
 const oscillators=[],start=context.currentTime+.015;
 for(let i=0;i<Math.min(4,Math.max(1,count));i++){
  for(const [j,hz] of [660,880,1046.5].entries()){
   const t=start+i*.42+j*.085,osc=context.createOscillator(),gain=context.createGain();
   osc.type='sine';osc.frequency.setValueAtTime(hz,t);
   const floor=Math.min(.001,.02*volume);
   gain.gain.setValueAtTime(floor,t);gain.gain.exponentialRampToValueAtTime(.055*volume,t+.009);
   gain.gain.exponentialRampToValueAtTime(floor,t+.16);
   osc.connect(gain).connect(context.destination);
   osc.onended=()=>{osc.disconnect();gain.disconnect();};
   osc.start(t);osc.stop(t+.18);oscillators.push(osc);
  }
 }
 return oscillators;
}
export function stopChessPreview(){
 previewRequest++;
 for(const osc of activePreview){try{osc.stop();}catch{}}
 activePreview=[];
}
export async function previewMoveSound(restart=true){
 if(!volumePercent('chessMove')){stopChessPreview();return;}
 if(!restart&&performance.now()-lastPreview<180)return;
 stopChessPreview();const request=previewRequest;lastPreview=performance.now();
 if(await prepareSound()&&request===previewRequest&&!document.hidden){
  const volume=volumePercent('chessMove')/100;
  if(volume)activePreview=notes(volume);
 }
}
export function playMoveSound(count=1){
 const volume=volumePercent('chessMove')/100;
 if(volume&&context?.state==='running'&&!document.hidden)notes(volume,count);
}

// Keep older cached clients compatible; the new board only uses the shared Sounds settings.
export const soundEnabled=()=>volumePercent('chessMove')>0;
export const soundActive=()=>context?.state==='running';
export function toggleSound(){
 saveVolume('chessMove',soundEnabled()?0:100);
 if(soundEnabled())void prepareSound();
 document.dispatchEvent(new Event('chesssoundchange'));
}

// Original soft synthesized alerts; use the existing Chess sound volume/mute.
export function playPositionSound(kind){
 const volume=volumePercent('chessMove')/100;
 if(!volume||context?.state!=='running'||document.hidden)return;
 const tones=kind==='mate'?[[392,0,.17],[330,.12,.32]]:[[470,0,.095]];
 for(const [hz,offset,length] of tones){
  const start=context.currentTime+.01+offset,osc=context.createOscillator(),gain=context.createGain();
  osc.type='sine';osc.frequency.setValueAtTime(hz,start);
  const floor=.0001,peak=(kind==='mate'?.062:.072)*volume;
  gain.gain.setValueAtTime(floor,start);
  gain.gain.exponentialRampToValueAtTime(Math.max(floor,peak),start+.011);
  gain.gain.exponentialRampToValueAtTime(floor,start+length);
  osc.connect(gain).connect(context.destination);
  osc.onended=()=>{osc.disconnect();gain.disconnect();};
  osc.start(start);osc.stop(start+length+.008);
 }
}
