import {t} from './language.mjs?v=academy-locale';
const words=["خوب بازی کردی","برش خوبی بود","دمت گرم یار","چه دستی!","موفق باشی"];
const emoji=[['😂',"خنده"],['😢',"گریه"],['😠',"عصبانیت"],['😮',"تعجب"],['👍',"لایک"],['❤️',"قلب"]];
const limit=5000;
const el=id=>document.getElementById(id);

export function tableChat(seat){
 const menu=el('messages'),panel=el('chatPanel'),mic=el('mic'),status=el('micStatus');
 let message='',lastSent=-Infinity,timer,hold=null,latest=null,playback,playbackUrl;
 const choices=[];
 let muted=false,lastTap=0,pointerStarted=0;
 function toggleMicrophone(){
  muted=!muted;
  if(muted){release(true);clearPlayback();}
  mic.dataset.muted=String(muted);
  show(muted?t('میکروفن خاموش است'):'');
 }
 function paint(){
  const name=el('seatClock'+seat)?.parentElement?.querySelector('.name');
  if(!name)return;
  let bubble=name.parentElement.querySelector('.seatMessage');
  if(!bubble){
   bubble=document.createElement('span');bubble.className='seatMessage';bubble.dir='rtl';
   bubble.setAttribute('role','status');name.after(bubble);
  }
  bubble.textContent=t(message);
 }
 function makeChoice(text,label){
  const node=document.createElement('button');
  node.type='button';const localize=()=>{node.textContent=t(text);node.setAttribute('aria-label',t(label));};
  localize();document.addEventListener('languagechange',localize);
  node.onclick=()=>{
   if(Date.now()-lastSent<limit)return;
   lastSent=Date.now();message=text;paint();
   choices.forEach(choice=>{choice.disabled=true;});
   clearTimeout(timer);
   timer=setTimeout(()=>{message='';paint();choices.forEach(choice=>{choice.disabled=false;});},limit);
  };
  choices.push(node);return node;
 }
 el('quickWords').append(...words.map(value=>makeChoice(value,value)));
 el('quickEmoji').append(...emoji.map(([icon,label])=>makeChoice(icon,label)));
 function closeMenu(){
  panel.hidden=true;menu.setAttribute('aria-expanded','false');
 }
 menu.onclick=()=>{
  if(!panel.hidden){closeMenu();return;}
  panel.hidden=false;menu.setAttribute('aria-expanded','true');
 };
 document.addEventListener('pointerdown',event=>{
  if(!panel.hidden&&!panel.contains(event.target)&&!menu.contains(event.target))closeMenu();
 });
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){closeMenu();menu.focus();}});
 const show=text=>{status.hidden=!text;status.textContent=text;};
 function clearPlayback(){
  if(playback){playback.pause();playback=null;}
  if(playbackUrl){URL.revokeObjectURL(playbackUrl);playbackUrl=null;}
 }
 function release(cancel=false){
  if(!hold)return;
  const current=hold;
  hold=null;current.cancelled=cancel;
  clearTimeout(current.timer);mic.setAttribute('aria-pressed','false');
  if(current.recorder?.state==='recording')current.recorder.stop();
  else show('');
 }
 async function press(){
  if(hold||muted)return;
  clearPlayback();
  const current={};
  hold=current;latest=current;
  mic.setAttribute('aria-pressed','true');
  show(t("برای ضبط نگه دار · حداکثر پنج ثانیه"));
  try{
   if(!window.MediaRecorder||!navigator.mediaDevices?.getUserMedia)throw new Error('unavailable');
   const activeStream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(hold!==current){activeStream.getTracks().forEach(track=>track.stop());return;}
   current.stream=activeStream;
   const chunks=[];
   const recorder=new MediaRecorder(activeStream);
   current.recorder=recorder;
   recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
   recorder.onstop=()=>{
    activeStream.getTracks().forEach(track=>track.stop());
    if(current.cancelled||!chunks.length){if(!hold)show('');return;}
    if(latest!==current||hold)return;
    playbackUrl=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType||chunks[0].type}));
    playback=new Audio(playbackUrl);
    playback.onended=()=>{clearPlayback();show('');};
    show(t("پخش آزمایشی روی این دستگاه"));
    playback.play().catch(()=>{
     show(t("برای شنیدن ضبط، دکمهٔ پخش را بزن."));
     status.append(' ',makePlaybackButton());
    });
   };
   recorder.start();
   show(t("در حال ضبط · برای پایان رها کن"));
   current.timer=setTimeout(()=>release(),limit);
  }catch{
   if(hold!==current)return;
   release(true);
   current.stream?.getTracks().forEach(track=>track.stop());
   show(t("میکروفن در دسترس نیست. دسترسی مرورگر را بررسی کن."));
  }
 }
 function makePlaybackButton(){
  const node=document.createElement('button');
  node.type='button';node.textContent=t("پخش");
  node.onclick=()=>playback?.play().catch(()=>show(t("پخش صدا در دسترس نیست.")));
  return node;
 }
 mic.onpointerdown=event=>{
  if(event.button!==0||!event.isPrimary)return;
  event.preventDefault();
  pointerStarted=performance.now();
  mic.setPointerCapture(event.pointerId);
  void press();
 };
 mic.onpointerup=()=>{
  if(performance.now()-pointerStarted>=250){lastTap=0;release();return;}
  release(true);
  const now=performance.now();
  if(lastTap&&now-lastTap<350){lastTap=0;toggleMicrophone();return;}
  lastTap=now;
 };
 mic.onpointercancel=()=>release(true);
 mic.onlostpointercapture=()=>release();
 mic.onkeydown=event=>{
  if(event.key.toLowerCase()==='m'&&!event.repeat){toggleMicrophone();return;}
  if(![' ','Enter'].includes(event.key))return;
  event.preventDefault();if(!event.repeat)press();
 };
 mic.onkeyup=event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();release();}};
 window.addEventListener('blur',()=>{if(hold)release(true);});
 return {paint,reset(){
  closeMenu();release(true);latest=null;clearPlayback();clearTimeout(timer);message='';lastSent=-Infinity;
  choices.forEach(choice=>{choice.disabled=false;});show('');paint();
 }};
}
