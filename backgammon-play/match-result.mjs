import {installResultAudio,playResultClip} from '../audio-settings.mjs?v=749';
const heard=new Set(), pendingResults=new Map();
if(typeof document!=='undefined')installResultAudio();

function playOnce(kind,context,matchKey){
 const key=(kind==='victory'?'nardino-crowd-victory:':'nardino-defeat:')+matchKey;
 try{if(localStorage.getItem(key))return Promise.resolve(true);}catch{}
 if(heard.has(key))return Promise.resolve(true);
 if(pendingResults.has(key))return pendingResults.get(key);
 const promise=playResultClip(kind,context).then(played=>{
  // Never mark a rejected, blocked or failed sound as heard.
  if(played){heard.add(key);try{localStorage.setItem(key,'1');}catch{}}
  return played;
 }).catch(()=>false).finally(()=>pendingResults.delete(key));
 pendingResults.set(key,promise);
 return promise;
}
export const playVictory=(context,matchKey)=>playOnce('victory',context,matchKey);
export const playDefeat=(context,matchKey)=>playOnce('defeat',context,matchKey);

const palettes=[
 ['#795116','#ffdf7c','#fff8d3'],['#4a5261','#c9d0da','#fff'],
 ['#661024','#ed4567','#ffd1c0'],['#582b1b','#dc9362','#ffe2bd'],
 ['#471875','#a46cf3','#f0d5ff'],['#136847','#4add8b','#e5ffab']
];

export function celebrate(container,won){
 container.replaceChildren();
 if(!won||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 container.classList.add('metallic-confetti');
 const floor=document.createElement('div');
 floor.className='confetti-floor';
 const pieces=document.createDocumentFragment();
 for(let i=0;i<114;i++){
  const piece=document.createElement('span');
  const [shade,metal,flash]=palettes[i%palettes.length];
  const duration=3.3+Math.random()*3.2,x=Math.random()*100,drift=Math.random()*130-65;
  const width=2+Math.random()*4,length=i%3?7+Math.random()*13:24+Math.random()*22;
  piece.style.cssText=[
   '--left:'+x+'%','--shade:'+shade,'--metal:'+metal,'--flash:'+flash,
   '--width:'+width+'px','--length:'+length+'px','--duration:'+duration+'s',
   '--delay:'+Math.random()*.65+'s','--drift:'+drift+'px',
   '--spin:'+(i%2?1:-1)*(1+i%4)+'turn'
  ].join(';');
  piece.addEventListener('animationiteration',event=>{
   if(event.target!==piece||floor.childElementCount>=170)return;
   const settled=document.createElement('span');
   settled.style.cssText=[
    '--landing:clamp(1%, calc('+x+'% + '+drift+'px), 98%)','--metal:'+metal,'--flash:'+flash,
    '--length:'+Math.min(34,length)+'px','--tilt:'+(Math.random()*42-21)+'deg',
    '--layer:'+Math.random()*Math.min(17,3+floor.childElementCount*.08)+'px'
   ].join(';');
   floor.append(settled);
  });
  piece.append(document.createElement('span'));
  pieces.append(piece);
 }
 container.append(floor,pieces);
}

export function replayPlayer(button,index,length,show){
 let timer;
 function label(playing){
  const fa=document.documentElement.lang==='fa';
  button.textContent=playing?(fa?'مکث':'Pause'):(fa?'پخش':'Play');
  button.setAttribute('aria-pressed',String(playing));
 }
 function stop(){
  clearInterval(timer);
  timer=undefined;
  label(false);
 }
 button.onclick=()=>{
  if(timer){stop();return;}
  if(length()<2)return;
  if(index()>=length()-1)show(0);
  label(true);
  timer=setInterval(()=>{
   const next=index()+1;
   if(next<length())show(next);
   if(next>=length()-1)stop();
  },760);
 };
 return {stop};
}
