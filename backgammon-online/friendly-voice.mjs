import {friendlySession} from './friendly-api.mjs';
const l=(en,fa)=>document.documentElement.lang==='fa'?fa:en;
export async function attachFriendlyVoice(room,{deferIdle=()=>false}={}){
 const api=await friendlySession();
 if(!api)return;
 const args={p_room:room};
 let initial=await api.rpc('voice_state',{...args,p_after:null});
 if(!initial)return;
 const css=document.createElement('link');css.rel='stylesheet';css.href='/backgammon-online/friendly-rooms.css';document.head.append(css);
 const panel=document.createElement('aside');panel.className='friendly-voice';panel.setAttribute('aria-label',l('Voice chat','گفت‌وگوی صوتی'));
 const talk=document.createElement('button'), caption=document.createElement('small'), enable=document.createElement('button');
 talk.type=enable.type='button';enable.textContent=l('Enable voice audio','فعال کردن پخش صدا');
 talk.textContent=l('Hold to talk · 5s','برای صحبت نگه دار · ۵ ثانیه');caption.setAttribute('aria-live','off');
 panel.append(talk,caption,enable);document.body.append(panel);
 let pressed=false,requesting=false,recorder,stopTimer,deadline=0,delta=0,cursor=initial.position,occupied=initial.busy,polling=false;
 let player=new Audio(), queue=[],playing=false,allowedToPlay=false;
 function next(){
  if(playing||!allowedToPlay||!queue.length)return;
  const clip=queue.shift(),src=URL.createObjectURL(new Blob([Uint8Array.from(atob(clip.data),c=>c.charCodeAt(0))],{type:clip.mime}));
  let stopTimer;
  const done=()=>{
   clearTimeout(stopTimer);player.onended=player.onerror=null;player.pause();playing=false;URL.revokeObjectURL(src);next();
  };
  playing=true;player.onended=player.onerror=done;player.src=src;
  player.play().then(()=>{stopTimer=setTimeout(done,5000);}).catch(()=>{
   allowedToPlay=false;enable.hidden=false;queue.unshift(clip);done();
  });
 }
 // A silent WAV unlocks playback on browsers that require a user gesture.
 enable.onclick=()=>{
  allowedToPlay=true;enable.hidden=true;
  if(queue.length)next();
  else{
   player.src='data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQQAAACAgICA';
   void player.play().catch(()=>{enable.hidden=false;allowedToPlay=false;});
  }
 };
 function stop(){
  pressed=false;clearTimeout(stopTimer);
  if(recorder?.state==='recording')recorder.stop();
  deadline=0;
 }
 function status(){
  const left=Math.max(0,Math.ceil((deadline-performance.now())/1000));
  const other=Math.max(0,Math.ceil((Date.parse(occupied?.until)-Date.now()-delta)/1000));
  caption.textContent=left?l('Recording','در حال ضبط')+' · '+left+'s':
    other?occupied.name+' · '+other+'s':l('Microphone available','میکروفن آزاد است');
 }
 async function start(event){
  if(pressed||requesting||recorder?.state==='recording'||(event.type==='pointerdown'&&event.button!==0))return;
  if(event.type==='pointerdown'){event.preventDefault();talk.setPointerCapture(event.pointerId);}
  else if(![' ','Enter'].includes(event.key)||event.repeat)return;
  else event.preventDefault();
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){caption.textContent=l('Microphone unavailable','میکروفن در دسترس نیست');return;}
  pressed=true;requesting=true;
  let stream,lease;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!pressed)return;
   const requested=performance.now();
   lease=await api.rpc('voice_take',args);
   if(!lease||!pressed)return;
   const supported=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
   recorder=new MediaRecorder(stream,{audioBitsPerSecond:32000,...(supported?{mimeType:supported}:{})});
   const parts=[],mine=lease,started=performance.now(),activeRecorder=recorder;
   const limit=Math.max(100,5000-(started-requested));
   recorder.ondataavailable=chunk=>{if(chunk.data.size)parts.push(chunk.data);};
   recorder.onstop=async()=>{
    stream.getTracks().forEach(track=>track.stop());
    const mime=(activeRecorder.mimeType||supported||'audio/webm').split(';')[0];
    const blob=new Blob(parts,{type:mime});
    try{
     const b64=blob.size&&blob.size<=120000?btoa(Array.from(new Uint8Array(await blob.arrayBuffer()),c=>String.fromCharCode(c)).join('')):null;
     await api.rpc('voice_send',{...args,p_token:mine.token,p_mime:mime,p_base64:b64});
    }catch{caption.textContent=l('Voice clip could not be sent.','ارسال پیام صوتی انجام نشد.');}
   };
   recorder.start();lease=null;deadline=started+limit;stopTimer=setTimeout(stop,limit);status();
  }catch{caption.textContent=l('Could not use the microphone.','استفاده از میکروفن ممکن نشد.');}
  finally{
   requesting=false;
   if(recorder?.state!=='recording'){
    pressed=false;stream?.getTracks().forEach(track=>track.stop());
    if(lease)void api.rpc('voice_send',{...args,p_token:lease.token,p_mime:null,p_base64:null}).catch(()=>{});
   }
  }
 }
 talk.addEventListener('pointerdown',start);
 talk.addEventListener('keydown',start);
 talk.addEventListener('keyup',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();stop();}});
 for(const event of ['pointerup','pointercancel','lostpointercapture','blur'])talk.addEventListener(event,stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
 addEventListener('pagehide',()=>{stop();player.pause();});
 setInterval(status,180);
 let lastVoicePollAt=0;
 setInterval(async()=>{
  if(polling||document.hidden)return;
  const usingVoice=allowedToPlay||pressed||requesting||playing||Date.parse(occupied?.until)>Date.now()+delta;
  const now=Date.now();
  if(!usingVoice&&(deferIdle()||now-lastVoicePollAt<3500))return;
  lastVoicePollAt=now;polling=true;
  try{
   const state=await api.rpc('voice_state',{...args,p_after:cursor});panel.hidden=!state;
   if(!state){stop();player.pause();queue=[];return;}
   delta=Date.parse(state.now)-Date.now();occupied=state.busy;
   for(const note of state.notes){
    cursor=note.id;queue.push(note);
   }
   queue=queue.slice(-8);next();
  }catch{}finally{polling=false;}
 },700);
}
