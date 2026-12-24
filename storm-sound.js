function attachStormSound(audio,{onMute=()=>{},frame}={}){
 const key='nardino-storm-sound';
 let enabled=true,started=false;
 audio.volume=1;
 audio.muted=false;
 try{localStorage.setItem(key,'on');}catch{}
 function play(){
  if(enabled&&audio.paused)void audio.play().catch(()=>{});
 }
 audio.addEventListener('playing',()=>{started=true;});
 const controls='button, a, input, select, textarea, label, details, nav, dialog, [role="button"], [role="link"], [role="menu"], [role="menuitem"]';
 function gesture(event){
  if(!enabled)return;
  if(!started){play();return;}
  if(event.type!=='click'||event.detail===0||event.composedPath().some(node=>node.matches?.(controls)))return;
  enabled=false;
  audio.pause();
  try{localStorage.setItem(key,'off');}catch{}
  onMute();
 }
 document.addEventListener('click',gesture,{capture:true});
 frame?.addEventListener('load',()=>{
  try{frame.contentDocument?.addEventListener('click',gesture,{capture:true});}catch{}
 });
 document.addEventListener('keydown',event=>{if(!event.repeat)play();});
 window.addEventListener('pagehide',()=>audio.pause());
 window.addEventListener('pageshow',event=>{if(event.persisted)play();});
 return play;
}
