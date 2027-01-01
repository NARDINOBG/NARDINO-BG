import {renderSupportInbox} from './support-inbox.mjs?v=4';
import {installAdminBack,adminDashboardSection} from './admin-back.mjs?v=4';
import {origin,key} from './nardino-auth-config.mjs';
import {verifiedAdminSession} from './portal-session.mjs?v=admin-identity-790';
import {element,action,row} from './practice-ui.mjs';
import {uiText,localizeAdminChrome} from './admin-ui-locale.mjs?v=prefix-1';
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
const libraryScopes=['articles','learning','news','legal'];
const allScopes=['analytics','tournament','messages','ratings','library','shop','menus'];
const members=scope=>scope==='library'?libraryScopes:[scope];
const stateOf=(active,scope)=>members(scope).every(k=>active.has(k))?'true':members(scope).some(k=>active.has(k))?'mixed':'false';
const scopeLabels={library:['Library','کتابخانه'],analytics:['Analytics','آمار سایت'],tournament:['Tournament','تورنمنت'],messages:['Messages','پیام‌ها'],ratings:['Ratings','امتیازها'],articles:['Articles','مقالات'],learning:['Learning & Rules','آموزش و قوانین'],news:['News & Announcements','اخبار و اعلانات'],legal:['Legal & Policies','قوانین و سیاست‌ها'],shop:['Shop','فروشگاه'],menus:['Menus','منوها']};
const allows=(access,key)=>access.main_admin===true||(access.ready===true&&key!=='administrators'&&access.sections?.includes(key));
const libraryAllowed=access=>['articles','learning','news','legal','shop','menus'].some(k=>allows(access,k));
function homeView(access,active,onMessageTab){
 const toolbar=row('admin-toolbar');
 const links=row('portal-actions admin-actions');
 for(const [key,href] of [['analytics','#admin-analytics'],['tournament','#tournament'],['messages','#messages'],['ratings','#ratings']])if(allows(access,key)){const a=link(l(...scopeLabels[key]),href);links.append(a);if(key==='messages')onMessageTab?.(a);}
 if(libraryAllowed(access))links.append(link(l('Library','کتابخانه'),'#editor'));
 if(access.main_admin===true)links.append(link(l('Administrators','مدیران'),'#administrators'));
 if(!links.children.length)links.append(element('p',l('No administration sections assigned.','هیچ بخش مدیریتی تخصیص داده نشده است.')));
 links.setAttribute('role','navigation');links.setAttribute('aria-label',l('Administration','مدیریت'));for(const a of links.children)if(a.tagName==='A'||a.href){const section=new URL(a.href,location.href).hash.slice(1);if(section===active)a.setAttribute('aria-current','page');}toolbar.append(links);return toolbar;
}
function libraryView(access){
 const hub=box(l('Library Notes','یادداشت‌های کتابخانه'),element('h3',l('Section','بخش')));
 const sections=row('portal-fields');
 for(const [key,href] of [['articles','./library.html?section=articles&group=backgammon&admin=1'],['learning','./library.html?section=learning&group=backgammon&admin=1'],['legal','./legal-admin.html?admin=1'],['news','./news.html?admin=1'],['shop','./shop.html?admin=1'],['menus','./admin-menus.html']]){
  if(allows(access,key))sections.append(link(l(...scopeLabels[key]),href));
 }
 hub.append(sections);hub.id='editor';return hub;
}
async function messagesView(token,onUnreadSnapshot){
 const inbox=box(l('Messages','پیام‌ها'));inbox.id='messages';
 const content=element('div');inbox.append(content);
 const state=await renderSupportInbox(content,token,{onUnreadSnapshot});
 inbox.disposeView=state.dispose;return inbox;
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
 let permissions={ready:false,items:[]};if(isMain)permissions=await api('rpc/nardino_admin_permission_list',session.token,{}).catch(()=>({ready:false,items:[]}));
 function renderAdmins(){list.replaceChildren();for(const a of admins){const li=element('li',a.email+' · '+(a.role==='super_admin'?l('Main Admin','مدیر اصلی'):l('Admin','مدیریت')));if(isMain&&a.role==='admin'&&a.user_id!==session.user.id){
  const remove=element('button',l('Remove Admin','لغو مدیریت'),'portal-action');remove.type='button';
  remove.onclick=async()=>{if(remove.disabled||!confirm(l('Remove only this account’s admin access? The player account will remain.','فقط دسترسی مدیریت این حساب لغو شود؟ حساب بازیکن باقی می‌ماند.')+'\n'+a.email))return;remove.disabled=true;try{
    const removed=await api('rpc/nardino_admin_revoke',session.token,{p_target:a.user_id});if(removed===true){li.remove();roleStatus.textContent=l('Admin access removed.','دسترسی مدیریت لغو شد.');await refreshRolesAndCandidates();}else roleStatus.textContent=l('Admin access could not be removed.','دسترسی مدیریت لغو نشد.');
   }catch{roleStatus.textContent=l('Admin access could not be removed.','دسترسی مدیریت لغو نشد.');}finally{remove.disabled=false;}};
  const tiles=row('admin-permission-tiles');
  const active=new Set(permissions.items?.find(x=>x.user_id===a.user_id)?.sections??[]);
  for(const scope of allScopes){const b=element('button',l(...scopeLabels[scope]),'admin-permission');b.type='button';b.setAttribute('aria-pressed',stateOf(active,scope));b.disabled=permissions.ready!==true;
   b.onclick=async()=>{if(b.disabled)return;const enabled=stateOf(active,scope)!=='true';b.disabled=true;try{
    for(const member of members(scope)){if(active.has(member)===enabled)continue;const result=await api('rpc/nardino_admin_permission_set',session.token,{p_target:a.user_id,p_section:member,p_enabled:enabled});if(result!==true)throw Error('Permission not saved');if(enabled)active.add(member);else active.delete(member);}
    b.setAttribute('aria-pressed',stateOf(active,scope));roleStatus.textContent=l('Section permission saved.','مجوز بخش ذخیره شد.');
   }catch{b.setAttribute('aria-pressed',stateOf(active,scope));roleStatus.textContent=l('Section permission could not be saved.','مجوز بخش ذخیره نشد.');}finally{b.disabled=permissions.ready!==true;}};
   tiles.append(b);}
  li.append(remove,tiles);
 }list.append(li);}}
 renderAdmins();
 const roles=box(l('Administrators','مدیران'),list,roleStatus);roles.id='administrators';
 if(isMain&&!permissions.ready)roles.append(element('p',l('Section permissions are not active yet.','مجوزهای بخش‌ها هنوز فعال نشده‌اند.')));
 if(!isMain)return roles;
 const picker=element('div','','admin-candidate-picker');
 const search=input('administrator-candidate-filter','search');search.autocomplete='off';search.maxLength=254;
 search.placeholder=l('Search account','جست‌وجوی حساب');search.setAttribute('aria-label',search.placeholder);
 search.setAttribute('role','combobox');search.setAttribute('aria-autocomplete','list');search.setAttribute('aria-expanded','false');search.setAttribute('aria-controls','admin-candidate-suggestions');
 const suggestions=element('div','','admin-candidate-suggestions');suggestions.id='admin-candidate-suggestions';suggestions.setAttribute('role','listbox');suggestions.hidden=true;suggestions.tabIndex=0;
 const status=notice();status.className='admin-candidate-status';
 const adminsForm=element('form','','portal-fields admin-candidate-grant');adminsForm.autocomplete='off';adminsForm.hidden=true;
 const tiles=row('admin-permission-tiles'),add=submit(l('Add administrator','افزودن مدیر')),adminStatus=notice();
 add.disabled=true;adminsForm.append(tiles,add,adminStatus);picker.append(search,suggestions,status,adminsForm);roles.append(picker);
 let selected=null,selectedScopes=new Set(),query='',offset=0,total=0,requestGeneration=0,grantEnabled=false,loading=false,timer=null,disposed=false;
 const closeSuggestions=()=>{suggestions.hidden=true;search.setAttribute('aria-expanded','false');};
 const openSuggestions=()=>{suggestions.hidden=false;search.setAttribute('aria-expanded','true');};
 function clearSelection(){selected=null;selectedScopes.clear();adminsForm.hidden=true;tiles.replaceChildren();add.disabled=true;adminStatus.textContent='';}
 function selectCandidate(p){
  if(!p.confirmed)return;
  clearTimeout(timer);requestGeneration++;loading=false;selected=p;selectedScopes=new Set();search.value=p.email;closeSuggestions();status.textContent='';
  tiles.replaceChildren();for(const scope of allScopes){
   const b=element('button',l(...scopeLabels[scope]),'admin-permission');b.type='button';b.setAttribute('aria-pressed','false');b.disabled=!grantEnabled;
   b.onclick=()=>{if(b.disabled)return;if(selectedScopes.has(scope))selectedScopes.delete(scope);else selectedScopes.add(scope);b.setAttribute('aria-pressed',String(selectedScopes.has(scope)));};tiles.append(b);
  }
  adminsForm.hidden=false;add.disabled=!grantEnabled;
  adminStatus.textContent=grantEnabled?'':l('Section permissions are not active yet.','مجوزهای بخش‌ها هنوز فعال نشده‌اند.');
 }
 async function loadPage(generation){
  if(disposed||loading||generation!==requestGeneration||selected)return;
  loading=true;
  try{
   const data=await api('rpc/nardino_admin_add_candidates',session.token,{p_search:query,p_offset:offset,p_limit:40});
   if(disposed||generation!==requestGeneration||selected)return;
   if(!Array.isArray(data?.items))throw Error('Invalid candidates');
   grantEnabled=data.grant_enabled===true;total=Number(data.total)||0;
   for(const p of data.items){
    if(typeof p.email!=='string'||!p.confirmed||p.email.toLocaleLowerCase()===String(session.user.email||'').toLocaleLowerCase())continue;
    const option=element('button',p.email,'admin-candidate-option');option.type='button';option.setAttribute('role','option');option.setAttribute('aria-selected','false');
    if(p.username)option.append(element('small',p.username));
    option.onclick=()=>selectCandidate(p);suggestions.append(option);
   }
   offset+=data.items.length;if(!data.items.length)total=offset;
   status.textContent=total===0?l('No matching accounts.','حساب منطبقی پیدا نشد.'):'';
   if(data.missing_email_count>0&&query==='')status.textContent=Intl.NumberFormat(document.documentElement.lang).format(data.missing_email_count)+' '+l('accounts have no email address','حساب بدون آدرس ایمیل');
   if(total>0)openSuggestions();else closeSuggestions();
  }catch{if(!disposed&&generation===requestGeneration)status.textContent=l('Account details unavailable. Refresh your admin login and retry.','جزئیات حساب‌ها در دسترس نیست؛ ورود مدیریت را تازه کن.');}
  finally{if(generation===requestGeneration)loading=false;}
 }
 function newSearch(immediate=false){
  clearTimeout(timer);clearSelection();query=search.value.trim();offset=0;total=0;loading=false;const generation=++requestGeneration;
  suggestions.replaceChildren();status.textContent='';closeSuggestions();
  if(immediate)void loadPage(generation);else timer=setTimeout(()=>void loadPage(generation),220);
 }
 search.addEventListener('input',()=>newSearch());search.addEventListener('focus',()=>{if(!selected&&suggestions.hidden)newSearch(true);});
 search.addEventListener('keydown',e=>{if(e.key==='Escape'){closeSuggestions();return;}if(e.key==='ArrowDown'&&!suggestions.hidden){e.preventDefault();suggestions.firstElementChild?.focus();}else if(e.key==='Enter'&&!suggestions.hidden){e.preventDefault();suggestions.firstElementChild?.click();}});
 suggestions.addEventListener('keydown',e=>{if(e.key==='Escape'){closeSuggestions();search.focus();return;}if(e.key==='ArrowDown'){e.preventDefault();if(e.target.nextElementSibling)e.target.nextElementSibling.focus();else if(offset<total)void loadPage(requestGeneration);}else if(e.key==='ArrowUp'){e.preventDefault();if(e.target.previousElementSibling)e.target.previousElementSibling.focus();else search.focus();}});
 suggestions.addEventListener('scroll',()=>{if(!suggestions.hidden&&offset<total&&suggestions.scrollTop+suggestions.clientHeight>=suggestions.scrollHeight-48)void loadPage(requestGeneration);});
 run(adminsForm,add,adminStatus,async()=>{
  if(!grantEnabled||!selected?.email)return;
  const address=selected.email,sections=[...selectedScopes];
  if(!confirm(l('Grant admin access with these selected permissions?','دسترسی مدیریت با مجوزهای انتخاب‌شده اعطا شود؟')+'\n'+address+'\n'+(sections.map(k=>l(...scopeLabels[k])).join(' · ')||l('No administration permissions','بدون مجوز مدیریت'))))return;
  const result=await api('rpc/nardino_admin_add_with_permissions',session.token,{email_address:address,p_sections:sections.flatMap(members),p_confirmed:true});
  if(result===true){roleStatus.textContent=l('Admin access granted.','دسترسی مدیریت اعطا شد.');search.value='';await refreshRolesAndCandidates();}
  else adminStatus.textContent=l('No verified account has that email.','حساب تأییدشده‌ای با این ایمیل پیدا نشد.');
 },()=>grantEnabled&&Boolean(selected));
 async function refreshRolesAndCandidates(){
  try{[admins,permissions]=await Promise.all([api('nardino_admins?select=user_id,email,role,added_at&order=added_at',session.token),api('rpc/nardino_admin_permission_list',session.token,{})]);renderAdmins();}catch{roleStatus.textContent=l('Could not refresh administrators.','به‌روزرسانی مدیران انجام نشد.');}
  newSearch(true);
 }
 roles.disposeView=()=>{disposed=true;clearTimeout(timer);requestGeneration++;};
 return roles;

}
let routeGeneration=0,disposePanel=null,panelDirty=null,activeRoute='home',activeHash='';
let navHost,panelHost;
function shell(){
 if(navHost?.isConnected&&panelHost?.isConnected)return;
 navHost=element('div','','admin-tabs-host');panelHost=element('div','','admin-panel-host');
 root.replaceChildren(navHost,panelHost);
}
function loginView(){
 const destination=location.pathname+location.search+location.hash;
 const login=link(l('Sign in to Admin','ورود به مدیریت'),'./account.html?admin=1&return='+encodeURIComponent(destination));
 root.replaceChildren(login,element('p',l('A fresh password sign-in and admin permission are required.','ورود دوباره با رمز و مجوز مدیریت لازم است.')));
}
function firstRoute(access){
 if(allows(access,'analytics'))return 'admin-analytics';
 if(allows(access,'tournament'))return 'tournament';
 if(allows(access,'messages'))return 'messages';
 if(allows(access,'ratings'))return 'ratings';
 if(libraryAllowed(access))return 'editor';
 return access.main_admin===true?'administrators':'home';
}
async function renderRoute(){
 const requested=adminDashboardSection();
 if(panelDirty?.()&&requested!==activeRoute){
  if(!confirm(l('Leave this tournament draft without saving?','این پیش‌نویس تورنمنت بدون ذخیره رها شود؟'))){
   const old=new URL(location.href);old.hash=activeHash;history.replaceState(history.state,'',old);return;
  }
 }
 const generation=++routeGeneration;disposePanel?.();disposePanel=null;panelDirty=null;
 shell();navHost.replaceChildren();panelHost.replaceChildren(element('p',l('Loading…','در حال بارگذاری…')));
 try{
  const session=await verifiedAdminSession();
  if(generation!==routeGeneration)return;
  if(!session||sessionStorage.getItem('nardino-admin-unlock')!==session.user.id||
   !await api('rpc/nardino_admin_enter',session.token,{})){
   if(generation===routeGeneration)loginView();return;
  }
  if(generation!==routeGeneration)return;
  const access=await api('rpc/nardino_admin_scope_snapshot',session.token,{});
  if(generation!==routeGeneration)return;
  if(!access||!Array.isArray(access.sections))throw Error('Permission unavailable');
  const route=requested==='home'?firstRoute(access):requested;
  activeRoute=route;activeHash=location.hash;
  let messagesBadge;
  const updateUnread=snapshot=>{
   if(generation!==routeGeneration||!messagesBadge)return;
   const valid=Array.isArray(snapshot?.counts)&&snapshot.counts.every(c=>c&&Number.isSafeInteger(Number(c.unread))&&Number(c.unread)>=0);
   const count=valid?snapshot.counts.reduce((sum,c)=>sum+Number(c.unread),0):null;
   messagesBadge.hidden=!(Number.isSafeInteger(count)&&count>0);
   messagesBadge.textContent=messagesBadge.hidden?'':new Intl.NumberFormat(document.documentElement.lang||'en').format(count);
  };
  navHost.replaceChildren(element('small',session.user.email||'','admin-current-account'),homeView(access,route,a=>{
   messagesBadge=element('span','','admin-message-unread');messagesBadge.hidden=true;messagesBadge.setAttribute('aria-live','polite');a.append(messagesBadge);
  }));
  if(messagesBadge&&route!=='messages')void api('rpc/nardino_support_stage_snapshot',session.token,{p_ids:[]}).then(updateUnread).catch(()=>updateUnread(null));
  const required={'admin-analytics':'analytics',tournament:'tournament',messages:'messages',ratings:'ratings',administrators:'administrators'}[route];
  if((route==='editor'&&!libraryAllowed(access))||(required&&!allows(access,required))){panelHost.replaceChildren(element('p',l('You do not have permission for this section.','شما مجوز این بخش را ندارید.')));return;}
  let view;
  switch(route){
   case 'home':view=element('p',l('No administration sections assigned.','هیچ بخش مدیریتی تخصیص داده نشده است.'));break;
   case 'editor':view=libraryView(access);break;
   case 'messages':view=await messagesView(session.token,updateUnread);break;
   case 'ratings':view=await ratingsView(session.token);break;
   case 'administrators':view=await administratorsView(session);break;
   case 'admin-analytics':{
    const {mountAdminAnalytics}=await import('./admin-analytics.mjs?v=aggregate-789');
    if(generation!==routeGeneration)return;
    const analyticsHost=row('admin-analytics-host');panelHost.replaceChildren(analyticsHost);
    const analytics=mountAdminAnalytics(analyticsHost,{api,token:session.token,l});
    disposePanel=()=>analytics.disposeAnalytics?.();return;
   }
   case 'tournament':{
    const {mountTournamentPreview}=await import('./tournament-preview-panel.mjs?v=1');
    if(generation!==routeGeneration)return;
    const host=element('section','','guide');panelHost.replaceChildren(host);
    const state=await mountTournamentPreview(host,{api,token:session.token});
    if(generation!==routeGeneration){state.dispose();return;}
    disposePanel=state.dispose;panelDirty=state.dirty;return;
   }
  }
  if(generation===routeGeneration){panelHost.replaceChildren(view);if(typeof view?.disposeView==='function')disposePanel=view.disposeView;}else view?.disposeView?.();
 }catch{
  if(generation!==routeGeneration)return;
  shell();panelHost.replaceChildren(box(l('Could not load admin','بارگذاری پنل مدیریت انجام نشد'),element('p',l('Try refreshing the page. No changes were made.','صفحه را دوباره باز کن. هیچ تغییری ثبت نشده.'))));
 }
}
window.addEventListener('hashchange',()=>void renderRoute());
await renderRoute();