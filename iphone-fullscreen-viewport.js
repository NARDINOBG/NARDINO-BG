(()=>{
 const iphone=/iPhone|iPod/i.test(navigator.userAgent)||navigator.platform==='iPhone';
 const root=document.documentElement,viewport=window.visualViewport;
 if(!iphone||window.parent!==window)return;
 const installed=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
 function measure(){
  if(!installed()||viewport&&Math.abs(viewport.scale-1)>.02)return null;
  const wide=Math.max(screen.width,screen.height),short=Math.min(screen.width,screen.height);
  const width=viewport?.width||innerWidth,landscape=matchMedia('(orientation:landscape)').matches;
  const targetW=landscape?wide:short,targetH=landscape?short:wide;
  if(!targetW||!targetH||width<targetW*.88||width>targetW*1.12)return null;
  return {width:Math.ceil(targetW),height:Math.ceil(targetH)};
 }
 window.ndIPhoneFullscreenViewport=measure;
 let previous='',raf=0,timers=[];
 function sync(){raf=0;const size=measure(),key=size?size.width+'x'+size.height:'';
  if(key===previous)return;previous=key;
  if(size){root.setAttribute('data-nd-ios-fullscreen','');root.style.setProperty('--nd-fullscreen-height',size.height+'px');}
  else{root.removeAttribute('data-nd-ios-fullscreen');root.style.removeProperty('--nd-fullscreen-height');}
  dispatchEvent(new Event('nd-ios-viewport-fit'));
 }
 function queue(){if(!raf)raf=requestAnimationFrame(sync);}
 function settle(){queue();timers.forEach(clearTimeout);timers=[200,700,1500].map(delay=>setTimeout(queue,delay));}
 sync();settle();viewport?.addEventListener('resize',queue);addEventListener('resize',queue);addEventListener('orientationchange',settle);addEventListener('pageshow',settle);document.addEventListener('visibilitychange',()=>{if(!document.hidden)settle();});
})();