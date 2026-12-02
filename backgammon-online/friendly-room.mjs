import {local} from '/backgammon-shell.mjs';
import {accountURL,contactsKey} from '/portal-session.mjs';
import {friendlySession} from './friendly-api.mjs';
const $=id=>document.getElementById(id);
const form=$('roomForm'), f=form.elements, status=$('roomStatus');
let mode='public', api, friends=[], authState='loading', attempted=false, busy=false;
let opponent=null, latestPrivateBooking=null;
const joinLink=$('joinCreatedRoom');
const spectators=new Set(), maxSpectators=10;
const labels={
 modernLabel:['International (WBGF)','بین‌المللی (WBGF)'],traditionalLabel:['Traditional (IRN)','سنتی ایرانی (IRN)'],yesLabel:['Yes','بله'],noLabel:['No','خیر'],
 lengthLabel:['Match length','طول مسابقه'],styleLabel:['Board style','نوع تخته'],cubeLabel:['Doubling cube','داو'],
 rewardLabel:['Prize type','نوع جایزه'],amountLabel:['Demo amount (USD)','مبلغ آزمایشی (دلار آمریکا)'],
 amountNote:['Test display only. No payment or prize.','فقط برای نمایش آزمایشی. پرداخت و جایزه ندارد.'],
 startLabel:['Start date and time · your local time','تاریخ و ساعت شروع · به وقت محلی شما'],
 opponentLabel:['Choose opponent from Friends List','انتخاب حریف از فهرست دوستان'],
 viewerLabel:['Invite Spectators','دعوت تماشاگران'],viewerLimit:['Maximum 10 friends','حداکثر ۱۰ نفر'],
 opponentSearchLabel:['Search friends','جست‌وجوی دوستان'],viewerSearchLabel:['Search friends','جست‌وجوی دوستان'],submitRoom:['Create Room','ساخت اتاق'],
 roomSignIn:['Sign in or create your player profile','ورود یا ساخت پروفایل بازیکن'],
 joinCreatedRoom:['Join Room','ورود به اتاق‌ها']
};
function setOptions(select,rows){
 const previous=select.value;
 select.replaceChildren(...rows.map(([value,label])=>new Option(label,value)));
 if(rows.some(([value])=>value===previous))select.value=previous;
}
function showMode(){
 $('privateFields').hidden=mode!=='private';
 f.start.required=mode==='private';
 $('visibilityDescription').textContent=mode==='private'
  ?local('Schedule a match with one friend and invite up to ten spectators.','با یک دوست بازی را زمان‌بندی کن و تا ده تماشاگر دعوت کن.')
  :local('Post up to three public rooms. Each is listed for three minutes with its own demo amount.','تا سه اتاق عمومی بساز. هر اتاق با مبلغ آزمایشی خودش سه دقیقه در فهرست نمایش داده می‌شود.');
 for(const button of document.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',button.dataset.mode===mode);
}
function updateJoinLink(){
 const query=new URLSearchParams({lobby:'1',view:'rooms',lang:document.documentElement.lang});
 if(latestPrivateBooking)query.set('privateBooking',latestPrivateBooking);
 joinLink.href='./play.html?'+query;
}
let roomLookup=0;
async function refreshJoinLink(){
 if(authState!=='ready'||busy||document.hidden)return;
 const lookup=++roomLookup;
 const filters=new URLSearchParams({
  select:'id,status',host_id:'eq.'+api.user.id,friendly_private:'eq.false',
  tournament_match_id:'is.null',last_result:'is.null',
  status:'in.(waiting,requested,active)'
 });
 try{
  const [rooms,bookings,active]=await Promise.all([
   api.request('nardino_lobby_rooms?'+filters),
   api.rpc('invitations',{p_booking:null}),
   api.request('rpc/nardino_online_match',{})
  ]);
  if(lookup!==roomLookup||busy)return;
  const privateRoom=bookings.filter(item=>item.role==='host'&&!item.expired&&!item.finished).at(-1);
  latestPrivateBooking=privateRoom?.id??null;
  updateJoinLink();
  // Expired public listings still appear in My Rooms for re-listing or deletion.
  joinLink.hidden=!privateRoom&&!rooms.some(room=>room.status!=='active'||
   (active?.kind==='backgammon'&&active.room===room.id));
 }catch{
  // Keep the last confirmed state during a connection failure.
 }
}
addEventListener('pageshow',refreshJoinLink);
addEventListener('focus',refreshJoinLink);
document.addEventListener('visibilitychange',refreshJoinLink);
setInterval(refreshJoinLink,5000);
function render(){
 updateJoinLink();
 for(const [id,pair] of Object.entries(labels))$(id).textContent=local(...pair);
 document.querySelector('[data-mode=public]').textContent=local('Public','عمومی');
 document.querySelector('[data-mode=private]').textContent=local('Private','خصوصی');
 const choose=local('Select an option…','انتخاب کنید…');
 setOptions(f.namedItem('length'),[['',choose],...['1:1','3:5','5:9','9:11','11:11'].map(value=>[value,local(value.split(':')[0]+'-Point Match',value.split(':')[0]+' امتیاز')])]);
 setOptions(f.reward,[['free',local('Free · $0','رایگان · صفر دلار')],['demo',local('Demo prize amount','مبلغ آزمایشی جایزه')]]);
 setOptions(f.amount,[['',choose],...Array.from({length:20},(_,i)=>[String((i+1)*5),'USD $'+(i+1)*5])]);
 renderFriends();
 showMode();
 if(attempted)validate();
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
    choice.type='button';choice.className='bg-button friend-option';choice.textContent=friend.name;
    choice.setAttribute('aria-pressed',String(id===opponent));
    choice.onclick=()=>{
     opponent=id;spectators.delete(id);
     $(kind+'Picker').open=false;
     renderFriends();$(kind+'Button').focus();
     if(attempted)validate();
    };
    return choice;
   }
   const label=document.createElement('label'),box=document.createElement('input');
   label.className='friendly-pick';
   box.type='checkbox';box.checked=spectators.has(id);
   box.disabled=id===opponent||(!box.checked&&spectators.size>=maxSpectators);
   box.onchange=()=>{
    if(box.checked)spectators.add(id);else spectators.delete(id);
    renderFriends();
    $('viewerResults').querySelector('[data-player="'+id+'"]')?.focus();
   };
   box.dataset.player=id;
   label.append(box,friend.name);
   if(id===opponent){
    const note=document.createElement('small');
    note.textContent=local('Selected as opponent','به‌عنوان حریف انتخاب شده');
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
const button=$('submitRoom');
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
  [f.amount,f.reward.value==='demo'&&!f.amount.value,local('Select a demo amount.','مبلغ آزمایشی را انتخاب کن.')],
  [f.start,privateRoom&&(!Number.isFinite(date)||date<=now||date>now+90*86400000),
   local('Choose a future date and time within 90 days.','تاریخ و ساعت آینده را در ۹۰ روز پیش رو انتخاب کن.')],
  [$('opponentButton'),privateRoom&&opponent===null,local('Choose an opponent from Friends List.','یک حریف از فهرست دوستان انتخاب کن.')]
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
for(const option of f.style)option.onchange=()=>$('cubeField').hidden=f.style.value!=='modern';
f.reward.onchange=()=>$('amountField').hidden=f.reward.value!=='demo';
form.addEventListener('input',()=>{if(attempted)validate();});
form.addEventListener('change',()=>{if(attempted)validate();});
form.onsubmit=async event=>{
 event.preventDefault();
 if(busy)return;
 attempted=true;
 if(!validate(true)||authState!=='ready')return;
 busy=true;roomLookup++;button.disabled=true;
 const options={p_length:f.namedItem('length').value,p_style:f.style.value,p_doubling:f.cube.value==='yes',p_amount:f.reward.value==='free'?0:Number(f.amount.value)};
 try{
  const privateRoom=mode==='private';
  const created=privateRoom
   ?await api.rpc('book',{...options,p_start:new Date(f.start.value).toISOString(),p_opponent:Number(opponent),p_viewers:[...spectators].map(Number)})
   :await api.rpc('publish',options);
  if(!created)throw new Error(local('The server did not confirm room creation.','سرور ساخت اتاق را تأیید نکرد.'));
  if(privateRoom){
   latestPrivateBooking=created;
   f.start.value='';
  }
  attempted=false;
  updateJoinLink();
  joinLink.hidden=false;
  status.textContent=privateRoom
   ?local('Private room scheduled. Invitations were sent.','اتاق خصوصی زمان‌بندی شد و دعوت‌نامه‌ها فرستاده شدند.')
   :local('Room created. You can join or create another room.','اتاق ساخته شد. می‌توانی وارد فهرست شوی یا اتاق دیگری بسازی.');
 }catch(error){
  const messages={
   NARDINO_PUBLIC_ROOM_LIMIT:local('All three public room slots are in use. Manage your rooms in Joined Rooms.','هر سه جای اتاق عمومی پر است. اتاق‌هایت را در فهرست اتاق‌ها مدیریت کن.'),
   NARDINO_ONLINE_MATCH_ACTIVE:local('Finish your current online match before creating another public room.','قبل از ساخت اتاق عمومی، مسابقهٔ آنلاین فعلی‌ات را تمام کن.'),
   NARDINO_FRIENDLY_MATCH_ACTIVE:local('Finish your current match before creating another public room.','قبل از ساخت اتاق عمومی، بازی فعلی‌ات را تمام کن.')
  };
  if(error.message==='NARDINO_PUBLIC_ROOM_LIMIT')joinLink.hidden=false;
  status.textContent=messages[error.message]||error.message||local('Could not create room.','ساخت اتاق انجام نشد.');
 }finally{
  button.disabled=false;busy=false;
 }
};
render();
try{
 api=await friendlySession();
 if(api){
  const profile=await api.request('nardino_card_player_profiles?select=username&user_id=eq.'+api.user.id);
  if(!profile.length)api=null;
 }
 if(api){
  let contacts=[];
  try{contacts=JSON.parse(localStorage.getItem(contactsKey(api.user.id))||'[]');}catch{}
  if(Array.isArray(contacts)&&contacts.length){
   const handles=[...new Set(contacts.filter(value=>typeof value==='string'&&value.trim()))];
   const resolved=[];
   for(let offset=0;offset<handles.length;offset+=50){
    resolved.push(...await api.rpc('contacts',{p_handles:handles.slice(offset,offset+50)}));
   }
   friends=[...new Map(resolved.map(friend=>[friend.player_id,friend])).values()];
  }
  authState='ready';
  void refreshJoinLink();
  render();
 }else{
  authState='sign-in';
  signIn.href=accountURL(location.pathname+location.search);
  signIn.hidden=false;
  renderFriends();
 }
 button.disabled=false;
}catch{
 status.textContent=local('Could not check your account. Reload the page to retry.','بررسی حساب انجام نشد. صفحه را دوباره بارگذاری کن.');
}
