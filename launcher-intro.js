(()=>{
 const doc=document.documentElement;
 if(doc.dataset.ndIntro!=='waiting')return;
 const frame=document.createElement('iframe');
 frame.id='nd-launch-intro';frame.title='NARDINO Tap to Go';frame.allow='autoplay';
 const skip=document.getElementById('nd-launch-fallback');
 if(!skip)return;
 const layout=()=>document.querySelector('.lab-entry:not([hidden])>.lab-entry-first:not([hidden])');
 let started=false,done=false,ready=false,failed=false,guard;
 const deliver=()=>{
  const input=window.__ndEarlyTap;
  if(!input||started||done)return;
  if(failed){reveal(false);return;}
  if(ready&&typeof frame.contentWindow?.__ndIntroActivate==='function'){
   frame.contentWindow.__ndIntroActivate(input.ctx);skip.hidden=true;
  }
 };
 window.__ndDeliverEarlyTap=deliver;
 const timeout=setTimeout(()=>{if(ready||done)return;failed=true;skip.removeAttribute('aria-busy');deliver();},8500);
 function reveal(motion){
  if(done)return;done=true;
  clearTimeout(timeout);clearTimeout(guard);
  delete window.__nardinoLogoDock;
  delete window.__ndDeliverEarlyTap;
  delete window.__ndEarlyTap;
  removeEventListener('message',onMessage);
  delete doc.dataset.ndIntro;doc.classList.remove('nd-board-entry','nd-die-lifted');
  const first=layout();
  if(motion&&first&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&doc.dataset.labAnimations!=='off'){
   const buttons=[...first.querySelectorAll(':scope>.lab-entry-card>.lab-entry-modes>button')].slice(0,3);
   buttons.forEach((button,i)=>{
    const r=button.getBoundingClientRect(),vw=doc.clientWidth||innerWidth;
    const right=Math.max(0,vw-r.right-5),left=Math.max(0,r.left-5);
    const sign=i===1?-1:1,hit=sign===1?right:left,room=sign===1?left:right;
    const rebound=Math.min(room*.88,10+hit*.55,100);
    const values={hit:sign*hit,rebound:-sign*rebound,echo:sign*Math.min(hit*.42,39),taper:-sign*Math.min(rebound*.31,18),last:sign*Math.min(hit*.12,8)};
    for(const [key,val] of Object.entries(values))button.style.setProperty('--nd-button-'+key,val+'px');
   });
   first.dataset.ndArrive='';
   first.dataset.ndDiceArrive='';
   // Restore the rotating dice independently of the third menu card's spring.
   setTimeout(()=>delete first.dataset.ndDiceArrive,1790);
   setTimeout(()=>delete first.dataset.ndArrive,3680);
  }
  frame.remove();skip.remove();
 }
 function onMessage(e){
  if(e.origin!==location.origin||e.source!==frame.contentWindow)return;
  if(e.data==='nardino-intro-cover-ready'){
   // Carry the six wave phases over from the fast first paint.
   const rings=frame.contentDocument?.querySelectorAll('#awaken .awaken-archive i');
   skip.querySelectorAll('.nd-boot-waves i').forEach((node,i)=>{
    const source=node.getAnimations?.()[0],dest=rings?.[i]?.getAnimations?.()[0];
    if(dest&&typeof source?.currentTime==='number')dest.currentTime=source.currentTime;
   });
   ready=true;frame.dataset.ndReady='';clearTimeout(timeout);deliver();skip.hidden=true;
  }
  if(e.data==='nardino-intro-gate-pressed'&&!started){
   ready=true;frame.dataset.ndReady='';
   started=true;skip.hidden=true;clearTimeout(timeout);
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

 frame.addEventListener('error',()=>{failed=true;skip.hidden=false;deliver();},{once:true});
 frame.src='/NARDINO-BG/intro-final/index.html?launch=1&standalone=1&v=479';
 document.body.insertBefore(frame,skip);
})();
