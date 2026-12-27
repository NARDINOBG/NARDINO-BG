(()=>{
 const doc=document.documentElement;
 if(doc.dataset.ndIntro!=='waiting')return;
 const frame=document.createElement('iframe');
 frame.id='nd-launch-intro';frame.title='NARDINO Tap to Go';frame.allow='autoplay';
 const skip=document.createElement('button');
 skip.id='nd-launch-fallback';skip.type='button';skip.hidden=true;
 let lang=new URL(location.href).searchParams.get('lang');
 try{lang ||= localStorage.getItem('nardino-language')}catch{}
 skip.textContent=lang==='fa'?'برای ورود بزن':'Tap to Go';
 const layout=()=>document.querySelector('.lab-entry:not([hidden])>.lab-entry-first:not([hidden])');
 let started=false,done=false,guard;
 const timeout=setTimeout(()=>{skip.hidden=false},6500);
 function reveal(motion){
  if(done)return;done=true;
  clearTimeout(timeout);clearTimeout(guard);
  delete window.__nardinoLogoDock;
  removeEventListener('message',onMessage);
  delete doc.dataset.ndIntro;doc.classList.remove('nd-board-entry','nd-die-lifted');
  const first=layout();
  if(motion&&first&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&doc.dataset.labAnimations!=='off'){
   first.dataset.ndArrive='';
   setTimeout(()=>{if(first.hasAttribute('data-nd-arrive'))first.dataset.ndArrive='settled'},1370);
  }
  frame.remove();skip.remove();
 }
 function onMessage(e){
  if(e.origin!==location.origin||e.source!==frame.contentWindow)return;
  if(e.data==='nardino-intro-cover-ready'){clearTimeout(timeout);skip.hidden=true}
  if(e.data==='nardino-intro-gate-pressed'&&!started){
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
 skip.addEventListener('click',()=>reveal(Boolean(layout())));
 frame.addEventListener('error',()=>{skip.hidden=false},{once:true});
 frame.src='/NARDINO-BG/intro-final/index.html?launch=1&standalone=1&v=466';
 document.body.append(frame,skip);
})();
