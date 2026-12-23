import {origin,key} from '../nardino-auth-config.mjs';
import {storedSession,verifiedSession,sessionKey} from '../portal-session.mjs';
import {audioActive,prepareAudio,playCancellableGameSound,volumePercent} from '../audio-settings.mjs?v=audio-repair1';
import {createJoinMediaAlarm} from './join-media-alarm.mjs?v=1';
import {createJoinAlert} from './join-alert.mjs?v=1';
import './match-session.js?v=accepted-player';

const base=new URL('../',import.meta.url);
const relative=location.pathname.slice(base.pathname.length);
const ignored=/^(?:backgammon-online\/)?(?:play|match)\.html$/i;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const l=(en,fa)=>/^fa\b/i.test(document.documentElement.lang)?fa:en;
const limit=30000;

function install(){
 if(!location.pathname.startsWith(base.pathname)||ignored.test(relative)||document.getElementById('nard-global-join'))return;
 const node=(type,cls='')=>Object.assign(document.createElement(type),{className:cls});
 const strip=node('aside');strip.id='nard-global-join';strip.hidden=true;
 const details=node('div','ngj-details'),label=node('strong'),name=node('span','ngj-name');
 const clock=node('span','ngj-clock'),status=node('p','ngj-status');status.setAttribute('role','status');status.hidden=true;
 const announce=node('span','ngj-announcement');announce.setAttribute('aria-live','polite');
 details.append(label,name,clock);
 const actions=node('div','ngj-actions'),accept=node('button','ngj-accept'),decline=node('button','ngj-decline'),sound=node('button','ngj-sound');
 for(const b of [accept,decline,sound])b.type='button';
 actions.append(accept,decline);
 strip.append(details,actions,sound,status,announce);
 const style=node('style');
 style.textContent=`
 #nard-global-join{position:fixed;inset-inline:12px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:9100;margin-inline:auto;box-sizing:border-box;width:min(580px,calc(100vw - 24px));padding:9px 10px;display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:center;background:#152439;border:1px solid #a88451;border-radius:13px;color:#ffebb9;font:600 13px/1.3 system-ui,sans-serif;box-shadow:0 6px 26px #0009}
 #nard-global-join[hidden],#nard-global-join [hidden]{display:none!important}
 #nard-global-join .ngj-details{min-width:0;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 7px;align-items:center}
 #nard-global-join .ngj-details strong{grid-column:1/-1;color:#f0c979;font-size:11px}
 #nard-global-join .ngj-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 #nard-global-join .ngj-clock{font-variant-numeric:tabular-nums;color:#fff3d5;white-space:nowrap;direction:ltr}
 #nard-global-join .ngj-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
 #nard-global-join button{box-sizing:border-box;min-height:38px;margin:0;padding:4px 7px;border:1px solid transparent;border-radius:7px;background-image:none;font:750 12px/1.15 system-ui,sans-serif;white-space:nowrap;cursor:pointer;touch-action:manipulation}
 #nard-global-join button:focus-visible{outline:2px solid #ffe0a1;outline-offset:2px}
 #nard-global-join button:disabled{opacity:.6;cursor:wait}
 #nard-global-join .ngj-accept{background:#174433;border-color:#4ba878;color:#e1ffef}
 #nard-global-join .ngj-decline{background:#552936;border-color:#bf7580;color:#fff0ef}
 #nard-global-join .ngj-sound{background:#263f5a;border-color:#6a8cad;color:#e9f6ff;min-width:36px}
 #nard-global-join .ngj-status{grid-column:1/-1;font:600 12px/1.3 system-ui,sans-serif;color:#ffd2cd;margin:0}
 #nard-global-join .ngj-announcement{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 @media(max-width:370px){#nard-global-join{gap:5px;padding:7px 8px}#nard-global-join button{min-height:36px;padding-inline:5px}}
 `;
 document.head.append(style);document.body.append(strip);
 let rows=[],session=null,signedToken=null,verifiedAt=0,ended=false,inFlight=false,answering=false,shown=null,holdUntil=0;
 const dismissed=new Set();
 const rowKey=r=>r.id+':'+r.requested_at;
 const at=r=>Date.parse(r.requested_at);
 const live=r=>uuid.test(r.id)&&Number.isFinite(at(r))&&at(r)<=Date.now()+1000&&Date.now()<at(r)+limit;
 const alarm=createJoinMediaAlarm(()=>volumePercent('matchRequest'));
 const alert=createJoinAlert({now:Date.now,play:()=>{
  if(document.hidden||!volumePercent('matchRequest'))return null;
  const fallback=()=>audioActive()?playCancellableGameSound('matchRequest'):null;
  return alarm?alarm.play(fallback):fallback();
 },setTimer:(fn,ms)=>setTimeout(fn,ms),clearTimer:id=>clearTimeout(id)});
 function message(text=''){
  status.textContent=text;status.hidden=!text;
  holdUntil=text?Date.now()+4000:0;
 }
 function paint(){
  const now=Date.now();
  const eligible=document.hidden||ended?[]:rows.filter(r=>live(r)&&!dismissed.has(rowKey(r)));
  alert.update(eligible.map(r=>({key:rowKey(r),at:Math.min(now,at(r))})));
  const row=eligible[0];
  strip.hidden=!row&&!(holdUntil>now&&!document.hidden&&!ended);
  details.hidden=actions.hidden=!row;
  sound.hidden=!row||volumePercent('matchRequest')<=0;
  if(holdUntil&&holdUntil<=now)message();
  if(!row){shown=null;return;}
  const next=rowKey(row);
  label.textContent=l('Backgammon request','درخواست تخته‌نرد')+(eligible.length>1?' · '+eligible.length:'');
  name.textContent=row.guest_name||l('Player','بازیکن');name.dir='auto';
  const remain=Math.max(0,Math.ceil((at(row)+limit-now)/1000));
  clock.textContent=remain+'s';
  accept.textContent=l('Accept','پذیرش');decline.textContent=l('Decline','رد درخواست');
  sound.textContent='♪';sound.title=l('Test alert sound','تست صدای درخواست');sound.setAttribute('aria-label',sound.title);
  accept.disabled=decline.disabled=answering;
  strip.dir=l('ltr','rtl');
  if(shown!==next){announce.textContent=label.textContent+' · '+name.textContent;shown=next;}
  accept.onclick=()=>void reply(row,true);decline.onclick=()=>void reply(row,false);
 }
 async function loadSession(){
  const token=storedSession()?.session.access_token??null;
  if(!token){signedToken=null;session=null;return null;}
  if(token!==signedToken||Date.now()-verifiedAt>=60000){
   session=await verifiedSession();signedToken=storedSession()?.session.access_token??token;verifiedAt=Date.now();
  }
  return session;
 }
 async function api(auth,path,body){
  const response=await fetch(origin+'/rest/v1/'+path,{method:body?'POST':'GET',cache:'no-store',
   headers:{apikey:key,Authorization:'Bearer '+auth.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  if(!response.ok){
   if(response.status===401){verifiedAt=0;session=null;rows=[];}
   const error=await response.json().catch(()=>null);throw Error(error?.message||'Unavailable');
  }
  return response.status===204?null:response.json();
 }
 async function poll(){
  if(inFlight||ended||document.hidden)return;
  inFlight=true;
  try{
   const auth=await loadSession();
   if(!auth){rows=[];dismissed.clear();return;}
   const query=new URLSearchParams({select:'id,guest_name,requested_at',host_id:'eq.'+auth.user.id,status:'eq.requested',
    app_friendly:'eq.false',friendly_private:'eq.false',tournament_match_id:'is.null',waiting_paused_at:'is.null',
    requested_at:'gt.'+new Date(Date.now()-limit).toISOString(),order:'requested_at.asc,id.asc',limit:'4'});
   const data=await api(auth,'nardino_lobby_rooms?'+query);
   if(storedSession()?.session.access_token===signedToken){
    rows=Array.isArray(data)?data:[];
    for(const k of dismissed)if(!rows.some(r=>rowKey(r)===k))dismissed.delete(k);
   }else {rows=[];dismissed.clear();}
  }catch{ /* Keep already known requests until their actual expiry. */ }
  finally{inFlight=false;paint();}
 }
 async function reply(row,yes){
  if(answering||!live(row)||dismissed.has(rowKey(row)))return;
  const k=rowKey(row);answering=true;message();alert.silence(k);paint();
  try{
   const auth=await loadSession();
   if(!auth||!live(row))throw Error('NARDINO_JOIN_EXPIRED');
   await api(auth,'rpc/nardino_web_respond_join',{p_room_id:row.id,p_accept:yes,p_requested_at:row.requested_at});
   dismissed.add(k);
   if(yes){
    const launch=new URL('backgammon-online/match.html',base);
    launch.searchParams.set('room',row.id);
    launch.searchParams.set('lang',(document.documentElement.lang||'en').slice(0,2));
    window.nardinoMatchSession?.seed(window,row.id,{...auth.session,user:auth.user});
    ended=true;paint();location.assign(launch.href);return;
   }
   dispatchEvent(new Event('nardino-notifications-change'));
  }catch(err){
   const noLongerLive=!live(row)||/expir|no.*pending|stale/i.test(err.message);
   if(noLongerLive)dismissed.add(k);else alert.restore(k);
   message(err.message==='NARDINO_OUTGOING_JOIN_PENDING'
    ?l('Cancel your outgoing request first.','اول درخواست ارسالی خودت را لغو کن.')
    :noLongerLive?l('Request expired or withdrawn.','درخواست منقضی یا لغو شده است.')
    :l('Could not answer. Try again.','پاسخ ارسال نشد. دوباره تلاش کن.'));
  }finally{answering=false;paint();void poll();}
 }
 function unlock(){
  if(document.hidden||!volumePercent('matchRequest'))return;
  alarm?.prime();
  if(audioActive())return;
  void prepareAudio(false).then(ok=>{if(ok)paint();}).catch(()=>{});
 }
 sound.onclick=()=>{
  const preview=alarm?.preview();
  const ctx=prepareAudio(false);
  void (preview||Promise.resolve(false)).then(ok=>{
   if(!ok)void ctx.then(ready=>{if(ready)playCancellableGameSound('matchRequest');});
  });
 };
 for(const event of ['pointerdown','touchend','keydown','click'])document.addEventListener(event,e=>{if(e.isTrusted&&e.target!==sound)unlock();},{capture:true,passive:true});
 addEventListener('focus',poll);addEventListener('online',poll);
 addEventListener('nardino-notifications-change',poll);
 addEventListener('storage',e=>{
  if(e.key===sessionKey){signedToken=null;verifiedAt=0;rows=[];dismissed.clear();paint();void poll();}
  else if(e.key?.includes('sound'))paint();
 });
 addEventListener('pagehide',()=>{ended=true;paint();});
 addEventListener('pageshow',()=>{ended=false;void poll();});
 document.addEventListener('visibilitychange',()=>{paint();void poll();});
 setInterval(poll,2500);setInterval(paint,350);void poll();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
