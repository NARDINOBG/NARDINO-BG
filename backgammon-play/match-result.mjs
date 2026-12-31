import {volumePercent,volumeGain,pcmScaledURL} from '../audio-settings.mjs?v=734';
const soundPath=new URL('../audio/nardino-crowd-win.mp3?v=concert-cheer',import.meta.url).href;
let soundBytes;
const heard=new Set();

export function playVictory(context,matchKey){
 const volume=volumePercent('victory');if(!volume)return;
 const key='nardino-crowd-victory:'+matchKey;
 try{if(localStorage.getItem(key))return;}catch{}
 if(heard.has(key))return;
 heard.add(key);
 soundBytes??=fetch(soundPath).then(response=>{
  if(!response.ok||!response.headers.get('Content-Type')?.startsWith('audio/'))return null;
  return response.arrayBuffer();
 }).catch(()=>null);
 void soundBytes.then(async bytes=>{
  if(!bytes)return;
  if(context?.state==='running'){
   const buffer=await context.decodeAudioData(bytes.slice(0));
   const clip=context.createBufferSource();
   clip.buffer=buffer;
   const out=context.createGain();out.gain.value=volumeGain(volume);clip.connect(out);out.connect(context.destination);
   clip.start();
  }else{
   const AudioCtx=globalThis.AudioContext||globalThis.webkitAudioContext;
   const decodeContext=context|| (AudioCtx?new AudioCtx():null);
   if(!decodeContext)return;
   const buffer=await decodeContext.decodeAudioData(bytes.slice(0)),url=pcmScaledURL(buffer,volume);
   const player=new globalThis.Audio(url);player.onended=player.onerror=()=>URL.revokeObjectURL(url);
   try{await player.play();}catch{URL.revokeObjectURL(url);}
  }
  try{localStorage.setItem(key,'1');}catch{}
 }).catch(()=>{});
}


export function playDefeat(context,matchKey){
 const volume=volumeGain(volumePercent('defeat'));if(!volume)return;
 const key='nardino-defeat:'+matchKey;
 try{if(localStorage.getItem(key))return;}catch{}
 if(heard.has(key)||!context||context.state!=='running')return;
 heard.add(key);
 // Original signal: five short, softened downward tones, not a song.
 const base=context.currentTime+.025;
 const frequencies=[361,329,289,251,196];
 frequencies.forEach((frequency,index)=>{
  const t=base+index*.145,duration=index===4?.24:.116;
  const tone=context.createOscillator(),gain=context.createGain();
  tone.type='triangle';tone.frequency.setValueAtTime(frequency,t);
  tone.frequency.exponentialRampToValueAtTime(frequency*.90,t+duration);
  gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0001,.055*volume),t+.014);
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  tone.connect(gain);gain.connect(context.destination);tone.start(t);tone.stop(t+duration+.01);
 });
 try{localStorage.setItem(key,'1');}catch{}
}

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
