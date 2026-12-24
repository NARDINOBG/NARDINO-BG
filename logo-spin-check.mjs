// Opt-in only. This reads on-device timings; no requests, storage, or automatic reporting.
const trace=window.__nardinoSpinTrace;
const split=new URLSearchParams(location.search).get('spincheck')==='2';
const root=document.documentElement;
const style=document.createElement('style');
style.textContent=`
#nardino-spin-check{position:fixed;z-index:120000;inset:auto 12px max(12px,env(safe-area-inset-bottom,0px));max-width:465px;margin:auto;direction:rtl;text-align:right;color:#fff2d0;background:#21192e;border:1px solid #c5a05e;border-radius:12px;padding:10px 13px;font:550 14px/1.5 system-ui;box-shadow:0 4px 22px #0a0711cc}
#nardino-spin-check[hidden]{display:none}
#nardino-spin-check button{font:650 14px system-ui;min-height:40px;margin:4px;padding:4px 12px;color:#1d1625;background:#e1bc76;border:0;border-radius:7px}
#nardino-spin-check pre{direction:ltr;text-align:left;white-space:pre-wrap;font:12px/1.5 system-ui;margin:6px 0;color:#f6e7c8;user-select:text}
html.spincheck-quiet #gameChoices iframe{visibility:hidden!important}
html.spincheck-quiet #gameChoices .choice-art .menu-tile-poster{display:block!important}
html.spincheck-quiet #gameChoices *{animation-play-state:paused!important;transition:none!important}
`;
document.head.append(style);
const panel=document.createElement('section');
panel.id='nardino-spin-check';panel.hidden=true;panel.setAttribute('aria-label','تست چرخش تاس');
const note=document.createElement('p');note.style.margin='0 0 5px';note.textContent='تست چرخش تاس روی این دستگاه';
const start=document.createElement('button');start.type='button';start.textContent=split?'شروع تست ۴۸ ثانیه‌ای':'شروع تست ۳۰ ثانیه‌ای';
const copy=document.createElement('button');copy.type='button';copy.textContent='کپی نتیجه';copy.hidden=true;
const report=document.createElement('pre');report.hidden=true;
panel.append(note,start,copy,report);document.body.append(panel);
function ready(){
 panel.hidden=!document.body.classList.contains('games-visible')||root.classList.contains('nardino-tap-pending')||root.classList.contains('nardino-intro-docking');
}
const observe=new MutationObserver(ready);
observe.observe(root,{attributes:true,attributeFilter:['class']});
observe.observe(document.body,{attributes:true,attributeFilter:['class']});
ready();
function stats(gaps){
 const sorted=[...gaps].sort((a,b)=>a-b);
 if(!sorted.length)return null;
 const get=p=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*p))];
 return {n:sorted.length,median:get(.5),p95:get(.95),worst:sorted.at(-1),over33:sorted.filter(x=>x>33.8).length,over50:sorted.filter(x=>x>50).length};
}
function describe(s){
 if(!s)return '—';
 return 'median '+s.median.toFixed(1)+' ms · p95 '+s.p95.toFixed(1)+' ms · worst '+s.worst.toFixed(1)+' ms · >50 ms: '+s.over50+'/'+s.n;
}
function renderer(){
 const frame=document.querySelector('#nardino-launch-intro.nardino-intro-docked')??document.querySelector('#logoFrame');
 try{
  const d=frame?.contentDocument,n=d?.querySelector('.dice');
  if(n?.classList.contains('metal-rendered'))return 'WebGL';
  return n?'fallback':'not found';
 }catch{return 'unknown';}
}
const phases=split?[
 ['Menu normal','منوی معمول',true,true],
 ['Tiles only (storm paused)','فقط آیکن‌ها؛ رعدوبرق متوقف',false,true],
 ['Logo only','فقط تاس؛ حرکت‌های منو متوقف',false,false],
 ['Storm only (tiles paused)','فقط رعدوبرق؛ آیکن‌ها ثابت',true,false],
]:[
 ['Menu normal','منوی معمول',true,true],
 ['Logo only','فقط تاس؛ حرکت‌های منو متوقف',false,false],
];
const period=split?12000:15000;
let running=false,raf=0,video,wasPlaying;
function applyPhase(storm,tiles){
 root.classList.toggle('spincheck-quiet',!tiles);
 if(!video)return;
 if(!storm)video.pause();
 else if(wasPlaying&&video.paused)video.play().catch(()=>{});
}
function stop(message){
 running=false;cancelAnimationFrame(raf);trace.onFrame=null;applyPhase(true,true);video=null;wasPlaying=false;
 start.disabled=false;note.textContent=message;
}
const interrupt=()=>{if(running)stop('برای اندازه‌گیری، تب رو باز نگه دار و دوباره شروع کن.');};
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();});
window.addEventListener('pagehide',interrupt);
start.onclick=()=>{
 if(running)return;running=true;start.disabled=true;copy.hidden=true;report.hidden=true;
 video=document.querySelector('#menuStorm video');wasPlaying=!!video&&!video.paused;
 let phase=0,from=performance.now(),ui=[],die=[],priorUi,priorDie,result=[];
 function progress(){
  const [,label,storm,tiles]=phases[phase];
  applyPhase(storm,tiles);note.textContent='مرحلهٔ '+(phase+1).toLocaleString('fa')+' از '+phases.length.toLocaleString('fa')+': '+label;
 }
 progress();
 trace.onFrame=t=>{
  if(t-from<1000)return;
  if(priorDie!==undefined&&t>=priorDie)die.push(t-priorDie);
  priorDie=t;
 };
 function frame(t){
  if(!running)return;
  if(t-from>=1000){if(priorUi!==undefined)ui.push(t-priorUi);priorUi=t;}
  if(t-from>=period){
   result.push({label:phases[phase][0],renderer:renderer(),page:stats(ui),dice:stats(die)});
   if(++phase<phases.length){
    from=t;ui=[];die=[];priorUi=priorDie=undefined;progress();
   }else{
    report.textContent=result.map(r=>r.label+' · '+r.renderer+'\nPage: '+describe(r.page)+'\nDie: '+describe(r.dice)).join('\n\n');
    report.hidden=false;copy.hidden=false;stop('تست کامل شد. از نتیجه عکس بگیر یا متنش رو بفرست.');return;
   }
  }
  raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
};
copy.onclick=async()=>{try{await navigator.clipboard.writeText(report.textContent);note.textContent='نتیجه کپی شد.';}catch{note.textContent='اگه کپی نشد، از نتیجه عکس بگیر.';}};
