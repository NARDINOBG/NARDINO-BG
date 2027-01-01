// Pointer reorder without changing the visual drag treatment. Mouse, pen and touch share the same path.
export function closestReorderIndex(container,selector,items,x,y,doc=document){
 const bounds=container.getBoundingClientRect();if(x<bounds.left||x>bounds.right||y<bounds.top||y>bounds.bottom)return -1;
 const hit=doc.elementFromPoint(x,y)?.closest(selector);
 const direct=items.indexOf(hit);if(direct>=0)return direct;
 let nearest=-1,distance=Infinity;
 for(let i=0;i<items.length;i++){const r=items[i].getBoundingClientRect();const d=Math.max(r.top-y,y-r.bottom,0);if(d<distance){distance=d;nearest=i;}}
 return nearest;
}
export function bindPointerReorder(handle,{container,selector,from,commit,doc=document,win=window}){
 handle.style.touchAction='none';
 handle.addEventListener('pointerdown',event=>{
  if(handle.disabled||event.isPrimary===false||(event.pointerType==='mouse'&&event.button!==0))return;
  event.preventDefault();const pointer=event.pointerId,startX=event.clientX,startY=event.clientY;
  const items=[...container.querySelectorAll(selector)];let x=startX,y=startY,moved=false,frame=0,closed=false;
  let scroller=container;while(scroller&&scroller!==doc.body){const style=win.getComputedStyle(scroller);if(/auto|scroll|overlay/.test(style.overflowY)&&scroller.scrollHeight>scroller.clientHeight+1)break;scroller=scroller.parentElement;}
  if(!scroller||scroller===doc.body)scroller=doc.scrollingElement;
  const viewport=()=>scroller===doc.scrollingElement?{top:0,bottom:win.innerHeight}:scroller.getBoundingClientRect();
  const target=()=>{const visible=viewport();if(y<visible.top||y>visible.bottom)return -1;return closestReorderIndex(container,selector,items,x,y,doc);};
  const tick=()=>{frame=0;if(closed||!moved)return;const {top,bottom}=viewport(),threshold=Math.min(72,Math.max(24,(bottom-top)/5));let delta=0;
   if(y<top+threshold)delta=-Math.ceil(24*Math.min(1,(top+threshold-y)/threshold));else if(y>bottom-threshold)delta=Math.ceil(24*Math.min(1,(y-bottom+threshold)/threshold));
   if(delta&&scroller)scroller.scrollTop+=delta;frame=win.requestAnimationFrame(tick);
  };
  const update=e=>{x=e.clientX;y=e.clientY;if(!moved&&Math.hypot(x-startX,y-startY)>=4){moved=true;frame=win.requestAnimationFrame(tick);}};
  const cleanup=()=>{if(closed)return;closed=true;if(frame)win.cancelAnimationFrame(frame);for(const [name,fn] of [['pointermove',move],['pointerup',finish],['pointercancel',cancel],['blur',cancel]])win.removeEventListener(name,fn,true);handle.removeEventListener('lostpointercapture',cancel);try{if(handle.hasPointerCapture?.(pointer))handle.releasePointerCapture(pointer);}catch{}};
  const move=e=>{if(e.pointerId!==pointer)return;e.preventDefault();update(e);};
  const finish=e=>{if(e.pointerId!==pointer)return;update(e);const to=moved?target():-1;cleanup();if(to>=0&&to!==from)commit(from,to);};
  const cancel=e=>{if(e.pointerId!=null&&e.pointerId!==pointer)return;cleanup();};
  win.addEventListener('pointermove',move,{capture:true,passive:false});win.addEventListener('pointerup',finish,true);win.addEventListener('pointercancel',cancel,true);win.addEventListener('blur',cancel,true);
  handle.addEventListener('lostpointercapture',cancel);
  try{handle.setPointerCapture?.(pointer);}catch{/* window listeners still receive desktop/touch events */}
 });
}
