import {makeCalendarButton} from '../invite-calendar.mjs?v=1';
import {mountInviteShare} from '../invite-share.mjs?v=2';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function createPrivateInvitationUI({request,$,tr,go,openRoom,routeURL,activeView,replaceInvite,forgetOpponent}){
 const fields=$('chess-private-fields'),friend=$('chess-friend'),start=$('chess-start');
 const method=$('chess-invite-method'),friendChoice=$('chess-friend-choice'),transferShare=$('chess-opponent-share');
 let shareKey='';
 const choice=document.querySelector('input[name=visibility][value=private]');
 const options=()=>choice.checked;
 let friendEpoch=0,current=null,poll=0,refreshing=false,seconds=0,notice='';
 const open=id=>go('invite',{invite:id});
 const r=(kind,data)=>request('rpc/nardino_chess_private_'+kind,data??{});
 const card=$('chess-recipient-card'),details=$('chess-invite-details'),recipientAccept=$('chess-recipient-accept'),recipientDecline=$('chess-recipient-decline'),portrait=$('chess-recipient-avatar');
 portrait.addEventListener('error',()=>{portrait.hidden=true;});
 const calendar=makeCalendarButton();$('chess-invite-status').after(calendar.button);
 const list=$('chess-invite-list'),accept=$('chess-invite-accept'),close=$('chess-invite-close'),share=$('chess-invite-share');
 const dateTime=iso=>new Date(iso).toLocaleString(document.documentElement.lang,{dateStyle:'medium',timeStyle:'short',timeZoneName:undefined});
 const timeSummary=row=>row.time_minutes?tr('Clock: ','ساعت بازی: ')+row.time_minutes+' + '+row.increment_seconds:tr('Clock: unlimited','ساعت بازی: بدون محدودیت');
 const status=row=>({
  offered:tr('Accept this invitation to become the opponent.','دعوت را قبول کن تا حریف این بازی بشی.'),
  pending:row.mine?(row.transferable?tr('Share the link with your opponent.','لینک رو برای حریف بفرست.'):tr('Waiting for your friend to accept.','منتظر قبول دوستت.')):tr('Accept to confirm your place.','برای تأیید حضور، دعوت را قبول کن.'),
  scheduled:tr('Confirmed. The countdown appears five minutes before the match.','تأیید شده؛ شمارش معکوس پنج دقیقه مانده به بازی نمایش داده می‌شود.'),
  ready:tr('Opening the board…','در حال باز کردن تخته…'),declined:tr('Invitation declined.','دعوت رد شد.'),
  cancelled:tr('Match cancelled.','بازی لغو شد.'),expired:tr('Invitation expired.','مهلت دعوت تمام شد.')
 })[row.status]||'';
 const two=n=>String(n).padStart(2,'0');
 const localInput=d=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())+'T'+two(d.getHours())+':'+two(d.getMinutes());
 function link(id){return routeURL('invite',{invite:id});}
 function opponentLink(token){const url=routeURL('invite');url.hash=new URLSearchParams({opponent:token}).toString();return url;}
 async function toggle(){
  const token=++friendEpoch,priv=options();
  fields.hidden=!priv;$('chess-public-hint').hidden=priv;
  const transferable=method.value==='link';
  method.disabled=!priv;
  friendChoice.hidden=priv&&transferable;
  $('host-room').disabled=priv&&!transferable;
  start.required=priv;start.disabled=!priv;friend.required=priv&&!transferable;friend.disabled=!friend.required;
  $('chess-friends-note').textContent='';
  if(!priv)return;
  if(!start.value)start.value=localInput(new Date(Date.now()+15*60000));
  if(transferable)return;
  $('chess-friends-note').textContent=tr('Loading accepted friends…','در حال دریافت دوستان تأییدشده…');
  try{
   const rows=await request('rpc/nardino_friend_inbox',{});
   if(token!==friendEpoch||!options())return;
   const accepted=[...new Map(rows.filter(f=>f.status==='accepted'&&uuid.test(f.user_id)).map(f=>[f.user_id,f])).values()];
   friend.replaceChildren(new Option(tr('Choose a friend','یک دوست را انتخاب کن'),''));
   accepted.forEach(f=>friend.add(new Option(f.username,f.user_id)));
   $('host-room').disabled=!accepted.length;
   $('chess-friends-note').textContent=accepted.length?'':tr('No accepted friends yet.','هنوز دوست تأییدشده‌ای نداری.');
  }catch{if(token===friendEpoch&&options())$('chess-friends-note').textContent=tr('Could not load friends. Switch back to Private to retry.','فهرست دوستان باز نشد؛ دوباره گزینهٔ خصوصی را انتخاب کن.');}
 }
 document.querySelectorAll('input[name=visibility]').forEach(input=>input.addEventListener('change',()=>void toggle()));
 method.addEventListener('change',()=>void toggle());
 async function create(name,minutes,increment){
  const d=new Date(start.value),transferable=method.value==='link';
  if((!transferable&&!uuid.test(friend.value))||!Number.isFinite(+d)|| +d<Date.now()+45000){
   $('create-notice').textContent=tr('Select an accepted friend and a future start time.','یک دوست تأییدشده و زمان شروع در آینده انتخاب کن.');return;
  }
  $('host-room').disabled=true;
  try{
   const payload={p_name:name,p_start:d.toISOString(),p_minutes:minutes,p_increment:increment};
   const id=await (transferable?r('link_create',payload):r('create',{p_friend:friend.value,...payload}));
   if(activeView()==='create'&&uuid.test(id))open(id);
  }catch{$('create-notice').textContent=tr('Could not create the invitation. Check the friend and time, then retry.','دعوت ساخته نشد؛ دوست و زمان را بررسی کن و دوباره بزن.');}
  finally{$('host-room').disabled=false;}
 }
 function stop(){clearTimeout(poll);current=null;refreshing=false;notice='';document.body.classList.remove('chess-recipient-view');}
 function paintRecipient(row,terminal){
  const visible=!!row||!!terminal;
  card.hidden=!visible;details.hidden=visible;
  document.body.classList.toggle('chess-recipient-view',visible);
  if(!visible)return;
  row=row||terminal;
  const name=row.host||tr('Nardino player','بازیکن ناردینو');
  $('chess-recipient-host').textContent=name;
  $('chess-recipient-initial').textContent=Array.from(name)[0]||'♞';
  const avatar=typeof row.host_avatar==='string'&&row.host_avatar.startsWith('https://')?row.host_avatar:'';
  if((portrait.getAttribute('src')||'')!==avatar){
   portrait.hidden=!avatar;if(avatar)portrait.src=avatar;else portrait.removeAttribute('src');
  }
  const locale=document.documentElement.lang==='fa'?'fa-IR':'en',date=new Date(row.starts_at);
  const time=$('chess-recipient-time'),zone=$('chess-recipient-zone');
  if(Number.isFinite(+date)){
   const fmt=new Intl.DateTimeFormat(locale,{weekday:'short',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
   const zonePart=new Intl.DateTimeFormat(locale,{timeZoneName:'short'}).formatToParts(date).find(x=>x.type==='timeZoneName');
   time.dateTime=date.toISOString();time.textContent=fmt.format(date);
   const zoneID=fmt.resolvedOptions().timeZone;
   zone.textContent=tr('Time zone: ','منطقهٔ زمانی: ')+[zoneID,zonePart?.value].filter(Boolean).join(' · ');
  }else{time.removeAttribute('datetime');time.textContent='';zone.textContent='';}
  $('chess-recipient-actions').hidden=!!terminal;
  const state=$('chess-recipient-status');
  state.hidden=!(terminal||notice);state.textContent=terminal?terminal.message:notice;
  recipientAccept.disabled=recipientDecline.disabled=refreshing;
 }
 function startView(id,opponent,returning){
  stop();$('chess-invite-link').hidden=true;
  transferShare.hidden=true;transferShare.replaceChildren();shareKey='';
  if(returning&&!uuid.test(opponent||'')){
   paint();$('chess-invite-status').textContent=tr('Reopen your original opponent link in this browser tab to continue.','برای ادامه، لینک اصلی حریف رو در همین تب دوباره باز کن.');return;
  }
  if(!uuid.test(opponent||id||'')){paint();$('chess-invite-status').textContent=tr('Invalid invitation link.','لینک دعوت نامعتبر است.');return;}
  const v=current={id,opponent,row:null,offset:0};
  paint();void check(v);
 }
 function paint(){
  const row=current?.row;
  const confirmed=!!row&&!row.mine&&row.status==='scheduled';
  calendar.set(confirmed?{startsAt:row.starts_at,game:'chess',role:'opponent',id:current.id,lang:document.documentElement.lang}:null);
  const pendingRecipient=row&&(row.status==='offered'||(row.status==='pending'&&!row.mine));
  paintRecipient(pendingRecipient?row:null,current?.terminal);
  if(pendingRecipient||current?.terminal)return;
  $('chess-invite-name').textContent=row?.name||'';
  $('chess-invite-players').textContent=row?row.host+' ♔  ·  '+(row.guest||tr('Open seat','جای خالی'))+' ♚':'';
  $('chess-invite-time').textContent=row?tr('Starts: ','شروع: ')+dateTime(row.starts_at):'';
  $('chess-invite-settings').textContent=row&&!confirmed?timeSummary(row):'';
  $('chess-invite-status').textContent=notice||(confirmed?tr('Thanks for accepting the invitation.','ممنون که دعوت را پذیرفتی.'):row?status(row):tr('Opening invitation…','در حال باز کردن دعوت…'));
  accept.hidden=!(row?.status==='offered'||(row?.status==='pending'&&!row.mine));
  close.hidden=!['pending','scheduled'].includes(row?.status);
  close.textContent=row?.status==='pending'&&!row?.mine?tr('Decline','رد دعوت'):tr('Cancel invitation','لغو دعوت');
  share.hidden=!(row?.mine&&!row?.transferable&&['pending','scheduled'].includes(row?.status));
  const shareToken=row?.mine&&row?.status==='pending'&&uuid.test(row?.opponent_token||'')?row.opponent_token:null;
  transferShare.hidden=!shareToken;
  if(shareToken){
   const lang=document.documentElement.lang,key=shareToken+lang;
   if(shareKey!==key){
    try{mountInviteShare(transferShare,{url:opponentLink(shareToken).href,role:'opponent',game:'chess',lang,host:row.host,startsAt:row.starts_at});shareKey=key;}
    catch{transferShare.hidden=true;}
   }
  }else if(shareKey){transferShare.replaceChildren();shareKey='';}
  accept.disabled=close.disabled=refreshing;
  tick();
 }
 function tick(){
  const o=$('chess-countdown'),row=current?.row;
  const left=Date.parse(row?.starts_at||'')-Date.now()-(current?.offset||0);
  const show=row?.status==='scheduled'&&left<=300000;
  o.hidden=!show;
  if(!show)return;
  seconds=Math.max(0,Math.ceil(left/1000));const label=left>0?two(Math.floor(seconds/60))+':'+two(seconds%60):tr('Waiting for both players…','منتظر حضور هر دو بازیکن…');
  if(o.textContent!==label)o.textContent=label;
 }
 async function check(v){
  try{
   const a=Date.now(),row=await (v.opponent?r('link_preview',{p_token:v.opponent}):r('state',{p_booking:v.id,p_present:!document.hidden}));
   if(current!==v)return;
   if(!row){if(v.opponent)forgetOpponent();v.row=null;notice=v.opponent?tr('This opponent link has expired or been claimed.','این لینک حریف منقضی شده یا قبلاً پذیرفته شده است.'):tr('This invitation is only for its two players.','این دعوت فقط برای دو بازیکن است.');paint();return;}
   if(v.opponent&&uuid.test(row.booking_id||'')){replaceInvite(row.booking_id);return;}
   v.row=row;v.offset=Date.parse(row.server_time)-(a+Date.now())/2;notice='';paint();
   if(row.status==='ready'&&uuid.test(row.room_id)){await openRoom(row.room_id,{invited:true});if(current!==v)return;}
   if(!['offered','pending','scheduled','ready'].includes(row.status))return;
  }catch{if(current===v){notice=tr('Reconnecting…','در حال اتصال دوباره…');paint();}}
  if(current===v){clearTimeout(poll);poll=setTimeout(()=>void check(v),document.hidden?7000:1800);}
 }
 async function respond(value){
  const v=current;if(!v?.row||refreshing)return;
  if(!value&&(v.row.mine||v.row.status==='scheduled')&&!confirm(tr('Cancel this chess invitation?','دعوت شطرنج لغو شود؟')))return;
  refreshing=true;paint();clearTimeout(poll);
  try{
   if(v.opponent){
    if(!value){
     const ok=await r('link_decline',{p_token:v.opponent});
     if(current!==v)return;
     if(ok){
      forgetOpponent();
      v.terminal={...v.row,message:tr('Thanks for responding.','ممنون که پاسخ دادی.')};v.row=null;paint();return;
     }
     await check(v);return;
    }
    const booked=await r('link_accept',{p_token:v.opponent});
    if(current!==v)return;
    if(uuid.test(booked||'')){replaceInvite(booked);return;}
    forgetOpponent();v.row=null;notice=tr('This opponent link has expired or been claimed.','این لینک حریف منقضی شده یا قبلاً پذیرفته شده است.');paint();return;
   }
   if(!await r('respond',{p_booking:v.id,p_accept:value}))throw Error('RESPOND');
   if(current===v){
    if(!value&&v.row.status==='pending'&&!v.row.mine){v.terminal={...v.row,message:tr('Thanks for responding.','ممنون که پاسخ دادی.')};v.row=null;paint();return;}
    await check(v);
   }
  }catch{if(current===v){notice=tr('Could not update the invitation. Try again.','دعوت به‌روزرسانی نشد؛ دوباره امتحان کن.');poll=setTimeout(()=>void check(v),2500);}}
  finally{refreshing=false;if(current===v)paint();}
 }
 recipientAccept.addEventListener('click',()=>void respond(true));recipientDecline.addEventListener('click',()=>void respond(false));
 accept.addEventListener('click',()=>void respond(true));close.addEventListener('click',()=>void respond(false));
 share.addEventListener('click',async()=>{
  const v=current;if(!v?.row?.mine)return;
  const url=link(v.id).href;
  try{
   if(navigator.share){await navigator.share({title:tr('Chess invitation','دعوت شطرنج'),url});return;}
   await navigator.clipboard.writeText(url);notice=tr('Player link copied.','لینک بازیکن کپی شد.');paint();
  }catch(e){if(e.name==='AbortError')return;const box=$('chess-invite-link');box.value=url;box.hidden=false;box.select();}
 });
 async function loadList(){
  try{
   const rows=await r('list');if(activeView()!=='rooms')return;
   list.replaceChildren();
   for(const row of rows){
    const el=document.createElement('div'),label=document.createElement('span'),b=document.createElement('button');
    el.className='chess-room-item';label.textContent=row.name+' · '+dateTime(row.starts_at)+' · '+status(row);
    b.className='bg-button';b.type='button';b.textContent=tr('Open invitation','دیدن دعوت');
    b.addEventListener('click',()=>open(row.id));el.append(label,b);list.append(el);
   }
   if(!rows.length)list.textContent=tr('No private invitations.','دعوت خصوصی وجود ندارد.');
  }catch{if(activeView()==='rooms')list.textContent=tr('Could not load private invitations.','دعوت‌های خصوصی بارگذاری نشدند.');}
 }
 setInterval(()=>{if(current&&!document.hidden)tick();},200);
 return {create,options,startView,stop,loadList,paint,toggle};
}
