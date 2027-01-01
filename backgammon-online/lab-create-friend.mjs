import {entryLanguage,entryText,entryCount} from '../entry-ui-locales.mjs?v=765';
import {setGoldSwitch} from '../backgammon-play/lab-switch.mjs?v=218';
import {friendlySession} from './friendly-api.mjs?v=401-cooldown';
import {localStartInput} from '../private-schedule.mjs?v=1';
const LENGTHS={'1':'1:1','3':'3:5','5':'5:9','9':'9:11','11':'11:11'};
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function bookingOptions({points,style,cube,autoRoll,start},now=Date.now()){
 const length=LENGTHS[points],date=start?.getTime(),intl=style==='modern';
 if(!length||!['modern','traditional'].includes(style)||!Number.isFinite(date)||date<=now||date>now+90*86400000)return null;
 return {p_start:start.toISOString(),p_viewers:[],p_length:length,p_style:style,p_doubling:intl&&cube,p_auto_roll:false};
}
export function gameStyleChoices(fa=false){
 const lang=entryLanguage(fa),loc=(en,local)=>entryText(lang,en,local);
 return [['modern',loc('International','بین‌المللی'),loc('International (WBGF)','بین‌المللی (WBGF)'),'(WBGF)'],['traditional',loc('Traditional','سنتی'),loc('Traditional (IRN)','سنتی (IRN)'),'(IRN)']];
}
export function makeFriendCreate({fa,onCreated,onSignIn,active,session=friendlySession}){
 const lang=entryLanguage(fa),loc=(en,local)=>entryText(lang,en,local);
 const el=(tag,cls='',text='')=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text)x.textContent=text;return x;};
 const form=el('form','lab-friend-create');form.noValidate=true;
 const status=el('p','lab-friend-status');status.setAttribute('role','status');status.hidden=true;
 const notice=t=>{status.textContent=t;status.hidden=!t;};
 let points='1',style='modern',cube=true,autoRoll=false,api=null,state='idle',busy=false,created=false,pendingBooking=null;
 let contactRows=null,contactsPending=null,mode='now',ownName='';
 const make=(title,cls)=>{const group=el('fieldset','lab-friend-control '+cls), row=el('div','lab-friend-options');group.append(el('legend','',title),row);return {group,row};};
 const choice=label=>{const b=el('button','lab-friend-choice',label);b.type='button';return b;};
 const radio=(title,cls,list,read,write)=>{
  const pair=make(title,cls),controls=[];
  for(const [v,label,spoken,code] of list){const b=choice(label);if(code)b.replaceChildren(el('span','lab-friend-style-name',label),el('small','lab-friend-style-code',code));if(spoken)b.setAttribute('aria-label',spoken);b.onclick=()=>{write(v);render();};pair.row.append(b);controls.push([b,v]);}
  return {...pair,render(){for(const [b,v] of controls){b.setAttribute('aria-pressed',String(v===read()));b.disabled=busy;}}};
 };
 const length=radio(loc('Match Length','طول مسابقه'),'lab-friend-wide',Object.keys(LENGTHS).map(p=>[p,new Intl.NumberFormat(lang).format(Number(p)),entryCount(lang,'{n} points',Number(p))]),()=>points,v=>points=v);
 const rules=radio(loc('Game Style','نوع بازی'),'lab-friend-wide lab-friend-rules',gameStyleChoices(fa),()=>style,v=>style=v);
 function toggle(label,read,write,lockInTraditional=false){
  const pair=make(label,''),b=choice('');b.setAttribute('role','switch');b.setAttribute('aria-label',label);
  const locked=()=>lockInTraditional&&style==='traditional';
  b.onclick=()=>{if(!locked())write(!read());render();};pair.row.append(b);
  return {...pair,render(){const lock=locked();b.disabled=busy||lock;setGoldSwitch(b,!lock&&read());b.title=lock?loc('Not used in Iranian rules','در قوانین ایرانی وجود ندارد'):'';}};
 }
 const doubles=toggle(loc('Double Cube','دابل کیوب'),()=>cube,v=>cube=v,true);
 const rolls=toggle(loc('Auto Roll','تاس خودکار'),()=>autoRoll,v=>autoRoll=v);
 const timing=el('div','lab-friend-timing');
 const timingLabel=loc('Set Start Local Time','تنظیم ساعت محلیِ شروع');
 const timingHeading=el('h3','lab-friend-timing-heading',timingLabel);
 const dateButton=choice(''),modes=el('div','lab-friend-timing-modes');
 dateButton.classList.add('lab-friend-date-picker');
 dateButton.setAttribute('aria-label',timingLabel);
 dateButton.setAttribute('aria-haspopup','dialog');
 dateButton.onclick=openCalendar;
 modes.append(dateButton);
 const input={value:''};let initialDraft='';
 const calendar=el('dialog','lab-friend-calendar');calendar.setAttribute('aria-labelledby','lab-start-local-time');
 const calendarTitle=el('h3','',timingLabel);calendarTitle.id='lab-start-local-time';
 const draft=el('input');draft.type='datetime-local';draft.required=true;draft.setAttribute('aria-label',calendarTitle.textContent);
 const note=el('p','lab-friend-calendar-note');note.setAttribute('role','status');
 const close=choice(loc('Cancel','لغو')),save=choice(loc('Set Time','تنظیم زمان')),useCurrent=choice(loc('Use Current Time','استفاده از زمان فعلی')),calActions=el('div','lab-friend-calendar-actions');calActions.append(useCurrent,close,save);
 useCurrent.onclick=()=>{mode='now';input.value='';notice('');calendar.close();render();};
 calendar.append(calendarTitle,draft,note,calActions);
 function openCalendar(){
  const now=Date.now();
  draft.min=localStartInput(new Date(now+6*60000));draft.max=localStartInput(new Date(now+90*86400000));
  initialDraft=mode==='schedule'&&input.value?input.value:localStartInput(new Date(now));
  draft.value=initialDraft;note.textContent='';useCurrent.hidden=mode!=='schedule';
  if(!calendar.open)calendar.showModal();
  draft.focus();
  try{draft.showPicker?.();}catch{}
 }
 close.onclick=()=>calendar.close();
 save.onclick=()=>{
  if(mode==='now'&&draft.value===initialDraft){calendar.close();return;}
  const selected=new Date(draft.value);
  if(!Number.isFinite(+selected)||+selected<=Date.now()+5*60000||+selected>Date.now()+90*86400000){
   note.textContent=loc('Choose a start more than 5 minutes away, within 90 days.','شروع باید بیش از پنج دقیقه و حداکثر ۹۰ روز بعد باشد.');return;
  }
  input.value=draft.value;mode='schedule';notice('');
  calendar.close();render();
 };
 timing.append(timingHeading,modes,calendar);
 const actions=el('div','lab-friend-actions'),submit=el('button','lab-friend-submit');submit.type='submit';actions.append(submit);
 const setupInvites=el('div','lab-friend-setup-invites'),inviteRoles=[];
 const chooseFriend=loc('Choose a friend (optional)','انتخاب دوست (اختیاری)');
 async function getContacts(){
  if(contactRows)return contactRows;
  if(!contactsPending)contactsPending=(async()=>{
   const rows=await api.request('rpc/nardino_friend_inbox',{});
   return contactRows=[...new Map((rows||[]).filter(r=>r.status==='accepted'&&UUID.test(r.user_id||'')&&r.user_id!==api.user.id).map(r=>[r.user_id,r])).values()]
    .sort((a,b)=>String(a.username||'').localeCompare(String(b.username||''),lang));
  })().finally(()=>{contactsPending=null;});
  return contactsPending;
 }
 for(const [role,label] of [['opponent',loc('Invite Opponent','دعوت حریف')]]){
  const wrap=el('div','lab-friend-setup-role'),button=choice(''),select=el('select','lab-friend-setup-contact'),list=el('div','lab-friend-setup-contact lab-friend-contact-list');
  list.hidden=true;list.setAttribute('role','listbox');list.setAttribute('aria-label',label);list.id='lab-create-contact-list-'+role;
  const selected=el('span','lab-friend-selected'),portrait=el('span','lab-friend-selected-portrait'),photo=el('img'),initial=el('span'),personName=el('span','lab-friend-selected-name'),playerID=el('small','lab-friend-selected-id'),identity=el('span','lab-friend-selected-identity');
  selected.hidden=true;photo.hidden=true;photo.alt='';portrait.setAttribute('aria-hidden','true');
  portrait.append(initial,photo);identity.append(personName,playerID);selected.append(portrait,identity);button.append(el('span','',loc('Opponent','حریف')),selected);
  let painted='',photoURL='';
  const paintPhoto=source=>{
   photoURL='';try{if(source){const url=new URL(source,document.baseURI);if(url.protocol==='https:'&&!url.username&&!url.password)photoURL=url.href;}}catch{}
   photo.hidden=!photoURL;initial.hidden=!!photoURL;
   if(photoURL)photo.src=photoURL;else photo.removeAttribute('src');
  };
  photo.addEventListener('error',()=>{photo.hidden=true;initial.hidden=false;});
  function paintPlayerID(contact){
   const id=String(contact?.public_player_id??'').trim();
   playerID.hidden=!id;playerID.textContent=id?'ID: '+id:'';
   selected.title=contact?[contact.username,playerID.textContent].filter(Boolean).join(' · '):'';
  }
  function paintSelection(){
   const id=select.value;if(painted===id)return;painted=id;
   const contact=contactRows?.find(row=>row.user_id===id);
   selected.hidden=!contact;
   const name=contact?.username||loc('Friend','دوست');personName.textContent=contact?name:'';
   initial.textContent=Array.from(name.trim())[0]?.toLocaleUpperCase()||'?';paintPhoto(contact?.avatar_url);paintPlayerID(contact);
   if(contact&&(!photoURL||!contact.public_player_id)&&api){
    const query=new URLSearchParams({select:'public_player_id,avatar_url',user_id:'eq.'+id,limit:'1'});
    void api.request('nardino_card_player_profiles?'+query).then(rows=>{
     const profile=rows?.[0];if(!profile)return;
     if(profile.public_player_id)contact.public_player_id=profile.public_player_id;
     if(profile.avatar_url)contact.avatar_url=profile.avatar_url;
     if(select.value===id){if(!photoURL)paintPhoto(contact.avatar_url);paintPlayerID(contact);}
    }).catch(()=>{});
   }
  }
  select.id='lab-create-contact-'+role;select.setAttribute('aria-label',label);select.hidden=true;select.disabled=true;
  button.setAttribute('aria-controls',list.id);button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');
  const empty=el('option','',chooseFriend);empty.value='';select.append(empty);
  let ready=false;
  function closeList(){list.hidden=true;button.setAttribute('aria-expanded','false');}
  select.onchange=()=>{notice('');closeList();button.focus({preventScroll:true});render();};
  function showRows(contacts){
   list.replaceChildren();
   function addRow(value,name,contact){
    const item=el('button','lab-friend-contact-row');item.type='button';item.setAttribute('role','option');item.setAttribute('aria-selected',String(select.value===value));
    if(contact){
     const face=el('span','lab-friend-selected-portrait lab-friend-row-portrait'),letter=el('span','',Array.from((contact.username||name).trim())[0]?.toLocaleUpperCase()||'?'),img=el('img');
     face.setAttribute('aria-hidden','true');img.alt='';img.loading='lazy';img.hidden=true;
     face.append(letter,img);item.append(face);
     try{if(contact.avatar_url){const url=new URL(contact.avatar_url,document.baseURI);if(url.protocol==='https:'&&!url.username&&!url.password){img.addEventListener('error',()=>{img.hidden=true;letter.hidden=false;});img.src=url.href;img.hidden=false;letter.hidden=true;}}}catch{}
    }
    item.append(el('span','lab-friend-contact-name',name));
    item.onclick=()=>{if(busy||created)return;select.value=value;select.onchange();};list.append(item);
   }
   if(select.value)addRow('',loc('Clear selection','پاک کردن انتخاب'));
   for(const row of contacts){const name=row.username||loc('Friend','دوست'),same=contacts.filter(c=>c.username===name).length>1||name===ownName;const badge=same?String(row.public_player_id||row.player_id||row.user_id.slice(-6)):'';addRow(row.user_id,badge?name+' · '+badge:name,row);}
   if(!contacts.length)list.append(el('p','lab-friend-contact-empty',loc('No accepted friends yet.','هنوز دوست تأییدشده‌ای نیست.')));
  }
  list.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeList();button.focus({preventScroll:true});}else if(['ArrowDown','ArrowUp'].includes(e.key)){const rows=[...list.querySelectorAll('button')];if(!rows.length)return;e.preventDefault();rows[(rows.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:rows.length-1)+rows.length)%rows.length].focus();}});
  button.onclick=async()=>{
   if(!api||busy)return;
   if(!list.hidden){closeList();return;}
   list.hidden=false;button.setAttribute('aria-expanded','true');
   if(ready){showRows(contactRows||[]);return;}
   list.replaceChildren(el('p','lab-friend-contact-empty',loc('Loading friends…','در حال بارگیری دوستان…')));
   try{const contacts=await getContacts();
    if(!ready){for(const row of contacts){const opt=el('option','',row.username||loc('Friend','دوست'));opt.value=row.user_id;select.append(opt);}ready=true;}
    select.disabled=busy||!contacts.length;
    if(!list.hidden)showRows(contacts);
   }catch{if(!list.hidden)list.replaceChildren(el('p','lab-friend-contact-empty',loc('Could not load friends. Reopen to retry.','فهرست دوستان باز نشد. دوباره تلاش کن.')));}
  };
  inviteRoles.push({role,select,button,closeList,paintSelection,available:()=>ready&&select.options.length>1});wrap.append(button,select,list);setupInvites.append(wrap);
 }
 const opponentChoice=()=>inviteRoles.find(r=>r.role==='opponent')?.select.value||'';
 const right=el('div','lab-friend-right');right.append(timing,setupInvites,status,actions);
 form.append(el('h2','lab-friend-heading',loc('Create Room','ساخت اتاق')),rules.group,length.group,rolls.group,doubles.group,right);
 const displayTime=new Intl.DateTimeFormat(lang,{dateStyle:'short',timeStyle:'medium'});
 function clock(){dateButton.textContent=displayTime.format(mode==='schedule'&&input.value?new Date(input.value):new Date());}
 setInterval(()=>{if(!form.hidden&&mode==='now'&&active())clock();},1000);
 function render(){
  for(const p of [length,rules,doubles,rolls])p.render();
  for(const role of inviteRoles){role.button.disabled=busy||state!=='ready'||created;role.select.disabled=busy||created||!role.available();if(busy||created)role.closeList();role.paintSelection();}
  dateButton.setAttribute('aria-pressed',String(mode==='schedule'));dateButton.disabled=busy;
  clock();
  submit.disabled=busy||state==='checking'||created||(state==='ready'&&mode==='now'&&!UUID.test(opponentChoice()))||(state==='ready'&&mode==='schedule'&&!input.value);
  submit.textContent=busy?loc('Creating…','در حال ساخت…'):state==='signin'?loc('Sign in to create','ورود برای ساخت اتاق'):state==='failed'?loc('Try again','تلاش دوباره'):state==='checking'?loc('Checking account…','بررسی حساب…'):mode==='now'?loc('Invite Now','دعوت فوری'):loc('Send Invite','ارسال دعوت');
 }
 async function load(){
  if(state==='checking')return;state='checking';notice('');render();
  try{api=await session();if(api){const rows=await api.request('nardino_card_player_profiles?select=username&user_id=eq.'+encodeURIComponent(api.user.id));if(!rows?.length)api=null;else ownName=rows[0].username||'';}state=api?'ready':'signin';}
  catch{api=null;state='failed';notice(loc('Could not check your account.','بررسی حساب انجام نشد.'));}finally{render();}
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||created||state==='checking')return;
  if(state==='signin'){onSignIn();return;}if(state!=='ready'){await load();return;}
  const now=mode==='now',start=now?null:new Date(input.value);
  if(now&&!UUID.test(opponentChoice()))return;
  if(!now&&(!bookingOptions({points,style,cube,autoRoll,start})||+start<=Date.now()+5*60000)){notice(loc('Choose a start more than 5 minutes away, within 90 days.','شروع باید بیش از پنج دقیقه و حداکثر ۹۰ روز بعد باشد.'));openCalendar();return;}
  const body={p_start:now?null:start.toISOString(),p_length:LENGTHS[points],p_style:style,p_doubling:style==='modern'&&cube,p_auto_roll:false,p_play_now:now};
  const picked=inviteRoles.filter(r=>UUID.test(r.select.value)&&r.select.value!==api.user.id).map(r=>({role:r.role,user:r.select.value}));
  if(new Set(picked.map(r=>r.user)).size<picked.length){notice(loc('Choose different people for opponent and spectator.','حریف و تماشاچی باید دو نفر متفاوت باشند.'));return;}
  busy=true;notice('');render();try{
   const id=await api.rpc('book_private_v3',{...body,p_opponent:picked.find(r=>r.role==='opponent')?.user||null,p_spectator:picked.find(r=>r.role==='spectator')?.user||null});
   if(typeof id!=='string'||!UUID.test(id))throw new Error('Unexpected booking result');
   created=true;
   // Keep the host's preference on this device, not in the shared invitation.
   try{localStorage.setItem('nardino-private-auto-roll:'+api.user.id+':'+id,autoRoll?'on':'off');}catch{}
   const failed=[];
   const opponent=picked.find(r=>r.role==='opponent'&&!failed.includes('opponent'));
   let player=null;
   if(opponent){
    const contact=contactRows?.find(row=>row.user_id===opponent.user);
    player={name:contact?.username||'',avatar:contact?.avatar_url||''};
    if(!player.avatar)try{
     const query=new URLSearchParams({select:'username,avatar_url',user_id:'eq.'+opponent.user,limit:'1'});
     const rows=await Promise.race([api.request('nardino_card_player_profiles?'+query),new Promise(resolve=>setTimeout(()=>resolve([]),1500))]);
     if(rows?.[0])player={name:rows[0].username||player.name,avatar:rows[0].avatar_url||''};
    }catch{}
   }
   const config={...body,invited_roles:picked.map(r=>r.role),local_requested_at:new Date().toISOString()};if(active())onCreated(id,failed,player,config);else pendingBooking={id,failed,player,config};
  }catch(error){
   if(error.message==='NARDINO_PRIVATE_INVITE_COOLDOWN'){
    const seconds=error.retryAfterSeconds;
    const min=Number.isInteger(seconds)?Math.ceil(seconds/60):null;
    const digits=min?new Intl.NumberFormat(lang).format(min):'';
    notice(min
     ?entryCount(lang,'You can invite this player again in {n} minutes. You can still invite other players.',min)
     :loc('You can invite this player again 15 minutes after their latest decline. You can still invite other players.','تا ۱۵ دقیقه بعد از آخرین رد، نمی‌تونی به این بازیکن دعوت بدی. هنوز می‌تونی به بقیه دعوت بدی.'));
   }else notice(error.message==='NARDINO_PRIVATE_OPPONENT_PLAYING'?loc('This player is in a match. Try again after they finish.','بازیکن در حال بازی است. بعد از پایان بازی دوباره امتحان کن.'):error.message==='NARDINO_ROOM_ADULT_REQUIRED'?loc('Check your account eligibility.','شرایط حساب بازیکن را بررسی کن.'):loc('Could not create the room. Try again.','اتاق ساخته نشد. دوباره تلاش کن.'));}
  finally{busy=false;render();}
 };
 return {form,actions,open(){if(pendingBooking){const {id,failed,player,config}=pendingBooking;pendingBooking=null;onCreated(id,failed,player,config);return;}if(created){created=false;for(const {select,closeList} of inviteRoles){select.value='';closeList();}mode='now';input.value='';}notice('');render();if(!api)void load();}};
}
