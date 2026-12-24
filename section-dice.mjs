const motion=matchMedia('(prefers-reduced-motion: reduce)');
const animated=new URL('./menu-posters/section-dice-pair.webp?v=316',import.meta.url).href;
export function mountSectionDice(slot,section=slot){
 if(!slot || slot.dataset.ndPairMounted)return;
 slot.dataset.ndPairMounted='1';
 const img=new Image();img.alt='';img.draggable=false;img.decoding='async';img.fetchPriority='low';slot.append(img);
 let timer=0,intersects=typeof IntersectionObserver!=='function',failed=false;
 const canSpin=()=>slot.isConnected&&intersects&&!slot.hidden&&!section.hidden&&!document.hidden&&!motion.matches&&document.documentElement.dataset.labAnimations!=='off';
 const stop=()=>{clearTimeout(timer);timer=0;slot.classList.remove('nd-section-dice-playing');img.removeAttribute('src');};
 const refresh=()=>{
   clearTimeout(timer);timer=0;
   if(!slot.isConnected){watch.disconnect();intersection?.disconnect();document.removeEventListener('visibilitychange',refresh);motion.removeEventListener?.('change',refresh);window.removeEventListener('pagehide',stop);window.removeEventListener('pageshow',refresh);}
   if(!canSpin()){stop();return;}
   if(failed||img.hasAttribute('src'))return;
   timer=setTimeout(()=>{if(canSpin())img.src=animated;},500);
 };
 img.addEventListener('load',()=>{if(canSpin()&&img.naturalWidth)slot.classList.add('nd-section-dice-playing');});
 img.addEventListener('error',()=>{failed=true;stop();});
 const watch=new MutationObserver(refresh);
 for(const node of new Set([slot,section]))watch.observe(node,{attributes:true,attributeFilter:['hidden']});
 watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-lab-animations']});
 watch.observe(document.body,{childList:true});
 const intersection=typeof IntersectionObserver==='function'?new IntersectionObserver(([entry])=>{intersects=entry.isIntersecting;refresh();}):null;
 intersection?.observe(slot);
 document.addEventListener('visibilitychange',refresh);motion.addEventListener?.('change',refresh);
 window.addEventListener('pagehide',stop);window.addEventListener('pageshow',refresh);refresh();
}
for(const slot of document.querySelectorAll('[data-section-dice]'))mountSectionDice(slot);
