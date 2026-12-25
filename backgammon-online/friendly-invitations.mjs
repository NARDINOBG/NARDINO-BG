import {matchServerOffset} from '../private-schedule.mjs?v=1';
import {makeMatchWaiting} from '../match-waiting.mjs?v=1';
import {makeCalendarButton} from '../invite-calendar.mjs?v=1';
import {createPrivateRoomShare} from './private-room-share.mjs?v=197';
import {local} from '../backgammon-shell.mjs?v=rtl-fix';
import {accountURL} from '../portal-session.mjs';
import {friendlySession} from './friendly-api.mjs';
const root=document.querySelector('#cards'),notice=document.querySelector('#notice');
const heading=document.querySelector('#heading'),headingLabel=document.querySelector('#heading-label'),headingDice=document.querySelector('#invitation-title-dice');
function setHeading(label,countdown=false){
 if(headingLabel.textContent!==label)headingLabel.textContent=label;
 heading.toggleAttribute('data-invitation-countdown',countdown);
 headingDice.hidden=!countdown;
 if(countdown&&!headingDice.dataset.mounted){
  headingDice.dataset.mounted='1';
  void import('../board-dice-motion.mjs?v=313-free-spin').catch(()=>{delete headingDice.dataset.mounted;});
 }
}
const params=new URLSearchParams(location.search);
const labInvite=params.get('lab')==='1',embedded=labInvite&&params.get('embed')==='1'&&window.parent!==window;
if(embedded)document.documentElement.classList.add('lab-embedded-friend');
const booking=params.get('booking');
const finishRouting=()=>document.documentElement.classList.remove('invitation-routing');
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
let roomShare,waitingPanels=[],serverOffset=0,joiningBooking=false;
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
  finally{button.disabled=false;busy=false;if(!joiningBooking)finishRouting();}
 };
 return button;
}
function href(text,url){return Object.assign(node('a',text,'bg-button'),{href:url});}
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
function appearancePicker(style,setup,id){
 const url=new URL('../backgammon-board-lab.html',location.href);
 const values={v:'197',entry:'1',look:'choose',setup,all:'1',rules:style==='traditional'?'traditional':'modern',lang:document.documentElement.lang};
 if(tokenPattern.test(id||''))values.booking=id;
 url.search=new URLSearchParams(values);
 return href(local('Choose board and dice','انتخاب تخته و تاس'),url.href);
}
function renderClaim(){
 setHeading(local('Opponent invitation','دعوت حریف'));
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
 root.replaceChildren(inviteCard(claimInfo,()=>loadClaim(true),()=>declineClaim()),appearancePicker(claimInfo.style,'invite-claim'));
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
   location.replace('./friendly-invitations.html?'+new URLSearchParams({booking:claimInfo.booking,lang:document.documentElement.lang,...(labInvite?{lab:'1'}:{})}));return;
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
 if(accept&&item.private_play_now&&booking===item.id&&!embedded)document.documentElement.classList.add('invitation-routing');
 await refresh(true);
}
function render(){
 if(claimRoute){renderClaim();return;}
 const countdown=rows.some(item=>item.id===booking&&(item.role==='host'||item.role==='opponent'&&item.accepted)&&
  !item.finished&&!item.expired&&!item.room&&item.opponent_link_status!=='declined');
 setHeading(countdown?local('Backgammon Invitations','دعوت‌های تخته‌نرد'):local('Invitations','دعوت‌ها'),countdown);
 if(!api){
  root.replaceChildren(href(local('Sign in or register','ورود یا ثبت‌نام'),accountURL(location.pathname+location.search)));
  return;
 }
 waitingPanels=[];
 const cards=rows.map(item=>{
  if(item.role==='opponent'&&item.named_opponent_declined)return node('p',local('Thanks for responding.','ممنون که پاسخ دادی.'));
  if(item.role==='opponent'&&!item.accepted&&!item.expired&&!item.finished&&!item.room&&tokenPattern.test(item.named_opponent_token||'')){
   const card=inviteCard(item,()=>respondToNamed(item,true),()=>respondToNamed(item,false));
   if(tokenPattern.test(booking||''))card.append(appearancePicker(item.style,'invite-booking',booking));
   return card;
  }
  const title=item.host+' · '+(item.opponent||local('Opponent spot open','جایگاه حریف باز است'));
  const card=node('section','','bg-panel');card.append(node('h2',title));
  if(item.role!=='host')card.append(node('p',item.role==='viewer'
   ?local(item.host+' invited you to watch this private match.',item.host+' شما را به تماشای این بازی خصوصی دعوت کرده است.')
   :local(item.host+' invited you to play a private match.',item.host+' شما را به بازی خصوصی دعوت کرده است.')));
  card.append(node('p',date(item.starts_at)+ ' · '+item.length.split(':')[0]+local(' points',' امتیاز')));
  if(!embedded&&item.id===booking&&item.role!=='viewer'&&!item.expired&&!item.finished&&!item.room)card.append(appearancePicker(item.style,'invite-booking',item.id));
  card.append(node('p',item.amount?local('Demo amount · USD $','مبلغ آزمایشی · دلار آمریکا ')+item.amount:
   local('Free · $0','رایگان · صفر دلار')));
  if((item.accepted&&item.role!=='viewer'||item.role==='host'&&item.opponent_link_status!=='declined')&&!item.finished&&!item.expired){
   const waiting=makeMatchWaiting();
   waiting.set({startsAt:item.room?null:item.starts_at,offset:serverOffset,lang:document.documentElement.lang,
    host:{name:item.host,avatar:item.host_avatar,label:item.role==='host'?local('You','شما'):local('Opponent','حریف')},
    guest:{name:item.opponent||local('Open seat','جای خالی'),avatar:item.opponent_avatar,label:item.role==='opponent'?local('You','شما'):local('Opponent','حریف')}});
   card.append(waiting.box);waitingPanels.push(waiting);
  }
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
   const query=new URLSearchParams({room:item.room,booking:item.id,lang:document.documentElement.lang,...(!view?{v:'388'}:{}),...(!view&&labInvite?{appearance:'1'}:{})});
   if(embedded&&!view)card.append(action(local('Join match','ورود به بازی'),()=>openSelectedMatch(item)));
   else card.append(href(view?local('Watch match','تماشای بازی'):local('Join match','ورود به بازی'),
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
   card.append(node('p',item.accepted?(booking===item.id&&!item.amount
     ?local('Accepted. Stay on this page for the scheduled start.','دعوت پذیرفته شد. برای شروع بازی در همین صفحه بمان.')
     :local('Accepted. Players check in during the three minutes before the scheduled start.','دعوت پذیرفته شد. بازیکنان در سه دقیقهٔ پیش از شروع حضورشان را ثبت می‌کنند.')):
    item.opponent?local('Waiting for the invited player to accept.','در انتظار پذیرش بازیکن دعوت‌شده.'):
     local('Opponent spot open.','جای حریف خالی است.')));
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
const withoutClock=(key,value)=>key==='server_time'?undefined:value;
const selectedPlayer=items=>items.find(item=>item.id===booking&&(item.role==='host'||item.role==='opponent')&&item.accepted&&!item.finished&&!item.expired&&!item.amount);
function openSelectedMatch(item){
 if(joiningBooking)return true;
 if(document.hidden||!tokenPattern.test(item?.room||''))return false;
 joiningBooking=true;
 if(embedded){parent.postMessage({type:'nardino-friend-begin',room:item.room,booking:item.id},location.origin);return true;}
 const query=new URLSearchParams({room:item.room,booking:item.id,lang:document.documentElement.lang,v:'388',...(labInvite?{appearance:'1'}:{})});
 location.replace('./match.html?'+query);
 return true;
}
addEventListener('pageshow',event=>{if(event.persisted)joiningBooking=false;});
async function refresh(force=false){
 if(!api||claimRoute||(!force&&(refreshing||busy||document.hidden)))return;
 refreshing=true;
 try{
  const fetchedAt=Date.now();
  let next=await api.rpc('invitations',{p_booking:booking});
  serverOffset=matchServerOffset(next[0]?.server_time,fetchedAt,Date.now(),serverOffset);
  let selected=selectedPlayer(next);
  // Only count presence on the visible, specific match lobby. Merely opening
  // Invitations or the sharing card never checks in a player.
  if(selected&&!document.hidden&&!selected.checked_in&&!selected.room&&selected.reminder){
   try{await api.rpc('check_in',{p_booking:selected.id});next=await api.rpc('invitations',{p_booking:booking});}catch{}
  }
  const due=next.filter(item=>item.role!=='viewer'&&item.accepted&&!item.expired&&!item.room&&Date.parse(item.starts_at)<=Date.now()+serverOffset);
  if(due.length){
   await Promise.allSettled(due.map(item=>api.rpc('open',{p_booking:item.id})));
   next=await api.rpc('invitations',{p_booking:booking});
  }
  selected=selectedPlayer(next);
  if(selected?.room&&openSelectedMatch(selected))return;
  if(force||JSON.stringify(next,withoutClock)!==JSON.stringify(rows,withoutClock)) {rows=next;render();}
  finishRouting();
 }finally{refreshing=false;}
}
document.addEventListener('backgammonlanguage',render);
try{
 api=await friendlySession();
 if(api)roomShare=createPrivateRoomShare({api,local,currentLang:()=>document.documentElement.lang,onOpponentInvited:()=>refresh(true),opponentOnly:labInvite});
 if(claimRoute){
  render();
  if(api&&tokenPattern.test(claimToken||''))await loadClaim();
 }else if(api){await refresh(true);}else{render();finishRouting();}
}catch(error){finishRouting();notice.textContent=error.message;}
setInterval(()=>refresh().catch(()=>{}),4000);
setInterval(()=>{if(!document.hidden)waitingPanels.forEach(panel=>panel.tick());},250);
addEventListener('focus',()=>refresh().catch(()=>{}));
