// A viewport rotation can leave Safari's document scroll offset pointing at the old orientation.
export function bindMenuRotation(active, resetInner=()=>{}){
 const media=matchMedia('(orientation:landscape)'), viewport=window.visualViewport;
 let wide=media.matches,until=-Infinity,frame=0;
 const now=()=>performance.now();
 function settle(){
  frame=0;
  if(!active()||now()>until||Math.abs((viewport?.scale??1)-1)>.02)return;
  resetInner();
  if(window.scrollX||window.scrollY||document.scrollingElement?.scrollLeft||document.scrollingElement?.scrollTop)
   window.scrollTo({left:0,top:0,behavior:'instant'});
 }
 function signal(event){
  if(!active())return;
  const rotated=media.matches!==wide;
  wide=media.matches;
  if(rotated||event?.type==='orientationchange'||event?.currentTarget===screen.orientation)until=now()+950;
  if(now()>until||frame)return;
  frame=requestAnimationFrame(settle);
 }
 if(media.addEventListener)media.addEventListener('change',signal);
 else media.addListener?.(signal);
 window.addEventListener('orientationchange',signal,{passive:true});
 window.addEventListener('resize',signal,{passive:true});
 screen.orientation?.addEventListener?.('change',signal);
 viewport?.addEventListener('resize',signal,{passive:true});
 viewport?.addEventListener('scroll',signal,{passive:true});
}
