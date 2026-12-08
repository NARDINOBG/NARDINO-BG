import {toolbarIcon} from './site-toolbar.mjs?v=rtl-fix';
import {origin,key} from './nardino-auth-config.mjs';
import {verifiedSession,sessionKey} from './portal-session.mjs';
import {friendRPC,local as l} from './player-friends.mjs';
import {invitationURL} from './backgammon-online/friendly-api.mjs';

function element(tag,text=''){
 const node=document.createElement(tag);node.textContent=text;return node;
}
let clientScript;
function loadRealtimeClient(){
 if(window.supabase?.createClient)return Promise.resolve(window.supabase);
 if(!clientScript)clientScript=new Promise((resolve,reject)=>{
  const script=element('script');
  script.src='/vendor/supabase-js-2.57.0.js';
  script.onload=()=>window.supabase?.createClient?resolve(window.supabase):reject(new Error('Realtime unavailable'));
  script.onerror=()=>{script.remove();reject(new Error('Realtime unavailable'));};
  document.head.append(script);
 }).catch(error=>{clientScript=null;throw error;});
 return clientScript;
}
function install(){
 if(!['/','/index.html'].includes(location.pathname)||document.querySelector('.site-notification-bell'))return;
 const bell=element('button');bell.type='button';bell.className='site-notification-bell';
 const icon=toolbarIcon(bell,'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10M10 21a2 2 0 0 0 4 0"/></svg>');
 const badge=element('span');badge.className='site-notification-count';badge.hidden=true;badge.setAttribute('aria-hidden','true');bell.append(badge);
 const panel=element('dialog');panel.className='site-notification-panel';
 const title=element('h2');const list=element('ul');
 const close=element('button');close.type='button';close.onclick=()=>panel.close();
 const style=element('style');style.textContent=`
 body:has(#mainDrawer) button.nardino-toolbar-button.site-notification-bell{display:none;left:calc(max(14px,env(safe-area-inset-left)) + 54px);right:auto;top:max(12px,env(safe-area-inset-top));width:46px;height:46px;border-radius:9px;z-index:100001}
 body.games-visible:has(#mainDrawer) button.nardino-toolbar-button.site-notification-bell{display:grid}
 .site-notification-bell.has-unread{box-shadow:0 0 10px #ffce644f}
 .site-notification-bell>.site-notification-count{position:absolute;inset:auto;top:-5px;right:-5px;min-width:15px;box-sizing:border-box;padding:1px 4px;border-radius:12px;background:#a52741;color:white;font:700 11px/1.2 system-ui;pointer-events:none}
 .site-notification-bell>.site-notification-count[hidden]{display:none}
 .site-notification-panel{width:min(380px,calc(100vw - 24px));max-height:75dvh;background:#101d33;color:#ffe8b9;border:1px solid #bb9257;border-radius:12px;padding:14px}
 .site-notification-panel h2{font-size:1.05rem;margin:0}
 .site-notification-panel ul{list-style:none;padding:0}
 .site-notification-panel li{border-bottom:1px solid #bb925755;padding:.55rem 0}
 .site-notification-panel a{color:inherit}
 `;
 panel.append(title,list,close);document.head.append(style);document.body.append(bell,panel);
 dispatchEvent(new Event('nardino-toolbar-notifications-ready'));
 let items=[],active=false,accountId=null,loading=false,queued=false,seen=new Set();
 let previousUnread=new Set(),ringAnimation,client,channel,subscribedUser,accessToken;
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
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||!icon.animate)return;
  ringAnimation?.cancel();
  ringAnimation=icon.animate([0,-17,15,-10,7,0].map(angle=>({transform:'rotate('+angle+'deg)'})),{duration:480,easing:'ease-out'});
 }
 function paint(){
  const unread=new Set(items.filter(item=>item.type!=='game'||!seen.has(item.id)).map(item=>item.type+':'+item.id));
  if([...unread].some(id=>!previousUnread.has(id)))ring();
  previousUnread=unread;
  const count=unread.size;
  bell.classList.toggle('has-unread',count>0);
  const label=l('Notifications','اعلان‌ها');
  bell.setAttribute('aria-label',count?label+' · '+count:label);bell.title=label;
  badge.hidden=!count;badge.textContent=count>99?'99+':String(count);
  title.textContent=label;close.textContent=l('Close','بستن');
  list.replaceChildren(...items.map(item=>{
   const li=element('li'),link=element('a',item.type==='friend'?
    l('Friend request from ','درخواست دوستی از ')+item.name:item.type==='join'?l('Game request from ','درخواست بازی از ')+item.name:l('Game invitation from ','دعوت بازی از ')+item.name);
   link.href=item.url;
   if(item.type==='game')link.addEventListener('click',()=>{
    seen.add(item.id);
    try{localStorage.setItem('nardino-seen-invitations:'+accountId,JSON.stringify([...seen].slice(-200)));}catch{}
   });
   li.append(link);return li;
  }));
  if(!items.length)list.append(element('li',active?l('No notifications.','اعلانی نداری.'):l('Notifications appear in your signed-in session.','اعلان‌ها در نشست حساب کاربری نمایش داده می‌شوند.')));
 }
 async function refresh(){
  if(document.hidden)return;
  if(loading){queued=true;return;}
  loading=true;
  try{
   const session=await verifiedSession();active=!!session;
   if(!session){
    items=[];accountId=null;seen.clear();paint();
    if(channel){const previous=channel;channel=null;await client.removeChannel(previous);}
    return;
   }
   if(accountId!==session.user.id){
    accountId=session.user.id;items=[];seen.clear();
    try{seen=new Set(JSON.parse(localStorage.getItem('nardino-seen-invitations:'+accountId)||'[]'));}catch{}
   }
   void connect(session).catch(()=>{});
   const results=await Promise.allSettled([
    friendRPC(session,'nardino_friend_inbox'),
    friendRPC(session,'nardino_friendly_invitations',{p_booking:null}),
    friendRPC(session,'nardino_pending_lobby_notifications')
   ]);
   const [friends,games,joins]=results;
   const incoming=friends.status==='fulfilled'?friends.value.filter(row=>row.status==='pending'&&!row.from_me)
    .map(row=>({type:'friend',id:row.id,name:row.username,url:'/contacts.html#requests'})):items.filter(row=>row.type==='friend');
   const invited=games.status==='fulfilled'?games.value.filter(row=>!row.expired&&!row.finished&&!row.room&&row.role!=='host')
    .map(row=>({type:'game',id:row.id,name:row.host,url:invitationURL(row.id)})):items.filter(row=>row.type==='game');
   const joinRequests=joins.status==='fulfilled'?joins.value.map(row=>({
    type:'join',id:row.id,name:row.guest_name,url:'/backgammon-online/play.html#room-'+encodeURIComponent(row.id)
   })):[];
   items=[...joinRequests,...incoming,...invited];paint();
  }catch{}finally{loading=false;if(queued){queued=false;void refresh();}}
 }
 bell.onclick=()=>{paint();panel.showModal();void refresh();};
 for(const event of ['focus','nardino-notifications-change'])addEventListener(event,refresh);
 addEventListener('storage',event=>{if(event.key===sessionKey)void refresh();});
 document.addEventListener('visibilitychange',refresh);
 document.addEventListener('languagechange',paint);
 setInterval(refresh,6000);
 setInterval(()=>{
  if(previousUnread.size&&!document.hidden&&document.body.classList.contains('games-visible')&&!panel.open)ring();
 },12000);
 paint();void refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
