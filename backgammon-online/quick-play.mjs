import {accountURL} from '../portal-session.mjs';
import {friendlySession} from './friendly-api.mjs';
const INTRO_MS=3000;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const elem=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
const pendingPhotos=new WeakMap();
function resetPhoto(node,name){
 pendingPhotos.delete(node);node.textContent=Array.from(name||'?')[0]||'?';
}
function photo(node,name,avatar,{keep=false}={}){
 let href;
 try{const src=new URL(avatar);if(src.protocol==='https:')href=src.href;}catch{}
 if(!href){
  if(!keep||(!node.querySelector('img')&&!pendingPhotos.has(node)))resetPhoto(node,name);
  return;
 }
 if(keep&&(node.querySelector('img')?.src===href||pendingPhotos.get(node)?.href===href))return;
 if(!keep||!node.querySelector('img'))node.textContent=Array.from(name||'?')[0]||'?';
 const img=new Image();img.alt='';img.referrerPolicy='no-referrer';
 const job={href};pendingPhotos.set(node,job);
 return new Promise(resolve=>{
  let settled=false;
  const settle=ok=>{
   if(settled)return;settled=true;clearTimeout(timer);
   if(pendingPhotos.get(node)===job){pendingPhotos.delete(node);if(ok)node.replaceChildren(img);}
   resolve(ok);
  };
  const timer=setTimeout(()=>settle(false),1100);
  img.onload=()=>settle(true);img.onerror=()=>settle(false);img.src=href;
 });
}
const toRgb=c=>'rgb('+c.map(x=>Math.round(x)).join(',')+')';
const blend=(a,b,t)=>a.map((x,i)=>x*(1-t)+b[i]*t);
export function avatarProgressGradient(own,other){
 const pale=[246,238,247];
 return 'linear-gradient(90deg, '+toRgb(own)+' 0%, '+toRgb(blend(own,pale,.72))+' 50%, '+toRgb(blend(other,pale,.72))+' 50%, '+toRgb(other)+' 100%)';
}
async function avatarColor(source,fallback){
 if(!source)return fallback;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),700);
 try{
  const u=new URL(source);if(u.protocol!=='https:')return fallback;
  const r=await fetch(u.href,{signal:controller.signal,credentials:'omit',mode:'cors',referrerPolicy:'no-referrer'});
  if(!r.ok)return fallback;
  const image=await createImageBitmap(await r.blob(),{resizeWidth:24,resizeHeight:24,resizeQuality:'high'});
  const c=document.createElement('canvas');c.width=c.height=24;const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);image.close();
  const p=ctx.getImageData(0,0,24,24).data,bins=new Map();
  for(let i=0;i<p.length;i+=4){
   const x=(i/4)%24-11.5,y=Math.floor(i/96)-11.5;if(x*x+y*y>132||p[i+3]<180)continue;
   const rgb=[p[i],p[i+1],p[i+2]],max=Math.max(...rgb),min=Math.min(...rgb);
   if(max<30||min>230||max-min<17)continue;
   const k=rgb.map(n=>Math.floor(n/48)).join(':'),weight=(.35+(max-min)/175)*(max<69?.6:1);
   let b=bins.get(k);if(!b){b={weight:0,c:[0,0,0]};bins.set(k,b);}
   b.weight+=weight;for(let j=0;j<3;j++)b.c[j]+=rgb[j]*weight;
  }
  const best=[...bins.values()].sort((a,b)=>b.weight-a.weight)[0];
  return best?best.c.map(v=>v/best.weight):fallback;
 }catch{return fallback;}finally{clearTimeout(timer);}
}
export function attachQuickPlay({modes,button,board,onStart,onClose}){
 const fa=document.documentElement.lang==='fa',msg=(en,persian)=>fa?persian:en;
 const ticketKey='nard-quick-search-ticket';
 let requestEpoch=0,busy=false,active=false,finished=false,cancelRequested=false,retrying=false,api=null;
 let ticker,elapsedTimer,startedAt=0,rule='modern',ticket='',profileId=null;
 const panel=elem('section','','lab-quick-panel');panel.hidden=true;
 const title=elem('h2',msg('Finding Opponent','در جست‌وجوی حریف'));title.tabIndex=-1;
 const pair=elem('div','','lab-quick-pair');
 const profile=label=>{
  const column=elem('div','','lab-quick-profile'), avatar=elem('span','?','lab-quick-avatar'), name=elem('strong',label);
  column.append(avatar,name);return {column,avatar,name};
 };
 const me=profile(msg('You','شما')),other=profile(msg('Searching…','در حال جست‌وجو…'));
 const svgNS='http://www.w3.org/2000/svg';
 const orbit=document.createElementNS(svgNS,'svg');
 orbit.setAttribute('class','lab-quick-orbit');orbit.setAttribute('viewBox','0 0 52 52');orbit.setAttribute('aria-hidden','true');orbit.setAttribute('focusable','false');
 const ring=document.createElementNS(svgNS,'circle');
 for(const [name,value] of Object.entries({cx:'26',cy:'26',r:'23',fill:'none',stroke:'#f2cb85','stroke-width':'2','stroke-dasharray':'4 3','stroke-linecap':'round'}))ring.setAttribute(name,value);
 orbit.append(ring);
 other.avatar.replaceChildren(orbit);
 const versus=elem('span','','lab-quick-vs-stack'),lights=elem('span','','lab-quick-lights');
 lights.setAttribute('aria-hidden','true');
 for(let i=0;i<3;i++)lights.append(elem('i'));
 versus.append(elem('span','VS','lab-quick-vs'),lights);
 pair.append(me.column,versus,other.column);
 const rules=elem('p','','lab-quick-rules'),time=elem('p','','lab-quick-time');
 time.setAttribute('aria-label',msg('Search elapsed time','زمان سپری‌شدهٔ جست‌وجو'));
 const status=elem('p','','lab-quick-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const navigation=elem('div','','lab-quick-actions');const cancel=elem('button',msg('Cancel','لغو'),'lab-entry-mode');
 const access=elem('a',msg('Sign in','ورود'),'lab-entry-mode');access.hidden=true;
 const retry=elem('button',msg('Try again','تلاش دوباره'),'lab-entry-mode');retry.hidden=true;
 const progress=elem('div','','lab-quick-prep');progress.hidden=true;progress.setAttribute('role','progressbar');progress.setAttribute('aria-label',msg('Preparing board','آماده‌سازی تخته'));progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax','100');
 const track=elem('div','','lab-quick-prep-track'),fill=elem('div','','lab-quick-prep-fill'),count=elem('span','0%','lab-quick-prep-count');
 count.setAttribute('aria-hidden','true');track.append(fill);progress.append(track,count);
 const paintProgress=value=>{progress.setAttribute('aria-valuenow',String(value));fill.style.clipPath='inset(0 '+(100-value)+'% 0 0)';count.textContent=value+'%';};
 cancel.type=retry.type='button';navigation.append(cancel,retry,access);panel.append(title,pair,rules,time,status,progress,navigation);modes.after(panel);
 other.avatar.classList.add('searching');
 function clearTimers(){clearTimeout(ticker);clearInterval(elapsedTimer);}
 function dismiss(){
  requestEpoch++;clearTimers();active=false;busy=false;cancelRequested=false;retrying=false;finished=false;
  panel.hidden=true;progress.hidden=true;modes.hidden=false;onClose?.();button.focus();
 }
 function clearTicket(){
  try{sessionStorage.removeItem(ticketKey);}catch{}
 }
 function fail(error){
  clearTimeout(ticker);cancel.disabled=false;retry.hidden=false;other.avatar.classList.remove('searching');
  retry.textContent=cancelRequested?msg('Retry cancel','تلاش دوباره برای لغو'):msg('Try again','تلاش دوباره');
  const reason=error?.message||'';
  status.textContent=reason.includes('Could not find the function')||reason.includes('schema cache')?
   msg('Quick Play is not enabled on this preview server yet.','بازی سریع هنوز روی سرور آزمایشی فعال نشده.'):
   msg('The connection was interrupted. Try again.','ارتباط قطع شد. دوباره امتحان کن.');
 }
 async function showMatch(response){
  if(finished||!uuid.test(response?.room||''))return;
  const epoch=requestEpoch;finished=true;active=false;clearTimers();cancel.hidden=true;retry.hidden=true;clearTicket();
  other.avatar.classList.remove('searching');
  other.name.textContent=response.opponent_name||msg('Opponent','حریف');
  title.textContent=msg('Opponent Found','حریف پیدا شد');status.textContent='';time.hidden=true;
  await photo(other.avatar,other.name.textContent,response.opponent_avatar);
  const [own,opponent]=await Promise.all([avatarColor(me.avatar.querySelector('img')?.src,[211,161,68]),avatarColor(other.avatar.querySelector('img')?.src,[219,88,150])]);
  if(epoch!==requestEpoch||!finished)return;
  fill.style.background=avatarProgressGradient(own,opponent);progress.hidden=false;paintProgress(0);
  status.textContent=msg('Preparing Board','در حال آماده‌سازی تخته');
  const start=performance.now();
  const draw=now=>{
   if(epoch!==requestEpoch||!finished)return;
   const value=Math.min(100,Math.floor((now-start)/INTRO_MS*100));
   paintProgress(value);
   if(value<100){requestAnimationFrame(draw);return;}
   requestAnimationFrame(()=>{
    if(epoch!==requestEpoch||!finished)return;
    const href=new URL('./match.html',import.meta.url);
    href.search=new URLSearchParams({room:response.room,appearance:'1',quick:'1',lang:fa?'fa':'en'});
    location.assign(href.href);
   });
  };
  requestAnimationFrame(draw);
 }
 async function rpc(action){
  return api.request('rpc/nardino_backgammon_quick_play',{p_action:action,p_rule:rule,p_ticket:ticket});
 }
 async function check(action){
  if(!active||busy||finished)return;
  const epoch=requestEpoch;busy=true;retry.hidden=true;
  try{
   const response=await rpc(action);
   if(epoch!==requestEpoch)return;
   if(response?.state==='matched'){showMatch(response);return;}
   if(response?.state==='cancelled'){
    clearTicket();
    if(cancelRequested||action==='cancel'){dismiss();return;}
    active=false;ticket='';clearTimers();cancel.disabled=false;retry.hidden=false;other.avatar.classList.remove('searching');
    status.textContent=msg('Search ended. Try again.','جست‌وجو تموم شد. دوباره امتحان کن.');
    return;
   }
   if(cancelRequested&&action!=='cancel')return;
   if(response?.state!=='waiting'){
    active=false;clearTimers();clearTicket();cancel.disabled=false;retry.hidden=false;other.avatar.classList.remove('searching');
    status.textContent=response?.state==='already_playing'?msg('Finish your current online match first.','اول بازی آنلاین فعلی‌ات رو تموم کن.'):
     response?.state==='already_searching'?msg('This account is already searching on another tab or device. Cancel that search, then try again here.','این حساب روی دستگاه یا تب دیگه در حال جست‌وجوست. اول اون جست‌وجو رو لغو کن، بعد اینجا دوباره امتحان کن.'):
     msg('Search ended. Try again.','جست‌وجو تموم شد. دوباره امتحان کن.');
    return;
   }
   status.textContent='';ticker=setTimeout(()=>check('poll'),1400);
  }catch(error){if(epoch===requestEpoch)fail(error);}
  finally{if(epoch===requestEpoch){busy=false;if(cancelRequested&&active&&!finished&&action!=='cancel')void check('cancel');}}
 }
 cancel.onclick=()=>{
  if(finished)return;
  if(!active||!api||!ticket){dismiss();return;}
  cancelRequested=true;cancel.disabled=true;clearTimeout(ticker);
  if(!busy&&!retrying)void check('cancel');
 };
 function requireSignIn(){
  active=false;clearTimers();api=null;retry.hidden=true;cancel.disabled=false;
  if(profileId!==null){profileId=null;me.name.textContent=msg('You','شما');resetPhoto(me.avatar,me.name.textContent);}
  const url=new URL(location.href);url.searchParams.set('quick','start');url.searchParams.set('entry','1');
  access.href=accountURL(url.pathname+url.search);access.hidden=false;other.avatar.classList.remove('searching');
  title.textContent=msg('Quick Play','بازی سریع');status.textContent=msg('Sign in to find an opponent.','برای پیدا کردن حریف وارد حسابت شو.');
 }
 retry.onclick=async()=>{
  if(finished||busy||retrying)return;
  if(!active||!api||!ticket){void begin();return;}
  const epoch=requestEpoch;retrying=true;retry.hidden=true;
  status.textContent=msg('Reconnecting…','در حال اتصال دوباره…');
  try{
   // Verify and renew the existing account session before reusing this ticket.
   const fresh=await friendlySession();if(epoch!==requestEpoch||finished)return;
   if(!fresh){requireSignIn();return;}
   if(fresh.user.id!==profileId){
    active=false;clearTicket();ticket='';
    if(cancelRequested){dismiss();return;}
    void begin();return;
   }
   api=fresh;
   if(!cancelRequested)other.avatar.classList.add('searching');
   void check(cancelRequested?'cancel':'start');
  }catch(error){if(epoch===requestEpoch)fail(error);}
  finally{if(epoch===requestEpoch)retrying=false;}
 };
 async function begin(){
  if(finished)return;
  clearTimers();requestEpoch++;const epoch=requestEpoch;cancelRequested=false;retrying=false;
  modes.hidden=true;panel.hidden=false;time.hidden=false;time.textContent='0:00';cancel.hidden=false;cancel.disabled=false;
  retry.textContent=msg('Try again','تلاش دوباره');retry.hidden=true;access.hidden=true;status.textContent='';title.textContent=msg('Finding Opponent','در جست‌وجوی حریف');
  progress.hidden=true;paintProgress(0);
  other.name.textContent=msg('Searching…','در حال جست‌وجو…');other.avatar.replaceChildren(orbit);other.avatar.classList.add('searching');
  rule='modern';
  rules.textContent=msg('Single Point','تک‌امتیازی');
  title.focus();
  try{
   api=await friendlySession();if(epoch!==requestEpoch)return;
   if(!api){requireSignIn();return;}
   if(profileId!==api.user.id){if(profileId!==null){me.name.textContent=msg('You','شما');resetPhoto(me.avatar,me.name.textContent);}profileId=api.user.id;}
   let saved;
   try{saved=JSON.parse(sessionStorage.getItem(ticketKey)||'null');}catch{}
   ticket=saved?.rule===rule&&uuid.test(saved?.ticket||'')?saved.ticket:crypto.randomUUID();
   try{sessionStorage.setItem(ticketKey,JSON.stringify({ticket,rule}));}catch{}
   const name=board.querySelector('#profile-left strong,#profile-left [data-player-name]')?.textContent?.trim();
   if(name)me.name.textContent=name;
   if(!me.avatar.querySelector('img'))photo(me.avatar,me.name.textContent,board.querySelector('#profile-left img')?.src,{keep:true});
   const identity=api.request('nardino_card_player_profiles?'+new URLSearchParams({select:'username,avatar_url',user_id:'eq.'+api.user.id,limit:'1'}));
   void identity.then(rows=>{
    if(epoch!==requestEpoch||!rows?.[0]?.username)return;
    me.name.textContent=rows[0].username;photo(me.avatar,rows[0].username,rows[0].avatar_url,{keep:true});
   }).catch(()=>{});
   active=true;startedAt=performance.now();onStart?.();
   elapsedTimer=setInterval(()=>{
    const seconds=Math.max(0,Math.floor((performance.now()-startedAt)/1000));
    time.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
   },250);
   void check('start');
  }catch(error){if(epoch===requestEpoch)fail(error);}
 }
 button.addEventListener('click',()=>{void begin();});
 if(new URLSearchParams(location.search).get('quick')==='start'){
  const url=new URL(location.href);url.searchParams.delete('quick');history.replaceState(history.state,'',url);
  void begin();
 }
 return {cancel(){if(!panel.hidden)cancel.click();}};
}
