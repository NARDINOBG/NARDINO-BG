'use strict';
const emblem=document.querySelector('#emblem'),games=document.querySelector('#games');
// Independent distant origins, distributed around the visible galaxy.
const parts=[
 ['.word',.50,.73,0,.16,.22,.19],['.line',.50,.81,.12,.84,.77,-.16],['.right',.73,.37,.24,.87,.18,.16],['.left',.27,.37,.36,.09,.68,-.18],['.gem',.50,.60,.48,.44,.09,.22],['.dice',.50,.325,.60,.76,.48,-.21],['.crown',.50,.04,.72,.24,.85,.19]
].map(([selector,x,y,delay,sx,sy,curve])=>({el:emblem.querySelector(selector),x,y,delay,sx,sy,curve,base:selector==='.dice'?'translate(-50%,-50%) ':selector==='.crown'?'translateX(-50%) ':''}));
let raf=0;let autoStart=0;const clamp=v=>Math.max(0,Math.min(1,v));
const audio=document.querySelector("#impact"),glitch=document.querySelector("#glitch");
const rain=document.querySelector("#rain");
let stormStarted=false;
function startStorm(){if(stormStarted)return;stormStarted=true;rain.volume=.075;if(rain.paused)rain.play().catch(()=>{});}
function replay(withSound=false){cancelAnimationFrame(raf);glitch.style.opacity=0;const start=performance.now();const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function frame(now){const t=reduced?10:(now-start)/1000;const w=emblem.offsetWidth,h=emblem.offsetHeight;const vw=innerWidth,vh=innerHeight;
 for(const p of parts){const age=t-p.delay;let scale,dx,dy,opacity;
 if(age<3){const u=clamp(age/3);const depth=1/(1+17*(1-u));scale=depth;
 const ox=(p.sx-.5)*vw-(p.x-.5)*w,oy=(p.sy-.5)*vh-(p.y-.5)*h;
 const arc=Math.sin(Math.PI*u)*p.curve;
 dx=ox*(1-depth)-oy*arc;dy=oy*(1-depth)+ox*arc;opacity=age<0?0:clamp(age/.24);
 }else{const q=age-3;const durations=[.36,.44,.52,.60,.68];const amplitudes=[.40,.25,.145,.075,.028];let elapsed=0,bounce=0;
 for(let i=0;i<5;i++){if(q<elapsed+durations[i]){const phase=clamp((q-elapsed)/durations[i]);bounce=amplitudes[i]*Math.sin(Math.PI*phase);break;}elapsed+=durations[i];}
 scale=1-bounce;dx=0;dy=0;opacity=1;}
 p.el.style.transformOrigin=p.el.classList.contains('piece')?`${p.x*100}% ${p.y*100}%`:'50% 50%';
 p.el.style.transform=p.base+`translate(${dx}px,${dy}px) scale(${scale})`;p.el.style.opacity=opacity;
 }
 // Last crown settles at 0.72 + 3 + 2.60 = 6.32s.
 const hit=t-4.32; const bursts=[[0,.94],[1.02,.94]];
 let power=0,mode=0;
 for(let i=0;i<bursts.length;i++){const [a,d]=bursts[i];if(hit>=a&&hit<a+d){const phase=(hit-a)/d;power=[1,.84,.58][i]*Math.sin(Math.PI*phase)*(.72+.28*Math.sin(hit*39)**2);mode=i+1;}}
 if(reduced){power=0;mode=0;}
 glitch.dataset.mode=String(mode);glitch.style.opacity=String(power*.78);
 document.body.style.setProperty('--jitter',`${Math.sin(hit*75)*[0,12,8,4][mode]*power}px`);
 document.body.style.setProperty('--chroma',`${power*[0,2,5,1][mode]}px`);
 document.body.style.setProperty("--signal-opacity",String(1-power*.25));
 glitch.style.backgroundPosition=`0 ${Math.floor(hit*71)%91}px, ${Math.floor(hit*137)%83}px ${Math.floor(hit*53)%61}px, 0 ${Math.floor(hit*31)%47}px`;

 const f=clamp((t-6.45)/.85),ease=f*f*(3-2*f);emblem.style.transform=`translate(-50%,${-50-30*ease}%) scale(${1-.34*ease})`;
 const g=clamp((t-7.05)/.65);games.style.opacity=g;games.style.transform=`translate(-50%,${20*(1-g)}px)`;
 if(!stormStarted) rain.volume=.075*clamp((t-4.32)/3);
 if(t>=7.32)startStorm();
 if(t<9.0)raf=requestAnimationFrame(frame);else parent.postMessage('nardino-intro-finished',location.origin);
 }
 raf=requestAnimationFrame(frame);
}

autoStart=performance.now();
rain.volume=0;
rain.play().catch(()=>{});
replay(false);
let ctx,buffer,source;
try{
 ctx=new (window.AudioContext||window.webkitAudioContext)();
 const ready=fetch(audio.src).then(r=>{if(!r.ok)throw Error('audio fetch');return r.arrayBuffer();}).then(b=>ctx.decodeAudioData(b)).then(b=>{buffer=b;return b;});
 ready.catch(()=>{});
 const startSound=async()=>{
  try{
   await ctx.resume();
   const b=buffer||await ready;
   if(source||ctx.state!=='running')return;
   const offset=(performance.now()-autoStart)/1000;
   if(offset>=Math.min(b.duration,7.8))return;
   source=ctx.createBufferSource();source.buffer=b;source.connect(ctx.destination);source.start(0,offset);
  }catch{}
 };
 ready.then(()=>{if(ctx.state==='running')startSound();}).catch(()=>{});
 document.addEventListener('pointerdown',()=>{startSound();if(rain.paused)rain.play().catch(()=>{});},{once:true});
}catch{
 document.addEventListener('pointerdown',()=>{if(rain.paused)rain.play().catch(()=>{});},{once:true});
}
