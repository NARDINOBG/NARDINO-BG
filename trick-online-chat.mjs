import {l,element,action,row} from './practice-ui.mjs';

/* Room-only push-to-talk and text chat. The server grants the microphone to one
   verified seated player. There is no chat/mic panel in computer practice. */
const LIMIT=5000;
const stopTracks=stream=>stream?.getTracks().forEach(track=>track.stop());
const blobBase64=blob=>new Promise((resolve,reject)=>{
 const reader=new FileReader();reader.onerror=reject;
 reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(blob);
});
const micSvg='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6"/></svg>';

export function createTrickOnlineChat(request){
 const panel=element('aside','','trick-chat-panel');
 const heading=element('h2',l('Chat','گفت‌وگو'));
 const log=row('trick-chat-log');log.setAttribute('role','log');log.setAttribute('aria-live','polite');
 const form=element('form','','trick-chat-form');
 const input=element('input');input.type='text';input.maxLength=280;input.dir='auto';input.autocomplete='off';
 const send=element('button',l('Send','ارسال'));send.type='submit';form.append(input,send);
 const quick=row('trick-quick-reactions',...['👋','👍','😂','👏','🍀'].map(text=>action(text,()=>void sendMessage(text))));
 const mic=element('button','','trick-chat-mic');mic.type='button';mic.innerHTML=micSvg;mic.setAttribute('aria-pressed','false');
 const micText=element('span');mic.append(micText);
 const status=element('p','','trick-voice-status');status.setAttribute('role','status');
 const hint=element('p','','trick-chat-hint');
 panel.append(heading,log,form,quick,mic,status,hint);
 let cursor,roomId,voice=null,offset=0,hold=null,notice='',sending=false,disposed=false;
 let messageSignature='',voiceLines=[],playing=null,queue=[];
 const urls=new Set();
 const now=()=>Date.now()+offset;
 const canRecord=()=>Boolean(window.MediaRecorder&&navigator.mediaDevices?.getUserMedia);
 function localize(){
  heading.textContent=l('Chat','گفت‌وگو');log.dataset.empty=l('No messages yet','هنوز پیامی نیست');
  input.placeholder=l('Write a message…','پیام بنویس…');input.setAttribute('aria-label',l('Message','پیام'));
  send.textContent=l('Send','ارسال');
  mic.setAttribute('aria-label',l('Hold microphone to talk, up to five seconds','میکروفون را برای صحبت، حداکثر پنج ثانیه نگه دار'));
  hint.textContent=l('Hold for up to 5 seconds. Release to send the voice clip; other players can speak next.','حداکثر ۵ ثانیه نگه دار. با رها کردن، پیام صوتی برای بازیکنان همین اتاق ارسال می‌شود.');
  paint();
 }
 function paint(){
  if(disposed)return;
  const other=voice?.holder&&!voice.own&&voice.expiresAt>now();
  const remaining=hold?.started?Math.max(0,Math.ceil((LIMIT-(performance.now()-hold.started))/1000)):0;
  const waiting=voice?.restUntil>now();
  const unavailable=!canRecord()||!voice;
  mic.disabled=!hold&&(unavailable||other||waiting||sending);
  mic.setAttribute('aria-pressed',String(Boolean(hold)));
  micText.textContent=hold?(hold.started?l('Recording','در حال ضبط')+' · '+remaining+'s':l('Opening microphone…','آماده‌سازی میکروفون…')):l('Hold to talk · 5s','نگه دار · ۵ ثانیه');
  status.textContent=notice||(other?voice.holder+' · '+l('Speaking','در حال صحبت'):sending?l('Sending voice…','ارسال صدا…'):unavailable?l('Microphone unavailable','میکروفون در دسترس نیست'):waiting?l('Next player may speak','نوبت نفر بعد'):l('Microphone ready','میکروفون آماده است'));
 }
 function addMessage(message){
  const line=element('p','','trick-chat-line');line.dir='auto';
  line.append(element('strong',String(message.name??'')),document.createTextNode(String(message.text??'')));
  return line;
 }
 function playNext(){
  if(playing||!queue.length||disposed)return;
  const audio=queue.shift();playing=audio;
  audio.play().catch(()=>{if(playing===audio)playing=null;notice=l('Tap play on a voice message to listen','برای شنیدن پیام صوتی، پخش را بزن');paint();});
 }
 function addVoice(clip){
  if(!clip?.audio||typeof clip.mime!=='string'||!/^audio\/(webm|mp4|ogg|mpeg|aac|x-m4a)/i.test(clip.mime))return;
  try{
   const bytes=Uint8Array.from(atob(clip.audio),letter=>letter.charCodeAt(0));
   const url=URL.createObjectURL(new Blob([bytes],{type:clip.mime}));urls.add(url);
   const line=element('div','','trick-chat-line');line.dir='auto';
   line.append(element('strong',String(clip.name)+' · '+l('Voice','صدا')+' · '+(Math.ceil(clip.durationMs/1000))+'s'));
   const audio=element('audio');audio.controls=true;audio.preload='none';audio.src=url;
   audio.addEventListener('play',()=>{if(playing&&playing!==audio)playing.pause();playing=audio;});
   audio.addEventListener('ended',()=>{if(playing===audio)playing=null;playNext();});
   line.append(audio);voiceLines.push({node:line,url,audio,at:clip.at??0});
   while(voiceLines.length>12){const old=voiceLines.shift();old.audio.pause();old.node.remove();URL.revokeObjectURL(old.url);urls.delete(old.url);queue=queue.filter(a=>a!==old.audio);if(playing===old.audio)playing=null;}
   if(!clip.own){queue.push(audio);playNext();}
  }catch{}
 }
 function update(state){
  if(disposed||!state)return;
  if(roomId!==state.room){roomId=state.room;cursor=undefined;messageSignature='';}
  voice=state.voice??null;if(voice?.serverNow)offset=voice.serverNow-Date.now();
  const messages=state.messages??[];
  const signature=JSON.stringify(messages);
  const clips=voice?.clips??[];
  let newClips=false;
  for(const clip of clips){if(cursor===undefined||clip.seq>cursor){addVoice(clip);cursor=clip.seq;newClips=true;}}
  if(voice&&Number.isSafeInteger(voice.seq))cursor=Math.max(cursor??0,voice.seq);
  if(signature!==messageSignature||newClips){
   const nearBottom=log.scrollHeight-log.scrollTop-log.clientHeight<70;
   const entries=[...messages.map(message=>({node:addMessage(message),at:message.at??0})),...voiceLines].sort((a,b)=>a.at-b.at);
   log.replaceChildren(...entries.map(x=>x.node));
   if(nearBottom||newClips)log.scrollTop=log.scrollHeight;
   messageSignature=signature;
  }
  paint();
 }
 async function sendMessage(text){
  const trimmed=text.trim();if(!trimmed||trimmed.length>280||disposed)return false;
  const result=await request('chat',{text:trimmed});
  if(!result){notice=l('Message not sent. Try again.','پیام ارسال نشد. دوباره تلاش کن.');paint();return false;}
  notice='';paint();return true;
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();const draft=input.value;send.disabled=true;
  try{if(await sendMessage(draft)&&input.value===draft)input.value='';}finally{send.disabled=false;}
 });
 async function cancelLease(token){
  if(token)await request('voice_cancel',{token});
 }
 function release(cancel=false){
  const current=hold;if(!current)return;
  hold=null;current.cancelled=cancel;clearTimeout(current.timer);
  mic.setAttribute('aria-pressed','false');
  if(current.recorder?.state==='recording'){
   sending=true;
   current.duration=Math.max(1,Math.min(LIMIT,Math.round(performance.now()-current.started)));
   current.recorder.stop();stopTracks(current.stream);
  }else{
   stopTracks(current.stream);
   if(current.token)void cancelLease(current.token);
  }
  paint();
 }
 async function press(){
  if(hold||sending||mic.disabled||disposed)return;
  notice='';const current={};hold=current;paint();
  try{
   current.stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(hold!==current){stopTracks(current.stream);return;}
   current.claiming=true;
   const granted=await request('voice_claim',{});current.claiming=false;
   current.token=granted?.voice?.token;
   if(!current.token){stopTracks(current.stream);if(hold===current)hold=null;notice=l('Microphone is busy. Try again.','میکروفون در اختیار بازیکن دیگری است. دوباره تلاش کن.');paint();return;}
   if(hold!==current){stopTracks(current.stream);void cancelLease(current.token);return;}
   const type=['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/webm'].find(x=>MediaRecorder.isTypeSupported?.(x));
   const options={audioBitsPerSecond:32000,...(type?{mimeType:type}:{})};
   let recorder;try{recorder=new MediaRecorder(current.stream,options);}catch{recorder=new MediaRecorder(current.stream);}
   current.recorder=recorder;const chunks=[];
   recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
   recorder.onerror=()=>{if(hold===current)release(true);};
   recorder.onstop=async()=>{
    stopTracks(current.stream);
    if(current.cancelled||!chunks.length){await cancelLease(current.token);sending=false;paint();return;}
    sending=true;paint();
    try{
     const mime=(recorder.mimeType||chunks[0].type||type||'audio/webm').split(';')[0];
     const blob=new Blob(chunks,{type:mime});
     const audio=await blobBase64(blob);
     if(audio.length>160000)throw Error('too large');
     const sent=await request('voice_finish',{token:current.token,audio,mime,durationMs:current.duration??LIMIT});
     if(!sent)throw Error('send failed');
     notice='';
    }catch{await cancelLease(current.token);notice=l('Voice not sent. Try again.','پیام صوتی ارسال نشد. دوباره تلاش کن.');}
    finally{sending=false;paint();}
   };
   current.started=performance.now();
   recorder.start();current.timer=setTimeout(()=>release(),LIMIT);paint();
  }catch{
   if(hold===current)hold=null;stopTracks(current.stream);if(current.token)void cancelLease(current.token);
   notice=l('Microphone unavailable. Check browser permission.','دسترسی میکروفون برقرار نیست؛ مجوز مرورگر را بررسی کن.');paint();
  }
 }
 mic.addEventListener('pointerdown',event=>{
  if(event.button!==0||!event.isPrimary)return;
  event.preventDefault();try{mic.setPointerCapture(event.pointerId);}catch{}
  void press();
 });
 mic.addEventListener('pointerup',()=>release());
 mic.addEventListener('pointercancel',()=>release(true));
 mic.addEventListener('lostpointercapture',()=>release());
 mic.addEventListener('contextmenu',event=>event.preventDefault());
 mic.addEventListener('keydown',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();if(!event.repeat)void press();}});
 mic.addEventListener('keyup',event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();release();}});
 window.addEventListener('blur',()=>release(true));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)release(true);});
 document.addEventListener('languagechange',localize);
 const ticker=setInterval(paint,150);localize();
 return {panel,update,get cursor(){return cursor;},get voicePending(){return sending||Boolean(hold?.claiming);},dispose(){disposed=true;release(true);clearInterval(ticker);for(const line of voiceLines)line.audio.pause();for(const url of urls)URL.revokeObjectURL(url);}};
}
