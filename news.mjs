import {adminBackURL,installAdminBack} from './admin-back.mjs?v=1';
import {verifiedSession,verifiedAdminSession} from './portal-session.mjs';
import {uiText,localizeAdminChrome} from './admin-ui-locale.mjs?v=1';
import {origin,key} from './nardino-auth-config.mjs';
const root=document.getElementById('newsPage');
const testSite=location.hostname==='nardinobg.github.io'&&location.pathname.startsWith('/NARDINO-BG/');
const management=testSite&&new URLSearchParams(location.search).get('admin')==='1';
const newsTable=testSite?'nardino_news_stage':'nardino_news';
let adminSession=null,manageOffset=0,adminReady=false;
const fa=()=>document.documentElement.lang==='fa';
const l=(en,faText)=>uiText(en,faText);
localizeAdminChrome('NARDINO News & Announcements','اخبار و اعلانات ناردینو');
if(management)installAdminBack(l('Back','بازگشت'));
const el=(tag,content='')=>{const node=document.createElement(tag);node.textContent=content;return node;};
let session=null;
try{session=await verifiedSession();}catch{}
const headers={apikey:key,...(session?{Authorization:'Bearer '+session.token}:{})};
const request=async(path,method='GET',body)=>{
 const response=await fetch(origin+'/rest/v1/'+path,{method,headers:{...headers,...(body?{'Content-Type':'application/json','Prefer':'return=representation'}:{})},body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw new Error(await response.text());
 return response.status===204?[]:response.json();
};
const adminRpc=async(name,body)=>{
 const response=await fetch(origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+adminSession.token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw Error('Admin request rejected');return response.json();
};
const published=el('section');published.id='publishedNews';
const status=el('p');status.setAttribute('role','status');
root.append(published,status);
function renderItem(item){
 const article=el('article');article.className='portal-panel';article.id='news-'+item.id;
 article.style.scrollMarginTop='20px';
 const locale=document.documentElement.lang,translated=item.translations?.[locale];
 const text=el('p',translated?.body??(fa()?item.body_fa:item.body_en));text.style.whiteSpace='pre-wrap';
 article.append(el('h2',translated?.title??(fa()?item.title_fa:item.title_en)),text);
 if(!translated&&!['en','fa'].includes(locale))article.append(el('small',l('Original English version · translation not available','متن اصلی انگلیسی · ترجمه در دسترس نیست')));
 if(item.category==='in_person'){
  article.append(el('p',l('In-person tournament','مسابقهٔ حضوری')));
  if(item.location)article.append(el('p',l('Location: ','مکان: ')+item.location));
  if(item.starts_at)article.append(el('time',new Date(item.starts_at).toLocaleString(document.documentElement.lang)));
 }
 article.append(el('small',new Date(item.created_at).toLocaleDateString(document.documentElement.lang)));
 if(management&&adminReady){
  const controls=el('div');controls.className='portal-actions';
  if(!item.published)article.append(el('small',l('Archived · hidden from public','بایگانی شده · از دید عمومی پنهان')));
  const edit=el('button',l('Edit','ویرایش'));edit.type='button';edit.onclick=()=>openEditor(item,article);
  const remove=el('button',item.published?l('Delete','حذف'):l('Restore','بازگردانی'));remove.type='button';remove.onclick=async()=>{
   const desired=!item.published;
   if(!confirm(desired?l('Restore this announcement to the public feed?','این اعلان دوباره عمومی شود؟'):l('Remove this announcement from public view? It can be restored later.','این اعلان از دید عمومی حذف شود؟ بعداً قابل بازگردانی است.')))return;
   remove.disabled=true;
   try{await adminRpc('nardino_news_set_published',{p_news:item.id,p_version:item.version,p_published:desired});await load();}
   catch{status.textContent=l('Could not change visibility. Refresh and sign in again if necessary.','وضعیت تغییر نکرد. صفحه یا ورود مدیریت را تازه کن.');remove.disabled=false;}
  };
  controls.append(edit,remove);article.append(controls);
 }
 return article;
}
async function load(){
 const filter=new URLSearchParams({select:'*',published:'eq.true',order:'created_at.desc'});
 try{
  if(management){
   if(!adminReady)return;
   const data=await adminRpc('nardino_news_manage_list',{p_offset:manageOffset,p_limit:40});
   published.replaceChildren(...data.items.map(renderItem));
   if(!data.items.length)published.append(el('p',l('No announcements yet.','هنوز اعلانی منتشر نشده است.')));
   const pages=el('div');pages.className='portal-actions';
   if(manageOffset>0){const prev=el('button',l('Previous','قبلی'));prev.onclick=()=>{manageOffset=Math.max(0,manageOffset-40);void load();};pages.append(prev);}
   if(manageOffset+40<data.total){const next=el('button',l('Next','بعدی'));next.onclick=()=>{manageOffset+=40;void load();};pages.append(next);}
   published.append(pages);return;
  }
  const items=await request(newsTable+'?'+filter);
  // A notification may link to a news item older than the default API page.
  const id=location.hash.match(/^#news-([0-9a-f-]{36})$/i)?.[1];
  if(id&&!items.some(x=>x.id===id)){
   const exact=await request(newsTable+'?'+new URLSearchParams({select:'*',published:'eq.true',id:'eq.'+id}));
   if(exact[0])items.push(exact[0]);
  }
  published.replaceChildren(...items.map(renderItem));
  if(!items.length)published.append(el('p',l('No announcements yet.','هنوز اعلانی منتشر نشده است.')));
  if(id)requestAnimationFrame(()=>document.getElementById('news-'+id)?.scrollIntoView({block:'start'}));
 }catch{status.textContent=l('News could not be loaded.','بارگذاری اخبار انجام نشد.');}
}
let currentEditor=null,editorDirty=false;
window.addEventListener('beforeunload',e=>{if(editorDirty){e.preventDefault();e.returnValue='';}});
function openEditor(item=null,anchor=null){
 if(editorDirty&&!confirm(l('Discard unsaved changes?','تغییرات ذخیره‌نشده حذف شود؟')))return;
 currentEditor?.remove();editorDirty=false;
 const panel=el('form');panel.className='portal-panel portal-fields';currentEditor=panel;
 const field=(label,tag,limit,value)=>{const wrap=el('label'),input=el(tag);wrap.append(el('span',label),input);input.maxLength=limit;input.required=true;input.dir='auto';input.value=value??'';panel.append(wrap);return input;};
 panel.append(el('h2',item?l('Edit announcement','ویرایش اعلان'):l('Add new announcement','افزودن اعلان جدید')));
 const locale=document.documentElement.lang;
 const originalTitle=item?.original_title??item?.translations?.[locale]?.title??(fa()?item?.title_fa:item?.title_en)??'';
 const originalBody=item?.original_body??item?.translations?.[locale]?.body??(fa()?item?.body_fa:item?.body_en)??'';
 const originalLanguage=item?.original_language??(item?.original_title?null:item?.translations?.[locale]?locale:fa()?'fa':'en');
 const title=field(l('Title','عنوان'),'input',140,originalTitle);
 const body=field(l('Body','متن'),'textarea',3000,originalBody);
 title.addEventListener('input',()=>editorDirty=true);body.addEventListener('input',()=>editorDirty=true);
 panel.append(el('small',l('Only this public announcement is translated. Previous version remains until all 11 languages succeed.','فقط همین اعلان عمومی ترجمه می‌شود. نسخهٔ قبلی تا موفقیت هر ۱۱ زبان باقی می‌ماند.')));
 const save=el('button',l('Publish in 11 languages','انتشار در ۱۱ زبان'));save.type='submit';
 const cancel=el('button',l('Cancel','انصراف'));cancel.type='button';cancel.onclick=()=>{if(editorDirty&&!confirm(l('Discard unsaved changes?','تغییرات ذخیره‌نشده حذف شود؟')))return;editorDirty=false;panel.remove();if(currentEditor===panel)currentEditor=null;};
 const state=el('p');state.setAttribute('role','status');panel.append(save,cancel,state);
 let id=null,signature='';
 panel.onsubmit=async e=>{
  e.preventDefault();if(save.disabled)return;
  const h=title.value.trim(),b=body.value.trim();if(!h||!b)return;
  if(!confirm(item?l('Publish changes to this announcement?','تغییرات این اعلان منتشر شود؟'):l('Publish this new public announcement?','این اعلان عمومی جدید منتشر شود؟')))return;
  const source=h===originalTitle&&b===originalBody?originalLanguage:null;
  const sig=JSON.stringify([h,b,source]);if(sig!==signature||!id){signature=sig;id=crypto.randomUUID();}
  save.disabled=true;cancel.disabled=true;state.textContent=l('Translating title and body…','در حال ترجمهٔ عنوان و متن…');
  try{
   const payload=item?{action:'editNews',id,newsId:item.id,version:item.version,title:h,text:b,source}:{id,page:'news:backgammon',title:h,text:b,source};
   const response=await fetch(origin+'/functions/v1/nardino-library-translate',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+adminSession.token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
   const result=await response.json().catch(()=>null);
   if(result?.state==='published'){editorDirty=false;panel.remove();currentEditor=null;await load();return;}
   if(result?.state==='failed')id=null;
   state.textContent=result?.state==='pending'?l('Still processing. Submit again to check the same request.','در حال پردازش؛ دوباره برای بررسی همان درخواست بزن.'):l('Not published. Previous version remains; reload if another editor changed it.','منتشر نشد. نسخهٔ قبلی باقی است؛ اگر تغییر دیگری رخ داده صفحه را تازه کن.');
  }catch{state.textContent=l('Response unavailable. Retry checks the same request.','پاسخ در دسترس نیست؛ دوباره همان درخواست بررسی می‌شود.');}
  finally{save.disabled=false;cancel.disabled=false;}
 };
 if(anchor)anchor.after(panel);else published.before(panel);panel.scrollIntoView({block:'nearest'});
}
async function initManagement(){
 try{
  adminSession=await verifiedAdminSession();
  if(!adminSession||!await adminRpc('nardino_note_translation_status',{}))throw Error('Admin login required');
  adminReady=true;
  const toolbar=el('div');toolbar.className='portal-actions';
  const add=el('button',l('Add New','افزودن جدید'));add.type='button';add.onclick=()=>openEditor();
  const back=el('a',l('Back','بازگشت'));back.href=adminBackURL();back.className='portal-action';
  const event=el('button',l('Add in-person tournament','افزودن مسابقهٔ حضوری'));event.type='button';event.onclick=()=>{event.disabled=true;void adminForm();};toolbar.append(add,event,back);root.prepend(toolbar);root.prepend(el('p',l('Admin edit mode · includes archived announcements','حالت ویرایش مدیریت · شامل اخبار بایگانی‌شده')));await load();
 }catch{status.textContent=l('Fresh admin login required. Open News from the Admin panel.','ورود تازهٔ مدیریت لازم است؛ اخبار را از پنل مدیریت باز کن.');const back=el('a',l('Back','بازگشت'));back.href=adminBackURL();root.prepend(back);}
}
async function adminForm(){
 if(!management||!adminReady||!adminSession)return;
 const form=el('form');form.className='portal-fields';
 const field=(label,type='text',limit)=>{const wrap=el('label');wrap.append(el('span',label));const input=el(type==='textarea'?'textarea':'input');input.required=true;if(type==='datetime-local')input.type=type;if(limit)input.maxLength=limit;wrap.append(input);form.append(wrap);return input;};
 form.append(el('h2',l('Publish an in-person tournament','انتشار مسابقهٔ حضوری')));
 const titleEn=field(l('Title · English','عنوان · انگلیسی'),'text',140),titleFa=field(l('Title · Persian','عنوان · فارسی'),'text',140),bodyEn=field(l('Announcement · English','اعلان · انگلیسی'),'textarea',3000),bodyFa=field(l('Announcement · Persian','اعلان · فارسی'),'textarea',3000);
 const category=el('select');category.append(new Option(l('In-person backgammon tournament','مسابقه حضوری تخته نرد'),'in_person'));
 const categoryLabel=el('label');categoryLabel.append(el('span',l('Type','نوع')),category);form.append(categoryLabel);
 const location=field(l('Location','مکان')),starts=field(l('Start date and time','تاریخ و زمان شروع'),'datetime-local');
 const publish=el('input');publish.type='checkbox';publish.checked=true;publish.defaultChecked=true;const publishLabel=el('label');publishLabel.append(publish,el('span',l('Publish on test site','انتشار در سایت آزمایشی')));form.append(publishLabel);
 const save=el('button',l('Save announcement','ذخیرهٔ اعلان'));save.type='submit';form.append(save);
 const update=()=>{const event=category.value==='in_person';for(const input of [location,starts]){input.closest('label').hidden=!event;input.disabled=!event;input.required=event;}};category.onchange=update;update();
 form.onsubmit=async event=>{
  event.preventDefault();if(save.disabled)return;save.disabled=true;
  try{
   await adminRpc('nardino_stage_event_create',{p_title_en:titleEn.value.trim(),p_title_fa:titleFa.value.trim(),p_body_en:bodyEn.value.trim(),p_body_fa:bodyFa.value.trim(),p_location:location.value.trim(),p_starts_at:new Date(starts.value).toISOString(),p_published:publish.checked});
   status.textContent=l('Announcement saved.','اعلان ذخیره شد.');form.reset();update();await load();
  }catch{status.textContent=l('Announcement could not be saved.','ذخیرهٔ اعلان انجام نشد.');}
  finally{save.disabled=false;}
 };
 root.prepend(form);
}
if(management)await initManagement();else await load();
document.addEventListener('languagechange',load);
document.addEventListener('backgammonlanguage',load);
window.addEventListener('hashchange',load);
