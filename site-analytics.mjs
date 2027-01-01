import {origin,key} from './nardino-auth-config.mjs';

// No URLs, IPs, device fingerprints, emails or profile data are sent.
// This is a lightweight aggregate estimate. It never awaits or refreshes login.
const VISITOR='nardino-stat-visitor-v1',LOGIN='nardino-staging-account';
// Intentionally disabled until schema, retention policy and privacy disclosure are approved.
export const ANALYTICS_COLLECTION_ENABLED=false;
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
let playing=false,playingSince=Infinity;
export function setAnalyticsGameActive(active){
 if(!ANALYTICS_COLLECTION_ENABLED)return;
 const next=active===true;
 if(next&&!playing)playingSince=performance.now();
 if(!next)playingSince=Infinity;
 playing=next;
}
function boot(){
 try{
  if(!ANALYTICS_COLLECTION_ENABLED||window.top!==window||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')return;
  const deployment=deploymentFor(location.hostname);
  if(!deployment||/(?:^|\/)(?:admin|[^/]*-admin|offline)\.html$/i.test(location.pathname))return;
  if(typeof crypto?.randomUUID!=='function')return;
  const visitor=getVisitor(window.localStorage,()=>crypto.randomUUID());
  let pending=false,unavailable=false,viewNeeded=true,lastInteraction=Date.now(),lastTick=performance.now(),visibleSince=performance.now();
  const visible=()=>document.visibilityState==='visible'&&!document.hidden;
  async function ping(pageView,active){
   if(unavailable||!visible()||pending)return false;
   pending=true;
   const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),8000);
   try{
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
if(typeof window!=='undefined'&&typeof document!=='undefined')queueMicrotask(boot);
