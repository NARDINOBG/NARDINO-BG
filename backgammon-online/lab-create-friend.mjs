import {setGoldSwitch} from '../backgammon-play/lab-switch.mjs?v=218';
import {friendlySession} from './friendly-api.mjs';
import {trackPrivateStart} from '../private-schedule.mjs?v=1';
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
 const dateLabel=el('label','lab-friend-date');dateLabel.append(el('span','',loc('Start · Local time','شروع · ساعت محلی')));
 const input=el('input');input.type='datetime-local';input.required=true;dateLabel.append(input);
 const schedule=trackPrivateStart(input),actions=el('div','lab-friend-actions'),submit=el('button','lab-friend-submit');submit.type='submit';actions.append(submit);
 form.append(el('h2','lab-friend-heading',loc('Create Room','ساخت اتاق')),length.group,rules.group,rolls.group,doubles.group,dateLabel,status,actions);
 function render(){
  for(const p of [length,rules,doubles,rolls])p.render();input.disabled=busy;
  submit.disabled=busy||state==='checking'||created;
  submit.textContent=busy?loc('Creating…','در حال ساخت…'):state==='signin'?loc('Sign in to create','ورود برای ساخت اتاق'):state==='failed'?loc('Try again','تلاش دوباره'):state==='checking'?loc('Checking account…','بررسی حساب…'):loc('Create Room','ساخت اتاق');
 }
 async function load(){
  if(state==='checking')return;state='checking';notice('');render();
  try{api=await session();if(api){const rows=await api.request('nardino_card_player_profiles?select=username&user_id=eq.'+encodeURIComponent(api.user.id));if(!rows?.length)api=null;}state=api?'ready':'signin';}
  catch{api=null;state='failed';notice(loc('Could not check your account.','بررسی حساب انجام نشد.'));}finally{render();}
 }
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||created||state==='checking')return;
  if(state==='signin'){onSignIn();return;}if(state!=='ready'){await load();return;}
  const body=bookingOptions({points,style,cube,autoRoll,start:schedule.submitted()});
  if(!body){notice(loc('Choose a future time within 90 days.','زمانی در ۹۰ روز آینده انتخاب کن.'));input.focus();return;}
  busy=true;notice('');render();try{
   const id=await api.rpc(style==='traditional'?'book_link_v2':'book_link_v1',body);
   if(typeof id!=='string'||!UUID.test(id))throw new Error('Unexpected booking result');
   created=true;if(active())onCreated(id);else pendingBooking=id;
  }catch(error){notice(error.message==='NARDINO_ROOM_ADULT_REQUIRED'?loc('Check your account eligibility.','شرایط حساب بازیکن را بررسی کن.'):loc('Could not create the room. Try again.','اتاق ساخته نشد. دوباره تلاش کن.'));}
  finally{busy=false;render();}
 };
 return {form,actions,open(){if(pendingBooking){const id=pendingBooking;pendingBooking=null;onCreated(id);return;}if(created){created=false;schedule.suggest(true);}else schedule.suggest();notice('');render();if(!api)void load();}};
}
