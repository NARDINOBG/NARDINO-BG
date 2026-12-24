import {localStartInput,makePrivateCountdown,matchServerOffset,tickPrivateCountdowns,trackPrivateStart} from '../private-schedule.mjs?v=1';
import {makeMatchWaiting} from '../match-waiting.mjs?v=1';
import {makeCalendarButton} from '../invite-calendar.mjs?v=1';
import {mountInviteShare} from '../invite-share.mjs?v=compact1';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function createPrivateInvitationUI({request,$,tr,go,openRoom,routeURL,activeView,replaceInvite,forgetOpponent,onOwnRooms,onCreated}){
 const fields=$('chess-private-fields'),start=$('chess-start'),startControl=trackPrivateStart(start);
 const sharePanel=$('chess-share-panel'),transferShare=$('chess-opponent-share'),friendPanel=$('chess-share-friends'),
  friend=$('chess-share-friend'),inviteFriend=$('chess-invite-friend'),shareStatus=$('chess-share-status');
 let shareKey='',shareOpen=false,ownPresent=false,friendRows=null,friendEpoch=0,friendLoading=false,friendSending=false,savedId=null;
 const choice=document.querySelector('input[name=visibility][value=private]');
 const options=()=>choice.checked;
 let current=null,poll=0,refreshing=false,notice='';
 let expiredRows=[],listGeneration=0,listKey='',listBusy=false,listOffset=0;
 const deleting=new Set(),removed=new Set(),cancelling=new Set();
 let expiredEditor=null;
 const open=id=>go('invite',{invite:id});
 const r=(kind,data)=>request('rpc/nardino_chess_private_'+kind,data??{});
 const card=$('chess-recipient-card'),details=$('chess-invite-details'),recipientAccept=$('chess-recipient-accept'),recipientDecline=$('chess-recipient-decline'),portrait=$('chess-recipient-avatar');
 portrait.addEventListener('error',()=>{portrait.hidden=true;});
 const calendar=makeCalendarButton(),waiting=makeMatchWaiting();$('chess-invite-status').after(waiting.box,calendar.button);
 const list=$('chess-invite-list'),ownList=$('chess-private-own-list'),ownSection=$('chess-my-private'),accept=$('chess-invite-accept'),close=$('chess-invite-close'),share=$('chess-invite-share');
 const dateTime=iso=>new Date(iso).toLocaleString(document.documentElement.lang,{dateStyle:'medium',timeStyle:'short',timeZoneName:undefined});
 const timeSummary=row=>row.time_minutes?tr('Clock: ','ساعت بازی: ')+row.time_minutes+' + '+row.increment_seconds:tr('Clock: unlimited','ساعت بازی: بدون محدودیت');
 const status=row=>({
  offered:tr('Accept this invitation to become the opponent.','دعوت را قبول کن تا حریف این بازی بشی.'),
  pending:row.mine?(row.transferable&&!row.friend_targeted?tr('Opponent spot open.','جای حریف خالی است.'):tr('Waiting for your friend to accept.','منتظر قبول دوستت.')):tr('Accept to confirm your place.','برای تأیید حضور، دعوت را قبول کن.'),
  scheduled:tr('Match confirmed.','بازی تأیید شد.'),
  ready:tr('Opening the board…','در حال باز کردن تخته…'),declined:tr('Invitation declined.','دعوت رد شد.'),
  cancelled:tr('Match cancelled.','بازی لغو شد.'),expired:tr('Invitation expired.','مهلت دعوت تمام شد.')
 })[row.status]||'';
 function link(id){return routeURL('invite',{invite:id});}
 function opponentLink(token){const url=routeURL('invite');url.hash=new URLSearchParams({opponent:token}).toString();return url;}
 function toggle(){
  const priv=options();
  fields.hidden=!priv;$('chess-public-hint').hidden=priv;
  start.required=priv;start.disabled=!priv;
  if(priv)startControl.suggest();
 }
 document.querySelectorAll('input[name=visibility]').forEach(input=>input.addEventListener('change',toggle));
 async function create(name,minutes,increment){
  if($('host-room').disabled)return;
  const d=startControl.submitted();
  if(!Number.isFinite(+d)||+d<Date.now()+45000){
   $('create-notice').textContent=tr('Choose a future start time.','یه زمان شروع در آینده انتخاب کن.');return;
  }
  $('host-room').disabled=true;
  try{
   const id=await r('link_create',{p_name:name,p_start:d.toISOString(),p_minutes:minutes,p_increment:increment});
   if(!uuid.test(id))throw Error('CREATE_ROOM');
   if(activeView()==='rooms'){savedId=id;onCreated?.();void loadList();}
  }catch{if(activeView()==='rooms')$('create-notice').textContent=tr('Could not save the room. Check the time, then retry.','اتاق ذخیره نشد؛ زمان رو بررسی کن و دوباره بزن.');}
  finally{$('host-room').disabled=false;}
 }
 function stop(){
  $('chess-page-title').removeAttribute('data-invitation-countdown');
  waiting.set(null);
  clearTimeout(poll);current=null;refreshing=false;notice='';
  document.body.classList.remove('chess-recipient-view');
  shareOpen=false;shareKey='';friendRows=null;friendEpoch++;friendLoading=false;friendSending=false;shareStatus.textContent='';
  transferShare.replaceChildren();sharePanel.hidden=true;share.setAttribute('aria-expanded','false');
 }
 function updateFriends(){
  const v=current;if(!v?.row||!shareOpen||friendPanel.hidden)return;
  const lang=document.documentElement.lang,key=(friendRows?.map(f=>f.user_id+f.username).join(',')||'')+lang;
  if(friend.dataset.optionsKey!==key){
   friend.dataset.optionsKey=key;
   friend.replaceChildren(new Option(tr('Choose a friend','یه دوست انتخاب کن'),''),
    ...(friendRows||[]).map(f=>new Option(f.username,f.user_id)));
  }
  friend.disabled=!friendRows?.length||friendLoading||friendSending;
  inviteFriend.disabled=friend.disabled||!uuid.test(friend.value);
 }
 async function loadFriends(){
  const v=current;if(!v||friendLoading||friendRows!==null)return;
  const epoch=++friendEpoch;friendLoading=true;updateFriends();
  shareStatus.textContent=tr('Loading accepted friends…','در حال دریافت دوستان تأییدشده…');
  try{
   const rows=await request('rpc/nardino_friend_inbox',{});
   if(current!==v||epoch!==friendEpoch)return;
   friendRows=[...new Map(rows.filter(f=>f.status==='accepted'&&uuid.test(f.user_id)).map(f=>[f.user_id,f])).values()];
   shareStatus.textContent=friendRows.length?'':tr('No accepted friends yet. You can still share the link.','هنوز دوست تأییدشده‌ای نداری. هنوز می‌تونی لینک رو بفرستی.');
  }catch{if(current===v&&epoch===friendEpoch)shareStatus.textContent=tr('Could not load friends. Open Share again to retry.','فهرست دوستان باز نشد؛ اشتراک‌گذاری رو دوباره باز کن.');}
  finally{if(current===v&&epoch===friendEpoch){friendLoading=false;updateFriends();}}
 }
 function paintShare(row){
  const shareToken=row?.mine&&row?.status==='pending'&&uuid.test(row?.opponent_token||'')?row.opponent_token:null;
  const legacy=row?.mine&&!row.transferable&&row.status==='pending';
  share.hidden=!(shareToken||legacy);
  sharePanel.hidden=share.hidden||!shareOpen;
  share.setAttribute('aria-expanded',String(!sharePanel.hidden));
  friendPanel.hidden=!shareToken||!!row?.friend_targeted;
  if(sharePanel.hidden){
   if(share.hidden){shareOpen=false;shareKey='';transferShare.replaceChildren();}
   return;
  }
  const lang=document.documentElement.lang,key=(shareToken||row.id)+lang+String(row.friend_targeted);
  if(shareKey!==key){
   try{
    const url=shareToken?opponentLink(shareToken):link(row.id);
    mountInviteShare(transferShare,{url:url.href,role:'opponent',game:'chess',lang,host:row.host,startsAt:row.starts_at,
     inline:true,copyIcon:true,compact:true,targeted:!!row.friend_targeted||legacy});shareKey=key;
   }catch{shareStatus.textContent=tr('Could not prepare this link.','لینک آماده نشد.');}
  }
  if(row?.friend_targeted&&!friendSending){
   const message=tr('Invited '+row.guest+' in Nardino. Only that friend can use this link.', 'دعوت داخل ناردینو برای '+row.guest+' فرستاده شد و لینک فقط برای اونه.');
   if(shareStatus.textContent!==message)shareStatus.textContent=message;
  }
  updateFriends();
 }
 share.addEventListener('click',()=>{
  const v=current;if(!v?.row?.mine)return;
  shareOpen=!shareOpen;paintShare(v.row);
  if(shareOpen&&!friendPanel.hidden)void loadFriends();
 });
 friend.addEventListener('change',updateFriends);
 inviteFriend.addEventListener('click',async()=>{
  const v=current,chosen=friend.value;
  if(!v?.row?.mine||!shareOpen||friendSending||inviteFriend.disabled||!uuid.test(chosen))return;
  friendSending=true;updateFriends();
  try{
   if(!await r('target_friend',{p_booking:v.id,p_friend:chosen}))throw Error('FRIEND');
   if(current===v)await check(v);
  }catch{if(current===v){shareStatus.textContent=tr('This room is no longer available to invite that friend.','دیگه نمی‌شه این دوست رو به این اتاق دعوت کرد.');await check(v);}}
  finally{if(current===v){friendSending=false;paintShare(v.row);}}
 });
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
  stop();
  if(returning&&!uuid.test(opponent||'')){
   paint();$('chess-invite-status').textContent=tr('Reopen your original opponent link in this browser tab to continue.','برای ادامه، لینک اصلی حریف رو در همین تب دوباره باز کن.');return;
  }
  if(!uuid.test(opponent||id||'')){paint();$('chess-invite-status').textContent=tr('Invalid invitation link.','لینک دعوت نامعتبر است.');return;}
  const v=current={id,opponent,row:null,offset:0};
  paint();void check(v);
 }
 function paint(){
  const row=current?.row;
  const countdown=!!row&&!row.room_id&&(row.status==='scheduled'||(row.mine&&row.status==='pending'));
  const confirmed=!!row&&!row.mine&&row.status==='scheduled';
  if(activeView()==='invite'){
   $('chess-page-title').toggleAttribute('data-invitation-countdown',countdown);
   const heading=$('chess-heading'),label=countdown?tr('Chess Invitations','دعوت‌های شطرنج'):tr('Private Chess','شطرنج خصوصی');
   if(heading.textContent!==label)heading.textContent=label;
  }
  calendar.set(confirmed?{startsAt:row.starts_at,game:'chess',role:'opponent',id:current.id,lang:document.documentElement.lang}:null);
  const pendingRecipient=row&&(row.status==='offered'||(row.status==='pending'&&!row.mine));
  paintRecipient(pendingRecipient?row:null,current?.terminal);
  waiting.set(countdown?{
   startsAt:row.starts_at,offset:current?.offset,lang:document.documentElement.lang,waiting:tr('Waiting for both players…','منتظر حضور هر دو بازیکن…'),
   host:{name:row.host,avatar:row.host_avatar,label:row.mine?tr('You · White','شما · سفید'):tr('Opponent · White','حریف · سفید')},
   guest:{name:row.guest||tr('Open seat','جای خالی'),avatar:row.guest_avatar,label:row.mine?tr('Opponent · Black','حریف · سیاه'):tr('You · Black','شما · سیاه')}
  }:null);
  if(pendingRecipient||current?.terminal)return;
  $('chess-invite-name').textContent=row?.name||'';
  $('chess-invite-players').textContent=row&&row.status!=='scheduled'?row.host+' ♔  ·  '+(row.guest||tr('Open seat','جای خالی'))+' ♚':'';
  $('chess-invite-time').textContent=row?tr('Starts: ','شروع: ')+dateTime(row.starts_at):'';
  $('chess-invite-settings').textContent=row&&!confirmed?timeSummary(row):'';
  $('chess-invite-status').textContent=notice||(confirmed?tr('Thanks for accepting the invitation.','ممنون که دعوت را پذیرفتی.'):row?status(row):tr('Opening invitation…','در حال باز کردن دعوت…'));
  accept.hidden=!(row?.status==='offered'||(row?.status==='pending'&&!row.mine));
  close.hidden=!['pending','scheduled'].includes(row?.status);
  close.textContent=row?.status==='pending'&&!row?.mine?tr('Decline','رد دعوت'):tr('Cancel invitation','لغو دعوت');
  paintShare(row);
  const manage=$('chess-room-manage');
  if(row?.mine&&row.status==='pending'){
   if(close.parentElement!==manage)manage.append(close);manage.hidden=false;
  }else{if(close.parentElement===manage)manage.before(close);manage.hidden=true;manage.open=false;}
  accept.disabled=close.disabled=refreshing;
  tick();
 }
 function tick(){waiting.tick();}
 async function check(v){
  try{
   const a=Date.now(),row=await (v.opponent?r('link_preview',{p_token:v.opponent}):r('state',{p_booking:v.id,p_present:!document.hidden}));
   if(current!==v)return;
   if(!row){if(v.opponent)forgetOpponent();v.row=null;notice=v.opponent?tr('This opponent link has expired or been claimed.','این لینک حریف منقضی شده یا قبلاً پذیرفته شده است.'):tr('This invitation is only for its two players.','این دعوت فقط برای دو بازیکن است.');paint();return;}
   if(v.opponent&&uuid.test(row.booking_id||'')){replaceInvite(row.booking_id);return;}
   v.row=row;v.offset=matchServerOffset(row.server_time,a,Date.now(),v.offset);notice='';paint();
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
 function ownInviteCard(row,el,label){
  el.classList.add('chess-private-room-card');
  label.className='chess-private-room-description';
  const name=document.createElement('strong'),when=document.createElement('small'),state=document.createElement('small');
  const opponent=document.createElement('span');opponent.className='chess-private-opponent';
  const syncLabel=(r)=>{
   name.textContent=r.name||row.name;when.textContent=dateTime(r.starts_at||row.starts_at);state.textContent=status(r);
   const confirmed=r.status==='scheduled'||r.status==='ready';
   opponent.dataset.pending=String(!confirmed);
   opponent.replaceChildren();
   if(r.friend_targeted||confirmed||(r.status==='pending'&&!r.transferable&&r.guest)){
    const avatar=document.createElement('span');avatar.className='chess-private-opponent-avatar';avatar.setAttribute('aria-hidden','true');avatar.textContent=r.guest?.slice(0,1)||'♟';
    if(r.guest_avatar){const img=document.createElement('img');img.alt='';img.referrerPolicy='no-referrer';img.src=r.guest_avatar;img.onerror=()=>img.remove();avatar.append(img);}
    const who=document.createElement('span');who.textContent=r.guest||tr('Opponent','حریف');opponent.append(avatar,who);
   }
  };
  syncLabel(row);label.replaceChildren(name,when,state);
  if(!row.room_id&&['pending','scheduled'].includes(row.status))label.append(makePrivateCountdown(row.starts_at));
  if(row.status!=='pending'){
   const lobby=document.createElement('button');lobby.type='button';lobby.className='bg-button';lobby.textContent=tr('Match lobby','صفحهٔ بازی');lobby.onclick=()=>open(row.id);
   el.append(label,opponent,lobby);
   if(row.status==='scheduled')el.append(cancelControl(row));
   return lobby;
  }
  const panel=document.createElement('details'),toggle=document.createElement('summary');
  panel.className='chess-private-room-share';toggle.className='bg-button';
  toggle.textContent=tr('Invite Opponent','دعوت حریف');panel.append(toggle);
  const channelRow=document.createElement('div'),transport=document.createElement('div'),picker=document.createElement('div');
  channelRow.className='private-share-channel-row';transport.className='private-share-transport';
  picker.className='native-friend-share';picker.hidden=true;picker.id='chess-inline-friends-'+row.id;
  const makeButton=(label,run)=>{
   const button=document.createElement('button');button.type='button';button.className='bg-button';button.textContent=label;button.onclick=run;return button;
  };
  const select=document.createElement('select');select.setAttribute('aria-label',tr('Choose a friend','یه دوست انتخاب کن'));
  select.disabled=true;select.append(new Option(tr('Choose a friend','یه دوست انتخاب کن'),''));
  const announce=document.createElement('p');announce.setAttribute('role','status');announce.className='chess-inline-share-notice';
  let loaded=false,loading=false,choicesLoaded=false,choicesLoading=false,sending=false,hostRow=null;
  const friendButton=makeButton(tr('Friends List','فهرست دوستان'),async()=>{
   picker.hidden=!picker.hidden;friendButton.setAttribute('aria-expanded',String(!picker.hidden));
   if(picker.hidden||choicesLoaded||choicesLoading)return;
   choicesLoading=true;announce.textContent='';
   try{
    const rows=await request('rpc/nardino_friend_inbox',{});
    const friends=[...new Map(rows.filter(f=>f.status==='accepted'&&uuid.test(f.user_id)).map(f=>[f.user_id,f])).values()];
    friends.sort((a,b)=>a.username.localeCompare(b.username,document.documentElement.lang));
    select.append(...friends.map(f=>{const opt=new Option(f.username,f.user_id);opt.dataset.avatar=f.avatar_url||'';return opt;}));
    select.disabled=!friends.length;choicesLoaded=true;
    if(!friends.length)announce.textContent=tr('No accepted friends yet.','هنوز دوست تأییدشده‌ای نداری.');
   }catch{announce.textContent=tr('Could not load friends. Reopen the list to retry.','فهرست دوستان باز نشد؛ ببند و دوباره باز کن.');}
   finally{choicesLoading=false;}
  });
  friendButton.hidden=true;friendButton.setAttribute('aria-controls',picker.id);friendButton.setAttribute('aria-expanded','false');
  const send=makeButton(tr('Invite','دعوت کن'),async()=>{
   const chosen=select.value;
   if(!uuid.test(chosen)||!hostRow||hostRow.friend_targeted||sending)return;
   sending=true;send.disabled=true;
   try{
    if(!await r('target_friend',{p_booking:row.id,p_friend:chosen}))throw Error('FRIEND');
    const friendName=select.selectedOptions[0]?.textContent||'';
    hostRow={...hostRow,friend_targeted:true,guest:friendName,guest_avatar:select.selectedOptions[0]?.dataset.avatar||null};syncLabel(hostRow);
    paintChannels(hostRow);
    announce.textContent=tr('Invitation sent in Nardino. Only this friend can use the link.','دعوت داخل ناردینو فرستاده شد. این لینک فقط برای همون دوسته.');
   }catch{announce.textContent=tr('The invitation could not be sent. Try again.','دعوت فرستاده نشد. دوباره امتحان کن.');}
   finally{sending=false;send.disabled=!!hostRow?.friend_targeted||!uuid.test(select.value);}
  });
  send.disabled=true;select.onchange=()=>{send.disabled=sending||!uuid.test(select.value);};
  picker.append(select,send);channelRow.append(friendButton,transport);
  panel.append(channelRow,picker,announce);
  function paintChannels(r){
   const valid=r.mine&&r.status==='pending';
   const token=valid&&uuid.test(r.opponent_token||'')?r.opponent_token:null,legacy=valid&&!r.transferable;
   if(!token&&!legacy)throw Error('NO_SHARE');
   friendButton.hidden=!token||!!r.friend_targeted;
   if(friendButton.hidden){picker.hidden=true;friendButton.setAttribute('aria-expanded','false');}
   const route=token?opponentLink(token):link(row.id);
   mountInviteShare(transport,{url:route.href,role:'opponent',game:'chess',lang:document.documentElement.lang,
    host:r.host,startsAt:r.starts_at,inline:true,copyIcon:true,compact:true,targeted:!!r.friend_targeted||legacy});
  }
  panel.addEventListener('toggle',async()=>{
   if(!panel.open||loading||loaded)return;
   loading=true;announce.textContent=tr('Preparing the invitation…','در حال آماده‌کردن دعوت…');
   try{
    hostRow=await r('state',{p_booking:row.id,p_present:false});
    if(!hostRow)throw Error('NO_SHARE');
    paintChannels(hostRow);syncLabel(hostRow);loaded=true;announce.textContent='';
   }catch{announce.textContent=tr('The link is unavailable. Close and reopen Invite Opponent to retry.','لینک آماده نشد. دعوت حریف رو ببند و دوباره باز کن.');}
   finally{loading=false;}
  });
  el.append(label,panel,opponent,cancelControl(row));return toggle;
 }
 function cancelControl(row){
  const wrap=document.createElement('div'),button=document.createElement('button'),check=document.createElement('span'),yes=document.createElement('button'),no=document.createElement('button');
  wrap.className='chess-private-cancel';check.hidden=true;
  for(const b of [button,yes,no])b.type='button';
  button.className=yes.className='danger';no.className='secondary';
  button.textContent=tr('Cancel Match','لغو بازی');yes.textContent=tr('Yes, cancel','بله، لغو شود');no.textContent=tr('Keep match','بازی بماند');
  button.onclick=()=>{button.hidden=true;check.hidden=false;no.focus();};
  no.onclick=()=>{check.hidden=true;button.hidden=false;button.focus();};
  yes.onclick=async()=>{
   if(cancelling.has(row.id))return;
   const message=$('chess-private-notice');cancelling.add(row.id);yes.disabled=no.disabled=true;message.textContent='';
   try{
    if(!await r('respond',{p_booking:row.id,p_accept:false}))throw Error('CANCEL');
    removed.add(row.id);wrap.closest('.chess-private-room-card')?.remove();
    message.textContent=tr('Match cancelled.','بازی لغو شد.');void loadList();
   }catch{message.textContent=tr('Could not cancel the match. Try again.','بازی لغو نشد؛ دوباره امتحان کن.');}
   finally{cancelling.delete(row.id);yes.disabled=no.disabled=false;}
  };
  check.append(yes,no);wrap.append(button,check);return wrap;
 }
 function expiredEditorForm(row,edit,controls){
  const old=$('chess-private-expired-notice');old.hidden=true;
  const form=document.createElement('form');form.className='chess-expired-editor friendly-fields';
  const name=document.createElement('input');name.required=true;name.maxLength=60;name.value=row.name;
  const preset=$('online-clock-preset').cloneNode(true);preset.removeAttribute('id');
  const value=Number(row.time_minutes)+','+Number(row.increment_seconds);
  if(![...preset.options].some(o=>o.value===value))preset.add(new Option(value.replace(',',' + '),value));
  preset.value=value;
  const date=document.createElement('input');date.type='datetime-local';date.required=true;
  const dateControl=trackPrivateStart(date);dateControl.suggest();
  date.min=localStartInput(new Date(Date.now()+60000));
  const labelled=(label,input)=>{const el=document.createElement('label');el.append(label,input);return el;};
  if(edit)form.append(labelled(tr('Room name','نام اتاق'),name),labelled(tr('Time control','کنترل زمان'),preset));
  form.append(labelled(tr('New start date and time','تاریخ و ساعت شروع جدید'),date));
  const hint=document.createElement('small');hint.textContent=tr('This creates a fresh opponent link. The old invitation stays expired.','لینک تازه‌ای برای حریف ساخته می‌شود؛ دعوت قبلی منقضی می‌ماند.');
  const buttons=document.createElement('div');buttons.className='room-actions';
  const submit=document.createElement('button');submit.type='submit';submit.className='bg-button';submit.textContent=edit?tr('Save & Re-list','ذخیره و ثبت دوباره'):tr('Re-list','ثبت دوباره');
  const close=document.createElement('button');close.type='button';close.className='secondary';close.textContent=tr('Cancel','انصراف');
  const reply=document.createElement('p');reply.setAttribute('role','status');
  buttons.append(submit,close);form.append(hint,buttons,reply);
  close.onclick=()=>{expiredEditor=null;form.remove();controls[edit?0:1].focus();};
  form.onsubmit=async e=>{
   e.preventDefault();if(submit.disabled||deleting.has(row.id))return;
   const when=dateControl.submitted(),roomName=name.value.trim(),[minutes,increment]=preset.value.split(',').map(Number);
   if(!roomName||!Number.isFinite(+when)||+when<Date.now()+45000){reply.textContent=tr('Enter a room name and a future start time.','نام اتاق و زمان شروع در آینده را وارد کن.');return;}
   submit.disabled=close.disabled=name.disabled=preset.disabled=date.disabled=true;controls.forEach(b=>b.disabled=true);deleting.add(row.id);
   reply.textContent='';
   try{
    const id=await r('link_create',{p_name:roomName,p_start:when.toISOString(),p_minutes:minutes,p_increment:increment});
    if(!uuid.test(id||''))throw Error('NO_ROOM');
    let oldHidden=false;
    try{oldHidden=await r('delete_expired',{p_booking:row.id})===true;}catch{}
    if(oldHidden)removed.add(row.id);
    if(expiredEditor?.form===form)expiredEditor=null;
    if(activeView()==='rooms'){
     savedId=id;onCreated?.();
     $('chess-private-notice').textContent=oldHidden?tr('Room re-listed with a new start time.','اتاق با زمان شروع جدید ثبت شد.'):tr('Room re-listed. The old copy is still in Expired.','اتاق دوباره ثبت شد؛ نسخهٔ قبلی هنوز در منقضی‌شده‌هاست.');
     await loadList();
    }
   }catch{reply.textContent=tr('Could not re-list this room. Your expired room was kept.','اتاق دوباره ثبت نشد. اتاق منقضی‌شده دست‌نخورده است.');}
   finally{
    deleting.delete(row.id);controls.forEach(b=>b.disabled=false);submit.disabled=close.disabled=name.disabled=preset.disabled=date.disabled=false;
    for(const control of $('chess-private-expired-list').querySelectorAll('[data-booking="'+row.id+'"] .room-actions > button'))if(!control.closest('form'))control.disabled=false;
   }
  };
  return form;
 }
 function paintExpired(){
  const group=$('chess-private-expired-list');
  if(!group)return;
  group.replaceChildren(...expiredRows.map(row=>{
   const card=document.createElement('div'),info=document.createElement('div'),name=document.createElement('strong'),detail=document.createElement('small'),actions=document.createElement('div'),button=document.createElement('button');
   card.className='room';card.dataset.privateExpiredRoom='';card.dataset.booking=row.id;
   name.textContent=row.name;
   detail.className='room-meta';detail.textContent=tr('Private Chess Room','اتاق خصوصی شطرنج')+' · '+dateTime(row.starts_at)+' · '+status(row);
   actions.className='room-actions';button.type='button';button.className='danger chess-expired-delete';
   const controls=[true,false].map(edit=>{
    const b=document.createElement('button');b.type='button';b.className='secondary';b.disabled=deleting.has(row.id);b.textContent=edit?tr('Edit','ویرایش'):tr('Re-list','ثبت دوباره');
    b.onclick=()=>{
     if(expiredEditor?.form.querySelector('button[type=submit]')?.disabled)return;
     expiredEditor?.form.remove();
     const form=expiredEditorForm(row,edit,controls);
     expiredEditor={id:row.id,form};card.append(form);form.querySelector('input')?.focus();
    };
    return b;
   });
   controls.push(button);
   button.textContent=tr('Delete','حذف');button.disabled=deleting.has(row.id);
   button.addEventListener('click',()=>void deleteExpired(row,button));
   info.append(name,detail);actions.append(...controls);card.append(info,actions);if(expiredEditor?.id===row.id)card.append(expiredEditor.form);return card;
  }));
 }
 async function deleteExpired(row,button){
  if(deleting.has(row.id)||!confirm(tr('Delete this expired private room?','این اتاق خصوصی منقضی‌شده حذف شود؟')))return;
  const message=$('chess-private-expired-notice');
  deleting.add(row.id);button.disabled=true;message.hidden=true;
  try{
   if(await r('delete_expired',{p_booking:row.id})!==true)throw Error('NOT_REMOVED');
   removed.add(row.id);if(expiredEditor?.id===row.id)expiredEditor=null;expiredRows=expiredRows.filter(x=>x.id!==row.id);
   paintExpired();onOwnRooms?.();
   message.textContent=tr('Room deleted from My Rooms.','اتاق از اتاق‌های من حذف شد.');
  }catch{message.textContent=tr('Could not delete the room. Try again.','اتاق حذف نشد. دوباره امتحان کن.');}
  finally{deleting.delete(row.id);button.disabled=false;message.hidden=false;}
 }
 async function loadList(quiet=false){
  if(quiet&&listBusy)return;
  listBusy=true;
  const generation=++listGeneration;
  try{
   const sent=Date.now(),result=await r('list');if(generation!==listGeneration||activeView()!=='rooms')return;
   listOffset=matchServerOffset(result[0]?.server_time,sent,Date.now(),listOffset);
   const rows=result.filter(row=>!removed.has(row.id)&&!(row.mine&&['cancelled','declined'].includes(row.status)));
   const key=JSON.stringify([document.documentElement.lang,rows.map(({server_time,...row})=>row)]);
   if(quiet&&key===listKey)return;
   listKey=key;
   const opened=new Set(Array.from(ownList.querySelectorAll('.chess-private-room-share[open]'),el=>el.parentElement.dataset.booking));
   expiredRows=rows.filter(row=>row.mine&&row.status==='expired');
   if(expiredEditor&&!expiredRows.some(row=>row.id===expiredEditor.id))expiredEditor=null;
   ownPresent=rows.some(row=>row.mine&&row.status!=='expired');
   if(activeView()==='rooms')paintExpired();
   onOwnRooms?.();
   if(activeView()!=='rooms')return;
   list.replaceChildren();ownList.replaceChildren();
   ownSection.hidden=!ownPresent;$('chess-private-empty').hidden=ownPresent;
   for(const row of rows){
    if(row.mine&&row.status==='expired')continue;
    const el=document.createElement('div'),label=document.createElement('span');
    el.className='chess-room-item';
    let b;
    if(row.mine){
     el.dataset.booking=row.id;b=ownInviteCard(row,el,label);
     if(opened.has(row.id)&&b.parentElement.tagName==='DETAILS')b.parentElement.open=true;
    }else{
     label.textContent=row.name+' · '+dateTime(row.starts_at)+' · '+status(row);
     b=document.createElement('button');b.className='bg-button';b.type='button';
     b.textContent=row.mine?tr('Match lobby','صفحهٔ بازی'):tr('Open invitation','دیدن دعوت');
     b.addEventListener('click',()=>open(row.id));el.append(label,b);
     if(!row.room_id&&row.status==='scheduled')el.append(makePrivateCountdown(row.starts_at));
    }
    (row.mine?ownList:list).append(el);
    if(savedId===row.id){savedId=null;requestAnimationFrame(()=>{if(activeView()==='rooms'){b.focus({preventScroll:true});el.scrollIntoView({block:'nearest'});}});}
   }
   list.hidden=!rows.some(row=>!row.mine);
   tickRoomCountdowns();
  }catch{if(!quiet&&activeView()==='rooms')$('chess-private-notice').textContent=tr('Could not load private rooms. Refresh to retry.','اتاق‌های خصوصی بارگذاری نشدند؛ دوباره تازه‌سازی کن.');}
  finally{if(generation===listGeneration)listBusy=false;}
 }
 function tickRoomCountdowns(){
  const lang=document.documentElement.lang;
  tickPrivateCountdowns(ownList,lang,listOffset);tickPrivateCountdowns(list,lang,listOffset);
 }
 setInterval(()=>{if(document.hidden)return;if(current)tick();if(activeView()==='rooms')tickRoomCountdowns();},250);
 setInterval(()=>{if(activeView()==='rooms'&&!document.hidden)void loadList(true);},3000);
 return {create,options,startView,stop,loadList,paint,toggle,paintExpired,hasOwnRooms:()=>ownPresent,hasExpiredRooms:()=>expiredRows.length>0};
}

