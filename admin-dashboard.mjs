import {installAdminBack,adminDashboardSection} from './admin-back.mjs?v=3';
import {origin,key} from './nardino-auth-config.mjs';
import {verifiedAdminSession} from './portal-session.mjs?v=player-session-1';
import {element,action,row} from './practice-ui.mjs';
import {uiText,localizeAdminChrome} from './admin-ui-locale.mjs?v=standalone-1';
const l=(en,fa)=>uiText(en,fa);

const root=document.querySelector('#portalPage');
localizeAdminChrome('Administration','مدیریت');installAdminBack(l('Back','بازگشت'));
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
function run(form,button,status,work,canRun=()=>true){
 form.onsubmit=async event=>{
  event.preventDefault();
  if(button.disabled)return;
  button.disabled=true;
  try{await work();}catch(error){status.textContent=error.message;}
  finally{button.disabled=!canRun();}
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
function homeView(){
 const toolbar=row('admin-toolbar');
 const links=row('portal-actions admin-actions',
  link(l('Analytics','آمار سایت'),'#admin-analytics'),
  link(l('Backgammon tournaments','تورنمنت‌های تخته‌نرد'),'./backgammon-online/tournament-program-admin.html'),
  link(l('Messages','پیام‌ها'),'#messages'),
  link(l('Ratings','امتیازها'),'#ratings'),
  link(l('Library','کتابخانه'),'#editor'),
  link(l('Administrators','مدیران'),'#administrators'));
 toolbar.append(links);return toolbar;
}
function libraryView(){
 const hub=box(l('Library Notes','یادداشت‌های کتابخانه'),element('h3',l('Section','بخش')));
 const sections=row('portal-fields');
 for(const [en,fa,href] of [['Articles','مقالات','./library.html?section=articles&group=backgammon&admin=1'],['Learning & Rules','آموزش و قوانین','./library.html?section=learning&group=backgammon&admin=1'],['Legal & Policies','قوانین و سیاست‌ها','./legal-admin.html?admin=1'],['News & Announcements','اخبار و اعلانات','./news.html?admin=1'],['Shop','فروشگاه','./shop.html?admin=1'],['Menus','منوها','./admin-menus.html']]){
  sections.append(link(l(en,fa),href));
 }
 hub.append(sections);hub.id='editor';return hub;
}
async function messagesView(token){
 const messages=await api('nardino_support_messages?select=category,subject,message,created_at&order=created_at.desc&limit=100',token);
 const inbox=box(l('Messages','پیام‌ها'),...(messages.length?[]:[element('p',l('No messages yet.','هنوز پیامی ثبت نشده.'))]),...messages.map(m=>box((m.category==='feedback'?l('Feedback','بازخورد'):l('Contact','تماس'))+' · '+m.subject,element('p',m.message),element('small',new Date(m.created_at).toLocaleString(document.documentElement.lang)))));
 inbox.id='messages';
 if(messages.length){
  const search=input('message-search','search');search.placeholder=l('Search recent messages','جست‌وجو در پیام‌های اخیر');
  const entries=[...inbox.children].slice(1);
  search.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase();entries.forEach(e=>{e.hidden=!!q&&!e.textContent.toLocaleLowerCase().includes(q);});});
  inbox.insertBefore(field(l('Search messages','جست‌وجوی پیام‌ها'),search),inbox.children[1]);
 }
 return inbox;
}
async function ratingsView(token){
 const responses=await api('nardino_feedback?select=areas,reason,ratings,updated_at&order=updated_at.desc&limit=100',token);
 const overall=notice();
 const survey=box(l('Ratings and surveys','امتیازها و نظرسنجی'),overall,...responses.map(r=>box((r.areas??[]).map(id=>areas[id]?l(...areas[id]):String(id)).join(' · '),element('p',r.reason),...(r.ratings??[]).slice(0,ratings.length).map((value,i)=>item(l(...ratings[i]),value+' / 5')))));
 survey.id='ratings';void score(overall);return survey;
}
async function administratorsView(session){
 let admins=await api('nardino_admins?select=user_id,email,role,added_at&order=added_at',session.token);
 const list=element('ul'),isMain=admins.some(a=>a.user_id===session.user.id&&a.role==='super_admin'),roleStatus=notice();
 function renderAdmins(){list.replaceChildren();for(const a of admins){const li=element('li',a.email+' · '+(a.role==='super_admin'?l('Main Admin','مدیر اصلی'):l('Admin','مدیریت')));if(isMain&&a.role==='admin'&&a.user_id!==session.user.id){
  const remove=element('button',l('Remove Admin','لغو مدیریت'),'portal-action');remove.type='button';
  remove.onclick=async()=>{if(remove.disabled||!confirm(l('Remove only this account’s admin access? The player account will remain.','فقط دسترسی مدیریت این حساب لغو شود؟ حساب بازیکن باقی می‌ماند.')+'\n'+a.email))return;remove.disabled=true;try{
    const removed=await api('rpc/nardino_admin_revoke',session.token,{p_target:a.user_id});if(removed===true){li.remove();roleStatus.textContent=l('Admin access removed.','دسترسی مدیریت لغو شد.');await refreshRolesAndCandidates();}else roleStatus.textContent=l('Admin access could not be removed.','دسترسی مدیریت لغو نشد.');
   }catch{roleStatus.textContent=l('Admin access could not be removed.','دسترسی مدیریت لغو نشد.');}finally{remove.disabled=false;}};
  li.append(remove);
 }list.append(li);}}
 renderAdmins();
 const roles=box(l('Administrators','مدیران'),list,roleStatus);roles.id='administrators';
 if(!isMain)return roles;
 const searchForm=element('form','','portal-fields');searchForm.autocomplete='off';
 const search=input('administrator-candidate-filter','search');search.autocomplete='off';search.maxLength=254;search.placeholder=l('Search registered accounts','جست‌وجوی حساب‌های ثبت‌شده');
 const find=submit(l('Search accounts','جست‌وجوی حساب‌ها'));searchForm.append(field(l('Search registered accounts','جست‌وجوی حساب‌های ثبت‌شده'),search),find);
 const adminsForm=element('form','','portal-fields');adminsForm.autocomplete='off';
 const chosen=element('select');chosen.name='verified-administrator-candidate';chosen.id='verified-administrator-candidate';chosen.required=true;
 const add=submit(l('Add administrator','افزودن مدیر'));add.disabled=true;const adminStatus=notice(),candidateStatus=notice();
 const pagination=row('portal-actions'),prev=element('button',l('Previous','قبلی'),'portal-action'),next=element('button',l('Next','بعدی'),'portal-action');prev.type=next.type='button';pagination.append(prev,next);
 adminsForm.append(field(l('Choose a verified account','انتخاب حساب تأییدشده'),chosen),pagination,add,adminStatus,candidateStatus);
 roles.append(searchForm,adminsForm);
 let offset=0,query='',requestGeneration=0,grantEnabled=false;const candidates=new Map();
 const placeholder=()=>Object.assign(element('option',l('Select account','انتخاب حساب')),{value:''});
 async function loadCandidates(start=0){
  const gen=++requestGeneration;offset=start;
  grantEnabled=false;add.disabled=true;prev.disabled=next.disabled=true;candidates.clear();chosen.replaceChildren(placeholder());chosen.value='';adminStatus.textContent='';candidateStatus.textContent=l('Loading account records…','در حال بارگذاری حساب‌ها…');
  try{
   const data=await api('rpc/nardino_admin_add_candidates',session.token,{p_search:query,p_offset:offset,p_limit:40});
   if(gen!==requestGeneration)return;
   if(data?.total>0&&offset>=data.total){void loadCandidates(Math.floor((data.total-1)/40)*40);return;}
   if(!Array.isArray(data?.items))throw Error('Invalid candidates');grantEnabled=data.grant_enabled===true;
   for(const p of data.items){
    if(typeof p.email!=='string'||p.email.toLocaleLowerCase()===String(session.user.email||'').toLocaleLowerCase())continue;
    candidates.set(p.email,p.confirmed===true);
    const detail=(p.username||l('Profile incomplete','پروفایل تکمیل نشده'))+' · '+(p.confirmed?l('Email verified','ایمیل تأیید شده'):l('Not verified','تأیید نشده'));
    chosen.append(Object.assign(element('option',p.email+' · '+detail),{value:p.email}));
   }
   candidateStatus.textContent=data.total?Intl.NumberFormat(document.documentElement.lang).format(data.total)+' '+l('eligible verified accounts','حساب تأییدشدهٔ واجد شرایط'):l('No matching accounts.','حساب منطبقی پیدا نشد.');
   if(!grantEnabled)candidateStatus.textContent+=' · '+l('Admin grants are disabled until section permissions are ready.','اعطای دسترسی مدیریت تا آماده شدن مجوز بخش‌ها غیرفعال است.');
   if(data.missing_email_count>0)candidateStatus.textContent+=' · '+Intl.NumberFormat(document.documentElement.lang).format(data.missing_email_count)+' '+l('accounts have no email address','حساب بدون آدرس ایمیل');
   prev.disabled=offset===0;next.disabled=offset+40>=data.total;
  }catch{if(gen===requestGeneration)candidateStatus.textContent=l('Account details unavailable. Refresh your admin login and retry.','جزئیات حساب‌ها در دسترس نیست؛ ورود مدیریت را تازه کن.');}
 }
 searchForm.onsubmit=event=>{event.preventDefault();query=search.value.trim();void loadCandidates(0);};
 prev.onclick=()=>void loadCandidates(Math.max(0,offset-40));next.onclick=()=>void loadCandidates(offset+40);
 chosen.onchange=()=>{add.disabled=!grantEnabled||candidates.get(chosen.value)!==true;adminStatus.textContent=chosen.value&&candidates.get(chosen.value)===false?l('Email must be verified before admin access can be granted.','برای اعطای دسترسی مدیریت، ایمیل باید تأیید شود.'):'';};
 run(adminsForm,add,adminStatus,async()=>{
  const address=chosen.value;
  if(!grantEnabled||candidates.get(address)!==true)return;
  if(!confirm(l('Grant admin access to this verified account?','دسترسی مدیریت به این حساب تأییدشده داده شود؟')+'\n'+address))return;
  const added=await api('rpc/nardino_admin_add',session.token,{email_address:address});
  if(added){candidates.delete(address);chosen.value='';roleStatus.textContent=l('Admin access granted.','دسترسی مدیریت اعطا شد.');await refreshRolesAndCandidates();}
  else adminStatus.textContent=l('No verified account has that email.','حساب تأییدشده‌ای با این ایمیل پیدا نشد.');
 },()=>grantEnabled&&candidates.get(chosen.value)===true);
 async function refreshRolesAndCandidates(){
  try{admins=await api('nardino_admins?select=user_id,email,role,added_at&order=added_at',session.token);renderAdmins();}catch{roleStatus.textContent=l('Could not refresh administrators.','به‌روزرسانی مدیران انجام نشد.');}
  await loadCandidates(offset);
 }
 void loadCandidates();return roles;
}
let routeGeneration=0,disposeAnalytics=null;
function loginView(){
 const destination=location.pathname+location.search+location.hash;
 const login=link(l('Sign in to Admin','ورود به مدیریت'),'./account.html?admin=1&return='+encodeURIComponent(destination));
 root.replaceChildren(login,element('p',l('A fresh password sign-in and admin permission are required.','ورود دوباره با رمز و مجوز مدیریت لازم است.')));
}
async function renderRoute(){
 const route=adminDashboardSection(),generation=++routeGeneration;
 disposeAnalytics?.();disposeAnalytics=null;
 root.replaceChildren(element('p',l('Loading…','در حال بارگذاری…')));
 try{
  const session=await verifiedAdminSession();
  if(generation!==routeGeneration)return;
  if(!session||sessionStorage.getItem('nardino-admin-unlock')!==session.user.id||
   !await api('rpc/nardino_admin_enter',session.token,{})){
   if(generation===routeGeneration)loginView();return;
  }
  if(generation!==routeGeneration)return;
  let view;
  switch(route){
   case 'home':view=homeView();break;
   case 'editor':view=libraryView();break;
   case 'messages':view=await messagesView(session.token);break;
   case 'ratings':view=await ratingsView(session.token);break;
   case 'administrators':view=await administratorsView(session);break;
   case 'admin-analytics':{
    const {mountAdminAnalytics}=await import('./admin-analytics.mjs?v=standalone-1');
    if(generation!==routeGeneration)return;
    const analyticsHost=row('admin-analytics-host');root.replaceChildren(analyticsHost);
    const analytics=mountAdminAnalytics(analyticsHost,{api,token:session.token,l});
    disposeAnalytics=()=>analytics.disposeAnalytics?.();return;
   }
  }
  if(generation===routeGeneration)root.replaceChildren(view);
 }catch{
  if(generation!==routeGeneration)return;
  root.replaceChildren(box(l('Could not load admin','بارگذاری پنل مدیریت انجام نشد'),element('p',l('Try refreshing the page. No changes were made.','صفحه را دوباره باز کن. هیچ تغییری ثبت نشده.'))));
 }
}
window.addEventListener('hashchange',()=>void renderRoute());
await renderRoute();
