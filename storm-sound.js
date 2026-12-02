function attachStormSound(audio,button,{ready=false,onMute=()=>{}}={}){
 const key='nardino-storm-sound';
 let enabled=true,rainReady=ready,fadeFrame;
 try{enabled=localStorage.getItem(key)!=='off';}catch{}
 audio.volume=ready?1:0;
 audio.muted=!ready;

 function display(){
  const name=document.documentElement.lang==='fa'?'صدای سایت':'Site sound';
  button.setAttribute('aria-label',name);
  button.setAttribute('aria-pressed',String(enabled));
  button.title=name;
  button.querySelector('[data-sound-icon]').textContent=enabled?'🔊':'🔇';
 }
 function play(){
  if(enabled&&audio.paused)void audio.play().catch(display);
 }
 function start(){
  if(rainReady){play();return;}
  rainReady=true;
  audio.muted=false;
  play();
  const began=performance.now();
  function fade(now){
   audio.volume=Math.min(1,(now-began)/1050);
   if(audio.volume<1)fadeFrame=requestAnimationFrame(fade);
  }
  fadeFrame=requestAnimationFrame(fade);
 }
 button.addEventListener('click',()=>{
  enabled=!enabled;
  if(enabled){audio.muted=!rainReady;play();}
  else {audio.pause();onMute();}
  try{localStorage.setItem(key,enabled?'on':'off');}catch{}
  display();
 });
 // Retry when a browser requires interaction before playing sound.
 document.addEventListener('pointerup',event=>{
  if(!event.composedPath().includes(button))play();
 },{passive:true});
 document.addEventListener('keydown',event=>{
  if(!event.repeat&&!event.composedPath().includes(button))play();
 });
 document.addEventListener('languagechange',display);
 window.addEventListener('pagehide',()=>{
  cancelAnimationFrame(fadeFrame);
  audio.pause();
 });
 window.addEventListener('pageshow',event=>{
  if(event.persisted)location.reload();
 });
 display();
 return start;
}
