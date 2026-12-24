import {setGoldSwitch} from '../backgammon-play/lab-switch.mjs?v=218';
import {friendlySession} from './friendly-api.mjs';
import {localStartInput} from '../private-schedule.mjs?v=1';
const LENGTHS={'1':'1:1','3':'3:5','5':'5:9','9':'9:11','11':'11:11'};
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function bookingOptions({points,style,cube,autoRoll,start},now=Date.now()){
 const length=LENGTHS[points],date=start?.getTime(),intl=style==='modern';
 if(!length||!['modern','traditional'].includes(style)||!Number.isFinite(date)||date<=now||date>now+90*86400000)return null;
 return {p_start:start.toISOString(),p_viewers:[],p_length:length,p_style:style,p_doubling:intl&&cube,p_auto_roll:Boolean(autoRoll)};
}
export function makeFriendCreate({fa,onCreated,onSignIn,active,session=friendlySession}){
 const loc=(en,local)=>fa?local:en;
 const el=(tag,cls='',text='')=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text)x.textContent=text;return x;};
 const form=el('form','lab-friend-create');form.noValidate=true;
 const status=el('p','lab-friend-status');status.setAttribute('role','status');status.hidden=true;
 const notice=t=>{status.textContent=t;status.hidden=!t;};
 let points='1',style='modern',cube=true,autoRoll=false,api=null,state='idle',busy=false,created=false,pendingBooking=null;
 let contactRows=null,contactsPending=null,mode='now',presence='',presenceFor='',presenceBusy=false;
 const make=(title,cls)=>{const group=el('fieldset','lab-friend-control '+cls), row=el('div','lab-friend-options');group.append(el('legend','',title),row);return {group,row};};
 const choice=label=>{const b=el('button','lab-friend-choice',label);b.type='button';return b;};
 const radio=(title,cls,list,read,write)=>{
  const pair=make(title,cls),controls=[];
  for(const [v,label,spoken] of list){const b=choice(label);if(spoken)b.setAttribute('aria-label',spoken);b.onclick=()=>{write(v);render();};pair.row.append(b);controls.push([b,v]);}
  return {...pair,render(){for(const [b,v] of controls){b.setAttribute('aria-pressed',String(v===read()));b.disabled=busy;}}};
 };
 const length=radio(loc('Match Length','طول مسابقه'),'lab-friend-wide',Object.keys(LENGTHS).map(p=>[p,fa?Number(p).toLocaleString('fa-IR'):p,loc(p+' points',p+' امتیاز')]),()=>points,v=>points=v);
 const rules=radio(loc('Game Style','نوع بازی'),'lab-friend-wide',[['modern',loc('International','بین‌المللی')],['traditional',loc('Iranian','ایرانی')]],()=>style,v=>style=v);
 function toggle(label,read,write,lockInTraditional=false){
  const pair=make(label,''),b=choice('');b.setAttribute('role','switch');b.setAttribute('aria-label',label);
  const locked=()=>lockInTraditional&&style==='traditional';
  b.onclick=()=>{if(!locked())write(!read());render();};pair.row.append(b);
  return {...pair,render(){const lock=locked();b.disabled=busy||lock;setGoldSwitch(b,!lock&&read());b.title=lock?loc('Not used in Iranian rules','در قوانین ایرانی وجود ندارد'):'';}};
 }
 const doubles=toggle(loc('Double Cube','دابل کیوب'),()=>cube,v=>cube=v,true);
 const rolls=toggle(loc('Auto Roll','تاس خودکار'),()=>autoRoll,v=>autoRoll=v);
 const timing=el('div','lab-friend-timing'),current=el('span','lab-friend-local-clock');
 const modeButtons=[['now',choice(loc('Play Now','همین الان'))],['schedule',choice(loc('Schedule','زمان‌دار'))]],modes=el('div','lab-friend-timing-modes');
 for(const [value,b] of modeButtons){b.onclick=()=>{mode=value;if(mode==='schedule'&&!input.value)input.value=localStartInput(new Date(Date.now()+15*60000));notice('');render();void checkPresence();};modes.append(b);}
 const dateLabel=el('label','lab-friend-date');dateLabel.append(el('span','',loc('Set Start Time · Local time','تنظیم شروع · ساعت محلی')));
 const input=el('input');input.type='datetime-local';input.required=true;dateLabel.append(input);
 timing.append(modes,current,dateLabel);
 const actions=el('div','lab-friend-actions'),submit=el('button','lab-friend-submit');submit.type='submit';actions.append(submit);
 const setupInvites=el('div','lab-friend-setup-invites'),inviteRoles=[];
 const chooseFriend=loc('Choose a friend (optional)','انتخاب دوست (اختیاری)');
 async function getContacts(){
  if(contactRows)return contactRows;
  if(!contactsPending)contactsPending=(async()=>{
   const rows=await api.request('rpc/nardino_friend_inbox',{});
   return contactRows=[...new Map((rows||[]).filter(r=>r.status==='accepted'&&UUID.test(r.user_id||'')).map(r=>[r.user_id,r])).values()]
    .sort((a,b)=>String(a.username||'').localeCompare(String(b.username||''),fa?'fa':'en'));
  })().finally(()=>{contactsPending=null;});
  return contactsPending;
 }
 for(const [role,label] of [['opponent',loc('Invite Opponent','دعوت حریف')],['spectator',loc('Invite Spectator','دعوت تماشاچی')]]){
  const wrap=el('div','lab-friend-setup-role'),button=choice(label), select=el('select','lab-friend-setup-contact');
  select.id='lab-create-contact-'+role;select.setAttribute('aria-label',label);select.hidden=true;select.disabled=true;
  button.setAttribute('aria-controls',select.id);button.setAttribute('aria-expanded','false');
  const empty=el('option','',chooseFriend);empty.value='';select.append(empty);
  let ready=false;
  select.onchange=()=>{notice('');if(role==='opponent'){presence='';presenceFor=select.value;void checkPresence();}render();};
  button.onclick=async()=>{
   if(!api||busy)return;
   select.hidden=!select.hidden;button.setAttribute('aria-expanded',String(!select.hidden));
   if(select.hidden||ready)return;
   try{const contacts=await getContacts();if(ready)return;
    for(const row of contacts){const opt=el('option','',row.username||loc('Friend','دوست'));opt.value=row.user_id;select.append(opt);}
    ready=true;select.disabled=busy||!contacts.length;
    if(!contacts.length)notice(loc('No accepted friends yet. You can use invite links after creating the room.','هنوز دوست تأییدشده‌ای نیست. بعد از ساخت اتاق می‌توانی لینک دعوت بگیری.'));
   }catch{notice(loc('Could not load your friends. Close and reopen the list to retry.','فهرست دوستان باز نشد. فهرست را ببند و دوباره باز کن.'));}
  };
  inviteRoles.push({role,select,button,available:()=>ready&&select.options.length>1});wrap.append(button,select);setupInvites.append(wrap);
 }
 const opponentChoice=()=>inviteRoles.find(r=>r.role==='opponent')?.select.value||'';
 const right=el('div','lab-friend-right');right.append(timing,setupInvites,status,actions);
 form.append(el('h2','lab-friend-heading',loc('My Room','اتاق من')),rules.group,length.group,rolls.group,doubles.group,right);
 function clock(){current.textContent=new Intl.DateTimeFormat(fa?'fa':'en',{dateStyle:'medium',timeStyle:'medium'}).format(new Date());}
 async function checkPresence(){
  const user=opponentChoice();
  if(!api||mode!=='now'||!UUID.test(user)||presenceBusy||form.hidden||!active()||document.hidden)return;
  presenceBusy=true;
  try{const rows=await api.request('rpc/nardino_friend_presence',{});
   if(user!==opponentChoice()||mode!=='now')return;
   presenceFor=user;presence=(rows||[]).find(x=>x.user_id===user)?.presence||'offline';
   notice(presence==='online'?'':presence==='playing'?loc('Your friend is already playing. Schedule instead.','دوستت الان در بازی است. بازی را زمان‌دار کن.'):loc('Your friend is offline. Schedule instead.','دوستت آفلاین است. بازی را زمان‌دار کن.'));
  }catch{if(user===opponentChoice()&&mode==='now'){presenceFor=user;presence='';notice(loc('Could not check online status.','بررسی وضعیت آنلاین ممکن نشد.'));}}
  finally{presenceBusy=false;render();}
 }
 setInterval(()=>{if(!form.hidden&&mode==='now'&&active())clock();},1000);
 setInterval(()=>{if(!form.hidden&&mode==='now'&&active())void checkPresence();},8000);
 function render(){
  for(const p of [length,rules,doubles,rolls])p.render();input.disabled=busy;
  for(const role of inviteRoles){role.button.disabled=busy||state!=='ready'||created;role.select.disabled=busy||created||!role.available();}
  for(const [value,b] of modeButtons){b.setAttribute('aria-pressed',String(mode===value));b.disabled=busy;}
  dateLabel.hidden=mode==='now';current.hidden=mode!=='now';if(mode==='now')clock();
  submit.disabled=busy||state==='checking'||created||(state==='ready'&&mode==='now'&&(presence!=='online'||presenceFor!==opponentChoice()||!UUID.test(opponentChoice())));
  submit.textContent=busy?loc('Creating…','در حال ساخت…'):state==='signin'?loc('Sign in to create','ورود برای ساخت اتاق'):state==='failed'?loc('Try again','تلاش دوباره'):state==='checking'?loc('Checking account…','بررسی حساب…'):mode==='now'?loc('Invite Now','دعوت فوری'):loc('Send Invite','ارسال دعوت');
 }
 async function load(){
  if(state==='checking')return;state='checking';notice('');render();
  try{api=await session();if(api){const rows=await api.request('nardino_card_player_profiles?select=username&user_id=eq.'+encodeURIComponent(api.user.id));if(!rows?.length)api=null;}state=api?'ready':'signin';}
  catch{api=null;state='failed';notice(loc('Could not check your account.','بررسی حساب انجام نشد.'));}finally{render();}
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||created||state==='checking')return;
  if(state==='signin'){onSignIn();return;}if(state!=='ready'){await load();return;}
  const now=mode==='now',start=now?null:new Date(input.value);
  if(!now&&(!bookingOptions({points,style,cube,autoRoll,start})||+start<=Date.now()+5*60000)){notice(loc('Choose a start more than 5 minutes away, within 90 days.','شروع باید بیش از پنج دقیقه و حداکثر ۹۰ روز بعد باشد.'));input.focus();return;}
  const body={p_start:now?null:start.toISOString(),p_length:LENGTHS[points],p_style:style,p_doubling:style==='modern'&&cube,p_auto_roll:Boolean(autoRoll),p_play_now:now};
  const picked=inviteRoles.filter(r=>UUID.test(r.select.value)).map(r=>({role:r.role,user:r.select.value}));
  if(new Set(picked.map(r=>r.user)).size<picked.length){notice(loc('Choose different people for opponent and spectator.','حریف و تماشاچی باید دو نفر متفاوت باشند.'));return;}
  busy=true;notice('');render();try{
   const id=await api.rpc('book_private_v3',{...body,p_opponent:picked.find(r=>r.role==='opponent')?.user||null,p_spectator:picked.find(r=>r.role==='spectator')?.user||null});
   if(typeof id!=='string'||!UUID.test(id))throw new Error('Unexpected booking result');
   created=true;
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
   const config={...body,local_requested_at:new Date().toISOString()};if(active())onCreated(id,failed,player,config);else pendingBooking={id,failed,player,config};
  }catch(error){if(error.message==='NARDINO_PRIVATE_OPPONENT_OFFLINE'){presence='offline';notice(loc('Your friend is no longer online. Schedule instead.','دوستت دیگر آنلاین نیست. بازی را زمان‌دار کن.'));}else notice(error.message==='NARDINO_ROOM_ADULT_REQUIRED'?loc('Check your account eligibility.','شرایط حساب بازیکن را بررسی کن.'):loc('Could not create the room. Try again.','اتاق ساخته نشد. دوباره تلاش کن.'));}
  finally{busy=false;render();}
 };
 return {form,actions,open(){if(pendingBooking){const {id,failed,player,config}=pendingBooking;pendingBooking=null;onCreated(id,failed,player,config);return;}if(created){created=false;for(const {select,button} of inviteRoles){select.value='';select.hidden=true;button.setAttribute('aria-expanded','false');}mode='now';input.value='';presence='';presenceFor='';}notice('');render();if(!api)void load();else void checkPresence();}};
}
