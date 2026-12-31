'use strict';
const emblem=document.querySelector('#emblem');
// Independent distant origins, distributed around the visible galaxy.
const parts=[
 ['.word',.50,.73,0,.16,.22,.19],['.line',.50,.81,.12,.84,.77,-.16],['.right',.73,.37,.24,.87,.18,.16],['.left',.27,.37,.36,.09,.68,-.18],['.gem',.50,.60,.48,.44,.09,.22],['.dice',.50,.325,.60,.76,.48,-.21],['.crown',.50,.04,.72,.24,.85,.19]
].map(([selector,x,y,delay,sx,sy,curve])=>({el:emblem.querySelector(selector),x,y,delay,sx,sy,curve,base:selector==='.dice'?'translate(-50%,-50%) ':selector==='.crown'?'translateX(-50%) ':''}));
const dieImage=emblem.querySelector('.dice img'),liveLaunch=document.documentElement.hasAttribute('data-plain-launch');
let spinPreload,spinReady=false,dieSpinning=false,rollStarted=false,allowSpin=false;
function useFallbackSpin(){
 if(!spinReady||!rollStarted||!allowSpin||dieSpinning)return;
 if(liveLaunch&&dieImage.closest('.dice').classList.contains('metal-rendered'))return;
 dieSpinning=true;dieImage.src=spinPreload.src;
}
function warmFallbackSpin(){
 if(spinPreload)return;
 spinPreload=new Image();
 spinPreload.onload=()=>{spinReady=true;useFallbackSpin();};
 spinPreload.src='assets/die.webp';
}
if(!liveLaunch)warmFallbackSpin();
else{
 document.addEventListener('nardino-intro-die-ready',event=>{if(!event.detail.live)warmFallbackSpin();});
 dieImage.closest('.dice').addEventListener('webglcontextlost',warmFallbackSpin,true);
}
let raf=0;const clamp=v=>Math.max(0,Math.min(1,v));
const audio=document.querySelector("#impact"),glitch=document.querySelector("#glitch");

