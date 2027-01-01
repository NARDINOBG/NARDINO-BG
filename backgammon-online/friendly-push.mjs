import {local} from '../backgammon-shell.mjs?v=support-categories-2';

export async function setupFriendlyPush(api){
 const panel=document.querySelector('#notificationSettings');
 const toggle=document.createElement('button'),status=document.createElement('p');
 toggle.className='bg-button';toggle.type='button';status.setAttribute('role','status');
 panel.append(toggle,status);
 if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
  toggle.hidden=true;
  status.textContent=local('For iPhone notifications, add NARDINO to your Home Screen and open it from there.',
   'برای اعلان آیفون، ناردینو را به صفحهٔ اصلی اضافه کن و از همان‌جا بازش کن.');
  return;
 }
 let registration,subscription,key;
 const storageKey='nardino-friendly-push:'+api.user.id;
 const render=()=>{
  toggle.textContent=subscription&&localStorage.getItem(storageKey)==='on'
   ?local('Turn off match notifications','قطع اعلان‌های بازی')
   :local('Enable match notifications','فعال کردن اعلان‌های بازی');
 };
 toggle.disabled=true;
 render();
 try{
  [registration,key]=await Promise.all([
   navigator.serviceWorker.register('/friendly-push-sw.js'),
   api.rpc('push_key',{})
  ]);
  if(!key)throw new Error('Push unavailable');
  registration=await navigator.serviceWorker.ready;
  subscription=await registration.pushManager.getSubscription();
  toggle.disabled=false;render();
 }catch{
  status.textContent=local('Match notifications are unavailable right now.','اعلان بازی فعلاً در دسترس نیست.');
  return;
 }
 toggle.onclick=async()=>{
  toggle.disabled=true;
  try{
   if(subscription&&localStorage.getItem(storageKey)==='on'){
    await api.rpc('push_device',{p_endpoint:subscription.endpoint,p_p256dh:null,p_auth:null,p_language:'en',p_remove:true});
    await subscription.unsubscribe();
    subscription=null;localStorage.removeItem(storageKey);
    status.textContent=local('Match notifications are off.','اعلان‌های بازی خاموش شد.');
   }else{
    if(await Notification.requestPermission()!=='granted'){
     status.textContent=local('Allow notifications in your device settings.','در تنظیمات دستگاه به ناردینو اجازهٔ اعلان بده.');
     return;
    }
    const padded=key.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(key.length/4)*4,'=');
    subscription??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(padded),c=>c.charCodeAt(0))});
    const {endpoint,keys}=subscription.toJSON();
    await api.rpc('push_device',{p_endpoint:endpoint,p_p256dh:keys.p256dh,p_auth:keys.auth,
     p_language:document.documentElement.lang==='fa'?'fa':'en'});
    localStorage.setItem(storageKey,'on');
    status.textContent=local('Match notifications are on for this device.','اعلان‌های بازی روی این دستگاه روشن شد.');
   }
  }catch{
   status.textContent=local('Could not update match notifications.','تنظیم اعلان‌های بازی انجام نشد.');
  }finally{toggle.disabled=false;render();}
 };
 document.addEventListener('backgammonlanguage',render);
}
