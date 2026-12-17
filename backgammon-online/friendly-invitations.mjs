import {makeCalendarButton} from '../invite-calendar.mjs?v=1';
import {mountInviteShare} from '../invite-share.mjs?v=3';
import {local} from '../backgammon-shell.mjs?v=rtl-fix';
import {accountURL} from '../portal-session.mjs';
import {friendlySession} from './friendly-api.mjs';
const root=document.querySelector('#cards'),notice=document.querySelector('#notice');
const params=new URLSearchParams(location.search);
const booking=params.get('booking');
const tokenPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const incomingOpponent=new URLSearchParams(location.hash.slice(1)).get('opponent');
const claimKey='nardino-bg-opponent-invitation';
const claimRoute=Boolean(incomingOpponent)||params.get('claim')==='1';
let claimToken=incomingOpponent,claimInfo=null;
if(claimRoute){
 try{
  if(tokenPattern.test(incomingOpponent||''))sessionStorage.setItem(claimKey,incomingOpponent);
  else if(!incomingOpponent)claimToken=sessionStorage.getItem(claimKey);
 }catch{}
 if(incomingOpponent&&tokenPattern.test(incomingOpponent)){
  const clean=new URL(location.href);clean.hash='';clean.searchParams.set('claim','1');
  history.replaceState(history.state,'',clean.href);
 }
}
function claimDestination(){
 const page=new URL(location.href);page.hash='';page.searchParams.set('claim','1');
 return page.pathname+page.search;
}
const date=value=>new Intl.DateTimeFormat(document.documentElement.lang,{
 dateStyle:'medium',timeStyle:'short'
}).format(new Date(value));
const node=(tag,content,cls)=>Object.assign(document.createElement(tag),{textContent:content,className:cls||''});
let rows=[],api,busy=false,refreshing=false;
const readyShares=new Map();
const expiredMessage=()=>local('This room expired because a player missed the scheduled start. Choose another match.',
 'اتاق به‌دلیل دیر رسیدن بازیکن منقضی شد. بازی دیگری انتخاب کنید.');
