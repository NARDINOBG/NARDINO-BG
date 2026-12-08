function attachStormSound(audio,{ready=false,onMute=()=>{},frame}={}){
 const key='nardino-storm-sound';
 let enabled=true,rainReady=ready,fadeFrame;
 function restorePreference(){
  try{enabled=localStorage.getItem(key)!=='off';}catch{}
 }
 restorePreference();
 audio.volume=ready?1:0;
 audio.muted=!ready;

 function play(){
  if(enabled&&audio.paused)void audio.play().catch(()=>{});
 }
 function start(){
  if(rainReady){play();return;}
  rainReady=true;
  audio.muted=false;
  play();
  const began=performance.now();
  function fade(now){
   audio.volume=Math.max(0,Math.min(1,(now-began)/1050));
   if(audio.volume<1)fadeFrame=requestAnimationFrame(fade);
  }
  fadeFrame=requestAnimationFrame(fade);
 }
 const controls='button, a, input, select, textarea, label, details, nav, dialog, [role="button"], [role="link"], [role="menu"], [role="menuitem"]';
 function toggle(event){
  if(event.detail===0||event.composedPath().some(node=>node.matches?.(controls)))return;
  enabled=!enabled;
  if(enabled){audio.muted=!rainReady;play();}
  else {audio.pause();onMute();}
  try{localStorage.setItem(key,enabled?'on':'off');}catch{}
 }
 document.addEventListener('click',toggle,{capture:true});
 frame?.addEventListener('load',()=>{
  frame.contentDocument?.addEventListener('click',toggle,{capture:true});
 });
 document.addEventListener('keydown',event=>{if(!event.repeat)play();});
 window.addEventListener('pagehide',()=>{
  cancelAnimationFrame(fadeFrame);
  audio.pause();
 });
 window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  restorePreference();
  if(rainReady)audio.volume=1;
  play();
 });
 return start;
}
