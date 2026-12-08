import {renderFriends} from './friends.mjs';
import {pageShareURL} from './brand-component.mjs?v=rtl-fix';
import {l,element,action,row} from './practice-ui.mjs';
import {accountURL,sendSupport} from './portal-session.mjs';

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
function share(){
 const source=document.referrer&&new URL(document.referrer).origin===location.origin?document.referrer:location.origin;
 const home=pageShareURL(source);
 const notice=status();
 const actions=row('portal-actions',link(l('Email','ایمیل'),'mailto:?subject=NARDINO&body='+encodeURIComponent(home)),
  link('Facebook','https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(home)),
  action(l('Copy link','کپی لینک'),()=>copy(home,notice)));
 if(navigator.share)actions.prepend(action(l('Share via…','اشتراک از طریق…'),async()=>{
  try{await navigator.share({title:'NARDINO',url:home});}catch(error){if(error.name!=='AbortError')await copy(home,notice);}
 }));
 root.append(actions,text('For Instagram, choose it from your device’s share menu if offered, or paste the copied link into a message.',
  'برای اینستاگرام، اگر در منوی اشتراک دستگاه نمایش داده شد آن را انتخاب کن یا لینک را در پیام بچسبان.'),notice);
}
function field(form,label,tag,name){
 const wrapper=element('label');
 const input=element(tag);input.name=name;input.required=true;
 wrapper.append(element('span',label),input);form.append(wrapper);return input;
}
function contacts(){void renderFriends(root);}

function messageForm(){
 const isFeedback=page==='feedback';
 const key='nardino-draft:'+page;
 let draft={};
 try{draft=JSON.parse(localStorage.getItem(key)??'{}');}catch{}
 const form=element('form','','portal-fields');
 const subject=field(form,l('Subject','موضوع'),'input','subject');subject.maxLength=120;subject.value=draft.subject??'';
 const message=field(form,isFeedback?l('Your feedback','بازخورد شما'):l('Your message','پیام شما'),'textarea','message');
 message.maxLength=3000;message.value=draft.message??'';
 const notice=status();
 const save=element('button',l('Save draft','ذخیرهٔ پیش‌نویس'),'portal-action');save.type='submit';
 const send=element('button',l('Send message','ارسال پیام'),'portal-action');send.type='submit';
 form.append(row('portal-actions',send,save,action(l('Copy message','کپی پیام'),()=>copy([subject.value,message.value].join('\n\n'),notice))));
 form.onsubmit=async event=>{
  event.preventDefault();
  if(send.disabled)return;
  localStorage.setItem(key,JSON.stringify({subject:subject.value,message:message.value}));
  if(event.submitter===save){notice.textContent=l('Draft saved on this device.','پیش‌نویس روی این دستگاه ذخیره شد.');return;}
  send.disabled=true;
  try{
   const submitted=await sendSupport(page,subject.value.trim(),message.value.trim());
   if(!submitted){location.assign(accountURL(location.pathname));return;}
   form.reset();subject.value='';message.value='';localStorage.removeItem(key);
   notice.textContent=l('Message received.','پیام دریافت شد.');
  }catch{notice.textContent=l('Could not send. Your draft was saved.','ارسال انجام نشد. پیش‌نویس ذخیره شد.');}
  finally{send.disabled=false;}
 };
 root.append(form,notice);
}
function render(){
 root.replaceChildren();
 if(page==='share')share();
 else if(page==='contacts')contacts();
 else messageForm();
}
render();
document.addEventListener('languagechange',render);
