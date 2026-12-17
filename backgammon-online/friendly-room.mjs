import {local} from '../backgammon-shell.mjs?v=310';
import {accountURL} from '../portal-session.mjs';
import {friendlySession} from './friendly-api.mjs';
const $=id=>document.getElementById(id);
const form=$('roomForm'), f=form.elements, status=$('roomStatus');
let mode='public', api, friends=[], authState='loading', attempted=false, busy=false, navigating=false;
const params=new URLSearchParams(location.search);
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const editing=params.get('edit');
let opponent=null, adult=false;
let alreadyFull=false, inOnlineMatch=false;
let ownPublicRooms=[],roomsShortcutTimer;
let adultFriends=new Set();
// Friendly rooms are free; no prize/amount selection.
const cannotInvite=()=>false;
const ageMessage=()=>local('You must be 18 or older to access this section.','برای ورود به این بخش باید دست‌کم ۱۸ سال داشته باشی.');
const inviteAgeMessage=()=>local('This friend does not meet the 18+ requirement for this room.','دوست انتخاب‌شده شرایط سنی ۱۸+ این اتاق را ندارد.');
const spectators=new Set(), maxSpectators=10;
const labels={
 modernLabel:['International (WBGF)','بین‌المللی (WBGF)'],traditionalLabel:['Traditional (IRN)','سنتی ایرانی (IRN)'],yesLabel:['Yes','بله'],noLabel:['No','خیر'],
 lengthLabel:['Match length','طول مسابقه'],styleLabel:['Board style','نوع تخته'],cubeLabel:['Doubling cube','داو'],autoRollLabel:['Auto Roll','تاس خودکار'],
 startLabel:['Start date and time · your local time','تاریخ و ساعت شروع · به وقت محلی شما'],
 opponentLabel:['Choose opponent (optional)','انتخاب حریف (اختیاری)'],
 viewerLabel:['Invite Spectators (optional)','دعوت تماشاگران (اختیاری)'],viewerLimit:['Select up to 10 friends, or share a spectator link after creating the room.','تا ۱۰ دوست انتخاب کن، یا بعد از ساخت اتاق لینک تماشا را بفرست.'],
 opponentSearchLabel:['Search friends','جست‌وجوی دوستان'],viewerSearchLabel:['Search friends','جست‌وجوی دوستان'],submitRoom:['Create Room','ساخت اتاق'],
 roomSignIn:['Sign in or create your player profile','ورود یا ساخت پروفایل بازیکن'],myRoomsShortcut:['My Rooms','اتاق‌های من']
};
function setOptions(select,rows){
 const previous=select.value;
 select.replaceChildren(...rows.map(([value,label])=>new Option(label,value)));
 if(rows.some(([value])=>value===previous))select.value=previous;
}
function showMode(){
 $('privateFields').hidden=mode!=='private';
 f.start.required=mode==='private';
 syncSubmit();
 $('visibilityDescription').textContent=mode==='private'
  ?local('Schedule a match. Choose a friend now or invite an opponent using the private link after creating the room.','بازی را زمان‌بندی کن؛ همین حالا یک دوست انتخاب کن یا بعد از ساخت اتاق، لینک خصوصی را برای حریف بفرست.')
  :local('Post up to three free public rooms. Each is listed for three minutes.','تا سه اتاق عمومی رایگان بساز. هر اتاق سه دقیقه در فهرست نمایش داده می‌شود.');
 for(const button of document.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',button.dataset.mode===mode);
}
function myRoomsURL(){
 return './play.html?'+new URLSearchParams({lobby:'1',view:'rooms',lang:document.documentElement.lang})+'#myRoomsHeading';
}
function publicRoomDeadline(room){
 if(room.app_friendly||room.waiting_paused_at||!['waiting','requested','active'].includes(room.status))return 0;
 const expiry=Date.parse(room.expires_at)||0;
 return room.status==='requested'?Math.max(expiry,(Date.parse(room.requested_at)||0)+15000):expiry;
}
function syncMyRoomsShortcut(){
 clearTimeout(roomsShortcutTimer);
 const deadlines=ownPublicRooms.map(publicRoomDeadline).filter(t=>t>Date.now());
 const next=Math.min(...deadlines);
 const available=!editing&&authState==='ready'&&!busy&&!navigating&&Number.isFinite(next);
 myRoomsButton.hidden=Boolean(editing);
 if(myRoomsButton.disabled===available)myRoomsButton.disabled=!available;
 if(available)roomsShortcutTimer=setTimeout(syncMyRoomsShortcut,Math.min(2147483647,Math.max(1,next-Date.now())));
}
let roomLookup=0;
async function refreshPublicSlots(){
 if(authState!=='ready'||busy||document.hidden)return;
 const lookup=++roomLookup;
 const filters=new URLSearchParams({
  select:'id,status,expires_at,requested_at,waiting_paused_at,app_friendly',host_id:'eq.'+api.user.id,friendly_private:'eq.false',
  tournament_match_id:'is.null',last_result:'is.null',
  status:'in.(waiting,requested,active)'
 });
 try{
  const [rooms,active]=await Promise.all([
   api.request('nardino_lobby_rooms?'+filters),
   api.request('rpc/nardino_online_match',{})
  ]);
  if(lookup!==roomLookup||busy)return;
  ownPublicRooms=rooms;
  inOnlineMatch=Boolean(active);
  alreadyFull=rooms.filter(r=>!r.app_friendly&&['waiting','requested'].includes(r.status)&&!r.waiting_paused_at&&Date.parse(r.expires_at)>Date.now()).length>=3;
  syncSubmit();
 }catch{
  // Keep the last confirmed state during a connection failure.
 }
}
addEventListener('pageshow',()=>{navigating=false;syncSubmit();void refreshPublicSlots();});
addEventListener('focus',refreshPublicSlots);
document.addEventListener('visibilitychange',refreshPublicSlots);
setInterval(refreshPublicSlots,5000);
function render(){
 for(const [id,pair] of Object.entries(labels))$(id).textContent=local(...pair);
 if(editing){
  $('createRoomHeading').removeAttribute('data-word');
  $('createRoomHeading').textContent=local('Change Room','تغییر اتاق');
  button.textContent=local('Save Changes','ذخیرهٔ تغییرات');
 }
 document.querySelector('[data-mode=public]').textContent=local('Public','عمومی');
 document.querySelector('[data-mode=private]').textContent=local('Private','خصوصی');
 const choose=local('Select an option…','انتخاب کنید…');
 setOptions(f.namedItem('length'),[['',choose],...['1:1','3:5','5:9','9:11','11:11'].map(value=>[value,local(value.split(':')[0]+'-Point Match',value.split(':')[0]+' امتیاز')])]);
 renderFriends();
 showMode();
 if(attempted)validate();
}
function profileAvatar(name,url){
 const avatar=document.createElement('span');avatar.className='room-profile-avatar';
 avatar.setAttribute('aria-hidden','true');avatar.textContent=[...name.trim()][0]?.toUpperCase()??'';
 if(url?.startsWith('https://')){
  const image=document.createElement('img');image.alt='';image.referrerPolicy='no-referrer';
  image.onerror=()=>image.remove();image.src=url;avatar.append(image);
 }
 return avatar;
}
function renderFriendList(kind){
 const selectingOpponent=kind==='opponent';
 const search=$(kind+'Search').value.trim().toLowerCase();
 const collator=new Intl.Collator(document.documentElement.lang,{sensitivity:'base',numeric:true});
 const rows=[...friends].sort((a,b)=>collator.compare(a.name,b.name))
  .filter(friend=>[friend.name,friend.handle,String(friend.player_id)].some(value=>value?.toLowerCase().includes(search)))
  .map(friend=>{
   const id=friend.player_id;
   if(selectingOpponent){
    const choice=document.createElement('button');
    choice.type='button';choice.className='bg-button friend-option';choice.append(profileAvatar(friend.name,friend.avatar_url),friend.name);
    choice.setAttribute('aria-pressed',String(id===opponent));
    if(cannotInvite(id)){
     choice.disabled=true;choice.title=inviteAgeMessage();
     const note=document.createElement('small');note.textContent=inviteAgeMessage();choice.append(note);
    }
    choice.onclick=()=>{
     const next=opponent===id?null:id;
     opponent=next;if(next!==null)spectators.delete(id);
     $(kind+'Picker').open=false;
     renderFriends();$(kind+'Button').focus();
     if(attempted)validate();
    };
    return choice;
   }
   const label=document.createElement('label'),box=document.createElement('input');
   label.className='friendly-pick';
   box.type='checkbox';box.checked=spectators.has(id);
   box.disabled=cannotInvite(id)||id===opponent||(!box.checked&&spectators.size>=maxSpectators);
   box.onchange=()=>{
    if(box.checked)spectators.add(id);else spectators.delete(id);
    renderFriends();
    $('viewerResults').querySelector('[data-player="'+id+'"]')?.focus();
   };
   box.dataset.player=id;
   label.append(box,profileAvatar(friend.name,friend.avatar_url),friend.name);
   if(cannotInvite(id)||id===opponent){
    const note=document.createElement('small');
    note.textContent=cannotInvite(id)?inviteAgeMessage():local('Selected as opponent','به‌عنوان حریف انتخاب شده');
    label.append(note);
   }
   return label;
  });
 const results=$(kind+'Results');
 results.replaceChildren(...rows);
 if(!rows.length)results.textContent=authState==='loading'
  ?local('Loading friends…','در حال دریافت دوستان…')
  :friends.length?local('No matching friends.','دوستی با این مشخصات پیدا نشد.'):local('No friends in your list.','فهرست دوستان خالی است.');
}
function renderFriends(){
 const title=local('Friends List','فهرست دوستان');
 const selected=friends.find(friend=>friend.player_id===opponent);
 $('opponentButton').textContent=selected?title+' · '+selected.name:title;
 const count=new Intl.NumberFormat(document.documentElement.lang).format(spectators.size);
 const limit=new Intl.NumberFormat(document.documentElement.lang).format(maxSpectators);
 $('viewerButton').textContent=title+' · '+count+'/'+limit;
 renderFriendList('opponent');renderFriendList('viewer');
}
for(const kind of ['opponent','viewer']){
 $(kind+'Search').addEventListener('input',()=>renderFriendList(kind));
}
document.addEventListener('backgammonlanguage',render);
const signIn=$('roomSignIn');
const button=$('submitRoom'),myRoomsButton=$('myRoomsShortcut');
myRoomsButton.addEventListener('click',()=>{
 syncMyRoomsShortcut();
 if(!myRoomsButton.disabled)location.assign(myRoomsURL());
});
function syncSubmit(){
 const unavailable=busy||navigating||authState==='loading'||authState==='blocked';
 const stopsPublic=mode==='public'&&(inOnlineMatch||(alreadyFull&&!editing));
 button.disabled=unavailable||stopsPublic;
 syncMyRoomsShortcut();
}
const fieldErrors=new Map();
function writeError(field,message){
 let note=fieldErrors.get(field);
 if(!message){
  if(note){note.remove();fieldErrors.delete(field);}
  field.removeAttribute('aria-invalid');
  const current=(field.getAttribute('aria-describedby')||'').split(' ').filter(id=>id&&id!=='room-error-'+(field.name||field.id));
  if(current.length)field.setAttribute('aria-describedby',current.join(' '));
  else field.removeAttribute('aria-describedby');
  return false;
 }
 if(!note){
  note=document.createElement('small');
  note.id='room-error-'+(field.name||field.id);
  note.className='friendly-field-error';
  const group=field.closest('fieldset');
  (group||field.closest('label')).append(note);
  fieldErrors.set(field,note);
 }
 note.textContent=message;
 field.setAttribute('aria-invalid','true');
 const ids=new Set((field.getAttribute('aria-describedby')||'').split(' ').filter(Boolean));
 ids.add(note.id);
 field.setAttribute('aria-describedby',[...ids].join(' '));
 return true;
}
function validate(focus=false){
 const date=new Date(f.start.value).getTime(),now=Date.now();
 const privateRoom=mode==='private';
 const checks=[
  [f.namedItem('length'),!f.namedItem('length').value,local('Select a match length.','طول مسابقه را انتخاب کن.')],
  [f.style[0],!f.style.value,local('Select a board style.','نوع تخته را انتخاب کن.')],
  [f.start,privateRoom&&(!Number.isFinite(date)||date<=now||date>now+90*86400000),
   local('Choose a future date and time within 90 days.','تاریخ و ساعت آینده را در ۹۰ روز پیش رو انتخاب کن.')]
 ];
 const invalid=checks.filter(([field,missing,message])=>writeError(field,missing?message:'')).map(([field])=>field);
 const needsAccount=authState==='sign-in';
 signIn.classList.toggle('friendly-required-sign-in',needsAccount);
 if(needsAccount)status.textContent=local('Sign in and complete your player profile to create a room.','برای ساخت اتاق وارد شو و پروفایل بازیکن را کامل کن.');
 else if(invalid.length)status.textContent=local('Check the highlighted fields.','گزینه‌های قرمز را بررسی کن.');
 else status.textContent='';
 if(focus)(needsAccount?signIn:invalid[0])?.focus();
 return !needsAccount&&!invalid.length;
}
document.querySelectorAll('[data-mode]').forEach(tab=>tab.onclick=()=>{
 mode=tab.dataset.mode;showMode();
 if(attempted)validate();
});
function syncAutoRoll(){
 const modern=f.style.value==='modern',traditional=f.style.value==='traditional';
 $('cubeField').hidden=!modern;
 f.autoRoll.disabled=!modern;
 if(traditional)f.autoRoll.checked=true;
 else if(!modern)f.autoRoll.checked=false;
 $('autoRollState').textContent=traditional?local('ON · Required','روشن · اجباری'):f.autoRoll.checked?local('ON','روشن'):local('OFF','خاموش');
}
let modernAutoRoll=false;
for(const option of f.style)option.onchange=()=>{if(f.style.value==='modern')f.autoRoll.checked=modernAutoRoll;syncAutoRoll();};
f.autoRoll.onchange=()=>{modernAutoRoll=f.autoRoll.checked;syncAutoRoll();};
syncAutoRoll();
form.addEventListener('input',()=>{if(attempted)validate();});
form.addEventListener('change',()=>{if(attempted)validate();});
const privateSubmission=()=>mode==='private';
form.onsubmit=async event=>{
 event.preventDefault();
 if(busy||button.disabled)return;
 attempted=true;
 if(!validate(true)||authState!=='ready')return;
 busy=true;roomLookup++;syncSubmit();
 const options={p_length:f.namedItem('length').value,p_style:f.style.value,p_doubling:f.cube.value==='yes',p_auto_roll:f.style.value==='modern'&&f.autoRoll.checked,p_amount:0};
 try{
  const privateRoom=mode==='private';
  const privateSettings={p_start:privateRoom?new Date(f.start.value).toISOString():null,p_viewers:[...spectators].map(Number)};
  const created=privateRoom
   ?opponent!==null
    ?await api.rpc('book_v309',{...options,...privateSettings,p_opponent:Number(opponent)})
    :await api.rpc('book_link_v1',{...privateSettings,p_length:options.p_length,p_style:options.p_style,
      p_doubling:options.p_doubling,p_auto_roll:options.p_auto_roll})
   :editing?await api.rpc('edit_v313',{...options,p_room:editing}):await api.rpc('publish_v309',options);
  if(!created)throw new Error(local('The server did not confirm room creation.','سرور ساخت اتاق را تأیید نکرد.'));
  attempted=false;
   navigating=true;
  if(!editing){
   form.reset();mode='public';opponent=null;spectators.clear();modernAutoRoll=false;
   $('opponentPicker').open=false;$('viewerPicker').open=false;
   render();syncAutoRoll();
  }
  location.assign(privateRoom
   ?'./friendly-invitations.html?'+new URLSearchParams({booking:created,lang:document.documentElement.lang})
   :myRoomsURL());
  return;
 }catch(error){
  const messages={
   NARDINO_ROOM_ADULT_REQUIRED:ageMessage(),
   NARDINO_ROOM_INVITEE_ADULT_REQUIRED:inviteAgeMessage(),
   NARDINO_PUBLIC_ROOM_DUPLICATE:local('You already have a public room with these settings. Change at least one option.','با همین تنظیمات اتاق عمومی داری. دست‌کم یک گزینه را عوض کن.'),
   NARDINO_PUBLIC_ROOM_NOT_EDITABLE:local('This room is no longer open for changes. Return to My Rooms.','دیگر نمی‌شود این اتاق را تغییر داد. به اتاق‌های من برگرد.'),
   NARDINO_OPPONENT_NOT_FRIEND:local('Choose a friend who has accepted your friend request.','حریفی را انتخاب کن که در فهرست دوستانت است.'),
   NARDINO_ONLINE_MATCH_ACTIVE:local('Finish your current online match before creating another public room.','قبل از ساخت اتاق عمومی، مسابقهٔ آنلاین فعلی‌ات را تمام کن.'),
   NARDINO_FRIENDLY_MATCH_ACTIVE:local('Finish your current match before creating another public room.','قبل از ساخت اتاق عمومی، بازی فعلی‌ات را تمام کن.')
  };
  if(error.message==='NARDINO_PUBLIC_ROOM_LIMIT'&&!privateSubmission()){navigating=true;location.assign(myRoomsURL());return;}
  status.textContent=messages[error.message]||error.message||local('Could not create room.','ساخت اتاق انجام نشد.');
 }finally{
  busy=false;syncSubmit();
 }
};
render();
async function initialize(){
try{
 api=await friendlySession();
 if(api){
  const profile=await api.request('nardino_card_player_profiles?select=username,avatar_url&user_id=eq.'+api.user.id);
  if(!profile.length)api=null;
  else {
   const host=$('roomHostProfile');
   host.replaceChildren(profileAvatar(profile[0].username,profile[0].avatar_url),profile[0].username);
   host.hidden=false;
  }
 }
 if(api){
  const [contacts,age]=await Promise.all([
   api.request('rpc/nardino_friend_inbox',{}),
   api.request('rpc/nardino_room_age_access',{}).catch(()=>null)
  ]);
  adult=age?.adult===true;
  adultFriends=new Set(age?.adultFriends??[]);
  friends=[...new Map(contacts.filter(friend=>friend.status==='accepted').map(friend=>[
   friend.player_id,{...friend,name:friend.username,handle:friend.username}
  ])).values()];
  if(editing){
   const settings=uuid.test(editing)?await api.request('nardino_lobby_rooms?'+new URLSearchParams({
    select:'match_length,board_style,doubling_enabled,auto_roll,expires_at',id:'eq.'+editing,
    host_id:'eq.'+api.user.id,friendly_private:'eq.false',app_friendly:'eq.false',status:'eq.waiting',
    waiting_paused_at:'is.null',tournament_match_id:'is.null'
   })):null;
   if(!settings?.[0]||Date.parse(settings[0].expires_at)<=Date.now()){
    authState='blocked';
    status.textContent=local('This room is no longer open for changes.','این اتاق دیگر قابل تغییر نیست.');
    syncSubmit();return;
   }
   const room=settings[0];
   document.querySelector('[data-mode=private]').hidden=true;
   f.namedItem('length').value=room.match_length;
   f.style.value=room.board_style;
   f.cube.value=room.doubling_enabled?'yes':'no';
   modernAutoRoll=room.board_style==='modern'&&room.auto_roll===true;
   f.autoRoll.checked=modernAutoRoll;syncAutoRoll();
  }
  authState='ready';
  void refreshPublicSlots();
  render();
 }else{
  authState='sign-in';
  signIn.href=accountURL(location.pathname+location.search);
  signIn.hidden=false;
  renderFriends();
 }
 syncSubmit();
}catch{
 status.textContent=local('Could not check your account. Reload the page to retry.','بررسی حساب انجام نشد. صفحه را دوباره بارگذاری کن.');
}
}
await initialize();
