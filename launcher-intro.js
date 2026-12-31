(()=>{
 const doc=document.documentElement;
 if(doc.dataset.ndIntro!=='waiting')return;
 const frame=document.createElement('iframe');
 frame.id='nd-launch-intro';frame.title='NARDINO Tap to Go';frame.allow='autoplay';
 const skip=document.getElementById('nd-launch-fallback');
 if(!skip)return;
 const layout=()=>document.querySelector('.lab-entry:not([hidden])>.lab-entry-first:not([hidden])');
 let started=false,done=false,ready=false,failed=false,guard;
 const loader=window.__ndOpenLoader;
 const finishLoader=()=>{
  if(!ready)return;
  if(doc.hasAttribute('data-nd-still-wave')||frame.contentWindow?.__ndWaveStable)loader?.ready();
 };
 const basicCover=()=>{
  if(!loader?.pending())return;
  doc.setAttribute('data-nd-wave-fallback','');
  frame.contentDocument?.documentElement.setAttribute('data-nd-wave-fallback','');
  loader.fail();
 };
 window.addEventListener('nd-entry-loader-done',()=>{frame.inert=false;deliver();},{once:true});
 const deliver=()=>{
  const input=window.__ndEarlyTap;
  if(!input||started||done||loader?.pending())return;
  if(failed){
   if(layout()){reveal(false);return;}
   // Retry through the same safe cover; never expose the raw board while it loads.
   const retry=new URL(location.href);
   retry.searchParams.set('entry','1');retry.searchParams.set('menu','1');retry.searchParams.set('intro','1');
   retry.searchParams.delete('stage');retry.searchParams.delete('panel');retry.searchParams.delete('sub');
   retry.searchParams.set('v','499');location.replace(retry.href);return;
  }
  if(ready&&typeof frame.contentWindow?.__ndIntroActivate==='function'){
   frame.contentWindow.__ndIntroActivate(input.ctx);skip.hidden=true;
  }
 };
 window.__ndDeliverEarlyTap=deliver;
 const timeout=setTimeout(()=>{if(ready||done)return;failed=true;skip.removeAttribute('aria-busy');basicCover();deliver();},8500);
 function reveal(motion){
  if(done)return;
  if(!layout()){
   clearTimeout(timeout);clearTimeout(guard);
   ready=false;started=false;failed=true;
   delete window.__ndEarlyTap;
   delete frame.dataset.ndReady;
   doc.dataset.ndIntro='waiting';
   skip.hidden=false;skip.removeAttribute('aria-busy');delete skip.dataset.ndTapped;
   const label=skip.querySelector(':scope > span:last-child');
   if(label)label.textContent=doc.lang==='fa'?'تلاش دوباره':'Try again';
   return;
  }
  done=true;
  clearTimeout(timeout);clearTimeout(guard);
  delete window.__nardinoLogoDock;
  delete window.__ndDeliverEarlyTap;
  delete window.__ndEarlyTap;
  removeEventListener('message',onMessage);
  delete doc.dataset.ndIntro;doc.classList.remove('nd-board-entry','nd-die-lifted');
  const first=layout();
  if(motion&&first&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&doc.dataset.labAnimations!=='off'){
   const buttons=[...first.querySelectorAll(':scope>.lab-entry-card>.lab-entry-modes>:is(.lab-entry-ai,.lab-entry-mode)')].filter(button=>!button.hidden);
   const duration=940,stagger=220;
   buttons.forEach((button,i)=>{
    const r=button.getBoundingClientRect(),vw=doc.clientWidth||innerWidth;
    const right=Math.max(0,vw-r.right-5),left=Math.max(0,r.left-5);
    const sign=i%2===0?1:-1,space=sign===1?right:left,room=sign===1?left:right;
    const hit=Math.min(space,42,Math.max(12,r.width*.12));
    const rebound=Math.min(room*.88,Math.max(5,hit*.48),22);
    button.style.setProperty('--nd-slide-from',sign===1?'-100vw':'100vw');
    button.style.setProperty('--nd-slide-delay',i*stagger+'ms');
    button.style.setProperty('--nd-slide-duration',duration+'ms');
    const values={hit:sign*hit,rebound:-sign*rebound,echo:sign*Math.min(hit*.32,14),taper:-sign*Math.min(rebound*.31,6),last:sign*Math.min(hit*.12,4)};
    for(const [key,val] of Object.entries(values))button.style.setProperty('--nd-button-'+key,val+'px');
   });
   first.dataset.ndArrive='';
   const finish=duration+Math.max(0,buttons.length-1)*stagger+40;
   first.dataset.ndDiceReadyAt=String(performance.now()+finish);
   // The next control starts mid-flight; the dice follow the last spring.
   setTimeout(()=>delete first.dataset.ndArrive,finish);
  }
  frame.remove();skip.remove();window.dispatchEvent(new Event('nardino-menu-revealed'));
 }
 function onMessage(e){
  if(e.origin!==location.origin||e.source!==frame.contentWindow)return;
  if(e.data==='nardino-intro-wave-stable')finishLoader();
  if(e.data==='nardino-intro-wave-error')basicCover();
  if(e.data==='nardino-intro-cover-ready'){
   ready=true;clearTimeout(timeout);finishLoader();
   const show=()=>{if(done||started)return;frame.dataset.ndReady='';skip.hidden=true;};
   if(window.__ndEarlyTap){deliver();return;}
   const child=frame.contentDocument?.querySelector('.nd-canva-water');
   if(!child||doc.hasAttribute('data-nd-still-wave')||child.hasAttribute('data-atlas-ready'))show();
   else{
    // Keep the same moving parent layer until the child can draw its exact phase.
    frame.contentWindow?.addEventListener('nd-canva-atlas-ready',show,{once:true});
    frame.contentWindow?.ndCanvaAtlas?.addEventListener('error',show,{once:true});
    setTimeout(show,1800);
   }
  }
  if(e.data==='nardino-intro-gate-pressed'&&!started){
   ready=true;frame.dataset.ndReady='';
   started=true;skip.hidden=true;clearTimeout(timeout);window.dispatchEvent(new Event('nardino-tap-accepted'));
   guard=setTimeout(()=>reveal(Boolean(layout())),15500);
  }
  if(e.data==='nardino-intro-finished'&&started)reveal(Boolean(layout()));
 }
 window.__nardinoLogoDock={
  sharedClock:true,
  lift(child){if(started&&child===frame.contentWindow)doc.classList.add('nd-die-lifted');},
  target(child){
   if(done||!started||child!==frame.contentWindow)return null;
   const logo=layout()?.parentElement.querySelector(':scope>.lab-menu-brand');
   if(!logo)return null;
   const art=logo.shadowRoot?.querySelector('.brand');
   const b=(art||logo).getBoundingClientRect();
   if(!b.width||!b.height)return null;
   return {x:b.x+b.width/2,y:b.y+b.height/2,size:art?b.width:Math.min(.96*b.width,1.06*b.height)};
  },
  begin(child){if(!done&&child===frame.contentWindow)doc.dataset.ndIntro='docking'},
  complete(child){if(started&&child===frame.contentWindow)reveal(true)}
 };
 addEventListener('message',onMessage);

 frame.addEventListener('error',()=>{failed=true;skip.hidden=false;basicCover();deliver();},{once:true});
 if(loader?.pending())frame.inert=true;
 setTimeout(basicCover,8800);
 frame.src='/NARDINO-BG/intro-final/index.html?launch=1&standalone=1&v=567'+(doc.hasAttribute('data-nd-still-wave')?'&wave=still':'');
 document.body.insertBefore(frame,skip);
})();
