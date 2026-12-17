import {setupFriendlyPush} from './friendly-push.mjs';
import {local} from '../backgammon-shell.mjs?v=rtl-fix';
import {accountURL} from '../portal-session.mjs';
import {friendlySession} from './friendly-api.mjs';
const root=document.querySelector('#cards'),notice=document.querySelector('#notice');
const booking=new URLSearchParams(location.search).get('booking');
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
function render(){
 document.querySelector('#heading').textContent=local('Invitations','دعوت‌ها');
 if(!api){
  root.replaceChildren(href(local('Sign in or register','ورود یا ثبت‌نام'),accountURL(location.pathname+location.search)));
  return;
 }
 const cards=rows.map(item=>{
  const title=item.host+' · '+item.opponent;
  const card=node('section','','bg-panel');card.append(node('h2',title));
  card.append(node('p',item.role==='viewer'
   ?local(item.host+' invited you to watch this private match.',item.host+' شما را به تماشای این بازی خصوصی دعوت کرده است.')
   :item.role==='opponent'?local(item.host+' invited you to play a private match.',item.host+' شما را به بازی خصوصی دعوت کرده است.')
   :local('Your private match invitations were sent to the selected accounts.','دعوت‌نامهٔ بازی خصوصی به حساب‌های انتخاب‌شده فرستاده شد.')));
  card.append(node('p',date(item.starts_at)+ ' · '+item.length.split(':')[0]+local(' points',' امتیاز')));
  card.append(node('p',item.amount?local('Demo amount · USD $','مبلغ آزمایشی · دلار آمریکا ')+item.amount:
   local('Free · $0','رایگان · صفر دلار')));
  if(item.role==='host'&&!item.expired&&!item.finished&&!item.amount){
   const shareBox=node('div','');if(booking)shareBox.id='share-spectator';
   const makeLink=action(local('Share Room Link','اشتراک لینک اتاق'),async()=>{
    const token=await api.request('rpc/nardino_create_friendly_watch_link',{p_booking:item.id});
    if(!token)throw new Error(local('Could not create the spectator link.','ساخت لینک تماشاچی انجام نشد.'));
    const url=new URL('./watch.html',location.href);
    url.search=new URLSearchParams({spectate:token,lang:document.documentElement.lang});
    const input=node('input','');input.type='url';input.readOnly=true;input.value=url.href;
    input.setAttribute('aria-label',local('Spectator link','لینک تماشاچی'));input.style.width='100%';
    const copyButton=action(local('Copy link','کپی لینک'),async()=>{
     try{await navigator.clipboard.writeText(url.href);notice.textContent=local('Spectator link copied.','لینک تماشاچی کپی شد.');}
     catch{input.focus();input.select();}
    });
    shareBox.replaceChildren(node('p',local('Watch only. Viewers must register or sign in.','فقط تماشا؛ تماشاچی باید ثبت‌نام کند یا وارد حسابش شود.')),input,copyButton);
    if(navigator.share)shareBox.append(action(local('Share…','اشتراک…'),async()=>{
     try{await navigator.share({title:'NARDINO',url:url.href});}catch(error){if(error.name!=='AbortError')throw error;}
    }));
    // Keep the ready link when polling changes check-in state.
    readyShares.set(item.id,shareBox);
   });
   shareBox.append(makeLink);
   card.append(readyShares.get(item.id)||shareBox);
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
  if(!booking)card.append(href(local('Invitation details','جزئیات دعوت'),'./friendly-invitations.html?'+new URLSearchParams({booking:item.id,lang:document.documentElement.lang})));
  return card;
 });
 if(!cards.length)cards.push(node('p',booking?local('Invitation unavailable for this account.','این دعوت‌نامه برای این حساب در دسترس نیست.'):
  local('No invitations yet.','هنوز دعوتی نداری.')));
 root.replaceChildren(...cards);
 if(location.hash==='#share-spectator')requestAnimationFrame(()=>document.getElementById('share-spectator')?.scrollIntoView({block:'nearest'}));
}
async function refresh(force=false){
 if(!api||(!force&&(refreshing||busy||document.hidden)))return;
 refreshing=true;
 try{
  let next=await api.rpc('invitations',{p_booking:booking});
  const due=next.filter(item=>item.accepted&&!item.expired&&!item.room&&Date.parse(item.starts_at)<=Date.now());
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
 if(api){void setupFriendlyPush(api);await refresh(true);}else render();
}catch(error){notice.textContent=error.message;}
setInterval(()=>refresh().catch(()=>{}),4000);
addEventListener('focus',()=>refresh().catch(()=>{}));
