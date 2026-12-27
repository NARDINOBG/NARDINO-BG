import {friendlySession} from './backgammon-online/friendly-api.mjs';

const welcome=document.getElementById('match-notification-welcome');
const tr=(en,fa)=>document.documentElement.lang==='fa'?fa:en;
const read=(key)=>{try{return localStorage.getItem(key);}catch{return null;}};
const write=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
const ios=/iP(?:ad|hone|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const supported=(!ios||installed)&&'serviceWorker' in navigator&&'Notification' in window&&'PushManager' in window;
let api,registration,key,preference,device,busy=false;
const ready=()=>Boolean(registration?.active&&key);
function paragraph(text){const n=document.createElement('p');n.textContent=text;return n;}
function button(text,run){const n=document.createElement('button');n.type='button';n.textContent=text;n.onclick=run;return n;}
function render(){
 if(!welcome)return;
 const notify=supported&&ready()&&!busy&&Notification.permission==='default'&&!read(preference);
 welcome.hidden=!notify;
 if(!notify)return;
 const title=tr('Match reminders','یادآوری بازی');
 welcome.setAttribute('aria-label',title);
 const label=document.createElement('strong');label.textContent=title;
 welcome.replaceChildren(label,paragraph(tr('Get a device notification before a scheduled private match.','قبل از شروع بازی خصوصی زمان‌بندی‌شده، روی همین دستگاه اعلان بگیر.')),
  button(tr('Allow notifications','اجازهٔ اعلان‌ها'),askPermission),
  button(tr('Not now','فعلاً نه'),()=>{write(preference,'later');render();}));
}
async function registerAllowed(){
 if(busy||!ready()||Notification.permission!=='granted')return;
 busy=true;render();
 try{
  let subscription=await registration.pushManager.getSubscription();
  if(!subscription){
   const padded=key.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(key.length/4)*4,'=');
   subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(padded),c=>c.charCodeAt(0))});
  }
  const lang=document.documentElement.lang==='fa'?'fa':'en';
  const registered='registered:'+subscription.endpoint+':'+lang;
  if(read(device)!==registered){
   const {endpoint,keys}=subscription.toJSON();
   await api.rpc('push_device',{p_endpoint:endpoint,p_p256dh:keys.p256dh,p_auth:keys.auth,p_language:lang});
   write(device,registered);
  }
  write(preference,'on');
 }catch{}finally{busy=false;render();}
}
async function askPermission(){
 if(busy||!ready())return;
 let consent;
 try{consent=Notification.requestPermission();}catch{consent=Promise.resolve('denied');}
 busy=true;render();
 try{if(await consent!=='granted')write(preference,'later');}
 catch{write(preference,'later');}
 finally{busy=false;render();}
 void registerAllowed();
}
async function prepare(){
 if(!welcome||!supported)return;
 try{
  api=await friendlySession();if(!api)return;
  preference='nardino-notification-onboarding:'+api.user.id;
  device='nardino-friendly-push:'+api.user.id;
  [registration,key]=await Promise.all([navigator.serviceWorker.register(new URL('./sw.js',import.meta.url),{updateViaCache:'none'}),api.rpc('push_key',{})]);
  if(!key)return;
  for(let i=0;i<80&&!registration.active;i++)await new Promise(resolve=>setTimeout(resolve,100));
  render();void registerAllowed();
 }catch{}
}
render();
void prepare();
if(welcome&&supported){
 new MutationObserver(()=>{render();void registerAllowed();}).observe(document.documentElement,{attributeFilter:['lang']});
 addEventListener('focus',()=>{render();void registerAllowed();});
}
