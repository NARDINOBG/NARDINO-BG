import {origin,key} from './nardino-auth-config.mjs';
import {verifiedAdminSession,adminSessionKey,accountURL} from './portal-session.mjs?v=player-session-1';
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
function box(title,...nodes){return row('guide',element('h2',title),...nodes);}
function item(name,value){return element('p',name+' · '+value);}
async function admin(){
 const login=link(l('Sign in to Admin','ورود به مدیریت'),'./account.html?admin=1&return='+encodeURIComponent(new URL('./admin.html',import.meta.url).pathname));
 const session=await verifiedAdminSession();
 if(!session||sessionStorage.getItem('nardino-admin-unlock')!==session.user.id||
  !await api('rpc/nardino_admin_enter',session.token,{})){
  root.append(login,element('p',l('A fresh password sign-in and admin permission are required.','ورود دوباره با رمز و مجوز مدیریت لازم است.')));return;
 }
 const {token}=session;
 const toolbar=row('admin-toolbar');
 const overview=row('admin-overview');overview.setAttribute('aria-label',l('Dashboard overview','خلاصهٔ پنل'));
 const links=row('portal-actions admin-actions',
  link(l('Analytics','آمار سایت'),'#admin-analytics'),
  link(l('Backgammon tournaments','تورنمنت‌های تخته‌نرد'),'./backgammon-online/tournament-program-admin.html'),
  link(l('Messages','پیام‌ها'),'#messages'),link(l('Ratings','امتیازها'),'#ratings'),
  link(l('Library','کتابخانه'),'#editor'),link(l('Personal notifications','اعلان‌های شخصی'),'#account-notices'),link(l('Administrators','مدیران'),'#administrators'),
  action(l('Lock Admin','قفل مدیریت'),()=>{sessionStorage.removeItem('nardino-admin-unlock');sessionStorage.removeItem(adminSessionKey);location.reload();}));
 toolbar.append(element('p',l('Signed in · Admin access','ورود انجام شده · دسترسی مدیریت'),'admin-session-label'),links);
 root.append(toolbar,overview);
 const analyticsHost=row('admin-analytics-host');
 root.append(analyticsHost);
 void import('./admin-analytics.mjs?v=758').then(({mountAdminAnalytics})=>{
  mountAdminAnalytics(analyticsHost,{api,token,l});
 }).catch(()=>{
  const unavailable=box(l('Analytics unavailable','آمار در دسترس نیست'),
    element('p',l('The analytics module could not be loaded.','بارگذاری ماژول آمار انجام نشد.')));
  unavailable.id='admin-analytics';analyticsHost.append(unavailable);
 });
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
 const counts=[['Messages','پیام‌های اخیر',messages.length,'#messages'],['Survey responses','نظرسنجی‌های اخیر',responses.length,'#ratings'],['Administrators','مدیران',admins.length,'#administrators']];
 for(const [en,fa,num,href] of counts){
  const card=Object.assign(element('a','','admin-count'),{href});
  card.append(element('span',l(en,fa)),element('strong',Intl.NumberFormat(document.documentElement.lang).format(num)));
  overview.append(card);
 }
 const inbox=box(l('Messages','پیام‌ها'),...(messages.length?[]:[element('p',l('No messages yet.','هنوز پیامی ثبت نشده.'))]),...messages.map(m=>box((m.category==='feedback'?l('Feedback','بازخورد'):l('Contact','تماس'))+' · '+m.subject,element('p',m.message),element('small',new Date(m.created_at).toLocaleString()))));
 inbox.id='messages';
 if(messages.length){
  const search=input('message-search','search');search.placeholder=l('Search recent messages','جست‌وجو در پیام‌های اخیر');
  const entries=[...inbox.children].slice(1);
  search.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase();entries.forEach(e=>{e.hidden=!!q&&!e.textContent.toLocaleLowerCase().includes(q);});});
  inbox.insertBefore(field(l('Search messages','جست‌وجوی پیام‌ها'),search),inbox.children[1]);
 }
 root.append(inbox);
 const overall=notice();
 const survey=box(l('Ratings and surveys','امتیازها و نظرسنجی'),overall,...responses.map(r=>box((r.areas??[]).map(id=>areas[id]?l(...areas[id]):String(id)).join(' · '),element('p',r.reason),...(r.ratings??[]).slice(0,ratings.length).map((value,i)=>item(l(...ratings[i]),value+' / 5')))));
 survey.id='ratings';root.append(survey);score(overall);
 const editor=element('form','','portal-fields');
 function select(label,items){
  const fieldNode=element('select');
  for(const [id,description] of items)fieldNode.append(Object.assign(element('option',description),{value:id}));
  editor.append(field(label,fieldNode));return fieldNode;
 }
 const section=select(l('Section','بخش'),[['articles',l('Articles','مقالات')],['learning',l('Learning and Rules','آموزش و قوانین')]]);

 const title=input('title','text');title.maxLength=200;title.dir='auto';
 const note=input('note',null,'textarea');note.maxLength=4000;note.dir='auto';
 const editStatus=notice(),save=submit(l('Publish in all 11 languages','انتشار در هر ۱۱ زبان'));
 const page=()=>[section.value,'backgammon'].join(':');
 let generation=0,loadedText='',loadedTitle='',loadedLanguage=null,requestId=null,requestDraft='';
 async function load(){
  const current=++generation,selected=page();save.disabled=true;note.disabled=true;title.disabled=true;editStatus.textContent='';
  try{
   title.maxLength=section.value==='news'?140:200;note.maxLength=section.value==='news'?3000:4000;
   if(section.value==='news'){title.value='';note.value='';loadedTitle='';loadedText='';loadedLanguage=null;requestId=null;requestDraft='';editStatus.textContent=l('New public announcement; publishing creates a new item in News & Announcements.','اعلان عمومی جدید؛ انتشار یک خبر جدید در بخش اخبار ایجاد می‌کند.');return;}
   const original=await api('rpc/nardino_note_source',token,{p_page:selected});
   if(current!==generation)return;
   if(original){note.value=original.text??'';title.value=original.title??'';loadedLanguage=original.source??null;}
   else{
    const locale=Object.hasOwn(languages,document.documentElement.lang)?document.documentElement.lang:'en';
    const result=await api('nardino_academy_notes?select=title,note&page=eq.'+encodeURIComponent(selected+':'+locale),token);
    if(current!==generation)return;
    note.value=result?.[0]?.note??'';title.value=result?.[0]?.title??'';loadedLanguage=result?.[0]?locale:null;
    if(note.value)editStatus.textContent=l('Existing legacy note loaded as draft. Previous notes will be archived.','یادداشت قدیمی به‌عنوان پیش‌نویس بارگیری شد؛ نسخه‌های قبلی بایگانی می‌شوند.');
   }
   loadedText=note.value;loadedTitle=title.value;requestId=null;requestDraft='';
  }finally{if(current===generation){note.disabled=false;title.disabled=false;save.disabled=false;}}
 }
 for(const control of [section])control.onchange=()=>load().catch(()=>{save.disabled=true;editStatus.textContent=l('Could not load note.','یادداشت بارگیری نشد.');});
 editor.append(field(l('Title','عنوان'),title),field(l('Body (4,000 characters maximum)','یادداشت عمومی کتابخانه را یک‌بار بنویس (حداکثر ۴۰۰۰ نویسه)'),note),
  element('small',l('Publish sends this public note only to the configured Google translation service. All 11 versions must succeed before any change is visible; no private account information.','انتشار، فقط همین یادداشت عمومی را به سرویس ترجمهٔ گوگل می‌فرستد. همهٔ ۱۱ نسخه باید موفق شوند؛ اطلاعات خصوصی حساب ارسال نمی‌شود.')),save,editStatus);
 run(editor,save,editStatus,async()=>{
  const selected=page(),text=note.value.trim(),heading=title.value.trim(),source=text===loadedText&&heading===loadedTitle?loadedLanguage:null;
  if(Boolean(heading)!==Boolean(text)){editStatus.textContent=l('Enter both title and body, or clear both.','عنوان و متن را هر دو وارد کن، یا هر دو را پاک کن.');return;}
  if(selected.startsWith('news:')&&(!heading||!text)){editStatus.textContent=l('News requires title and body.','خبر به عنوان و متن نیاز دارد.');return;}
  if(selected.startsWith('news:')&&!confirm(l('Publish this public announcement to News & Announcements?','این اعلان عمومی در بخش اخبار منتشر شود؟')))return;
  const draft=JSON.stringify([selected,heading,text,source]);
  if(draft!==requestDraft||!requestId){requestDraft=draft;requestId=crypto.randomUUID();}
  editStatus.textContent=l('Translating and publishing all 11 versions…','در حال ترجمه و انتشار هر ۱۱ نسخه…');
  const response=await fetch(origin+'/functions/v1/nardino-library-translate',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({id:requestId,page:selected,title:heading,text,source})});
  const result=await response.json().catch(()=>null);
  if(result?.state==='published'){editStatus.textContent=l('Published in all 11 languages.','در هر ۱۱ زبان منتشر شد.');if(selected.startsWith('news:')){title.value='';note.value='';requestId=null;requestDraft='';}return;}
  if(result?.state==='pending'){editStatus.textContent=l('Publication still pending. Press Publish later to check the same request.','انتشار در حال انجام است؛ بعداً همان درخواست را دوباره بررسی کن.');return;}
  if(result?.state==='failed')requestId=null;
  editStatus.textContent=l('Publication not confirmed; previous public versions stay unchanged if translation failed. Retry to check the request.','انتشار تأیید نشد؛ اگر ترجمه ناموفق باشد نسخه‌های قبلی تغییر نمی‌کنند. دوباره تلاش کن.');
 });
 const providerTest=element('button',l('Test translation connection','آزمایش اتصال مترجم'));providerTest.type='button';
 const providerStatus=notice();let probeId=null;
 providerTest.onclick=async()=>{
  providerTest.disabled=true;providerStatus.textContent=l('Testing only a fixed sample; no note is published…','فقط یک متن آزمایشی ثابت بررسی می‌شود؛ یادداشتی منتشر نمی‌شود…');
  try{
   probeId??=crypto.randomUUID();
   const response=await fetch(origin+'/functions/v1/nardino-library-translate',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'probe',id:probeId})});
   const result=await response.json().catch(()=>null);
   if(result?.state==='passed'&&result.languages===11){providerStatus.textContent=l('Connection verified for all 11 languages. No note published.','اتصال برای هر ۱۱ زبان تأیید شد. هیچ یادداشتی منتشر نشد.');}
   else if(result?.state==='pending'){providerStatus.textContent=l('Probe pending. Tap again to check the same request.','آزمایش در حال انجام است. برای بررسی همان درخواست دوباره بزن.');}
   else{if(result?.state==='failed')probeId=null;providerStatus.textContent=l('Connection not verified. Check secret, quota, or admin login.','اتصال تأیید نشد. کلید، سهمیه یا ورود مدیریت را بررسی کن.');}
  }catch{providerStatus.textContent=l('Test response unavailable. Tap again to check the same request.','پاسخ آزمایش در دسترس نیست؛ دوباره همان درخواست را بررسی کن.');}
  finally{providerTest.disabled=false;}
 };
 const readiness=notice();
 async function checkReadiness(){
  try{
   const response=await fetch(origin+'/functions/v1/nardino-library-translate',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action:'status'})});
   const result=await response.json();
   if(!response.ok||typeof result?.keyPresent!=='boolean')throw Error('unavailable');
   readiness.textContent=result.ready?l('Translation key configured · publication enabled','کلید ترجمه تنظیم شده · انتشار فعال'):result.keyPresent?l('Translation key configured · publication disabled','کلید ترجمه تنظیم شده · انتشار غیرفعال'):l('Translation key missing · publication disabled','کلید ترجمه تنظیم نشده · انتشار غیرفعال');
  }catch{readiness.textContent=l('Translation readiness unavailable.','وضعیت اتصال مترجم در دسترس نیست.');}
 }
 void checkReadiness();
 const editBox=box(l('Library notes','یادداشت‌های کتابخانه'),link(l('Manage News & Announcements','مدیریت اخبار و اعلانات'),'./news.html?admin=1'),readiness,providerTest,providerStatus,editor);editBox.id='editor';root.append(editBox);await load();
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

try{await admin();}catch{
 root.append(box(l('Could not load admin','بارگذاری پنل مدیریت انجام نشد'),element('p',l('Try refreshing the page. No changes were made.','صفحه را دوباره باز کن. هیچ تغییری ثبت نشده.'))));
}