// Decode the stationary logo pieces during the existing entrance, before the landing frame.
for(const img of emblem.querySelectorAll('img'))img.decode?.().catch(()=>{});
const MUSIC_GAIN=.50;
function introGain(){
 try{const saved=localStorage.getItem('nardino-sound-v1:intro');
  if(saved!==null&&saved.trim()!==''&&Number.isFinite(+saved))return Math.max(0,Math.min(100,+saved))/100;
 }catch{}
 return MUSIC_GAIN;
}
function dockBridge(){try{return parent.__nardinoLogoDock;}catch{return null;}}
function replay(startOffset=0){cancelAnimationFrame(raf);glitch.style.opacity=0;const start=performance.now()-startOffset;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const epoch=performance.timeOrigin+start;
 parent.__nardinoDiceEpoch=epoch;
 // The intro renderer offsets the first .6s while pieces arrive. Preserve that
 // exact age as the clock for in-tab pages once this first emblem is docked.
 if(dockBridge()){const sharedEpoch=epoch+(dockBridge().sharedClock?0:600);parent.__nardinoDiceSessionEpoch=sharedEpoch;try{sessionStorage.setItem('nardino-laurel-dice-epoch',String(sharedEpoch));}catch{}}
 const photoTarget=dieImage.closest('.dice');
 const flight=window.ndIntroDieFlight;
 const lateDie=Boolean(!reduced&&liveLaunch&&window.ndCoverFx&&flight);
 // Complete the die landing before either scratch burst; keep the whole-logo docking beat.
 const flightStart=.30,seatEnd=4.08,landingSeconds=.42;
 const dockStart=lateDie ? .75+(flight?.total??0) : 7.05;
 const toFlightClock=(elapsed,begin)=>{
  const untilSeat=Math.max(.5,seatEnd-landingSeconds-begin);
  return elapsed<untilSeat?elapsed*flight.travel/untilSeat:flight.travel+(elapsed-untilSeat)*(flight.total-flight.travel)/landingSeconds;
 };
 if(lateDie){
  // Blend gently from the grounded face into the same clock as the menu logo.
  // No flight-only offset or wobble that would jump when the header takes over.
  window.ndIntroDiceStart=age=>{
   const elapsed=age+.6-(takeoffAt??flightStart);
   const u=clamp((elapsed-.10)/1.55);
   return u*u*(3-2*u);
  };
  window.ndIntroGroundRoll=()=>0;
  window.ndIntroDiceBonus=()=>0;
  window.ndIntroDiceTilt=()=>null;
 }
 let takeoffAt,lateDone=false,settled=false,previousInterference=-1,docking=false,goal=null;
 const refreshGoal=()=>{goal=dockBridge()?.target(window)||null;};
 refreshGoal();
 addEventListener('resize',refreshGoal,{passive:true});
 for(const p of parts)p.el.style.transformOrigin=p.el.classList.contains('piece')?`${p.x*100}% ${p.y*100}%`:'50% 50%';
 function frame(now){const t=reduced?10:(now-start)/1000;
 // Match the actual crown/word/logo animation: the cloth drifts continuously
 // after the tap, then becomes completely flat when the last crown settles.
 window.ndCoverFx?.settle?.(clamp(t/6.33));const w=emblem.offsetWidth,h=emblem.offsetHeight;const vw=innerWidth,vh=innerHeight;
 if(t>=0.60&&!reduced){
  rollStarted=true;allowSpin=true;
  if(!liveLaunch&&!dieSpinning){dieSpinning=true;dieImage.src=spinPreload.src;}
  if(liveLaunch&&!document.documentElement.dataset.introDieRenderer&&t>1.8)warmFallbackSpin();
  if(liveLaunch)useFallbackSpin();
 }
 if(!settled)for(const p of parts){if(lateDie&&p.el===photoTarget)continue;const age=t-p.delay;let scale,dx,dy,opacity;
 if(age<3){const u=clamp(age/3);const depth=1/(1+17*(1-u));scale=depth;
 const ox=(p.sx-.5)*vw-(p.x-.5)*w,oy=(p.sy-.5)*vh-(p.y-.5)*h;
 const arc=Math.sin(Math.PI*u)*p.curve;
 dx=ox*(1-depth)-oy*arc;dy=oy*(1-depth)+ox*arc;opacity=age<0?0:clamp(age/.24);
 }else{const q=age-3;const durations=[.36,.44,.52,.60,.68];const amplitudes=[.40,.25,.145,.075,.028];let elapsed=0,bounce=0;
 for(let i=0;i<5;i++){if(q<elapsed+durations[i]){const phase=clamp((q-elapsed)/durations[i]);bounce=amplitudes[i]*Math.sin(Math.PI*phase);break;}elapsed+=durations[i];}
 scale=1-bounce;dx=0;dy=0;opacity=1;}
 p.el.style.transform=p.base+`translate(${dx}px,${dy}px) scale(${scale})`;p.el.style.opacity=opacity;
 }
 if(lateDie&&!lateDone&&t>=flightStart){
  const rect=emblem.getBoundingClientRect();
  const target={x:rect.left+rect.width*.5,y:rect.top+rect.height*.325,d:photoTarget.offsetWidth};
  const origin=window.ndCoverFx.source();
  // The moving element is the logo's real metal mesh, not the photographed cut-out.
  const airborne=(photoTarget.classList.contains('metal-rendered')||document.documentElement.dataset.introDieRenderer==='fallback');
  if(airborne&&takeoffAt===undefined)takeoffAt=t;
  const elapsed=Math.max(0,t-(takeoffAt??t));
  const local=toFlightClock(elapsed,takeoffAt??t);
  if(airborne||t>=flightStart+1.55){
  if(airborne)window.ndCoverFx.wakeAt(1,clamp((local-.10)/1.05));
  else document.documentElement.classList.add('nd-die-lifted');
  const pose=airborne?flight.pose(local,{w:vw,h:vh},origin,target):{x:target.x,y:target.y,sx:1,sy:1,phase:'settled'};
  photoTarget.dataset.flightPhase=pose.phase;
  if(pose.phase==='settled'||!airborne){
   photoTarget.style.transform='translate(-50%,-50%)';photoTarget.style.zIndex='';photoTarget.style.opacity='1';lateDone=true;
   photoTarget.dataset.flightPhase='settled';
  }else{
   photoTarget.style.zIndex='-1';
   photoTarget.style.opacity='1';
   photoTarget.style.transform='translate(-50%,-50%) translate('+(pose.x-target.x)+'px,'+(pose.y-target.y)+'px) scale('+pose.sx+','+pose.sy+')';
  }
  }
 }
 if(!settled&&t>=6.33){settled=true;for(const p of parts)p.el.style.willChange='auto';}
 // Last crown settles at 0.72 + 3 + 2.60 = 6.32s.
 const hit=t-4.32; const bursts=[[0,.94],[1.02,.94]];
 let power=0,mode=0;
 for(let i=0;i<bursts.length;i++){const [a,d]=bursts[i];if(hit>=a&&hit<a+d){const phase=(hit-a)/d;power=[1,.84,.58][i]*Math.sin(Math.PI*phase)*(.72+.28*Math.sin(hit*39)**2);mode=i+1;}}
 if(reduced){power=0;mode=0;}
 if(mode||previousInterference!==0){
 glitch.dataset.mode=String(mode);glitch.style.opacity=String(power*.78);
 document.body.style.setProperty('--jitter',`${Math.sin(hit*75)*[0,12,8,4][mode]*power}px`);
 document.body.style.setProperty('--chroma',`${power*[0,2,5,1][mode]}px`);
 document.body.style.setProperty("--signal-opacity",String(1-power*.25));
 glitch.style.backgroundPosition=`0 ${Math.floor(hit*71)%91}px, ${Math.floor(hit*137)%83}px ${Math.floor(hit*53)%61}px, 0 ${Math.floor(hit*31)%47}px`;
 }
 previousInterference=mode;

 if(!goal&&t>=6.7&&t<dockStart+1.7)refreshGoal();
 if(goal&&t>=dockStart){
   if(!docking){
     docking=true;
     document.documentElement.classList.add('entry-docking');
     dockBridge()?.begin(window);
   }
   const f=reduced?1:clamp((t-dockStart)/1.28),ease=f*f*(3-2*f);
   const dx=(goal.x-vw*.5)*ease,dy=(goal.y-vh*.5)*ease;
   const scale=1+(goal.size/w-1)*ease;
   emblem.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${scale})`;
   if(f===1){
     // Resize the surrounding iframe to the same on-screen center and size in this paint.
     removeEventListener('resize',refreshGoal);
     document.documentElement.classList.add('entry-docked');
     document.documentElement.classList.remove('entry-docking');
     emblem.style.removeProperty('transform');
     document.documentElement.dataset.introPhase='finished';
     dockBridge()?.complete(window);
     parent.postMessage('nardino-intro-finished',location.origin);
     return;
   }
 }else if(!goal){
   const f=clamp((t-(lateDie?dockStart-.13:6.45))/.85),ease=f*f*(3-2*f);
   emblem.style.transform=`translate(-50%,${-50-30*ease}%) scale(${1-.34*ease})`;
 }
 if(t<(lateDie?dockStart+2.05:9))raf=requestAnimationFrame(frame);
 else {
   removeEventListener('resize',refreshGoal);
   document.documentElement.dataset.introPhase='finished';
   parent.postMessage('nardino-intro-finished',location.origin);
 }
 }
 raf=requestAnimationFrame(frame);
}

// Sustain the provided first note like a piano pedal. Extend only its
// recorded tail with short crossfades; no additional melody or recording.
const PICKUP_BEAT=1,PICKUP_LENGTH=3*PICKUP_BEAT;
function makeSustainedPickup(context,buffer){
 const rate=buffer.sampleRate,initial=Math.min(buffer.length,Math.round(.96*rate));
 const tailStart=Math.round(.65*rate),overlap=Math.round(.08*rate),length=Math.round(1.72*rate);
 if(initial<=tailStart+overlap)return buffer;
 const sustained=context.createBuffer(buffer.numberOfChannels,length,rate);
 const tailLength=initial-tailStart;
 for(let channel=0;channel<buffer.numberOfChannels;channel++){
  const input=buffer.getChannelData(channel),out=sustained.getChannelData(channel);
  out.set(input.subarray(0,initial));
  let cursor=initial,pass=0;
  while(cursor<length){
   const at=cursor-overlap,count=Math.min(tailLength,length-at),decay=Math.pow(.84,++pass);
   for(let i=0;i<count;i++){
    const sample=input[tailStart+i]*decay;
    if(i<overlap){const blend=i/overlap;out[at+i]=out[at+i]*(1-blend)+sample*blend;}
    else out[at+i]=sample;
   }
   cursor=at+count;
  }
 }
 return sustained;
}
function scheduleIntroPickup(context,buffer,time,master,level,cutoff){
 const voice=context.createBufferSource(),tone=context.createBiquadFilter(),envelope=context.createGain();
 voice.buffer=buffer;tone.type='lowpass';tone.frequency.value=cutoff;tone.Q.value=.62;
 voice.connect(tone);tone.connect(envelope);envelope.connect(context.destination);
 const duration=Math.min(1.72,buffer.duration),peak=master*level;
 // Breathe into each strike instead of exposing the recorded piano hammer.
 // A raised-cosine envelope suppresses the bright transient and connects
 // the longer pedal tail to the next beat.
 const rise=.32,steps=16;
 envelope.gain.setValueAtTime(0,time);
 for(let i=1;i<=steps;i++){
  const u=i/steps;
  envelope.gain.linearRampToValueAtTime(peak*(.5-.5*Math.cos(Math.PI*u)),time+rise*u);
 }
 envelope.gain.setValueAtTime(peak,time+.81);
 envelope.gain.linearRampToValueAtTime(peak*.67,time+Math.min(1.16,duration-.1));
 envelope.gain.linearRampToValueAtTime(0,time+duration);
 voice.start(time,0,duration);
}
const gate=document.getElementById('awaken');
const plainLaunch=document.documentElement.hasAttribute('data-plain-launch');
let ctx,ready,started=false;
const prewarmAudio=()=>fetch(audio.src).then(r=>{if(!r.ok)throw Error('audio');return r.arrayBuffer();});
let audioBytes;
function useAudio(next){
 if(!next||next===ctx&&ready)return;
 ctx=next;audioBytes ||= prewarmAudio();
 const context=ctx;ready=audioBytes.then(b=>context.decodeAudioData(b.slice(0)));ready.catch(()=>{});
}
try{useAudio(new (window.AudioContext||window.webkitAudioContext)());}catch{}
window.__ndIntroActivate=outerContext=>{
 if(started)return;
 if(outerContext){if(ctx&&ctx!==outerContext)try{ctx.close().catch(()=>{})}catch{};useAudio(outerContext);}
 gate.click();
};
gate.addEventListener('click',async()=>{
 if(started)return;started=true;
 document.documentElement.dataset.introPhase='pressed';
 dockBridge()?.pressed?.(window);
 parent.postMessage('nardino-intro-gate-pressed',location.origin);
 let visualStarted=false;
 const beginVisual=(offset=0)=>{
  if(visualStarted)return;visualStarted=true;
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)document.documentElement.classList.add('nd-die-lifted');
  document.body.classList.remove('waiting');gate.remove();replay(offset);
  document.documentElement.dataset.introPhase='playing';parent.postMessage('nardino-intro-started',location.origin);
 };
 const waveStart=performance.now();
 gate.style.setProperty('--wave-scale',String(Math.hypot(innerWidth,innerHeight)/76+3));
 gate.classList.add('awakening');gate.disabled=true;
 // Unlock only Web Audio, never play the native audio element in parallel.
 // In the plain launch, the grounded die waits during the three sustained strikes.
 try{audio.pause();audio.muted=true;}catch{}
 let source,gain;
 try{
 if(ctx&&ready){
  if(plainLaunch)await Promise.race([ctx.resume(),new Promise(resolve=>setTimeout(resolve,650))]);
  else await ctx.resume();
  const b=plainLaunch?await Promise.race([ready,new Promise(resolve=>setTimeout(()=>resolve(null),1250))]):await ready;
  if(b&&ctx.state==='running'){source=ctx.createBufferSource();source.buffer=b;gain=ctx.createGain();source.connect(gain);gain.connect(ctx.destination);}
 }
 }catch{}
 if(!plainLaunch){
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,1950-(performance.now()-waveStart))));
  beginVisual();
  try{if(source){const t=ctx.currentTime;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(introGain(),t+.85);source.start(t);}}catch{}
  return;
 }
 if(!source){beginVisual();return;}
 try{
  const t=ctx.currentTime+.025,mainAt=t+PICKUP_LENGTH,master=introGain();
  const sustained=makeSustainedPickup(ctx,source.buffer);
  scheduleIntroPickup(ctx,sustained,t,master,.05,1450);
  scheduleIntroPickup(ctx,sustained,t+PICKUP_BEAT,master,.10,1850);
  scheduleIntroPickup(ctx,sustained,t+2*PICKUP_BEAT,master,.17,2400);
  gain.gain.setValueAtTime(0,mainAt);
  gain.gain.linearRampToValueAtTime(master,mainAt+.85);
  source.start(mainAt);
  const beginAtMain=()=>{
   if(visualStarted)return;
   const elapsed=ctx.currentTime-mainAt;
   if(elapsed>=0){beginVisual(Math.min(1000,elapsed*1000));return;}
   requestAnimationFrame(beginAtMain);
  };
  requestAnimationFrame(beginAtMain);
  // A suspended audio context must not strand the intro.
  setTimeout(()=>beginVisual(),PICKUP_LENGTH*1000+650);
 }catch{beginVisual();}
},{once:true});
if(plainLaunch&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
 window.ndIntroDiceStart=()=>0;
 window.ndIntroGroundRoll=()=>0;
 const syncGround=()=>{
  if(!document.body.classList.contains('waiting')||!window.ndCoverFx)return;
  const d=dieImage.closest('.dice');
  if(!d?.classList.contains('metal-rendered')&&document.documentElement.dataset.introDieRenderer!=='fallback')return;
  const rect=emblem.getBoundingClientRect(),origin=window.ndCoverFx.source();
  const target={x:rect.left+rect.width*.50,y:rect.top+rect.height*.325,d:d.offsetWidth};
  if(!target.d)return;
  const pose=window.ndIntroDieFlight?.pose(0,{w:innerWidth,h:innerHeight},origin,target);
  if(!pose)return;
  emblem.dataset.ndGroundDie='';
  d.style.opacity='1';d.style.zIndex='-1';
  d.style.transform='translate(-50%,-50%) translate('+(pose.x-target.x)+'px,'+(pose.y-target.y)+'px) scale('+pose.sx+','+pose.sy+')';
 };
 document.addEventListener('nardino-intro-die-ready',syncGround,{once:true});
 addEventListener('resize',syncGround,{passive:true});
}
if(plainLaunch){
 const wave=gate.querySelector('.awaken-archive');
 const fitWave=()=>{
  const b=wave.getBoundingClientRect();
  if(!b.width)return;
  const x=b.left+b.width/2,y=b.top+b.height/2;
  const farthest=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
  wave.style.setProperty('--nd-ripple-reach',String(farthest*1.07/(b.width*.46)));
 };
 fitWave();
 addEventListener('resize',fitWave,{passive:true});
 gate.addEventListener('click',()=>removeEventListener('resize',fitWave),{once:true});
}
if(plainLaunch&&parent!==window)parent.postMessage('nardino-intro-cover-ready',location.origin);

