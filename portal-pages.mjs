import {renderFriends} from './friends.mjs?v=552';
import {pageShareURL} from './brand-component.mjs?v=support-categories-2';
import {l,element,action,row} from './practice-ui.mjs';
import {accountURL,sendSupport,verifiedSession} from './portal-session.mjs';

import {friendRPC} from './player-friends.mjs';
import {renderCategorizedSupport} from './support-composer.mjs?v=1';

const root=document.getElementById('feedbackMessage')??document.getElementById('portalPage');
const page=root.dataset.page??'feedback';
const params=new URLSearchParams(location.search);

const link=(text,href)=>Object.assign(element('a',text,'portal-action'),{href});
const choices=items=>row('portal-links',...items.map(([text,href])=>link(text,href)));
const text=(en,fa)=>element('p',l(en,fa));
function status(){
 const node=element('p');node.setAttribute('role','status');return node;
}
async function copy(value,node){
 try{await navigator.clipboard.writeText(value);node.textContent=l('Copied','کپی شد');}
 catch{node.textContent=value;}
}
const validToken=token=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token||'');
async function referral(notice){
 const token=params.get('invite');
 if(validToken(token)){
  const inviteURL=accountURL(location.pathname+location.search);
  root.replaceChildren(text('A friend invited you to NARDINO. If you register using this link, the inviter will be notified of your username.','یکی از دوستانت تو را به ناردینو دعوت کرده. با ثبت‌نام از این لینک، نام کاربری‌ات در اعلان به دعوت‌کننده نشان داده می‌شود.'),
   choices([[l('Register with this invitation','ثبت‌نام با این دعوت'),inviteURL],
   [l('Register without invitation','ثبت‌نام بدون دعوت'),accountURL(new URL('./index.html?menu=1',import.meta.url).pathname+'?menu=1')]]),
   link(l('Open NARDINO','ورود به ناردینو'),'./index.html?menu=1'));
  return;
 }
 let session, failed=false;
 try{
  session=await verifiedSession();
  if(!notice.isConnected)return;
  if(session){
   const personal=await friendRPC(session,'nardino_create_registration_share_link');
   if(!validToken(personal))throw new Error('Invalid personal link');
   const url=new URL('./share.html',import.meta.url);url.searchParams.set('invite',personal);
   renderShareActions(url.href,notice,true);return;
  }
 }catch{failed=true;}
 if(!notice.isConnected)return;
 renderShareActions(null,notice,true);
 notice.textContent=failed?l('Personal invite unavailable. This public link does not notify you of sign-ups.','لینک شخصی در دسترس نیست. این لینک عمومی اعلان ثبت‌نام نمی‌فرستد.'):
   l('Sign in to get a personal link that notifies you of new registrations.','برای لینک شخصی با اعلان ثبت‌نام، وارد حساب شو.');
}
function share(){
 const notice=status();
 notice.textContent=l('Preparing share link…','در حال آماده کردن لینک اشتراک…');
 root.append(notice);
 void referral(notice);
}
const shareIcons={
 via:'<path d="M12 15V3m-4 4 4-4 4 4M7 10H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2"/>',
 email:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 facebook:'<path fill="currentColor" stroke="none" d="M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1a21 21 0 0 0-2.5-.1c-2.6 0-4.4 1.6-4.4 4.5v2.1H7v3.2h2.8V21z"/>',
 whatsapp:'<path d="M20.5 11.7a8.4 8.4 0 0 1-12.2 7.5L4 20.4l1.1-4.1a8.4 8.4 0 1 1 15.4-4.6Z"/><path d="M9 8.2c-.3.1-.6.4-.7.8-.4 1.2.7 2.9 1.9 4 1.5 1.4 3.2 2.2 4.3 1.7.4-.2.7-.6.7-1l-1.6-.9-.7.7c-1.2-.5-2.2-1.5-2.7-2.7l.6-.7-.8-1.8z"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/>'
};
function shareTile(name,label,hrefOrAction){
 const tile=typeof hrefOrAction==='string'?link('',hrefOrAction):action('',hrefOrAction);
 tile.classList.add('share-tile');tile.dataset.shareAction=name;
 const icon=element('span','','share-tile-icon');
 icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shareIcons[name]+'</svg>';
 const caption=element('span',label,'share-tile-label');
 tile.append(icon,caption);return tile;
}
function renderShareActions(personal,notice,replace=false){
 const home=personal||pageShareURL(new URL('./index.html',import.meta.url));
 if(replace){if(!notice.isConnected)return;root.replaceChildren();}
 const actions=row('portal-actions share-actions',
  shareTile('via',l('Share via…','اشتراک‌گذاری از طریق…'),async()=>{
   if(typeof navigator.share!=='function'){await copy(home,notice);return;}
   try{await navigator.share({title:'NARDINO',url:home});}
   catch(error){if(error.name!=='AbortError')await copy(home,notice);}
  }),
  shareTile('email',l('Email','ایمیل'),'mailto:?subject=NARDINO&body='+encodeURIComponent(home)),
  shareTile('facebook',l('Facebook','فیسبوک'),'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(home)),
  shareTile('whatsapp',l('WhatsApp','واتس‌اپ'),'https://wa.me/?text='+encodeURIComponent(home)),
  shareTile('copy',l('Copy link','کپی لینک'),()=>copy(home,notice)));
 actions.dataset.palette=params.get('shareStyle')==='brand'?'brand':'gold';
 actions.dir=l('ltr','rtl');root.append(actions,notice);
}
function field(form,label,tag,name){
 const wrapper=element('label');
 const input=element(tag);input.name=name;input.required=true;
 wrapper.append(element('span',label),input);form.append(wrapper);return input;
}
let disposeFriends;
function contacts(){disposeFriends?.();disposeFriends=renderFriends(root);}

function messageForm(){
 const isFeedback=page==='feedback';
 const key='nardino-draft:'+page;
 const singleSend=page==='contact'||isFeedback;
 let draft={};
 try{draft=JSON.parse(localStorage.getItem(key)??'{}');}catch{}
 const form=element('form','','portal-fields');
 const subject=field(form,l('Subject','موضوع'),'input','subject');subject.maxLength=120;subject.value=draft.subject??'';
 const message=field(form,isFeedback?l('Your feedback','بازخورد شما'):l('Your message','پیام شما'),'textarea','message');
 message.maxLength=3000;message.value=draft.message??'';
 const notice=status();
 const save=element('button',l('Save draft','ذخیرهٔ پیش‌نویس'),'portal-action');save.type='submit';
 const send=element('button',singleSend?l('Send','ارسال'):l('Send message','ارسال پیام'),'portal-action');send.type='submit';
 const buttons=row(singleSend?'portal-actions contact-actions':'portal-actions',send);
 if(!singleSend)buttons.append(save,action(l('Copy message','کپی پیام'),()=>copy([subject.value,message.value].join('\n\n'),notice)));
 form.append(buttons);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(send.disabled)return;
  if(!singleSend)try{localStorage.setItem(key,JSON.stringify({subject:subject.value,message:message.value}));}catch{}
  if(event.submitter===save){notice.textContent=l('Draft saved on this device.','پیش‌نویس روی این دستگاه ذخیره شد.');return;}
  send.disabled=true;
  try{
   const submitted=await sendSupport(page,subject.value.trim(),message.value.trim());
   if(!submitted){location.assign(accountURL(location.pathname));return;}
   form.reset();subject.value='';message.value='';try{localStorage.removeItem(key);}catch{}
   notice.textContent=l('Message received.','پیام دریافت شد.');
  }catch{notice.textContent=singleSend?l('Could not send. Your message is still here.','ارسال نشد. متن پیام هنوز اینجاست.'):l('Could not send. Your draft was saved.','ارسال انجام نشد. پیش‌نویس ذخیره شد.');}
  finally{send.disabled=false;}
 };
 root.append(form,notice);
}
let contactComposer;
function render(){
 if(page==='contact'){if(contactComposer)contactComposer.render();else contactComposer=renderCategorizedSupport(root,{context:()=> 'contact'});return;}
 root.replaceChildren();
 if(page==='share')share();
 else if(page==='contacts')contacts();
 else messageForm();
}
render();
document.addEventListener('languagechange',render);