'use strict';
const emblem=document.querySelector('#emblem'),games=document.querySelector('#games');
// Independent distant origins, distributed around the visible galaxy.
const parts=[
 ['.word',.50,.73,0,.16,.22,.19],['.line',.50,.81,.12,.84,.77,-.16],['.right',.73,.37,.24,.87,.18,.16],['.left',.27,.37,.36,.09,.68,-.18],['.gem',.50,.60,.48,.44,.09,.22],['.dice',.50,.325,.60,.76,.48,-.21],['.crown',.50,.04,.72,.24,.85,.19]
].map(([selector,x,y,delay,sx,sy,curve])=>({el:emblem.querySelector(selector),x,y,delay,sx,sy,curve,base:selector==='.dice'?'translate(-50%,-50%) ':selector==='.crown'?'translateX(-50%) ':''}));
let raf=0;let autoStart=0;const clamp=v=>Math.max(0,Math.min(1,v));
const audio=document.querySelector("#impact"),glitch=document.querySelector("#glitch");

let stormStarted=false;
function startStorm(){stormStarted=true;}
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
 
 if(t>=7.32)startStorm();
 if(t<9.0)raf=requestAnimationFrame(frame);else parent.postMessage('nardino-intro-finished',location.origin);
 }
 raf=requestAnimationFrame(frame);
}

const gate=document.getElementById('awaken');
let ctx,ready,started=false;
try{ctx=new (window.AudioContext||window.webkitAudioContext)();ready=fetch(audio.src).then(r=>{if(!r.ok)throw Error('audio');return r.arrayBuffer();}).then(b=>ctx.decodeAudioData(b));ready.catch(()=>{});}catch{}
gate.addEventListener('click',async()=>{
 if(started)return;started=true;
 const waveStart=performance.now();
 gate.style.setProperty('--wave-scale',String(Math.hypot(innerWidth,innerHeight)/76+3));
 gate.classList.add('awakening');gate.disabled=true;
 let source,gain,unlocked=false;
 // Unlock native media synchronously during the gesture as a fallback.
 audio.volume=0;const native=audio.play().then(()=>{unlocked=true;audio.pause();audio.currentTime=0;}).catch(()=>{});
 const resume=ctx?ctx.resume().catch(()=>{}):Promise.resolve();
 await new Promise(resolve=>setTimeout(resolve,1450));
 try{await resume;if(ctx&&ready&&ctx.state==='running'){
 const b=await Promise.race([ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('decode timeout')),500))]);
 source=ctx.createBufferSource();source.buffer=b;gain=ctx.createGain();source.connect(gain);gain.connect(ctx.destination);
 }}catch{}
 document.body.classList.remove('waiting');
 if(source){const t=ctx.currentTime;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(1,t+.85);source.start(t);}
 else {await native;audio.currentTime=0;audio.volume=1;audio.play().catch(()=>{});}
 replay(false);
 parent.postMessage('nardino-intro-started',location.origin);
 setTimeout(()=>gate.remove(),500);
},{once:true});
