import {notificationLimit,noticeKey,seenNoticeKey,seenGameKey,getSeen,saveSeen,setupNotificationPanel} from './notification-panel.mjs?v=453';
import {toolbarIcon} from './site-toolbar.mjs?v=317-no-board-toolbar';
import {origin,key} from './nardino-auth-config.mjs';
import {verifiedSession,sessionKey} from './portal-session.mjs';
import {friendRPC,local as l} from './player-friends.mjs';
import {invitationURL} from './backgammon-online/friendly-api.mjs';

const base=new URL('./',import.meta.url);
const siteURL=path=>new URL(String(path).replace(/^\//,''),base).href;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const matchURL=(game,id)=>{
 if(!uuid.test(id||''))return '';
 if(game==='chess')return siteURL('chess/?view=invite&invite='+id);
 if(game==='backgammon')return siteURL(invitationURL(id));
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
function install(){
 if(!['/','/index.html'].includes(localPath)||document.querySelector('.site-notification-bell'))return;
 const bell=element('button');bell.type='button';bell.className='site-notification-bell';
 const icon=toolbarIcon(bell,'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10M10 21a2 2 0 0 0 4 0"/></svg>');
 const badge=element('span');badge.className='site-notification-count';badge.hidden=true;badge.setAttribute('aria-hidden','true');bell.append(badge);
 const panel=element('dialog');panel.className='site-notification-panel';
 const title=element('h2');title.id='site-notification-title';panel.setAttribute('aria-labelledby',title.id);const list=element('ul');
 const close=element('button');close.type='button';close.onclick=()=>panel.close();
 const header=element('header');header.className='site-notification-header';header.append(title,close);
 const style=element('style');style.textContent=`
 #homeMenuControls > button.nardino-toolbar-button.site-notification-bell{position:relative;inset:auto;translate:none;transform:none;display:grid;flex:none;width:46px;height:46px;border-radius:9px;z-index:auto}
 .site-notification-bell.has-unread{box-shadow:0 0 10px #ffce644f}
 .site-notification-bell>.site-notification-count{position:absolute;inset:auto;top:-5px;right:-5px;min-width:15px;box-sizing:border-box;padding:1px 4px;border-radius:12px;background:#a52741;color:white;font:700 11px/1.2 system-ui;pointer-events:none}
 .site-notification-bell>.site-notification-count[hidden]{display:none}
 .site-notification-panel{width:min(380px,calc(100vw - 24px));max-height:75dvh;background:#101d33;color:#ffe8b9;border:1px solid #bb9257;border-radius:12px;padding:14px}
 .site-notification-panel{box-sizing:border-box;width:min(420px,calc(100vw - 24px));padding:0 14px 14px}
 .site-notification-header{display:flex;align-items:center;justify-content:space-between;gap:16px;position:sticky;top:0;z-index:1;padding:13px 0 10px;background:#101d33;border-bottom:1px solid #bb925755}
 .site-notification-panel h2{font-size:1.05rem;margin:0}
 .site-notification-header button{margin:0!important;color:#ffe8b9;border:1px solid #94774e;border-radius:7px;background:#20314b;padding:.4rem .7rem;font:inherit;cursor:pointer}
 .site-notification-panel li.notice-match{margin:.6rem 0;border:1px solid #9d7e505f;border-radius:10px;padding:.65rem .75rem;background:#16263c}
 .site-notification-panel li.notice-match.is-unread{border-inline-start:3px solid #f6d587}
 .site-notification-panel .notice-match .notice-kind{font-size:.86rem;font-weight:800;color:#ffe7af;margin-bottom:.35rem}
 .site-notification-panel .notice-match details p{margin:.6rem 0;color:#e5d8c0}
 .site-notification-panel li a.notice-enter{display:inline-flex;align-items:center;min-height:42px;box-sizing:border-box;margin:.55rem 0 .15rem;border:1px solid #d6b476;border-radius:9px;background:#263e58;padding:.35rem .7rem;color:#ffecbd}
 .site-notification-panel ul{list-style:none;padding:0}
 .site-notification-panel li{border-bottom:1px solid #bb925755;padding:.55rem 0}
 .site-notification-panel a{color:inherit}
 .site-notification-panel li.is-unread{border-left:3px solid #f6d587;padding-inline-start:8px}
 .site-notification-panel .notice-kind{display:block;font-size:.72rem;color:#d8bd87;margin-bottom:4px;text-transform:none}
 .site-notification-panel .notice-date{display:block;font-size:.72rem;color:#b8b6b6;margin-top:4px}
 .site-notification-panel summary{cursor:pointer;font-weight:700}
 .site-notification-panel details p{white-space:pre-wrap;overflow-wrap:anywhere}
 .site-notification-panel li a{display:block;text-decoration:none;font-weight:700;overflow-wrap:anywhere}
 .site-notification-panel button{margin-top:8px}
 .site-notification-panel::backdrop{background:#020710a6}
 `;
 panel.append(header,list);document.head.append(style);
 const ui=setupNotificationPanel({panel,header,title,close,list,t:l,onReadAll:()=>{
  for(const item of items.filter(unreadItem))markRead(item,false,true);
  paint(false);
 }});
 (document.getElementById('homeMenuControls')||document.body).append(bell);
 document.body.append(panel);
 dispatchEvent(new Event('nardino-toolbar-notifications-ready'));
 let items=[],active=false,accountId=null,loading=false,queued=false,seen=new Set(),readNews=new Set(),readPersonal=new Set(),currentSession=null;
 let seenOther=new Set(),readReferrals=new Set();
 let history=new Map(),lastRender='';
 const openHistoryKey=id=>'nardino-home-bell-history-v1:'+id;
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
 function paint(renderList=true){
  const unread=new Set(items.filter(unreadItem).map(item=>item.type+':'+item.id));
  if([...unread].some(id=>!previousUnread.has(id)))ring();
  previousUnread=unread;
  const count=unread.size;
  bell.classList.toggle('has-unread',count>0);
  const label=l('Notifications','اعلان‌ها');
  bell.setAttribute('aria-label',count?label+' · '+count:label);bell.title=label;
  badge.hidden=!count;badge.textContent=count>99?'99+':String(count);
  title.textContent=label;ui.update(count);
  const signature=JSON.stringify([label,active,items.map(({observed,...item})=>[item,unreadItem(item)])]);
  if(!renderList||signature===lastRender){
   for(const li of list.children)if(li.dataset.noticeKey)ui.updateRow(li,unread.has(li.dataset.noticeKey));
   return;
  }
  lastRender=signature;
  const openKeys=new Set([...list.querySelectorAll('details[open]')].map(detail=>detail.closest('li').dataset.noticeKey));
  list.replaceChildren(...items.map(item=>{
   const li=element('li');li.dataset.noticeKey=item.type+':'+item.id;
   if(item.archived){
    li.append(element('span',l(item.type==='friend'?'Friend request from ':item.type==='join'?'Game request from ':'Game invitation from ',item.type==='friend'?'درخواست دوستی از ':item.type==='join'?'درخواست بازی از ':'دعوت بازی از ')+item.name));
    const note=element('span',l('No longer available','دیگر در دسترس نیست'));note.className='notice-kind';li.append(note);
   }else if(item.type==='personal'){
    const publicInvite=uuid.test(item.public_invite_room_id||'');
    const route=publicInvite?siteURL('backgammon-online/play.html?friends=1&inapp=1&invite='+item.public_invite_room_id+'&v=193'):matchURL(item.match_game,item.match_booking_id);
    const gameName=item.match_game==='chess'?l('Chess','شطرنج'):l('Backgammon','تخته‌نرد');
    const kind=element('span',route?gameName:l('Personal notification','اعلان شخصی'));kind.className='notice-kind';
    const title=route?localizedLine(item.title,item.title.includes(' / ')?' / ':' · '):item.title;
    const details=element('details'),summary=element('summary',title.replace(route&&title.startsWith(gameName+' · ')?gameName+' · ':'',''));
    details.append(summary,element('p',route?localizedLine(item.message,' / '):item.message));
    details.open=openKeys.has(li.dataset.noticeKey);
    details.addEventListener('toggle',()=>{if(details.open&&unreadItem(item))markRead(item);});
    li.append(kind,details);
    if(route){li.classList.add('notice-match');li.append(matchLink(item,route,publicInvite?'public-invite':item.match_game));}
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
    if(item.type==='game'&&!item.spectator&&!item.live){
     li.classList.add('notice-match');
     const game=element('span',l('Backgammon','تخته‌نرد'));game.className='notice-kind';
     li.append(game,element('strong',label),matchLink(item,item.url,'backgammon'));
    }else li.append(link);
   }
   if(item.created_at){const date=element('time',dateLabel(item));date.className='notice-date';date.dateTime=item.created_at;li.append(date);}
   ui.addRowControls(li,()=>markRead(item));ui.updateRow(li,unreadItem(item));
   return li;
  }));
  if(!items.length)list.append(element('li',active?l('No notifications.','اعلانی نداری.'):l('Sign in to view your notifications.','برای مشاهدهٔ اعلان‌ها وارد حساب خود شوید.')));
 }
 async function refresh(){
  if(document.hidden)return;
  if(loading){queued=true;return;}
  loading=true;
  try{
   const session=await verifiedSession();currentSession=session;active=!!session;
   if(!session){
    items=[];accountId=null;history.clear();seen.clear();seenOther.clear();readReferrals.clear();readNews.clear();readPersonal.clear();paint();
    if(channel){const previous=channel;channel=null;await client.removeChannel(previous);}
    return;
   }
   if(accountId!==session.user.id){
    accountId=session.user.id;items=[];seen.clear();seenOther.clear();readReferrals.clear();readNews.clear();readPersonal.clear();previousUnread.clear();paint();
    seen=getSeen(seenGameKey(accountId));seenOther=getSeen(seenNoticeKey(accountId));
    history.clear();try{history=new Map(JSON.parse(localStorage.getItem(openHistoryKey(accountId))||'[]').map(item=>[noticeKey(item),item]));}catch{}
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
    .map(row=>({type:'friend',id:row.id,name:row.username,created_at:row.created_at||null,url:siteURL('contacts.html#requests')})):items.filter(row=>row.type==='friend'&&!row.archived);
   const linkedMatches=new Set(personal.status==='fulfilled'?personal.value.filter(row=>row.match_game==='backgammon').map(row=>row.match_booking_id):items.filter(row=>row.match_game==='backgammon').map(row=>row.match_booking_id));
   const invited=games.status==='fulfilled'?games.value.filter(row=>!row.expired&&!row.finished&&(!row.room||row.spectator_ready)&&row.role!=='host'&&!linkedMatches.has(row.id))
    .map(row=>({type:'game',id:row.id,name:row.host,opponent:row.opponent,created_at:row.created_at||null,spectator:row.spectator_ready===true,live:!!row.room,
     url:siteURL(row.spectator_ready===true?'backgammon-online/watch.html?booking='+encodeURIComponent(row.id):invitationURL(row.id))})):items.filter(row=>row.type==='game'&&!row.archived);
   const joinRequests=joins.status==='fulfilled'?joins.value.map(row=>({
    type:'join',id:row.id,name:row.guest_name,created_at:row.created_at||null,url:siteURL('backgammon-online/play.html#room-'+encodeURIComponent(row.id))
   })):items.filter(row=>row.type==='join'&&!row.archived);
   if(newsReads.status==='fulfilled')for(const row of newsReads.value)readNews.add(row.news_id);
   const publicNews=news.status==='fulfilled'?news.value.map(row=>({...row,type:'news',url:siteURL('news.html#news-'+encodeURIComponent(row.id))})):items.filter(row=>row.type==='news');
   // A linked Backgammon notice is actionable only while its booking is still
   // available. The invitations RPC omits old bookings and supplies live status
   // for the rest. Keep records intact; exclude stale alerts from both badge and list.
   const availableBackgammon=new Set(games.status==='fulfilled'
    ?games.value.filter(row=>!row.expired&&!row.finished).map(row=>row.id):[]);
   const individual=(personal.status==='fulfilled'?personal.value.map(row=>{
    if(row.read_at)readPersonal.add(row.id);return {...row,type:'personal'};
   }):items.filter(row=>row.type==='personal'))
    .filter(row=>(!row.public_invite_until||Date.parse(row.public_invite_until)>Date.now())
     &&(row.match_game!=='backgammon'||!row.match_booking_id||availableBackgammon.has(row.match_booking_id)));
   const registrations=referrals.status==='fulfilled'?referrals.value.map(row=>{
    const friend=friends.status==='fulfilled'&&friends.value.find(f=>f.user_id===row.id&&['pending','accepted'].includes(f.status));
    return {...row,type:'referral',sent:!!friend||items.some(x=>x.type==='referral'&&x.id===row.id&&x.sent)};
   }):items.filter(row=>row.type==='referral');
    const next=[...joinRequests,...incoming,...invited,...publicNews,...individual,...registrations];
    const keys=new Set(next.map(noticeKey));
    for(const row of history.values())if(!keys.has(noticeKey(row))&&!linkedMatches.has(row.id))next.push({...row,archived:true,url:undefined});
    const now=Date.now();
    for(const row of next)row.observed=history.get(noticeKey(row))?.observed||now;
    items=next.sort((a,b)=>(Date.parse(b.created_at)||b.observed)-(Date.parse(a.created_at)||a.observed)).slice(0,notificationLimit);
    history=new Map(items.filter(row=>['game','friend','join'].includes(row.type)).map(row=>[noticeKey(row),{...row,url:undefined}]));
    try{localStorage.setItem(openHistoryKey(accountId),JSON.stringify([...history.values()]));}catch{}
    paint();
  }catch{}finally{loading=false;if(queued){queued=false;void refresh();}}
 }
 bell.onclick=()=>{paint();panel.showModal();void refresh();};
 for(const event of ['focus','nardino-notifications-change'])addEventListener(event,refresh);
 addEventListener('storage',event=>{
  if(event.key===sessionKey)void refresh();
  if(accountId&&event.key===seenGameKey(accountId)){seen=getSeen(event.key);paint(false);}
  if(accountId&&event.key===seenNoticeKey(accountId)){seenOther=getSeen(event.key);paint(false);}
 });
 document.addEventListener('visibilitychange',refresh);
 document.addEventListener('languagechange',paint);
 setInterval(refresh,6000);
 setInterval(()=>{
  if(previousUnread.size&&!document.hidden&&document.body.classList.contains('games-visible')&&!panel.open)ring();
 },12000);
 paint();void refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
