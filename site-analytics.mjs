import {origin,key} from './nardino-auth-config.mjs';

// No URLs, IPs, device fingerprints, emails or profile data are sent.
// This is a lightweight aggregate estimate. It never awaits or refreshes login.
const VISITOR='nardino-stat-visitor-v1',LOGIN='nardino-staging-account';
// Intentionally disabled until schema, retention policy and privacy disclosure are approved.
export const ANALYTICS_COLLECTION_ENABLED=false;
// Even if copied to the main-site bundle, collection cannot start there.
export const ANALYTICS_ALLOWED_DEPLOYMENT='test';
const CONSENT='nardino-stat-consent-v1';
export const analyticsPermitted=(deployment,storage,optOut=false)=> {
 try{return ANALYTICS_COLLECTION_ENABLED&&deployment===ANALYTICS_ALLOWED_DEPLOYMENT&&!optOut&&storage.getItem(CONSENT)==='allow';}catch{return false;}
};
export function setAnalyticsConsent(storage,allow){
 try{storage.setItem(CONSENT,allow?'allow':'deny');if(!allow)storage.removeItem(VISITOR);return true;}catch{return false;}
}
const optedOut=()=>navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
export function mountAnalyticsPrivacyNotice(){
 if(!ANALYTICS_COLLECTION_ENABLED||typeof window==='undefined'||deploymentFor(location.hostname)!==ANALYTICS_ALLOWED_DEPLOYMENT||window.top!==window||optedOut())return;
 if(document.getElementById('nd-analytics-privacy'))return;
 const panel=document.createElement('aside');panel.id='nd-analytics-privacy';
 const fa=document.documentElement.lang==='fa';const l=(en,persian)=>fa?persian:en;
 panel.setAttribute('aria-label',l('Optional analytics','آمار اختیاری'));
 panel.style.cssText='position:fixed;z-index:6000;bottom:max(10px,env(safe-area-inset-bottom));right:max(10px,env(safe-area-inset-right));max-width:min(340px,90vw);background:#12243e;border:1px solid #c3a269;border-radius:10px;color:white;padding:10px;font:14px/1.5 system-ui;box-shadow:0 3px 15px #0008';
 const message=document.createElement('p');message.textContent=l('Optional test analytics: random browser ID, page counts, signed-in active and play time. No IP or fingerprint stored in analytics; approximate activity, not exact game time. Retained up to 90 days and visible to authorized site admins. You can decline or withdraw anytime; play is unaffected.','آمار اختیاری نسخهٔ آزمایشی: شناسهٔ تصادفی مرورگر، تعداد بازدید، زمان فعالیت و بازی حساب. IP یا اثرانگشت در آمار ذخیره نمی‌شود؛ زمان تقریبی است. نگهداری تا ۹۰ روز و فقط برای مدیریت مجاز. هر زمان می‌توانی رد کنی یا لغو کنی؛ بازی تغییری نمی‌کند.');
 const button=(label)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='margin:3px;border:1px solid #c3a269;border-radius:7px;padding:5px 8px;background:#12243e;color:white;cursor:pointer';return b;};
 const allow=button(l('Allow','موافقم')),decline=button(l('No thanks / turn off','خیر / خاموش')),settings=button(l('Analytics privacy','حریم آمار'));
 const compact=()=>{message.hidden=true;allow.hidden=true;decline.hidden=true;settings.hidden=false;};
 const expand=()=>{message.hidden=false;allow.hidden=false;decline.hidden=false;settings.hidden=true;};
 settings.onclick=expand;
 const choose=allowed=>{if(setAnalyticsConsent(localStorage,allowed)){compact();window.dispatchEvent(new Event('nardino-analytics-consent'));}else{message.textContent=l('Preference could not be saved. Analytics remains off.','تنظیم ذخیره نشد. آمار خاموش می‌ماند.');}};
 allow.onclick=()=>choose(true);decline.onclick=()=>choose(false);
 panel.append(message,allow,decline,settings);document.body.append(panel);
 try{localStorage.getItem(CONSENT)==null?expand():compact();}catch{expand();}
}
const dayMS=86400000;
export function deploymentFor(host){
 if(host==='nardinobg.github.io')return 'test';
 if(host==='nardino.games'||host==='www.nardino.games')return 'production';
 return null;
}
export function getVisitor(storage,getUUID,now=Date.now()){
 try{
  const previous=JSON.parse(storage.getItem(VISITOR)||'null');
  if(previous&&typeof previous.id==='string'&&/^[0-9a-f-]{36}$/i.test(previous.id)
   &&Number.isFinite(previous.created)&&now>=previous.created&&now-previous.created<90*dayMS)return previous.id;
  const next={id:getUUID(),created:now};
  storage.setItem(VISITOR,JSON.stringify(next));return next.id;
 }catch{return getUUID();}
}
export function payload(deployment,visitor,pageView,active,playing){
 return {p_deployment:deployment,p_visitor:visitor,p_page_view:!!pageView,p_active:!!active,p_playing:!!active&&!!playing};
}
function accessToken(){
 for(const name of ['localStorage','sessionStorage'])try{
  const old=JSON.parse(window[name].getItem(LOGIN)||'null');
  if(old&&typeof old.access_token==='string'&&(old.expires_at==null||Number(old.expires_at)>Date.now()/1000))return old.access_token;
 }catch{}
 return null;
}
let playing=false,playingSince=Infinity,booted=false;
export function setAnalyticsGameActive(active){
 if(!ANALYTICS_COLLECTION_ENABLED)return;
 const next=active===true;
 if(next&&!playing)playingSince=performance.now();
 if(!next)playingSince=Infinity;
 playing=next;
}
function boot(){
 try{
  if(booted||!ANALYTICS_COLLECTION_ENABLED||window.top!==window||optedOut())return;
  const deployment=deploymentFor(location.hostname);
  if(!deployment||/(?:^|\/)(?:admin|[^/]*-admin|offline)\.html$/i.test(location.pathname))return;
  if(typeof crypto?.randomUUID!=='function')return;
  if(!analyticsPermitted(deployment,window.localStorage,optedOut()))return;
  booted=true;
  let pending=false,unavailable=false,viewNeeded=true,lastInteraction=Date.now(),lastTick=performance.now(),visibleSince=performance.now();
  const visible=()=>document.visibilityState==='visible'&&!document.hidden;
  async function ping(pageView,active){
   if(unavailable||!visible()||pending||!analyticsPermitted(deployment,window.localStorage,optedOut()))return false;
   pending=true;
   const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),8000);
   try{
    const visitor=getVisitor(window.localStorage,()=>crypto.randomUUID());
    const token=accessToken(),body=payload(deployment,visitor,pageView,active&&!!token,playing&&performance.now()-playingSince>=24000);
    // No credentials beyond the existing Supabase session token; no service role.
    const send=(auth,data)=>fetch(origin+'/rest/v1/rpc/nardino_analytics_ping',{
      method:'POST',signal:abort.signal,headers:{apikey:key,...(auth?{Authorization:'Bearer '+auth}:{}),'Content-Type':'application/json'},body:JSON.stringify(data)
    });
    let r=await send(token,body);
    if(r.status===401&&token&&pageView)r=await send(null,payload(deployment,visitor,true,false,false));
    // An unconfigured migration must never cause retries in a tight loop or
    // propagate any exception into the existing login/game logic.
    if(r.status===404)unavailable=true;
    return r.ok;
   }catch{return false;}finally{clearTimeout(timeout);pending=false;}
  }
  function view(){
   if(!viewNeeded||!visible()||pending)return;
   // Only try once for this navigation; the heartbeat is best-effort.
   viewNeeded=false;void ping(true,false);
  }
  function tick(){
   const now=performance.now(),elapsed=now-lastTick;lastTick=now;
   if(!visible())return;
   // A throttled/background tab or a just-reopened view doesn't claim time.
   const active=elapsed>=24000&&elapsed<=45000&&now-visibleSince>=24000&&
      (playing||Date.now()-lastInteraction<=90000);
   if(viewNeeded){view();return;}
   if(active&&!pending)void ping(false,true);
  }
  for(const event of ['pointerdown','keydown','touchstart'])addEventListener(event,()=>{lastInteraction=Date.now();},{passive:true});
  addEventListener('focus',()=>{lastInteraction=Date.now();});
  addEventListener('pageshow',event=>{if(event.persisted){viewNeeded=true;visibleSince=performance.now();lastInteraction=Date.now();view();}});
  document.addEventListener('visibilitychange',()=>{lastTick=performance.now();visibleSince=lastTick;if(visible()){lastInteraction=Date.now();view();}});
  setTimeout(view,0);setInterval(tick,30000);
 }catch{} // Storage disabled or unsupported browser: leave all existing behavior untouched.
}
if(typeof window!=='undefined'&&typeof document!=='undefined'){
 addEventListener('nardino-analytics-consent',()=>{boot();});
 queueMicrotask(boot);
}