import {notificationLimit,noticeKey,seenNoticeKey,seenGameKey,getSeen,saveSeen,setupNotificationPanel} from './notification-panel.mjs?v=453';
import {showPrivateMatchLoading} from './private-match-loading.mjs?v=402';
import {toolbarIcon} from './site-toolbar.mjs?v=392-no-duplicate-back';
import {origin,key} from './nardino-auth-config.mjs';
import {verifiedSession,sessionKey,accountURL} from './portal-session.mjs';
import {friendRPC,local as l} from './player-friends.mjs';
import {invitationURL} from './backgammon-online/friendly-api.mjs';

const base=new URL('./',import.meta.url);
const siteURL=path=>new URL(String(path).replace(/^\//,''),base).href;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const readyBackgammonURL=(id,room)=>uuid.test(id||'')&&uuid.test(room||'')
 ?siteURL('backgammon-online/match.html?'+new URLSearchParams({room,booking:id,appearance:'1',v:'758'})):'';
function invitationTerms(item){
 const terms=[];
 if(item.style==='modern')terms.push(l('International (WBGF)','بین‌المللی (WBGF)'));
 else if(item.style==='traditional')terms.push(l('Traditional (IRN)','سنتی (IRN)'));
 const points=parseInt(String(item.length??'').split(':')[0],10);
 if(Number.isFinite(points)&&points>0)terms.push(l('Match Length: ','طول مسابقه: ')+points);
 if(typeof item.doubling==='boolean')terms.push(l('Double Cube: ','دابل کیوب: ')+(item.doubling?l('On','روشن'):l('Off','خاموش')));
 return terms.join(' · ');
}
const matchURL=(game,id,room)=>{
 if(!uuid.test(id||''))return '';
 if(game==='chess')return siteURL('chess/?view=invite&invite='+id);
 if(game==='backgammon')return readyBackgammonURL(id,room)||siteURL(invitationURL(id));
 return '';
};
const localPath=location.pathname.startsWith(base.pathname)?'/'+location.pathname.slice(base.pathname.length):location.pathname;
async function rest(session,path,{method='GET',body,prefer,keepalive=false}={}){
 const response=await fetch(origin+'/rest/v1/'+path,{method,keepalive,headers:{apikey:key,Authorization:'Bearer '+session.token,...(body?{'Content-Type':'application/json'}:{}),...(prefer?{Prefer:prefer}:{})},body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw Error('Notification request failed');
 if(response.status===204)return null;
 const text=await response.text();return text?JSON.parse(text):null;
}
async function allRows(session,table,query){
 const rows=[];
 for(let offset=0;;offset+=250){
  const page=await rest(session,table+'?'+new URLSearchParams({...query,limit:250,offset}));
  rows.push(...page);
  if(page.length<250)return rows;
 }
}
function element(tag,text=''){
 const node=document.createElement(tag);node.textContent=text;return node;
}
let clientScript;
function loadRealtimeClient(){
 if(window.supabase?.createClient)return Promise.resolve(window.supabase);
 if(!clientScript)clientScript=new Promise((resolve,reject)=>{
  const script=element('script');
  script.src=siteURL('vendor/supabase-js-2.57.0.js');
  script.onload=()=>window.supabase?.createClient?resolve(window.supabase):reject(new Error('Realtime unavailable'));
  script.onerror=()=>{script.remove();reject(new Error('Realtime unavailable'));};
  document.head.append(script);
 }).catch(error=>{clientScript=null;throw error;});
 return clientScript;
}
function install(mount=null,isActive=()=>true,{toastOnly=false,watch=null,attribute='hidden',acceptLinks=false}={}){
 if(!mount&&localPath!=='/board-preview-menu.html'||document.querySelector('.site-notification-bell,.site-notification-panel'))return;
 const bell=element('button');bell.type='button';bell.className='site-notification-bell';
 const icon=toolbarIcon(bell,'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10M10 21a2 2 0 0 0 4 0"/></svg>');
 const badge=element('span');badge.className='site-notification-count';badge.hidden=true;badge.setAttribute('aria-hidden','true');bell.append(badge);
 const panel=element('dialog');panel.className='site-notification-panel';
 const title=element('h2');title.id='site-notification-title';panel.setAttribute('aria-labelledby',title.id);const list=element('ul');
 const close=element('button');close.type='button';close.onclick=()=>panel.close();
 const header=element('header');header.className='site-notification-header';header.append(title,close);
 const style=element('style');style.textContent=`
 #homeMenuControls > button.nardino-toolbar-button.site-notification-bell{position:relative;inset:auto;translate:none;transform:none;display:grid;flex:none;width:46px;height:46px;border-radius:9px;z-index:auto}
 .lab-entry-tool-row > button.nardino-toolbar-button.site-notification-bell{position:relative;inset:auto;translate:none;transform:none;display:grid;place-items:center;flex:none;width:44px;height:44px;border:1px solid #bd9458;border-radius:9px;background:#321b27;color:#fce1a7;z-index:auto}
 @media(max-width:430px){.lab-entry-tool-row:has(>.site-notification-bell){gap:5px}.lab-entry-tool-row>button.nardino-toolbar-button.site-notification-bell{width:40px}}
 .site-notification-bell.has-unread{box-shadow:0 0 10px #ffce644f}
 .site-game-invite-toast{position:fixed;top:max(var(--invite-top,60px),calc(env(safe-area-inset-top,0px) + 52px));right:max(0px,env(safe-area-inset-right,0px));left:auto;bottom:auto;margin:0;z-index:10003;box-sizing:border-box;width:min(390px,calc(100vw - 20px));display:flex;align-items:stretch;gap:6px;padding:6px 10px;background:#172942fa;color:#fff0c8;border:1px solid #b49355;border-radius:12px 0 0 12px;box-shadow:0 5px 20px #090a18a0;font:650 14px/1.3 system-ui;animation:nardino-invite-slide-in .25s ease-out both}
 .site-game-invite-toast:not([open]){display:none}
 .site-game-invite-toast::backdrop{background:#020610a6;backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px)}
 @keyframes nardino-invite-slide-in{from{transform:translateX(calc(100% + env(safe-area-inset-right,0px)));opacity:.45}to{transform:translateX(0);opacity:1}}
 @keyframes nardino-invite-slide-out{to{transform:translateX(calc(100% + env(safe-area-inset-right,0px)));opacity:0}}
 .site-game-invite-toast[data-closing]{animation:nardino-invite-slide-out .2s ease-in both;pointer-events:none}
 @media(prefers-reduced-motion:reduce){.site-game-invite-toast,.site-game-invite-toast[data-closing]{animation:none}}
 .site-game-invite-toast button{min-height:44px;border:0;background:transparent;color:inherit;cursor:pointer}
 .site-game-invite-toast>.notice-toast-body{flex:1;min-width:0;display:grid;gap:4px}
 .site-game-invite-toast .notice-toast-title{display:block;padding:5px 4px;overflow-wrap:anywhere}
 .site-game-invite-toast .notice-toast-actions{display:flex;gap:6px;flex-wrap:wrap;padding:0 4px 4px}
 .site-game-invite-toast .notice-toast-actions button{min-height:42px;padding:5px 12px;color:#fff0c8;background:#263e58;border:1px solid #9b8455;border-radius:7px;font:inherit;cursor:pointer}
 .site-game-invite-toast .notice-toast-actions button:first-child{color:#182235;background:#e4c378}
 .site-game-invite-toast .notice-toast-actions button:disabled{opacity:.55;cursor:wait}
 .site-game-invite-toast .notice-toast-error{margin:0 4px 6px;color:#ffd2c9;font-size:12px}
 .site-game-invite-toast button:focus-visible{outline:2px solid #ffe1a0;outline-offset:2px}
 .site-notification-panel::backdrop{background:#020710a6}
 `;
 panel.append(header,list);document.head.append(style);
 const ui=setupNotificationPanel({panel,header,title,close,list,t:l,onReadAll:()=>{
  for(const item of items.filter(unreadItem))markRead(item,false,true);
  paint(false);
 }});
 const host=mount||document.getElementById('homeMenuControls')||document.body;
 const help=mount?.querySelector('.lab-entry-help');
 if(!toastOnly)host.insertBefore(bell,help||null);
 if(!toastOnly)document.body.append(panel);
 if(!toastOnly)dispatchEvent(new Event('nardino-toolbar-notifications-ready'));
 let items=[],active=false,accountId=null,loading=false,queued=false,seen=new Set(),readNews=new Set(),readPersonal=new Set(),currentSession=null;
 let seenOther=new Set(),readReferrals=new Set();
 let previousUnread=new Set(),ringAnimation,client,channel,subscribedUser,accessToken;
 let inviteToast,inviteToastTimer;
 let lastRender='',history=new Map(), busy=new Set(), errors=new Set();
 const itemKey=row=>row.type+':'+row.id;
 const order=(a,b)=>(Date.parse(b.created_at)||b.observed||0)-(Date.parse(a.created_at)||a.observed||0);
 const storageKey=()=> 'nardino-bell-history-v1:'+accountId;
 const save=()=>{try{localStorage.setItem(storageKey(),JSON.stringify([...history.values()].slice(0,notificationLimit)));}catch{}};
 const openBell=(key)=>{closeInviteToast();paint(true,key,true);if(!panel.open)panel.showModal();void refresh();};
 const shareKey='nardino-bg-opponent-invitation';
 const linkRoute=(acceptLinks||!mount&&localPath==='/board-preview-menu.html')?new URL(location.href):null;
 let linkedBooking=linkRoute?.searchParams.get('gameInvite'),linkedToken=null,linkHandled=false;
 if(!uuid.test(linkedBooking||''))linkedBooking=null;
 if(linkRoute){
  const token=new URLSearchParams(linkRoute.hash.slice(1)).get('opponent');
  if(uuid.test(token||'')){
   linkedToken=token;
   try{sessionStorage.setItem(shareKey,token);linkRoute.hash='';linkRoute.searchParams.set('gameLink','1');window.history.replaceState(window.history.state,'',linkRoute.href);}catch{}
  }else if(linkRoute.searchParams.get('gameLink')==='1'){
   try{const stored=sessionStorage.getItem(shareKey);if(uuid.test(stored||''))linkedToken=stored;}catch{}
  }
 }
 function clearLinkedInvite(){
  if(!linkRoute)return;
  const u=new URL(location.href);u.searchParams.delete('gameInvite');u.searchParams.delete('gameLink');
  if(uuid.test(new URLSearchParams(u.hash.slice(1)).get('opponent')||''))u.hash='';
  try{sessionStorage.removeItem(shareKey);window.history.replaceState(window.history.state,'',u.href);}catch{}
  linkedBooking=null;linkedToken=null;linkHandled=true;
 }
 async function openLinkedInvite(session,invited,raw){
  if(linkHandled||(!linkedBooking&&!linkedToken)||!canToast())return false;
  if(inviteToast||panel.open)return true;
  if(linkedToken){
   const response=await friendRPC(session,'nardino_friendly_opponent_link_v1',{p_token:linkedToken,p_accept:false}).catch(()=>null);
   if(!response)return true;
   if(response.status==='available'){
    const item={type:'game',status:'pending',token:linkedToken,id:'unclaimed-private-link',name:response.host||l('a player','یک بازیکن'),style:response.style,length:response.length,doubling:response.doubling,linkClaim:true};
    clearLinkedInvite();showNewGameInvite(item);return true;
   }
   if(response.status==='accepted'&&uuid.test(response.booking||'')){
    linkedBooking=response.booking;
    const more=await friendRPC(session,'nardino_friendly_invitations',{p_booking:linkedBooking}).catch(()=>[]);
    raw=[...raw,...(Array.isArray(more)?more:[])];
   }
  }
  const item=invited.find(row=>row.id===linkedBooking);
  const row=raw.find(value=>value.id===linkedBooking&&value.role==='opponent');
  if(item?.status==='pending'&&item.token){clearLinkedInvite();showNewGameInvite(item);return true;}
  const dest=row?.accepted&&!row.expired&&!row.finished&&readyBackgammonURL(row.id,row.room);
  if(dest){clearLinkedInvite();location.assign(dest);return true;}
  if(row?.accepted&&!row.expired&&!row.finished){
   const selected={type:'game',id:row.id,name:row.host,status:'accepted'};
   clearLinkedInvite();showNewGameInvite(selected);return true;
  }
  const id=linkedBooking;clearLinkedInvite();openBell(id?'game:'+id:undefined);return true;
 }
 async function respond(item,accept){
  const session=currentSession;
  if(!session||session.user.id!==accountId||busy.has(item.id)||item.status!=='pending')return false;
  const busyId=item.id;
  busy.add(busyId);errors.delete(busyId);paint();
  try{
   const value=item.token
    ?await friendRPC(session,accept?'nardino_friendly_opponent_link_v1':'nardino_friendly_decline_opponent_link_v1',accept?{p_token:item.token,p_accept:true}:{p_token:item.token})
    :accept?await friendRPC(session,'nardino_friendly_open',{p_booking:item.id,p_accept:true}):null;
   if(session.user.id!==accountId)return false;
   if(!value||item.token&&value.status!==(accept?'accepted':'declined'))throw Error('Invitation unavailable');
   if(item.linkClaim){
    if(!accept)return true;
    if(!uuid.test(value.booking||''))throw Error('Invitation unavailable');
    item.id=value.booking;delete item.linkClaim;
   }
   markRead(item,true);item.status=accept?'accepted':'declined';
   const visible=items.find(row=>itemKey(row)===itemKey(item));if(visible)visible.status=item.status;
   history.set(itemKey(item),{...item,token:undefined,url:undefined});save();return true;
  }catch{if(session.user.id===accountId)errors.add(item.id);return false;}
  finally{busy.delete(busyId);paint();void refresh();}
 }
 async function joinFromDrawer(item,popup,status){
  const session=currentSession;
  const current=()=>session&&session.user.id===accountId&&inviteToast===popup&&isActive();
  const intro=showPrivateMatchLoading(document.documentElement.lang==='fa',popup);
  const finish=(en,fa)=>{intro.close();say(en,fa);setTimeout(()=>{if(inviteToast===popup)closeInviteToast(true);},2500);};
  const rows=()=>friendRPC(session,'nardino_friendly_invitations',{p_booking:item.id});
  const pick=list=>list?.find(row=>row.id===item.id&&row.role==='opponent');
  const say=(en,fa)=>{status.hidden=false;status.textContent=l(en,fa);};
  const openReady=row=>{
   const url=row?.accepted&&!row.expired&&!row.finished&&readyBackgammonURL(item.id,row.room);
   if(!url||!current()||document.hidden)return false;
   const target=new URL(url);target.searchParams.set('lang',document.documentElement.lang||'en');location.assign(target.href);return true;
  };
  status.hidden=true;
  let checked=false,opened=false;
  for(let n=0;n<16&&current();){
   if(document.hidden){await new Promise(resolve=>setTimeout(resolve,1100));continue;}
   n++;
   try{
    const row=pick(await rows());if(!current())return;
    if(openReady(row))return;
    if(!row||row.finished||row.expired||row.named_opponent_declined){finish('This match is no longer available.','این بازی دیگر در دسترس نیست.');return;}
    const clock=Date.parse(row.server_time)||Date.now(),start=Date.parse(row.starts_at),due=Number.isFinite(start)&&start<=clock;
    if(row.accepted&&!row.checked_in&&(row.reminder||row.private_play_now)&&!checked){
     await friendRPC(session,'nardino_friendly_check_in',{p_booking:item.id});checked=true;if(!current())return;
    }
    if(row.accepted&&!row.private_play_now&&start>clock){
     finish('Accepted · your match is scheduled.','دعوت پذیرفته شد؛ بازی در زمان تعیین‌شده شروع می‌شود.');return;
    }
    if(row.accepted&&(due||row.private_play_now)&&!opened){
     await friendRPC(session,'nardino_friendly_open',{p_booking:item.id});opened=true;
     if(current()&&openReady(pick(await rows())))return;
    }
   }catch{}
   await new Promise(resolve=>setTimeout(resolve,1100));
  }
  if(current())finish('Accepted · use the bell to join when ready.','پذیرفته شد؛ وقتی میز آماده شد، از زنگ وارد شو.');
 }
 const popupHost=document.body;
 function placeInvite(popup){
  const bar=(mount!==document.body&&mount)||document.querySelector('#homeMenuControls,[data-game-header],.portal-top,.game-nav');
  const help=bar?.querySelector('.lab-entry-help,[aria-label="Help"]');
  const rect=(help||bar)?.getBoundingClientRect();
  if(rect?.height&&rect.bottom>0)popup.style.setProperty('--invite-top',Math.min(Math.max(52,rect.bottom+7),Math.max(52,innerHeight-145))+'px');
 }
 const canToast=()=>!document.hidden&&isActive()&&(Boolean(mount)||document.body.classList.contains('games-visible'));
 const displayed=new Set();
 function closeInviteToast(animate=false){
  clearTimeout(inviteToastTimer);
  const popup=inviteToast;if(!popup)return;
  inviteToast=null;
  const remove=()=>{if(popup.open)popup.close();popup.remove();};
  if(!animate||matchMedia('(prefers-reduced-motion: reduce)').matches){remove();return;}
  popup.dataset.closing='';popup.setAttribute('aria-hidden','true');
  popup.addEventListener('animationend',remove,{once:true});setTimeout(remove,260);
 }
 function showNewGameInvite(explicitItem){
  if(!canToast()){if(!document.hidden||!isActive())closeInviteToast();return;}
  if(inviteToast||panel.open||!accountId)return;
  const key='nardino-game-toast:'+accountId;
  for(const storage of [localStorage,sessionStorage])try{for(const id of JSON.parse(storage.getItem(key)||'[]'))displayed.add(id);}catch{}
  const item=explicitItem||items.find(row=>row.type==='game'&&row.status==='pending'&&row.token&&!displayed.has(row.id)&&unreadItem(row));
  if(!item)return;
  if(!item.linkClaim)displayed.add(item.id);
  for(const storage of [localStorage,sessionStorage])try{storage.setItem(key,JSON.stringify([...displayed].slice(-100)));}catch{}
  const popup=element('dialog');popup.className='site-game-invite-toast';popup.dataset.inviteId=item.id;if(item.linkClaim)popup.dataset.linkClaim='';popup.setAttribute('aria-label',l('Game invitation','دعوت بازی'));popup.addEventListener('cancel',event=>event.preventDefault());popup.addEventListener('keydown',event=>event.stopPropagation());
  const invite=element('strong',l('Game invitation from ','دعوت بازی از ')+item.name);invite.className='notice-toast-title';
  const body=element('div');body.className='notice-toast-body';body.append(invite);const terms=invitationTerms(item);if(terms)body.append(element('p',terms));
  const actions=element('div');actions.className='notice-toast-actions';
  const error=element('p');error.className='notice-toast-error';error.setAttribute('role','alert');error.hidden=true;
  const actionButtons=[];
  for(const accept of item.status==='accepted'?[]:item.token?[true,false]:[true]){
   const button=element('button',accept?l('Accept','پذیرفتن'):l('Decline','رد کردن'));button.type='button';
   actionButtons.push(button);actions.append(button);
   button.onclick=async()=>{
    clearTimeout(inviteToastTimer);error.hidden=true;
    for(const action of actionButtons)action.disabled=true;
    if(accept)popup.dataset.connecting='';
    const ok=await respond(item,accept);
    if(ok){
     if(accept&&inviteToast===popup){actions.remove();void joinFromDrawer(item,popup,error);}
     else if(inviteToast===popup)closeInviteToast(true);
    }else if(inviteToast===popup){
     delete popup.dataset.connecting;
     error.textContent=l('Could not respond. Please try again.','پاسخ ثبت نشد. دوباره تلاش کن.');error.hidden=false;
     for(const action of actionButtons)action.disabled=false;
    }
   };
  }
  body.append(actions,error);popup.append(body);placeInvite(popup);popupHost.append(popup);popup.showModal();inviteToast=popup;
  if(item.status==='accepted'){popup.dataset.connecting='';actions.remove();void joinFromDrawer(item,popup,error);}

 }
 async function connect(session){
  if(subscribedUser===session.user.id&&accessToken===session.token&&channel)return;
  const sdk=await loadRealtimeClient();
  if(accountId!==session.user.id)return;
  client??=sdk.createClient(origin,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  if(channel&&subscribedUser!==session.user.id){await client.removeChannel(channel);channel=null;}
  if(accessToken!==session.token){await client.realtime.setAuth(session.token);accessToken=session.token;}
  if(!channel){
   subscribedUser=session.user.id;
   channel=client.channel('nardino-notifications:'+subscribedUser).on('postgres_changes',{
    event:'*',schema:'public',table:'nardino_notification_signals',filter:'user_id=eq.'+subscribedUser
   },()=>void refresh()).subscribe(state=>{if(state==='SUBSCRIBED')void refresh();});
  }
 }
 function ring(){
  if(toastOnly||matchMedia('(prefers-reduced-motion: reduce)').matches||!icon.animate)return;
  ringAnimation?.cancel();
  ringAnimation=icon.animate([0,-17,15,-10,7,0].map(angle=>({transform:'rotate('+angle+'deg)'})),{duration:480,easing:'ease-out'});
 }
 const archived=item=>Boolean(item.archived||item.type==='game'&&['declined','expired','finished','closed'].includes(item.status));
 const unreadItem=item=>!archived(item)&&(item.type==='news'?!readNews.has(item.id):item.type==='personal'?!readPersonal.has(item.id):item.type==='referral'?!(item.read_at||readReferrals.has(item.id)):item.type==='game'?!seen.has(item.id):!seenOther.has(noticeKey(item)));
 const dateLabel=item=>item.created_at?new Date(item.created_at).toLocaleString(document.documentElement.lang,{dateStyle:'medium',timeStyle:'short'}):'';
 function markRead(item,explicitResponse=false,deferPaint=false){
  const session=currentSession;
  if(!session||session.user.id!==accountId||(!unreadItem(item)&&!explicitResponse))return;
  if(item.type==='news'){
   readNews.add(item.id);
   void rest(session,'nardino_news_reads?on_conflict=user_id,news_id',{method:'POST',body:{news_id:item.id},prefer:'resolution=ignore-duplicates,return=minimal',keepalive:true})
     .catch(()=>{if(accountId===session.user.id){readNews.delete(item.id);paint(false);}});
  }else if(item.type==='personal'){
   readPersonal.add(item.id);
   void rest(session,'nardino_account_notices?'+new URLSearchParams({id:'eq.'+item.id}),{method:'PATCH',body:{read_at:new Date().toISOString()},prefer:'return=minimal',keepalive:true})
     .catch(()=>{if(accountId===session.user.id){readPersonal.delete(item.id);paint(false);}});
  }else if(item.type==='referral'){
   readReferrals.add(item.id);
   void friendRPC(session,'nardino_mark_registration_referral_read',{p_registrant:item.id})
     .catch(()=>{if(accountId===session.user.id){readReferrals.delete(item.id);paint(false);}});
  }else if(item.type==='game'){
   seen.add(item.id);saveSeen(seenGameKey(accountId),seen);
  }else{
   seenOther.add(noticeKey(item));saveSeen(seenNoticeKey(accountId),seenOther);
  }
  if(!deferPaint)paint(false);
 }
 function matchLink(item,url,game){
  const link=element('a',game==='public-invite'?l('Open invitation','باز کردن دعوت'):game==='chess'?l('Enter chess match','ورود به بازی شطرنج'):l('Enter backgammon match','ورود به بازی تخته‌نرد'));
  link.className='notice-enter';
  const u=new URL(url);u.searchParams.set('lang',document.documentElement.lang||'en');link.href=u.href;
  link.addEventListener('click',()=>markRead(item));return link;
 }
 function localizedLine(text,separator){
  const lines=String(text||'').split(separator);
  return lines.length>1?l(lines[0],lines.slice(1).join(separator)):lines[0];
 }
 function paint(renderList=true,expandedKey,resetExpanded=false){
  const unread=new Set(items.filter(unreadItem).map(item=>item.type+':'+item.id));
  if([...unread].some(id=>!previousUnread.has(id)))ring();
  previousUnread=unread;
  const count=unread.size;
  bell.classList.toggle('has-unread',count>0);
  const label=l('Notifications','اعلان‌ها');
  bell.setAttribute('aria-label',count?label+' · '+count:label);bell.title=label;
  badge.hidden=!count;badge.textContent=count>99?'99+':String(count);
  title.textContent=label;ui.update(count);
  const signature=JSON.stringify([label,active,items.map(({token,observed,...item})=>[item,!!token,unreadItem(item),busy.has(item.id),errors.has(item.id)])]);
  if(!renderList||(!expandedKey&&!resetExpanded&&signature===lastRender)){
   for(const li of list.children)if(li.dataset.noticeKey)ui.updateRow(li,unread.has(li.dataset.noticeKey));
   return;
  }
  lastRender=signature;
  const openKeys=new Set(resetExpanded?[]:[...list.querySelectorAll('details[open]')].map(detail=>detail.closest('li').dataset.noticeKey));
  if(expandedKey)openKeys.add(expandedKey);
  list.replaceChildren(...items.map(item=>{
   const li=element('li');li.dataset.noticeKey=item.type+':'+item.id;
   if(item.type==='game'&&!item.spectator){
    li.classList.add('notice-match');
    const details=element('details'),summary=element('summary',l('Game invitation from ','دعوت بازی از ')+item.name);
    details.append(summary);details.open=openKeys.has(itemKey(item));
    details.addEventListener('toggle',()=>{if(details.open&&unreadItem(item))markRead(item);});
    const labels={pending:l('Awaiting your response','در انتظار پاسخ تو'),accepted:l('Accepted · waiting for the table','پذیرفته شده؛ در انتظار آماده شدن میز'),ready:l('Ready to play','آمادهٔ بازی'),declined:l('Declined','رد شده'),expired:l('Expired','منقضی شده'),finished:l('Match finished','بازی تمام شده'),closed:l('No longer available','دیگر در دسترس نیست')};
    details.append(element('p',labels[item.status]||labels.closed));const terms=invitationTerms(item);if(terms)details.append(element('p',terms));
    if(item.status==='ready'&&item.url)details.append(matchLink(item,item.url,'backgammon'));
    if(item.status==='pending'){
     for(const accept of item.token?[true,false]:[true]){
      const button=element('button',accept?l('Accept','پذیرفتن'):l('Decline','رد کردن'));
      button.type='button';button.disabled=busy.has(item.id);button.onclick=()=>void respond(item,accept);details.append(button);
     }
     if(errors.has(item.id))details.append(element('p',l('Could not respond. Please try again.','پاسخ ثبت نشد. دوباره تلاش کن.')));
    }
    li.append(details);
   }else if(item.archived&&['friend','join'].includes(item.type)){
    li.append(element('span',l(item.type==='friend'?'Friend request from ':'Game request from ',item.type==='friend'?'درخواست دوستی از ':'درخواست بازی از ')+item.name));
   }else if(item.type==='personal'){
    const publicInvite=uuid.test(item.public_invite_room_id||'');
    const route=publicInvite?siteURL('backgammon-online/play.html?friends=1&inapp=1&invite='+item.public_invite_room_id+'&v=193'):matchURL(item.match_game,item.match_booking_id,item.readyRoom);
    const gameName=item.match_game==='chess'?l('Chess','شطرنج'):l('Backgammon','تخته‌نرد');
    const kind=element('span',route?gameName:l('Personal notification','اعلان شخصی'));kind.className='notice-kind';
    const title=route?localizedLine(item.title,item.title.includes(' / ')?' / ':' · '):item.title;
    const details=element('details'),summary=element('summary',title.replace(route&&title.startsWith(gameName+' · ')?gameName+' · ':'',''));
    details.append(summary,element('p',route?localizedLine(item.message,' / '):item.message));
    details.open=openKeys.has(li.dataset.noticeKey);
    details.addEventListener('toggle',()=>{if(details.open&&unreadItem(item))markRead(item);});
    li.append(kind,details);
    if(route){li.classList.add('notice-match');li.append(matchLink(item,route,publicInvite||item.match_game==='backgammon'&&!item.readyRoom?'public-invite':item.match_game));}
   }else if(item.type==='referral'){
    li.append(element('span',l(item.username+' registered from your invite link',item.username+' با لینک دعوتت ثبت‌نام کرد')));
    const add=element('button',item.read_at?l('Send friend request','ارسال درخواست دوستی'):l('Add to Friends','افزودن به دوستان'));
    add.type='button';
    add.disabled=item.sent===true;
    if(item.sent)add.textContent=l('Friend request sent','درخواست دوستی ارسال شد');
    add.onclick=async()=>{
     markRead(item);
     const session=currentSession;if(session?.user.id!==accountId)return;
     add.disabled=true;
     try{
      const result=await friendRPC(session,'nardino_friend_action',{p_action:'request',p_target:item.id});
      item.sent=true;
      add.textContent=result?.status==='accepted'?l('Already friends','در فهرست دوستان'):l('Friend request sent','درخواست دوستی ارسال شد');
      await friendRPC(session,'nardino_mark_registration_referral_read',{p_registrant:item.id}).catch(()=>{});
      void refresh();
     }catch{
      add.textContent=l('Could not send. Retry','ارسال نشد. تلاش دوباره');
      add.disabled=false;
     }
    };
    li.append(add);
   }else{
    let label,kind='';
    if(item.type==='news'){
     label=l(item.title_en,item.title_fa);
     kind=item.category==='in_person'?l('In-person tournaments · News & Announcements','مسابقات حضوری · اخبار و اعلانات'):l('News & Announcements','اخبار و اعلانات');
    }else{
     label=item.type==='friend'?l('Friend request from ','درخواست دوستی از ')+item.name:item.type==='join'?l('Game request from ','درخواست بازی از ')+item.name:item.spectator?l('Watch '+item.name+' and '+item.opponent+' play backgammon','تماشای تخته‌نرد '+item.name+' و '+item.opponent):l('Game invitation from ','دعوت بازی از ')+item.name;
    }
    if(kind){const subtitle=element('span',kind);subtitle.className='notice-kind';li.append(subtitle);}
    const link=element('a',label);link.href=item.url;
    link.addEventListener('click',()=>markRead(item));
    if(item.type==='game'&&!item.spectator){
     li.classList.add('notice-match');
     const game=element('span',l('Backgammon','تخته‌نرد'));game.className='notice-kind';
     li.append(game,element('strong',label),matchLink(item,item.url,item.live?'backgammon':'public-invite'));
    }else li.append(link);
   }
   if(item.created_at){const date=element('time',dateLabel(item));date.className='notice-date';date.dateTime=item.created_at;li.append(date);}
   ui.addRowControls(li,()=>markRead(item));ui.updateRow(li,unreadItem(item));
   return li;
  }));
  if(!items.length)list.append(element('li',active?l('No notifications.','اعلانی نداری.'):l('Sign in to view your notifications.','برای مشاهدهٔ اعلان‌ها وارد حساب خود شوید.')));
 }
 async function refresh(){
  if(!isActive()){closeInviteToast();return;}
  if(document.hidden)return;
  if(loading){queued=true;return;}
  loading=true;
  try{
   const session=await verifiedSession();currentSession=session;active=!!session;
   if(!session){
    if(linkRoute&&(linkedBooking||linkedToken)){
     const target=new URL(location.href);target.hash='';
     if(linkedToken){try{if(sessionStorage.getItem(shareKey)!==linkedToken)throw Error('No link storage');target.searchParams.set('gameLink','1');}catch{return;}}
     location.replace(accountURL(target.pathname+target.search));return;
    }
    displayed.clear();closeInviteToast();items=[];history.clear();busy.clear();errors.clear();accountId=null;seen.clear();seenOther.clear();readReferrals.clear();readNews.clear();readPersonal.clear();paint();
    if(channel){const previous=channel;channel=null;await client.removeChannel(previous);}
    return;
   }
   if(accountId!==session.user.id){
    displayed.clear();closeInviteToast();accountId=session.user.id;items=[];seen.clear();seenOther.clear();readReferrals.clear();readNews.clear();readPersonal.clear();previousUnread.clear();paint();
    history.clear();busy.clear();errors.clear();
    seen=getSeen(seenGameKey(accountId));seenOther=getSeen(seenNoticeKey(accountId));
    try{history=new Map(JSON.parse(localStorage.getItem(storageKey())||'[]').map(row=>[itemKey(row),row]));}catch{}
   }
   void connect(session).catch(()=>{});
   const results=await Promise.allSettled([
    friendRPC(session,'nardino_friend_inbox'),
    friendRPC(session,'nardino_friendly_invitations',{p_booking:null}),
    friendRPC(session,'nardino_pending_lobby_notifications'),
    friendRPC(session,'nardino_registration_referrals'),
    allRows(session,'nardino_news',{select:'id,title_en,title_fa,category,created_at',published:'eq.true',order:'created_at.desc,id.desc'}),
    allRows(session,'nardino_news_reads',{select:'news_id',order:'news_id.asc'}),
    allRows(session,'nardino_account_notices',{select:'id,title,message,created_at,read_at,match_game,match_booking_id,public_invite_room_id,public_invite_until',order:'created_at.desc,id.desc'})
   ]);
   const [friends,games,joins,referrals,news,newsReads,personal]=results;
   const incoming=friends.status==='fulfilled'?friends.value.filter(row=>row.status==='pending'&&!row.from_me)
    .map(row=>({type:'friend',id:row.id,name:row.username,created_at:row.created_at||null,url:siteURL('contacts.html#requests')})):items.filter(row=>row.type==='friend');
   const readyRooms=new Map(games.status==='fulfilled'?games.value.filter(row=>row.role==='opponent'&&row.accepted&&!row.expired&&!row.finished&&uuid.test(row.room||'')).map(row=>[row.id,row.room]):[]);
   const invited=games.status==='fulfilled'?games.value.filter(row=>row.role!=='host'&&(row.role==='opponent'||row.spectator_ready)).map(row=>{
    const status=row.named_opponent_declined||row.role==='opponent'&&row.opponent_link_status==='declined'?'declined':row.finished?'finished':row.expired?'expired':row.spectator_ready||readyRooms.has(row.id)?'ready':row.accepted?'accepted':row.room?'closed':'pending';
    return {type:'game',id:row.id,name:row.host,opponent:row.opponent,style:row.style,length:row.length,doubling:row.doubling,created_at:row.created_at||(personal.status==='fulfilled'?personal.value.find(notice=>notice.match_booking_id===row.id)?.created_at:null)||null,spectator:row.spectator_ready===true,status,
     token:status==='pending'&&uuid.test(row.named_opponent_token||'')?row.named_opponent_token:null,
     url:row.spectator_ready?siteURL('backgammon-online/watch.html?booking='+encodeURIComponent(row.id)):readyBackgammonURL(row.id,readyRooms.get(row.id))};
   }):items.filter(row=>row.type==='game'&&!row.archived);
   const joinRequests=joins.status==='fulfilled'?joins.value.map(row=>({
    type:'join',id:row.id,name:row.guest_name,created_at:row.created_at||null,url:siteURL('backgammon-online/play.html#room-'+encodeURIComponent(row.id))
   })):items.filter(row=>row.type==='join');
   if(newsReads.status==='fulfilled')for(const row of newsReads.value)readNews.add(row.news_id);
   const publicNews=news.status==='fulfilled'?news.value.map(row=>({...row,type:'news',url:siteURL('news.html#news-'+encodeURIComponent(row.id))})):items.filter(row=>row.type==='news');
   // A linked Backgammon notice is actionable only while its booking is still
   // available. The invitations RPC omits old bookings and supplies live status
   // for the rest. Keep records intact; exclude stale alerts from both badge and list.
   const availableBackgammon=new Set(games.status==='fulfilled'
    ?games.value.filter(row=>!row.expired&&!row.finished).map(row=>row.id):[]);
   const individual=(personal.status==='fulfilled'?personal.value.map(row=>{
    if(row.read_at)readPersonal.add(row.id);return {...row,type:'personal',readyRoom:readyRooms.get(row.match_booking_id)};
   }):items.filter(row=>row.type==='personal'))
    .filter(row=>(!row.public_invite_until||Date.parse(row.public_invite_until)>Date.now())
     &&(row.match_game!=='backgammon'||!row.match_booking_id||!invited.some(game=>game.id===row.match_booking_id)&&availableBackgammon.has(row.match_booking_id)));
   const registrations=referrals.status==='fulfilled'?referrals.value.map(row=>{
    const friend=friends.status==='fulfilled'&&friends.value.find(f=>f.user_id===row.id&&['pending','accepted'].includes(f.status));
    return {...row,type:'referral',sent:!!friend||items.some(x=>x.type==='referral'&&x.id===row.id&&x.sent)};
   }):items.filter(row=>row.type==='referral');
   const next=[...joinRequests,...incoming,...invited,...publicNews,...individual,...registrations];
   const liveKeys=new Set(next.map(itemKey));
   for(const row of history.values())if(!liveKeys.has(itemKey(row))){
    const status=['declined','expired','finished'].includes(row.status)?row.status:'closed';
    next.push({...row,archived:true,status,spectator:false,url:undefined,token:undefined});
   }
   const now=Date.now();
   for(const row of next)row.observed=history.get(itemKey(row))?.observed||now;
   items=next.sort(order).slice(0,notificationLimit);
   history=new Map(items.filter(row=>['game','friend','join'].includes(row.type)).map(row=>[itemKey(row),{...row,url:undefined,token:undefined}]));
   save();if(inviteToast&&!inviteToast.hasAttribute('data-connecting')&&!inviteToast.hasAttribute('data-link-claim')&&!items.some(item=>item.type==='game'&&item.status==='pending'&&item.id===inviteToast.dataset.inviteId))closeInviteToast();paint();if(!await openLinkedInvite(session,invited,games.status==='fulfilled'?games.value:[]))showNewGameInvite();
  }catch{}finally{loading=false;if(queued){queued=false;void refresh();}}
 }
 bell.onclick=()=>{if(isActive())openBell();};
 addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  if(inviteToast?.hasAttribute('data-connecting'))closeInviteToast();
  void refresh();
 });
 for(const event of ['focus','nardino-notifications-change'])addEventListener(event,refresh);
 addEventListener('storage',event=>{
  if(event.key===sessionKey)void refresh();
  if(accountId&&event.key===seenGameKey(accountId)){seen=getSeen(event.key);paint(false);}
  if(accountId&&event.key===seenNoticeKey(accountId)){seenOther=getSeen(event.key);paint(false);}
 });
 document.addEventListener('visibilitychange',refresh);
 document.addEventListener('languagechange',paint);
 if(watch&&typeof MutationObserver==='function')new MutationObserver(()=>void refresh()).observe(watch,{attributes:true,attributeFilter:[attribute]});
 setInterval(refresh,6000);
 paint();void refresh();
}
export function mountPageInviteToast(){
 const chess=document.getElementById('chess-play');
 const intro=document.getElementById('nardino-tap-start');
 const recovery=()=>localPath==='/account.html'&&new URLSearchParams(location.search).has('recover');
 const inMenu=()=>!recovery()&&(!chess||chess.hidden)&&(!intro||document.body.classList.contains('games-visible'));
 install(document.body,inMenu,{toastOnly:true,watch:chess||(intro?document.body:null),attribute:chess?'hidden':'class'});
}
export function mountMenuNotifications(mount,isActive,options){if(mount?.isConnected)install(mount,isActive,options);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>install(),{once:true});else install();

