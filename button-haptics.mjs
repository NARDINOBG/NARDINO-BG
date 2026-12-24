// A short visible press on any platform; hardware feedback only when the browser exposes it.
if(!document.documentElement.hasAttribute('data-nardino-button-haptics')){
 document.documentElement.setAttribute('data-nardino-button-haptics','');
 const visual='button,input[type="button"],input[type="submit"],input[type="checkbox"],input[type="radio"],[role="button"],a.bg-choice,a.lab-entry-mode,a.choice-open,a.choice-art';
 const play='.checker:not(.checker-ghost),.spot,[data-point],#dice button,[data-die],.dice-demo';
 const style=document.createElement('style');
 style.textContent='[data-nardino-button-pressed]{filter:brightness(1.16);scale:.985}';
 document.head.append(style);
 let pressed=null,lastPulse=-Infinity,lastTouch=null;
 const isReal=event=>event.isTrusted&&!document.hidden;
 const usable=node=>node&&!node.matches(':disabled,[aria-disabled="true"]')&&!node.closest('[inert],[aria-hidden="true"],[hidden]');
 const get=(event,selector)=>event.composedPath().find(node=>node.matches?.(selector));
 const pulse=event=>{
  if(!isReal(event)||event.pointerType==='mouse'||typeof navigator.vibrate!=='function')return;
  const now=performance.now();if(now-lastPulse<70)return;
  lastPulse=now;try{navigator.vibrate(10);}catch{}
 };
 function clear(keepVisible=false){
  if(!pressed)return;
  const old=pressed;pressed=null;
  const remove=()=>{if(pressed?.visual!==old.visual)old.visual?.removeAttribute('data-nardino-button-pressed');};
  if(keepVisible)setTimeout(remove,Math.max(0,125-(performance.now()-old.started)));
  else remove();
 }
 window.addEventListener('pointerdown',event=>{
  if(!isReal(event)||event.isPrimary===false||event.button!==0)return;
  clear();
  const target=get(event,visual),piece=get(event,play);
  const display=usable(target)?target:null;
  if(!display&&!usable(piece))return;
  pressed={pointer:event.pointerId,visual:display,gameControl:usable(piece),x:event.clientX,y:event.clientY,moved:false,started:performance.now()};
  display?.setAttribute('data-nardino-button-pressed','');
 },true);
 function movedFromStart(event){
  return Math.hypot(event.clientX-pressed.x,event.clientY-pressed.y)>12;
 }
 window.addEventListener('pointermove',event=>{
  if(pressed?.pointer===event.pointerId&&movedFromStart(event))pressed.moved=true;
 },{capture:true,passive:true});
 window.addEventListener('pointerup',event=>{
  if(pressed?.pointer!==event.pointerId)return;
  const button=pressed.visual;
  const tap=usable(button)&&!pressed.moved&&!movedFromStart(event)&&get(event,visual)===button;
  if(button&&event.pointerType!=='mouse')lastTouch={button,at:performance.now()};
  // A direct tap pulses at release, before the later click or menu transition.
  if(pressed.gameControl||tap)pulse(event);
  clear(true);
 },true);
 window.addEventListener('pointercancel',()=>clear(),true);
 window.addEventListener('pagehide',()=>clear());
 document.addEventListener('click',event=>{
  if(!isReal(event)||event.detail===0)return;
  const target=get(event,visual+','+play);
  if(!usable(target))return;
  if(lastTouch?.button===target&&performance.now()-lastTouch.at<550)return;
  pulse(event);
 },true);
}
