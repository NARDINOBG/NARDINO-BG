import {origin,key} from './nardino-auth-config.mjs';
import {verifiedSession,accountURL} from './portal-session.mjs';
import {l,element,action,row} from './practice-ui.mjs';
import {languages} from './academy-locales.mjs';

const root=document.querySelector('#portalPage');
const areas={home:['Main Menu','منوی اصلی'],backgammon:['Backgammon','تخته‌نرد'],hokm:['Hokm','حکم'],shelem:['Shelem','شلم'],blackjack:['Blackjack','بلک‌جک'],poker:['Poker','پوکر'],rooms:['Online rooms','اتاق‌های آنلاین'],account:['Account','حساب'],contacts:['Contact List','دوستان'],articles:['Articles','مقالات'],learning:['Learning and Rules','آموزش و قوانین'],contact:['Contact Us','تماس با ما'],feedback:['Feedback','بازخورد'],share:['Share','اشتراک'],design:['Design','طراحی'],navigation:['Navigation','مسیریابی']};
const ratings=[['Site content','محتوای سایت'],['Site speed','سرعت سایت'],['Game speed','سرعت بازی‌ها'],['Game selection','تنوع بازی‌ها'],['Ease of opening games','دسترسی آسان به بازی‌ها'],['Interactive features','امکانات تعاملی'],['Visual design','طراحی بصری'],['Mobile usability','کار با موبایل'],['Learning material','کیفیت آموزش'],['Online rooms','اتاق‌های آنلاین']];
async function api(path,token,body,prefer){
 const headers={apikey:key};
 if(token)headers.Authorization='Bearer '+token;
 if(body!==undefined)headers['Content-Type']='application/json';
 if(prefer)headers.Prefer=prefer;
 const res=await fetch(origin+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body)});
 if(!res.ok)throw Error(l('Request failed. Try again.','درخواست انجام نشد. دوباره امتحان کن.'));
 if(res.status!==204&&res.headers.get('content-type')?.includes('json'))return res.json();
}
const notice=()=>{const p=element('p');p.setAttribute('role','status');return p;};
const link=(label,href)=>Object.assign(element('a',label,'portal-action'),{href});
function input(name,type,tag='input'){
 const node=element(tag);
 node.name=name;
 if(tag==='input')node.type=type;
 return node;
}
function field(label,control){
 const node=element('label');node.append(element('span',label),control);return node;
}
function submit(label){return Object.assign(element('button',label,'portal-action'),{type:'submit'});}
function run(form,button,status,work){
 form.onsubmit=async event=>{
  event.preventDefault();
  if(button.disabled)return;
  button.disabled=true;
  try{await work();}catch(error){status.textContent=error.message;}
  finally{button.disabled=false;}
 };
}
async function score(target){
 try{
  const [summary]=await api('rpc/nardino_feedback_score',null,{});
  target.textContent=Number(summary.responses)
   ? Number(summary.score).toLocaleString(document.documentElement.lang)+' / 100 · '+Number(summary.responses)+' '+l('responses','پاسخ')
   :l('No ratings yet','هنوز امتیازی ثبت نشده');
 }catch{target.textContent=l('Rating temporarily unavailable','امتیاز موقتاً در دسترس نیست');}
}
const starIcon='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m12 2.6 2.9 5.9 6.5.96-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.96L12 2.6Z"/></svg>';
function paintStars(group){
 const rating=Number(group.querySelector('input:checked')?.value||0);
 for(const star of group.querySelectorAll('.feedback-star'))star.toggleAttribute('data-filled',Number(star.firstElementChild.value)<=rating);
}
async function feedback(){
 const overall=notice();
 root.append(row('guide',element('h2',l('Overall site rating','امتیاز کلی سایت')),overall));
 score(overall);
 const form=element('form','','portal-fields');
 const survey=element('fieldset');survey.append(element('legend',l('Which areas stood out to you? Select one or more.','کدام بخش‌ها توجه شما را جلب کردند؟ یک یا چند گزینه انتخاب کن.')));
 const boxes=row('feedback-areas');
 for(const [id,names] of Object.entries(areas)){
  const box=input('areas','checkbox');box.value=id;boxes.append(field(l(...names),box));
 }
 survey.append(boxes);
 const reason=input('reason',null,'textarea');reason.required=true;reason.maxLength=2000;
 const stars=ratings.map((names,index)=>{
  const group=element('fieldset','','feedback-rating');
  group.append(element('legend',l(...names)));
  const scale=row('feedback-stars');
  for(let value=1;value<=5;value++){
   const radio=input('rating'+index,'radio');radio.required=true;radio.value=value;
   const option=element('label','','feedback-star');
   radio.setAttribute('aria-label',l(value+' out of 5 stars',value+' از ۵ ستاره'));
   option.append(radio);option.insertAdjacentHTML('beforeend',starIcon);scale.append(option);
  }
  scale.addEventListener('change',()=>paintStars(group));
  group.append(scale);return group;
 });
 const send=submit(l('Submit survey and rating','ثبت نظرسنجی و امتیاز')), status=notice();
 form.append(survey,field(l('Why did you select these areas?','چرا این بخش‌ها را انتخاب کردی؟'),reason),
  element('h2',l('Rate the site','امتیازدهی به سایت')),
  element('p',l('Each star is worth 20 points. All ten criteria count equally.','هر ستاره ۲۰ امتیاز دارد. وزن هر ده معیار برابر است.')),...stars,send,status);
 root.append(row('guide',form));
 let session;
 try{session=await verifiedSession();}catch{}
 const draftKey='nardino-survey-draft';
 function restore(data){
  if(!data)return;
  for(const box of boxes.querySelectorAll('input'))box.checked=data.areas.includes(box.value);
  reason.value=data.reason;
  stars.forEach((group,i)=>{const radio=group.querySelector('[value="'+Number(data.ratings[i])+'"]');if(radio)radio.checked=true;paintStars(group);});
 }
 try{
  const draft=JSON.parse(sessionStorage.getItem(draftKey)??'null');
  restore(draft??(session?(await api('nardino_feedback?select=areas,reason,ratings&user_id=eq.'+session.user.id,session.token))[0]:null));
 }catch{}
 run(form,send,status,async()=>{
  const selected=[...boxes.querySelectorAll('input:checked')].map(box=>box.value);
  if(!selected.length){status.textContent=l('Choose at least one area.','حداقل یک بخش را انتخاب کن.');return;}
  const data={areas:selected,reason:reason.value.trim(),ratings:stars.map(group=>Number(group.querySelector('input:checked')?.value))};
  sessionStorage.setItem(draftKey,JSON.stringify(data));
  session=await verifiedSession();
  if(!session){location.assign(accountURL('/feedback.html'));return;}
  const query='nardino_feedback?user_id=eq.'+session.user.id;
  const existing=await api(query+'&select=user_id',session.token);
  if(existing.length){
   const response=await fetch(origin+'/rest/v1/'+query,{method:'PATCH',headers:{apikey:key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},body:JSON.stringify({...data,updated_at:new Date().toISOString()})});
   if(!response.ok)throw Error(l('Could not save your rating.','ذخیرهٔ امتیاز انجام نشد.'));
  }else await api('nardino_feedback',session.token,data,'return=minimal');
  sessionStorage.removeItem(draftKey);status.textContent=l('Your rating has been saved.','امتیاز شما ثبت شد.');score(overall);
 });
}
function box(title,...nodes){return row('guide',element('h2',title),...nodes);}
function item(name,value){return element('p',name+' · '+value);}
async function admin(){
 const login=link(l('Sign in to Admin','ورود به مدیریت'),'./account.html?admin=1&return='+encodeURIComponent(new URL('./admin.html',import.meta.url).pathname));
 const session=await verifiedSession();
 if(!session||sessionStorage.getItem('nardino-admin-unlock')!==session.user.id||
  !await api('rpc/nardino_admin_enter',session.token,{})){
  root.append(login,element('p',l('A fresh password sign-in and admin permission are required.','ورود دوباره با رمز و مجوز مدیریت لازم است.')));return;
 }
 const {token}=session;
 const links=row('portal-actions',
  link(l('Messages','پیام‌ها'),'#messages'),link(l('Ratings','امتیازها'),'#ratings'),
  link(l('Library','کتابخانه'),'#editor'),link(l('Personal notifications','اعلان‌های شخصی'),'#account-notices'),link(l('Administrators','مدیران'),'#administrators'),
  action(l('Lock Admin','قفل مدیریت'),()=>{sessionStorage.removeItem('nardino-admin-unlock');location.reload();}));
 root.append(links);
 // The news feed is public; this form delivers exclusively to one verified account.
 const noticeForm=element('form','','portal-fields');
 const recipient=input('recipient','email');recipient.required=true;recipient.autocomplete='off';
 const noticeTitle=input('title','text');noticeTitle.required=true;noticeTitle.maxLength=140;
 const noticeMessage=input('message',null,'textarea');noticeMessage.required=true;noticeMessage.maxLength=3000;
 const sendNotice=submit(l('Send personal notification','ارسال اعلان شخصی')),noticeStatus=notice();
 noticeForm.append(
  element('p',l('Only the selected verified account will receive this notification. It will not appear in public News & Announcements.','فقط حساب تأییدشدهٔ انتخاب‌شده این اعلان را دریافت می‌کند؛ در اخبار و اعلانات عمومی نمایش داده نمی‌شود.')),
  field(l('Recipient account email','ایمیل حساب گیرنده'),recipient),
  field(l('Notification title','عنوان اعلان'),noticeTitle),
  field(l('Message','متن پیام'),noticeMessage),sendNotice,noticeStatus);
 run(noticeForm,sendNotice,noticeStatus,async()=>{
  const email=recipient.value.trim();
  if(!confirm(l('Send this notification only to ','این اعلان فقط برای این حساب ارسال شود؟ ')+email+'?'))return;
  const sent=await api('rpc/nardino_admin_send_account_notice',token,{recipient_email:email,notice_title:noticeTitle.value.trim(),notice_message:noticeMessage.value.trim()});
  if(sent){noticeForm.reset();noticeStatus.textContent=l('Personal notification delivered.','اعلان شخصی ارسال شد.');}
  else noticeStatus.textContent=l('No verified account has that email.','حساب تأییدشده‌ای با این ایمیل پیدا نشد.');
 });
 const noticeBox=box(l('Personal notifications','اعلان‌های شخصی'),noticeForm);
 noticeBox.id='account-notices';root.append(noticeBox);
 const [messages,responses,admins]=await Promise.all([
  api('nardino_support_messages?select=category,subject,message,created_at&order=created_at.desc&limit=100',token),
  api('nardino_feedback?select=areas,reason,ratings,updated_at&order=updated_at.desc&limit=100',token),
  api('nardino_admins?select=user_id,email,role,added_at&order=added_at',token)
 ]);
 const inbox=box(l('Messages','پیام‌ها'),...messages.map(m=>box((m.category==='feedback'?l('Feedback','بازخورد'):l('Contact','تماس'))+' · '+m.subject,element('p',m.message),element('small',new Date(m.created_at).toLocaleString()))));
 inbox.id='messages';root.append(inbox);
 const overall=notice();
 const survey=box(l('Ratings and surveys','امتیازها و نظرسنجی'),overall,...responses.map(r=>box(r.areas.map(id=>l(...areas[id])).join(' · '),element('p',r.reason),...r.ratings.map((value,i)=>item(l(...ratings[i]),value+' / 5')))));
 survey.id='ratings';root.append(survey);score(overall);
 const editor=element('form','','portal-fields');
 function select(label,items){
  const fieldNode=element('select');
  for(const [id,description] of items)fieldNode.append(Object.assign(element('option',description),{value:id}));
  editor.append(field(label,fieldNode));return fieldNode;
 }
 const section=select(l('Section','بخش'),[['articles',l('Articles','مقالات')],['learning',l('Learning and Rules','آموزش و قوانین')]]);
 const game=select(l('Game','بازی'),['backgammon','hokm','shelem','blackjack','poker'].map(id=>[id,l(...areas[id])]));
 const language=select(l('Language','زبان'),Object.entries(languages));
 const note=input('note',null,'textarea');note.maxLength=12000;
 const editStatus=notice(),save=submit(l('Publish note','انتشار یادداشت'));
 const page=()=>[section.value,game.value,language.value].join(':');
 async function load(){
  const selected=page();
  const result=await api('nardino_academy_notes?select=note&page=eq.'+selected,token);
  if(selected===page())note.value=result[0]?.note??'';
 }
 for(const control of [section,game,language])control.onchange=()=>load().catch(error=>{editStatus.textContent=error.message;});
 editor.append(field(l('Public note for this library page','یادداشت عمومی این صفحهٔ کتابخانه'),note),save,editStatus);
 run(editor,save,editStatus,async()=>{
  await api('nardino_academy_notes?on_conflict=page',token,{page:page(),note:note.value},'resolution=merge-duplicates,return=minimal');editStatus.textContent=l('Published.','منتشر شد.');
 });
 const editBox=box(l('Library notes','یادداشت‌های کتابخانه'),editor);editBox.id='editor';root.append(editBox);await load();
 const adminsForm=element('form','','portal-fields');
 const email=input('email','email');email.required=true;
 const add=submit(l('Add administrator','افزودن مدیر')),adminStatus=notice(),list=element('ul');
 list.append(...admins.map(({email,role})=>element('li',email+' · '+(role==='super_admin'?'Super Admin':'Admin'))));
 adminsForm.append(field(l('Verified account email','ایمیل حساب تأییدشده'),email),add,adminStatus);
 run(adminsForm,add,adminStatus,async()=>{
  const added=await api('rpc/nardino_admin_add',token,{email_address:email.value.trim()});
  if(added)location.reload();
  else adminStatus.textContent=l('No verified account has that email.','حساب تأییدشده‌ای با این ایمیل پیدا نشد.');
 });
 const roles=box(l('Administrators','مدیران'),list,...(admins.some(a=>a.user_id===session.user.id&&a.role==='super_admin')?[adminsForm]:[]));roles.id='administrators';root.append(roles);
}
if(root.dataset.page==='admin'){
 try{await admin();}catch(error){root.append(element('p',error.message));}
}else await feedback();
