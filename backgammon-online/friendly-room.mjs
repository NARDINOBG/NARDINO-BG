import {trackPrivateStart} from '../private-schedule.mjs?v=1';
import {local} from '../backgammon-shell.mjs?v=support-categories-2';
import {accountURL} from '../portal-session.mjs';
import {friendlySession} from './friendly-api.mjs';
const $=id=>document.getElementById(id);
const form=$('roomForm'), f=form.elements, status=$('roomStatus'),startControl=trackPrivateStart(f.start);
let mode='public', api, authState='loading', attempted=false, busy=false, navigating=false;
const params=new URLSearchParams(location.search);
const inviteEntry=params.get('invite')==='1'&&!params.has('edit');
const embedded=inviteEntry&&params.get('embed')==='1'&&window.parent!==window;
if(embedded)document.documentElement.classList.add('lab-embedded-friend');
function tellHost(type,detail={}){if(embedded)window.parent.postMessage({type,...detail},location.origin);}

if(inviteEntry){mode='private';document.querySelector('.friendly-choice').style.display='none';if(embedded)document.getElementById('myRoomsShortcut').style.display='none';}
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const editing=params.get('edit');
let alreadyFull=false, inOnlineMatch=false;
let ownPublicRooms=[],ownPrivateRooms=false,activeRoomId=null;
// Friendly rooms are free; no prize/amount selection.
const ageMessage=()=>local('You must be 18 or older to access this section.','برای ورود به این بخش باید دست‌کم ۱۸ سال داشته باشی.');
const inviteAgeMessage=()=>local('This friend does not meet the 18+ requirement for this room.','دوست انتخاب‌شده شرایط سنی ۱۸+ این اتاق را ندارد.');
const labels={
 modernLabel:['International (WBGF)','بین‌المللی (WBGF)'],traditionalLabel:['Traditional (IRN)','سنتی ایرانی (IRN)'],yesLabel:['Yes','بله'],noLabel:['No','خیر'],
 lengthLabel:['Match length','طول مسابقه'],styleLabel:['Board style','نوع تخته'],cubeLabel:['Doubling cube','داو'],autoRollLabel:['Auto Roll','تاس خودکار'],
 startLabel:['Start date and time · your local time','تاریخ و ساعت شروع · به وقت محلی شما'],
 submitRoom:['Create Room','ساخت اتاق'],
 roomSignIn:['Sign in or create your player profile','ورود یا ساخت پروفایل بازیکن'],myRoomsShortcut:['My Rooms','اتاق‌های من']
};
function setOptions(select,rows){
 const previous=select.value;
 select.replaceChildren(...rows.map(([value,label])=>new Option(label,value)));
 if(rows.some(([value])=>value===previous))select.value=previous;
}
const privateLooks=document.createElement('a');
privateLooks.className='bg-button';privateLooks.textContent=local('Choose board and dice','انتخاب تخته و تاس');privateLooks.hidden=!inviteEntry||embedded;
if(inviteEntry){
 const selected=params.get('rules');if(['modern','traditional'].includes(selected))f.style.value=selected;
 $('visibilityDescription').after(privateLooks);
}
function renderPrivacyLooks(){
 if(!inviteEntry)return;
 const url=new URL('../backgammon-board-lab.html',location.href);
 url.search=new URLSearchParams({v:'197',entry:'1',look:'choose',setup:'friend',lang:document.documentElement.lang,
  rules:f.style.value==='traditional'?'traditional':'modern'});
 privateLooks.href=url.href;
}
f.style.addEventListener('change',renderPrivacyLooks);
renderPrivacyLooks();
function showMode(){
 renderPrivacyLooks();
 $('privateFields').hidden=mode!=='private';
 f.start.required=mode==='private';
 if(mode==='private')startControl.suggest();
 syncSubmit();
 $('visibilityDescription').textContent=mode==='private'
  ?local('Create a private room now. Open it from My Rooms to share and invite players.','اتاق خصوصی را بساز؛ بعد از «اتاق‌های من» بازش کن و دعوت‌ها را بفرست.')
  :local('Post up to three free public rooms. Each is listed for three minutes.','تا سه اتاق عمومی رایگان بساز. هر اتاق سه دقیقه در فهرست نمایش داده می‌شود.');
 for(const button of document.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',button.dataset.mode===mode);
}
function myRoomsURL(createdPrivate){
 return './play.html?'+new URLSearchParams({lobby:'1',view:'rooms',lang:document.documentElement.lang})+
  (createdPrivate&&uuid.test(createdPrivate)?'#private-room-'+createdPrivate:'#myRoomsHeading');
}
function syncMyRoomsShortcut(){
 const hasPublic=ownPublicRooms.some(r=>['waiting','requested'].includes(r.status)||r.id===activeRoomId);
 const available=!editing&&authState==='ready'&&!busy&&!navigating&&(hasPublic||ownPrivateRooms);
 myRoomsButton.hidden=Boolean(editing);
 myRoomsButton.disabled=!available;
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
 const [rooms,active,bookings]=await Promise.allSettled([
  api.request('nardino_lobby_rooms?'+filters),
  api.request('rpc/nardino_online_match',{}),
  api.request('rpc/nardino_friendly_invitations',{p_booking:null})
 ]);
 if(lookup!==roomLookup||busy)return;
 // Keep the last confirmed state for each lookup if only one request fails.
 if(rooms.status==='fulfilled'&&Array.isArray(rooms.value)){
  ownPublicRooms=rooms.value;
  alreadyFull=ownPublicRooms.filter(r=>!r.app_friendly&&['waiting','requested'].includes(r.status)&&!r.waiting_paused_at&&Date.parse(r.expires_at)>Date.now()).length>=3;
 }
 if(active.status==='fulfilled'){
  inOnlineMatch=Boolean(active.value);
  activeRoomId=active.value?.kind==='backgammon'?active.value.room:null;
 }
 if(bookings.status==='fulfilled'&&Array.isArray(bookings.value))
  ownPrivateRooms=bookings.value.some(row=>row.role==='host'&&!row.expired&&!row.finished);
 syncSubmit();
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
 const length=f.namedItem('length');
 const matchLengths=['1:1','3:5','5:9','9:11','11:11'];
 setOptions(length,[['',choose],...matchLengths.map(value=>[value,local(value.split(':')[0]+'-Point Match',value.split(':')[0]+' امتیاز')])]);
 if(embedded){
  const choices=$('lengthChoices');
  $('lengthButtonsLegend').textContent=local('Match Length','طول مسابقه · امتیاز');
  $('lengthButtons').hidden=false;
  $('lengthSelectRow').hidden=true;
  choices.replaceChildren(...matchLengths.map(value=>{
   const points=value.split(':')[0],label=document.createElement('label');
   const input=document.createElement('input');input.type='radio';input.name='match-length-choice';input.value=value;input.checked=length.value===value;
   input.setAttribute('aria-label',local(points+'-Point Match',points+' امتیاز'));
   const badge=document.createElement('span');badge.textContent=points;
   input.addEventListener('change',()=>{if(input.checked)length.value=value;});
   label.append(input,badge);return label;
  }));
 }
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
  [(embedded?$('lengthChoices').querySelector('input'):null)||f.namedItem('length'),!f.namedItem('length').value,local('Select a match length.','طول مسابقه را انتخاب کن.')],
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
 f.autoRoll.disabled=!modern&&!traditional;
 if(!modern&&!traditional)f.autoRoll.checked=false;
 $('autoRollState').textContent=f.autoRoll.checked?local('ON','روشن'):local('OFF','خاموش');
}
let modernAutoRoll=false;
for(const option of f.style)option.onchange=()=>{if(['modern','traditional'].includes(f.style.value))f.autoRoll.checked=modernAutoRoll;syncAutoRoll();};
f.autoRoll.onchange=()=>{modernAutoRoll=f.autoRoll.checked;syncAutoRoll();};
syncAutoRoll();
form.addEventListener('input',()=>{if(attempted)validate();});
form.addEventListener('change',()=>{if(attempted)validate();});
const privateSubmission=()=>mode==='private';
form.onsubmit=async event=>{
 event.preventDefault();
 if(busy||button.disabled)return;
 attempted=true;
 const start=mode==='private'?startControl.submitted():null;
 if(!validate(true)||authState!=='ready')return;
 busy=true;roomLookup++;syncSubmit();
 const options={p_length:f.namedItem('length').value,p_style:f.style.value,p_doubling:f.cube.value==='yes',p_auto_roll:false,p_amount:0};
 try{
  const privateRoom=mode==='private';
  const created=privateRoom
   ?await api.rpc('book_link_v1',{p_start:start.toISOString(),p_viewers:[],
     p_length:options.p_length,p_style:options.p_style,p_doubling:options.p_doubling,p_auto_roll:options.p_auto_roll})
   :editing?await api.rpc('edit_v313',{...options,p_room:editing}):await api.rpc('publish_v309',options);
  if(!created)throw new Error(local('The server did not confirm room creation.','سرور ساخت اتاق را تأیید نکرد.'));
  if(typeof created==='string')try{localStorage.setItem((privateRoom?'nardino-private-auto-roll:':'nardino-room-auto-roll:')+api.user.id+':'+created,f.autoRoll.checked?'on':'off');}catch{}
  attempted=false;
   navigating=true;
  if(!editing){
   form.reset();mode='public';modernAutoRoll=false;
   render();syncAutoRoll();
  }
  if(embedded&&privateRoom){tellHost('nardino-friend-created',{booking:created});return;}
  location.assign(myRoomsURL(privateRoom?created:null));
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
   try{modernAutoRoll=localStorage.getItem('nardino-room-auto-roll:'+api.user.id+':'+editing)==='on';}catch{modernAutoRoll=false;}
   f.autoRoll.checked=modernAutoRoll;syncAutoRoll();
  }
  authState='ready';
  void refreshPublicSlots();
  render();
 }else{
  authState='sign-in';
  signIn.href=accountURL(location.pathname+location.search);
  if(embedded)signIn.onclick=event=>{event.preventDefault();tellHost('nardino-friend-sign-in');};
  signIn.hidden=false;
 }
 syncSubmit();
}catch{
 status.textContent=local('Could not check your account. Reload the page to retry.','بررسی حساب انجام نشد. صفحه را دوباره بارگذاری کن.');
}
}
await initialize();
