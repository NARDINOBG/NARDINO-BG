const motion=matchMedia('(prefers-reduced-motion: reduce)');
const animated=new URL('./menu-posters/section-dice-pair.webp?v=316',import.meta.url).href;
const sharp=new URL('./menu-posters/section-dice-pair-sharp.webp?v=321',import.meta.url).href;
export function mountSectionDice(slot,section=slot){
 if(!slot || slot.dataset.ndPairMounted)return;
 slot.dataset.ndPairMounted='1';
 const img=new Image();img.alt='';img.draggable=false;img.decoding='async';img.fetchPriority='low';slot.append(img);
 let timer=0,intersects=typeof IntersectionObserver!=='function';
 const failed=new Set();
 const canSpin=()=>slot.isConnected&&intersects&&!slot.hidden&&!section.hidden&&!document.hidden&&!motion.matches&&document.documentElement.dataset.labAnimations!=='off';
 const stop=()=>{clearTimeout(timer);timer=0;slot.classList.remove('nd-section-dice-playing');img.removeAttribute('src');};
 const refresh=()=>{
   clearTimeout(timer);timer=0;
   if(!slot.isConnected){watch.disconnect();intersection?.disconnect();resize?.disconnect();document.removeEventListener('visibilitychange',refresh);motion.removeEventListener?.('change',refresh);window.removeEventListener('pagehide',stop);window.removeEventListener('pageshow',refresh);}
   const high=slot.getBoundingClientRect().width>=100;
   slot.classList.toggle('nd-section-dice-large',high);
   if(!canSpin()){stop();return;}
   const source=high&&!failed.has(sharp)?sharp:animated;
   if(failed.has(source)){stop();return;}
   if(img.getAttribute('src')===source)return;
   stop();
   timer=setTimeout(()=>{if(canSpin())img.src=source;},500);
 };
 img.addEventListener('load',()=>{if(canSpin()&&img.naturalWidth)slot.classList.add('nd-section-dice-playing');});
 img.addEventListener('error',()=>{const source=img.getAttribute('src');if(source)failed.add(source);stop();refresh();});
 const watch=new MutationObserver(refresh);
 for(const node of new Set([slot,section]))watch.observe(node,{attributes:true,attributeFilter:['hidden']});
 watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-lab-animations']});
 watch.observe(document.body,{childList:true});
 const intersection=typeof IntersectionObserver==='function'?new IntersectionObserver(([entry])=>{intersects=entry.isIntersecting;refresh();}):null;
 intersection?.observe(slot);
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(refresh):null;resize?.observe(slot);
 document.addEventListener('visibilitychange',refresh);motion.addEventListener?.('change',refresh);
 window.addEventListener('pagehide',stop);window.addEventListener('pageshow',refresh);refresh();
}
for(const slot of document.querySelectorAll('[data-section-dice]'))mountSectionDice(slot);
