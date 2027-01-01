import {origin,key} from './nardino-auth-config.mjs';
import {verifiedAdminSession} from './portal-session.mjs?v=admin-identity-790';
import {languages} from './academy-locales.mjs';
import {MENU_DEFINITIONS,MENU_GROUPS,defaultMenuConfig,validateMenuConfig,moveMenuEntry,setMenuHidden,setMenuText,completeMenuTranslationBatch,isMenuTestSite} from './menu-management-config.mjs?v=767';
const app=document.getElementById('menu-admin-app'),status=document.getElementById('menu-admin-status');
import {resolveEditorLanguage,editorText,editorError,editorLocalizedError} from './admin-menu-locales.mjs?v=767';
let preferred;try{preferred=localStorage.getItem('nardino-language')}catch{}
const initialLocale=resolveEditorLanguage(preferred,new URLSearchParams(location.search).get('lang'));
const l=(en)=>editorText(locale,en);
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,run)=>{const b=make('button',text);b.type='button';b.onclick=run;return b;};
let config=defaultMenuConfig(),revision=null,publishedRevision=null,saved=null,dirty=false,busy=false,locale=initialLocale,dragged=null,activeEdit=null,token=null,pendingTranslations={};
async function api(name,args={}){
 if(!isMenuTestSite(location.href))throw Error('Request failed');
 const current=await verifiedAdminSession();if(!current||sessionStorage.getItem('nardino-admin-unlock')!==current.user.id)throw Error('Admin login required');
 token=current.token;
 const r=await fetch(origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store'});
 const data=await r.json().catch(()=>null);if(!r.ok)throw Error('Request failed');return data;
}
function loadState(result){
 if(!validateMenuConfig(result?.draft)||!validateMenuConfig(result?.published)||!Number.isSafeInteger(result.draftRevision)||!Number.isSafeInteger(result.publishedRevision))throw Error('Invalid menu state');
 config=structuredClone(result.draft);pendingTranslations=result.pending&&typeof result.pending==='object'?structuredClone(result.pending):{};saved=JSON.stringify([config,pendingTranslations]);revision=result.draftRevision;publishedRevision=result.publishedRevision;dirty=false;render();
}
const editorStatus=make('p','','menu-editor-message');editorStatus.setAttribute('role','status');
const toolbar=make('div',undefined,'menu-editor-toolbar'),select=make('select');
select.setAttribute('aria-label',l('Preview and edit language','زبان پیش‌نمایش و ویرایش'));
for(const [code,name] of Object.entries(languages)){const o=make('option',name);o.value=code;select.append(o);}
select.value=locale;select.onchange=()=>{locale=select.value;try{localStorage.setItem('nardino-language',locale);}catch{}const u=new URL(location.href);u.searchParams.set('lang',locale);history.replaceState(history.state,'',u.href);updateUI();editorStatus.textContent=dirty?l('Unsaved draft · test menu unchanged.'):'';render();};
const save=button(l('Save draft','ذخیره پیش‌نویس'),()=>void run(async()=>{
 const result=await api('nardino_menu_save_draft',{p_config:config,p_expected_revision:revision,p_pending:pendingTranslations});loadState(result);editorStatus.textContent=l('Draft saved. Test menu unchanged.','پیش‌نویس ذخیره شد. منوی عمومی تغییر نکرد.');
}));
const publish=button(l('Save & Publish','ذخیره و انتشار'),()=>void run(async()=>{
 if(revision===null||!isMenuTestSite(location.href))return;
 if(MENU_GROUPS.some(group=>config[group].every(entry=>entry.hidden))&&!confirm(l('All buttons in a menu are hidden. Publish anyway?')))return;
 if(!confirm(l('Translate changed menu labels into the remaining languages and publish to test-site visitors?','متن‌های تغییرکرده به زبان‌های باقی‌مانده ترجمه و منو برای همه منتشر شود؟')))return;
 editorStatus.textContent=l('Translating changed menu labels…','ترجمه متن‌های تغییرکرده منو…');
 const next=await completeMenuTranslationBatch(config,pendingTranslations,translateLabelsBatch);
 // Do not publish any partial translation. Save completed draft, then CAS publish entire revision.
 if(dirty||Object.keys(pendingTranslations).length){
  const draft=await api('nardino_menu_save_draft',{p_config:next,p_expected_revision:revision,p_pending:{}});
  loadState(draft);
 }
 const result=await api('nardino_menu_publish',{p_expected_draft_revision:revision,p_expected_published_revision:publishedRevision});
 loadState(result);editorStatus.textContent=l('Published. All 11 languages updated.','منتشر شد. هر ۱۱ زبان به‌روزرسانی شد.');
}));
const reload=button(l('Reload saved draft','بارگیری پیش‌نویس'),()=>void run(async()=>{if(dirty&&!confirm(l('Discard unsaved edits?','تغییرات ذخیره‌نشده حذف شود؟')))return;loadState(await api('nardino_menu_admin_state'));}));
const restore=button(l('Restore default menus'),()=>{if(!confirm(l('Restore all default labels, order and visibility in the draft?')))return;pendingTranslations={};activeEdit=null;changed(defaultMenuConfig());});
const columns=make('div',undefined,'menu-editor-columns');
toolbar.append(select,save,publish,reload,restore);app.append(toolbar,editorStatus,columns);
function updateUI(){document.documentElement.lang=locale;document.documentElement.dir=['fa','ar'].includes(locale)?'rtl':'ltr';document.title='NARDINO · '+l('Menus');document.querySelector('#menu-admin-heading').textContent=l('Menus');const back=document.querySelector('#menu-admin-back');back.textContent='← '+l('Admin');back.href='./admin.html?lang='+encodeURIComponent(locale)+'#editor';document.querySelector('#menu-admin-main').textContent=l('Main Menu');document.querySelector('#menu-admin-main').href='./backgammon-board-lab.html?entry=1&menu=1&lang='+encodeURIComponent(locale);select.setAttribute('aria-label',l('Preview and edit language'));save.textContent=l('Save draft');publish.textContent=l('Save & Publish');reload.textContent=l('Reload saved draft');restore.textContent=l('Restore default menus');if(!app.hidden)status.textContent=l('All menu buttons can be hidden. Original routes stay intact.');}
function controls(){columns.inert=busy;save.disabled=busy||revision===null||!dirty||!validateMenuConfig(config);publish.disabled=busy||revision===null||!validateMenuConfig(config);reload.disabled=busy;restore.disabled=busy||revision===null;select.disabled=busy;}
async function run(fn){if(busy)return;busy=true;controls();try{await fn()}catch(e){editorStatus.textContent=l('Not completed: ')+editorError(locale,e);}finally{busy=false;controls();}}
function changed(next){config=next;dirty=JSON.stringify([config,pendingTranslations])!==saved;editorStatus.textContent=l('Unsaved draft · test menu unchanged.','پیش‌نویس ذخیره‌نشده؛ منوی عمومی تغییر نکرده است.');render();}
async function translateLabelsBatch(items){
 const session=await verifiedAdminSession();if(!session)throw Error('Admin login required');
 const storageKey='nardino-menu-translation-request';const payload=JSON.stringify([session.user.id,items]);let previous=null;
 try{previous=JSON.parse(sessionStorage.getItem(storageKey)||'null');}catch{}
 const id=previous?.payload===payload?previous.id:crypto.randomUUID();
 try{sessionStorage.setItem(storageKey,JSON.stringify({payload,id}));}catch{}
 const r=await fetch(origin+'/functions/v1/nardino-menu-translate',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},body:JSON.stringify({id,items})});
 const result=await r.json().catch(()=>null);
 if(result?.state==='pending')throw editorLocalizedError(l('Translation is still processing. Retry Save & Publish to check the same request.','ترجمه در حال انجام است. دوباره ذخیره و انتشار را بزنید تا همان درخواست بررسی شود.'));
 if(result?.state==='failed'){try{sessionStorage.removeItem(storageKey);}catch{}throw editorLocalizedError(l('Translation failed. Draft unchanged; retry when ready.','ترجمه ناموفق بود. پیش‌نویس تغییر نکرد؛ دوباره تلاش کنید.'));}
 if(!r.ok||result?.state!=='translated'||!result.result)throw editorLocalizedError(l('Translation unavailable, quota reached, or fresh admin sign-in required. Draft unchanged.','مترجم، سهمیه یا ورود تازه مدیر در دسترس نیست. پیش‌نویس تغییر نکرد.'));
 // Retain receipt request ID until inputs change, including if saving draft fails.
 return result.result;
}
async function translate(entry,definition){
 await run(async()=>{
  const source=pendingTranslations[entry.id]?.source||locale;
  const remaining=pendingTranslations[entry.id]?.remaining||Object.keys(languages).filter(code=>code!==source);
  const next=await completeMenuTranslationBatch(config,{[entry.id]:{source,remaining}},translateLabelsBatch);
  delete pendingTranslations[entry.id];changed(next);
 });
}
function render(){
 columns.replaceChildren();
 for(const group of MENU_GROUPS){
  const container=make('section',undefined,'menu-editor-group');container.append(make('h2',group==='launcher'?l('Main menu','منوی اصلی'):l('Settings drawer','کشوی تنظیمات')));
  for(const [index,entry] of config[group].entries()){
   const def=MENU_DEFINITIONS.find(d=>d.id===entry.id),review=pendingTranslations[entry.id],item=make('article',undefined,'menu-editor-item');item.dataset.hidden=String(entry.hidden);
   const preview=make('div',undefined,'menu-editor-preview');preview.append(make('strong',entry.titles[locale]));if(entry.subtitles)preview.append(make('small',entry.subtitles[locale]));item.append(preview);
   const row=make('div',undefined,'menu-editor-controls'),drag=button('☰',()=>{});drag.className='drag';drag.draggable=true;drag.setAttribute('aria-label',l('Drag to reorder','برای جابه‌جایی بکشید'));
   drag.ondragstart=e=>{dragged={group,id:entry.id};e.dataTransfer?.setData('text/plain',entry.id);};drag.ondragend=()=>{dragged=null;};item.ondragover=e=>{if(dragged?.group===group)e.preventDefault();};item.ondrop=e=>{if(dragged?.group!==group)return;e.preventDefault();const id=dragged.id;dragged=null;changed(moveMenuEntry(config,group,id,index));};
   const up=button('↑',()=>changed(moveMenuEntry(config,group,entry.id,index-1))),down=button('↓',()=>changed(moveMenuEntry(config,group,entry.id,index+1)));up.disabled=index===0;down.disabled=index===config[group].length-1;up.setAttribute('aria-label',l('Move up','حرکت به بالا'));down.setAttribute('aria-label',l('Move down','حرکت به پایین'));
   const hide=button(entry.hidden?l('Show','نمایش'):l('Hide','پنهان'),()=>changed(setMenuHidden(config,entry.id,!entry.hidden)));
   const remove=button(l('Delete from menu','حذف از منو'),()=>changed(setMenuHidden(config,entry.id,true)));remove.title=l('Hides only; original route is preserved','فقط پنهان می‌شود؛ مسیر اصلی محفوظ است');
   const edit=button(l('Edit labels','ویرایش متن'),()=>{activeEdit=activeEdit===entry.id?null:entry.id;render();});
   row.append(drag,up,down,hide,remove,edit);if(review)row.append(make('small',review.remaining.length+' '+l('languages need review','زبان نیاز به بررسی دارد'),'menu-editor-protected'));item.append(row);
   if(activeEdit===entry.id){
    const fields=make('div',undefined,'menu-editor-edit'),title=make('input');title.value=entry.titles[locale];title.maxLength=80;
    const titleLabel=make('label',l('Title','عنوان'));titleLabel.append(title);fields.append(titleLabel);
    let subtitle=null;if(entry.subtitles){subtitle=make('input');subtitle.value=entry.subtitles[locale];subtitle.maxLength=120;const label=make('label',l('Subtitle','زیرعنوان'));label.append(subtitle);fields.append(label);}
    fields.append(button(l('Apply label edits','اعمال تغییر متن'),()=>{try{const next=setMenuText(config,entry.id,locale,title.value,subtitle?.value??null);if(JSON.stringify(next)!==JSON.stringify(config)){const prior=pendingTranslations[entry.id];if(prior&&prior.source!==locale){prior.remaining=prior.remaining.filter(x=>x!==locale);if(!prior.remaining.length)delete pendingTranslations[entry.id];}else pendingTranslations[entry.id]={source:locale,remaining:Object.keys(languages).filter(x=>x!==locale)};}changed(next);}catch(e){editorStatus.textContent=editorError(locale,e);}}),button(l('Translate applied labels into all 11','ترجمه متن اعمال‌شده به ۱۱ زبان'),()=>void translate(entry,def)));
    if(review?.remaining.includes(locale))fields.append(button(l('Confirm this language reviewed','تأیید بررسی این زبان'),()=>{review.remaining=review.remaining.filter(x=>x!==locale);if(!review.remaining.length)delete pendingTranslations[entry.id];changed(config);}));
    item.append(fields);
   }
   container.append(item);
  }
  columns.append(container);
 }
 controls();
}
updateUI();status.textContent=l('Checking administrator access…');
if(!isMenuTestSite(location.href)){status.textContent=l('Test site only');}else try{
 const session=await verifiedAdminSession();
 if(!session||sessionStorage.getItem('nardino-admin-unlock')!==session.user.id||!await api('nardino_admin_enter')){status.textContent=l('Administrator sign-in required.','ورود مدیر لازم است.');const a=make('a',l('Sign in to Admin','ورود مدیر'));a.href='./account.html?admin=1&return='+encodeURIComponent(location.pathname+location.search);status.append(' ',a);}
 else{app.hidden=false;status.textContent=l('All menu buttons can be hidden. Original routes stay intact.','منوهای پیش‌نویس را ویرایش کنید. مسیرهای ضروری حذف نمی‌شوند.');render();
 try{loadState(await api('nardino_menu_admin_state'));}catch{editorStatus.textContent=l('Menu storage is not enabled yet. Preview only; publication disabled.','ذخیره منو هنوز فعال نیست. فقط پیش‌نمایش؛ انتشار غیرفعال است.');controls();}}
}catch(e){status.textContent=l('Could not verify admin access.','دسترسی مدیر تأیید نشد.');}