function action(text,run){
 const button=node('button',text,'bg-button');button.type='button';
 button.onclick=async()=>{
  if(busy)return;
  busy=true;button.disabled=true;
  try{notice.textContent='';await run();}catch(error){
   notice.textContent=error.message==='NARDINO_CHECK_IN_EXPIRED'?expiredMessage():
    error.message==='NARDINO_CHECK_IN_EARLY'?local('Check-in opens three minutes before the match.','ثبت حضور سه دقیقه قبل از بازی باز می‌شود.'):error.message;
  }
  finally{button.disabled=false;busy=false;}
 };
 return button;
}
function href(text,url){return Object.assign(node('a',text,'bg-button'),{href:url});}
function friendPanel(item,role){
 const panel=node('details','','native-friend-share');
 const status=node('p','');status.setAttribute('role','status');
 const title=node('summary',local('Friends List','فهرست دوستان'),'bg-button');
 const pick=document.createElement('select');pick.setAttribute('aria-label',local('Choose a friend','یک دوست انتخاب کن'));
 const empty=node('option',local('Choose a friend','یک دوست انتخاب کن'));empty.value='';pick.append(empty);
 const invite=action(local('Invite','دعوت کن'),async()=>{
  const to=pick.value;
  if(!tokenPattern.test(to))return;
  const sent=await api.rpc('invite_friend_v1',{p_booking:item.id,p_user:to,p_role:role});
  if(!sent){status.textContent=local('This invitation could not be added.','این دعوت ثبت نشد.');return;}
  status.textContent=role==='spectator'
   ?local('Spectator selected. The in-app invitation appears one minute after the opponent accepts.','تماشاگر انتخاب شد. دعوت داخل ناردینو یک دقیقه بعد از پذیرش حریف نمایش داده می‌شود.')
   :local('Invitation sent in Nardino. Only this friend can use the opponent link.','دعوت داخل ناردینو فرستاده شد. فقط همین دوست می‌تواند از لینک حریف استفاده کند.');
  if(role==='opponent')await refresh(true);
 });
 invite.disabled=true;pick.disabled=true;
 pick.addEventListener('change',()=>{invite.disabled=!tokenPattern.test(pick.value);});
 panel.append(title,pick,invite,status);
 let loaded=false,loading=false;
 panel.addEventListener('toggle',async()=>{
  if(!panel.open||loaded||loading)return;loading=true;status.textContent='';
  try{
   const contacts=await api.request('rpc/nardino_friend_inbox',{});
   const friends=[...new Map(contacts.filter(r=>r.status==='accepted'&&tokenPattern.test(r.user_id||'')).map(r=>[r.user_id,r])).values()];
   friends.sort((a,b)=>a.username.localeCompare(b.username,document.documentElement.lang));
   for(const friend of friends){const opt=node('option',friend.username);opt.value=friend.user_id;pick.append(opt);}
   pick.disabled=!friends.length;loaded=true;
   if(!friends.length)status.textContent=local('No accepted friends to invite.','دوست تأییدشده‌ای برای دعوت نیست.');
  }catch{status.textContent=local('Could not load friends. Close and reopen the list to try again.','فهرست دوستان باز نشد. ببند و دوباره باز کن.');}
  finally{loading=false;}
 });
 return panel;
}
function sharePanel(item,role){
 const lang=document.documentElement.lang;
 const rolePanel=node('details','','private-share-role');
 if(role==='spectator')rolePanel.id='share-spectator';
 rolePanel.append(node('summary',role==='opponent'?local('Invite Opponent Link','لینک دعوت حریف'):local('Invite Spectator Link','لینک دعوت تماشاچی'),'bg-button'));
 if(!(role==='opponent'&&item.named_opponent))rolePanel.append(friendPanel(item,role));
 const box=node('div','');rolePanel.append(box);
 let loaded=false,loading=false;
 rolePanel.addEventListener('toggle',async()=>{
  if(!rolePanel.open||loading||loaded)return;
  loading=true;
  try{
   const token=role==='opponent'
    ?await api.rpc('make_opponent_link_v1',{p_booking:item.id})
    :await api.request('rpc/nardino_create_friendly_watch_link',{p_booking:item.id});
   if(!tokenPattern.test(token||''))throw new Error('LINK_UNAVAILABLE');
   const url=new URL(role==='opponent'?'./friendly-invitations.html':'./watch.html',location.href);
   url.searchParams.set('lang',lang);
   if(role==='opponent')url.hash=new URLSearchParams({opponent:token}).toString();
   else url.searchParams.set('spectate',token);
   mountInviteShare(box,{url:url.href,role,game:'backgammon',lang,host:item.host,guest:item.opponent,
    startsAt:item.starts_at,length:item.length,inline:true,copyIcon:true,targeted:role==='opponent'&&item.named_opponent===true});
   loaded=true;
  }catch{box.textContent=local('This link is unavailable. Close and reopen this section to try again.','لینک در دسترس نیست. این بخش را ببند و دوباره باز کن.');}
  finally{loading=false;}
 });
 return rolePanel;
}
function roomShare(item){
 const opponent=!item.accepted&&!item.room&&item.opponent_link_status!=='declined'&&Date.parse(item.starts_at)>Date.now();
 const key=item.id+':'+document.documentElement.lang,signature=[opponent,item.named_opponent,item.opponent].join('|');
 const previous=readyShares.get(key);
 if(previous?.signature===signature)return previous.panel;
 const panel=node('details','','private-room-share'),first=sharePanel(item,opponent?'opponent':'spectator');
 panel.append(node('summary',local('Share','اشتراک‌گذاری'),'bg-button'),first);
 if(opponent)panel.append(sharePanel(item,'spectator'));
 panel.addEventListener('toggle',()=>{
  if(panel.open&&!panel.querySelector('details[open]'))first.open=true;
 });
 panel.open=Boolean(previous?.panel.open);
 readyShares.set(key,{signature,panel});return panel;
}
function inviteCard(info,accept,decline){
 const card=node('section','','invite-response'),from=node('div','','invite-response-from'),main=node('div','','invite-response-main');
 const img=(path,cls='')=>Object.assign(document.createElement('img'),{src:path,alt:'',className:cls,referrerPolicy:'no-referrer'});
 from.append(img('../nardino-email-logo.png'),node('span',local('From Nardino','فرستنده: ناردینو')));
 const game=node('div','','invite-response-game');
 game.append(img('../brand-laurel/die-still.png'),node('span',local('Backgammon','تخته‌نرد')),img('../brand-laurel/die-still.png'));
 const host=info.host||local('Host','میزبان');
 const profile=node('div','','invite-response-profile'), avatar=node('span',Array.from(host)[0]||'—','invite-response-avatar');
 if(info.host_avatar){
  try{
   const url=new URL(info.host_avatar,location.href);
   if(url.protocol==='https:'){
    const photo=img(url.href);photo.addEventListener('error',()=>{avatar.textContent=Array.from(host)[0]||'—';},{once:true});avatar.replaceChildren(photo);
   }
  }catch{}
 }
 profile.append(avatar,node('span',host));
 const meta=node('div','','invite-response-meta'),at=new Date(info.starts_at),lang=document.documentElement.lang;
 const dateFormatter=new Intl.DateTimeFormat(lang,{weekday:'long',year:'numeric',month:'long',day:'numeric',calendar:'gregory'});
 const timeFormatter=new Intl.DateTimeFormat(lang,{hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 meta.append(node('b',local('Date & time','تاریخ و ساعت')));
 if(Number.isFinite(+at))meta.append(node('div',dateFormatter.format(at)),node('div',timeFormatter.format(at)));
 const points=String(info.length||'').match(/^([0-9]+):[0-9]+$/)?.[1];
 if(points)meta.append(node('div',local(Number(points)+'-point match','مسابقهٔ '+new Intl.NumberFormat(lang).format(points)+' امتیازی')));
 const controls=node('div','','invite-response-buttons');
 controls.append(action(local('Accept invitation','پذیرفتن دعوت'),accept),action(local('Decline invitation','رد دعوت'),decline));
 main.append(img('../nardino-final-approved-logo.png','invite-response-logo'),game,
  node('h2',local('You’re invited to play backgammon','دعوت به بازی تخته‌نرد')),
  node('p',local(host+' has invited you to a private backgammon match on Nardino (app / website).',
   host+' شما را به یک بازی خصوصی تخته‌نرد در اپلیکیشن / وب‌سایت ناردینو دعوت کرده است.')),
  profile,meta,controls);
 card.append(from,main);return card;
}
function renderClaim(){
 document.querySelector('#heading').textContent=local('Opponent invitation','دعوت حریف');
 if(!tokenPattern.test(claimToken||'')){
  root.replaceChildren(node('p',local('Open the original opponent link again.','دوباره لینک اصلی دعوت حریف را باز کن.')));return;
 }
 if(!api){root.replaceChildren(href(local('Sign in or register','ورود یا ثبت‌نام'),accountURL(claimDestination())));return;}
 if(!claimInfo){root.replaceChildren(node('p',local('Opening invitation…','در حال باز کردن دعوت…')));return;}
 if(claimInfo.status==='host'){
  root.replaceChildren(node('p',local('This is your opponent’s link. Send it to the person who will play.','این لینک برای حریف توست. آن را برای بازیکنی که می‌خواهد بازی کند بفرست.')));return;
 }
 if(claimInfo.status==='declined'){
  root.replaceChildren(node('p',local('Thanks for responding.','ممنون که پاسخ دادی.')));return;
 }
 if(claimInfo.status!=='available'){
  root.replaceChildren(node('p',local('This opponent invitation is closed or has expired.','این دعوت بسته شده یا مهلتش گذشته است.')));return;
 }
 root.replaceChildren(inviteCard(claimInfo,()=>loadClaim(true),()=>declineClaim()));
}
async function declineClaim(){
 if(!confirm(local('Decline this invitation?', 'این دعوت رد شود؟')))return;
 claimInfo=await api.rpc('decline_opponent_link_v1',{p_token:claimToken});
 if(claimInfo?.status==='declined'){try{sessionStorage.removeItem(claimKey);}catch{}}
 renderClaim();
}
async function loadClaim(accept=false){
 try{
  claimInfo=await api.rpc('opponent_link_v1',{p_token:claimToken,p_accept:accept});
  if(claimInfo.status==='accepted'&&tokenPattern.test(claimInfo.booking||'')){
   try{sessionStorage.removeItem(claimKey);}catch{}
   location.replace('./friendly-invitations.html?'+new URLSearchParams({booking:claimInfo.booking,lang:document.documentElement.lang}));return;
  }
  renderClaim();
 }catch{
  notice.textContent=local('Could not load this invitation. Sign in with a verified player profile, or reopen the original link.','این دعوت باز نشد. با پروفایل تأییدشده وارد شو یا لینک اصلی را دوباره باز کن.');
 }
}
async function respondToNamed(item,accept){
 if(!accept&&!confirm(local('Decline this invitation?','این دعوت رد شود؟')))return;
 const token=item.named_opponent_token;
 if(!tokenPattern.test(token||''))return;
 const response=accept?await api.rpc('opponent_link_v1',{p_token:token,p_accept:true})
  :await api.rpc('decline_opponent_link_v1',{p_token:token});
 if(response?.status!==(accept?'accepted':'declined'))throw new Error(local('This invitation is no longer open.','این دعوت دیگر باز نیست.'));
 await refresh(true);
}
function render(){
 if(claimRoute){renderClaim();return;}
 document.querySelector('#heading').textContent=local('Invitations','دعوت‌ها');
 if(!api){
  root.replaceChildren(href(local('Sign in or register','ورود یا ثبت‌نام'),accountURL(location.pathname+location.search)));
  return;
 }
 const cards=rows.map(item=>{
  if(item.role==='opponent'&&item.named_opponent_declined)return node('p',local('Thanks for responding.','ممنون که پاسخ دادی.'));
  if(item.role==='opponent'&&!item.accepted&&!item.expired&&!item.finished&&!item.room&&tokenPattern.test(item.named_opponent_token||''))
   return inviteCard(item,()=>respondToNamed(item,true),()=>respondToNamed(item,false));
  const title=item.host+' · '+(item.opponent||local('Opponent spot open','جایگاه حریف باز است'));
  const card=node('section','','bg-panel');card.append(node('h2',title));
  card.append(node('p',item.role==='viewer'
   ?local(item.host+' invited you to watch this private match.',item.host+' شما را به تماشای این بازی خصوصی دعوت کرده است.')
   :item.role==='opponent'?local(item.host+' invited you to play a private match.',item.host+' شما را به بازی خصوصی دعوت کرده است.')
   :local('Open Share here to invite players.','برای فرستادن دعوت، اینجا اشتراک‌گذاری را باز کن.')));
  card.append(node('p',date(item.starts_at)+ ' · '+item.length.split(':')[0]+local(' points',' امتیاز')));
  card.append(node('p',item.amount?local('Demo amount · USD $','مبلغ آزمایشی · دلار آمریکا ')+item.amount:
   local('Free · $0','رایگان · صفر دلار')));
  if(item.role==='host'&&booking===item.id&&!item.expired&&!item.finished&&!item.amount)card.append(roomShare(item));
  if(item.role==='opponent'&&item.accepted&&!item.expired&&!item.finished&&!item.room){
   const calendar=makeCalendarButton();
   calendar.set({startsAt:item.starts_at,game:'backgammon',role:'opponent',id:item.id,lang:document.documentElement.lang});
   card.append(node('p',local('Thanks for accepting the invitation.','ممنون که دعوت را پذیرفتی.')),calendar.button);
  }
  if(item.finished){
   card.append(node('p',local('This match has ended.','این بازی به اتمام رسیده است.')));
  }else if(item.room){
   const view=item.role==='viewer';
   const query=new URLSearchParams({room:item.room,booking:item.id,lang:document.documentElement.lang});
   card.append(href(view?local('Watch match','تماشای بازی'):local('Join match','ورود به بازی'),
    (view?'./watch.html?':'./match.html?')+query));
  }else if(item.expired){
   card.append(node('p',expiredMessage()));
  }else if(item.role==='viewer'){
   const query=new URLSearchParams({booking:item.id,lang:document.documentElement.lang});
   card.append(href(local('Watch match','تماشای بازی'),'./watch.html?'+query));
  }else if(item.role==='host'&&item.opponent_link_status==='declined'){
   card.append(node('p',local('The opponent declined the invitation.','حریف دعوت را رد کرد.')));
  }else if(item.reminder&&!item.checked_in){
   card.append(action(local('Check in for the match','اعلام حضور برای بازی'),async()=>{
    try{await api.rpc('check_in',{p_booking:item.id});}
    finally{await refresh(true);}
   }));
  }else if(item.role==='opponent'&&!item.accepted){
   card.append(action(local('Accept invitation','پذیرش دعوت'),async()=>{await api.rpc('open',{p_booking:item.id,p_accept:true});await refresh(true);}));
  }else if(item.checked_in){
   card.append(node('p',local('Checked in. Stay here to join at the scheduled time.','حضور ثبت شد. برای ورود در ساعت تعیین‌شده اینجا بمان.')));
  }else{
   card.append(node('p',item.accepted?local('Accepted. Players check in during the three minutes before the scheduled start.','دعوت پذیرفته شد. بازیکنان در سه دقیقهٔ پیش از شروع حضورشان را ثبت می‌کنند.'):
    local('Waiting for the invited player to accept.','در انتظار پذیرش بازیکن دعوت‌شده.')));
  }
  if(item.reminder&&!item.room&&!item.expired)card.append(node('p',local('Starting in three minutes or less.','سه دقیقه یا کمتر تا شروع بازی باقی مانده است.')));
  if(booking===item.id&&item.role!=='viewer'&&item.accepted&&!item.finished&&!item.expired&&!item.room){
   let enabled=false;
   try{enabled=globalThis.Notification?.permission==='granted'&&localStorage.getItem('nardino-friendly-push:'+api.user.id)==='on';}catch{}
   if(!enabled){
    const help=node('p',local('Want a reminder? ','یادآوری می‌خوای؟ '));
    help.append(href(local('Open notification settings','برو به تنظیمات اعلان‌ها'),
     '../index.html?menu=1&lang='+encodeURIComponent(document.documentElement.lang)+'#match-notification-settings'));
    card.append(help);
   }
  }
  if(!booking)card.append(href(local('Invitation details','جزئیات دعوت'),'./friendly-invitations.html?'+new URLSearchParams({booking:item.id,lang:document.documentElement.lang})));
  return card;
 });
 if(!cards.length)cards.push(node('p',booking?local('Invitation unavailable for this account.','این دعوت‌نامه برای این حساب در دسترس نیست.'):
  local('No invitations yet.','هنوز دعوتی نداری.')));
 root.replaceChildren(...cards);
 // Legacy room-detail URLs still open the detail; only an explicit Share expands the panel.
}
async function refresh(force=false){
 if(!api||claimRoute||(!force&&(refreshing||busy||document.hidden)))return;
 refreshing=true;
 try{
  let next=await api.rpc('invitations',{p_booking:booking});
  const due=next.filter(item=>item.role!=='viewer'&&item.accepted&&!item.expired&&!item.room&&Date.parse(item.starts_at)<=Date.now());
  if(due.length){
   await Promise.allSettled(due.map(item=>api.rpc('open',{p_booking:item.id})));
   next=await api.rpc('invitations',{p_booking:booking});
  }
  if(force||JSON.stringify(next)!==JSON.stringify(rows)) {rows=next;render();}
 }finally{refreshing=false;}
}
document.addEventListener('backgammonlanguage',render);
try{
 api=await friendlySession();
 if(claimRoute){
  render();
  if(api&&tokenPattern.test(claimToken||''))await loadClaim();
 }else if(api){await refresh(true);}else render();
}catch(error){notice.textContent=error.message;}
setInterval(()=>refresh().catch(()=>{}),4000);
addEventListener('focus',()=>refresh().catch(()=>{}));
