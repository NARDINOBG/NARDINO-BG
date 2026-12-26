import {friendlySession} from './backgammon-online/friendly-api.mjs';

const welcome=document.getElementById('match-notification-welcome');
const settings=document.getElementById('match-notification-settings');
const controls=document.getElementById('match-notification-controls');
const settingsRoute=location.hash==='#match-notification-settings';
const tr=(en,fa)=>document.documentElement.lang==='fa'?fa:en;
const read=(key)=>{try{return localStorage.getItem(key);}catch{return null;}};
const write=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
const erase=(key)=>{try{localStorage.removeItem(key);}catch{}};
const ios=/iP(?:ad|hone|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const supported=(!ios||installed)&&'serviceWorker' in navigator&&'Notification' in window&&'PushManager' in window;
let api,registration,subscription,key,message='',busy=false;
let preference,device,showIntro=false,attempted=false;
function paragraph(text){const e=document.createElement('p');e.textContent=text;return e;}
function button(text,run){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=run;b.disabled=busy;return b;}
function render(){
 const signedIn=!!api, permission=globalThis.Notification?.permission, enabled=permission==='granted'&&subscription&&read(device)==='on';
 const title=tr('Match notifications','اعلان‌های بازی');
 welcome.setAttribute('aria-label',title);
 const offer=tr('Get a reminder before a scheduled private backgammon match.','پیش از شروع بازی خصوصی تخته‌نرد یادآوری بگیر.');
 const blocked=tr('Allow notifications in your device or browser settings, then return here.','در تنظیمات دستگاه یا مرورگر، اعلان‌های ناردینو را مجاز کن و به اینجا برگرد.');
 const ready=!!(registration&&key);
 const activate=()=>button(tr('Allow notifications','اجازهٔ اعلان‌ها'),toggle);
 const guidance=ios&&!installed
  ?tr('On iPhone or iPad, add NARDINO to your Home Screen, then open it from there.','در آیفون یا آیپد، ناردینو را به صفحهٔ اصلی اضافه کن و از همان‌جا بازش کن.')
  :tr('Notifications aren’t available in this browser.','اعلان‌ها در این مرورگر در دسترس نیستند.');
 if(!supported)controls.replaceChildren(paragraph(guidance));
 else if(!signedIn){
  const a=document.createElement('a');
  a.href='./account.html?return='+encodeURIComponent(new URL('./index.html?menu=1#match-notification-settings',location.href).pathname+'?menu=1#match-notification-settings');
  a.textContent=tr('Sign in to set up match reminders','برای تنظیم یادآوری بازی وارد حساب شو');
  controls.replaceChildren(a);
 }else if(permission==='denied')controls.replaceChildren(paragraph(blocked));
 else if(!ready){
  controls.replaceChildren(paragraph(message||(attempted?tr('Match notifications aren’t available right now. Reload to retry.','اعلان‌ها فعلاً در دسترس نیستند. برای تلاش دوباره صفحه را تازه کن.'):tr('Preparing notifications…','در حال آماده‌کردن اعلان‌ها…'))));
 }else{
  controls.replaceChildren(paragraph(enabled?tr('Reminders are on for this device.','یادآوری روی این دستگاه روشن است.'):offer),
   enabled?button(tr('Turn off reminders','خاموش کردن یادآوری'),toggle):activate());
  if(message){const status=paragraph(message);status.setAttribute('role','status');controls.append(status);}
 }
 welcome.hidden=!(showIntro&&ready&&!enabled&&permission!=='denied'&&!settingsRoute);
 if(!welcome.hidden){
  const label=document.createElement('strong');label.textContent=title;
  welcome.replaceChildren(label,paragraph(offer),activate(),button(tr('Not now','فعلاً نه'),()=>{
   write(preference,'later');showIntro=false;render();
  }));
  if(message){const status=paragraph(message);status.setAttribute('role','status');welcome.append(status);}
 }
}
async function toggle(){
 if(busy||!registration||!key)return;
 const already=subscription&&read(device)==='on'&&Notification.permission==='granted';
 // Safari requires the permission request to happen in the click handler, before any await.
 let consent;
 if(!already){try{consent=Notification.requestPermission();}catch{consent=Promise.resolve('denied');}}
 busy=true;message='';render();
 try{
  if(already){
   await api.rpc('push_device',{p_endpoint:subscription.endpoint,p_p256dh:null,p_auth:null,p_language:'en',p_remove:true});
   await subscription.unsubscribe();
   subscription=null;erase(device);write(preference,'later');
   return;
  }
  const permission=await consent;
  if(permission!=='granted'){
   write(preference,'later');showIntro=false;settings.open=true;document.getElementById('mainDrawer').open=true;
   message=tr('No permission was given. You can set up notifications here later.','اجازه داده نشد. بعداً می‌تونی از همین‌جا اعلان‌ها رو تنظیم کنی.');
   return;
  }
  const padded=key.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(key.length/4)*4,'=');
  subscription??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(padded),c=>c.charCodeAt(0))});
  const {endpoint,keys}=subscription.toJSON();
  await api.rpc('push_device',{p_endpoint:endpoint,p_p256dh:keys.p256dh,p_auth:keys.auth,p_language:document.documentElement.lang==='fa'?'fa':'en'});
  write(device,'on');write(preference,'on');showIntro=false;
 }catch{message=tr('Could not update notifications. Try again.','اعلان‌ها تنظیم نشدند. دوباره امتحان کن.');}
 finally{busy=false;render();}
}
async function prepare(){
 if(!supported){render();return;}
 try{
  api=await friendlySession();
  if(!api)return;
  preference='nardino-notification-onboarding:'+api.user.id;
  device='nardino-friendly-push:'+api.user.id;
  render();
  const worker=new URL('./sw.js',import.meta.url);
  [registration,key]=await Promise.all([navigator.serviceWorker.register(worker,{updateViaCache:'none'}),api.rpc('push_key',{})]);
  if(!key)throw Error('no push key');
  for(let i=0;i<80&&!registration.active;i++)await new Promise(resolve=>setTimeout(resolve,100));
  if(!registration.active)throw Error('inactive worker');
  subscription=await registration.pushManager.getSubscription();
  if(!subscription&&read(device)==='on')erase(device);
  showIntro=!read(preference);
 }catch{registration=null;key=null;}
 finally{attempted=true;render();}
}
if(settingsRoute){const drawer=document.getElementById('mainDrawer');if(drawer)drawer.open=true;settings.open=true;}
render();
if(document.body.classList.contains('games-visible')||document.querySelector('.lab-entry')||settingsRoute)void prepare();
else{
 const watcher=new MutationObserver(()=>{
  if(document.body.classList.contains('games-visible')){watcher.disconnect();void prepare();}
 });
 watcher.observe(document.body,{attributeFilter:['class']});
}
new MutationObserver(render).observe(document.documentElement,{attributeFilter:['lang']});
addEventListener('focus',render);
