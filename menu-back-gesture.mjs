// Route scoped gestures to the existing Back action without taking over a game.
export function bindMenuBack({canBack,goBack,isLandscape,mac=false,safeLeft=()=>0,layer}){
 const interactive='button,a,input,select,textarea,[role="button"],[contenteditable],nardino-logo';
 const isInteractive=e=>e.target instanceof Element&&e.target.closest(interactive);
 let touch=null;
 const invoke=()=>{if(!canBack())return false;goBack();return true;};
 window.addEventListener('touchstart',event=>{
  touch=null;
  if(!canBack()||event.touches.length!==1||!event.cancelable||isInteractive(event))return;
  const t=event.touches[0],wide=isLandscape();
  const startLeft=window.visualViewport?.offsetLeft||0;
  const range=wide?Math.min(108,30+Math.max(0,safeLeft())):24;
  if(t.clientX<startLeft||t.clientX>startLeft+range)return;
  touch={id:t.identifier,x:t.clientX,y:t.clientY,route:location.href,wide};
  event.preventDefault();
 },{capture:true,passive:false});
 function recognized(t,g,early){
  const dx=t.clientX-g.x,dy=Math.abs(t.clientY-g.y);
  return dx>=(early?36:56)&&dx>dy*1.55;
 }
 window.addEventListener('touchmove',event=>{
  const g=touch;
  if(!g)return;
  if(event.touches.length!==1||g.route!==location.href||!canBack()){touch=null;return;}
  const t=event.touches[0];
  if(t.identifier!==g.id){touch=null;return;}
  const dx=t.clientX-g.x,dy=Math.abs(t.clientY-g.y);
  if(g.wide&&(dx<-9||(dy>20&&dy>Math.abs(dx)*1.22))){touch=null;return;}
  if(event.cancelable)event.preventDefault();
  if(g.wide&&recognized(t,g,true)){touch=null;invoke();}
 },{capture:true,passive:false});
 window.addEventListener('touchend',event=>{
  const g=touch;touch=null;
  if(!g||g.route!==location.href||!canBack())return;
  const t=Array.from(event.changedTouches).find(v=>v.identifier===g.id);
  if(t&&recognized(t,g,false))invoke();
 },{capture:true,passive:true});
 window.addEventListener('touchcancel',()=>{touch=null;},{capture:true,passive:true});
 if(!mac)return;
 let burst={x:0,y:0,last:-Infinity,used:false,route:''};
 function scrollableX(target){
  for(let el=target;el&&el!==layer;el=el.parentElement){
   if(el.scrollWidth>el.clientWidth+4&&/^(auto|scroll)$/.test(getComputedStyle(el).overflowX))return true;
  }
  return false;
 }
 window.addEventListener('wheel',e=>{
  const now=performance.now();
  if(now-burst.last>260)burst={x:0,y:0,last:now,used:false,route:location.href};
  burst.last=now;
  if(burst.used||burst.route!==location.href||!canBack()||!e.cancelable||e.ctrlKey||e.metaKey||e.shiftKey||e.deltaMode!==0)return;
  if(!(e.target instanceof Element)||!layer.contains(e.target)||e.target.closest('input,textarea,select,[contenteditable]')||scrollableX(e.target))return;
  const dx=-e.deltaX,dy=Math.abs(e.deltaY);
  // Leave vertical scrolling and deliberate forward gestures untouched.
  if(dx<=0||dx<dy*1.4){burst.x=0;burst.y=0;return;}
  e.preventDefault();burst.x+=dx;burst.y+=dy;
  if(burst.x>=62&&burst.x>burst.y*1.6){burst.used=true;invoke();}
 },{capture:true,passive:false});
}
