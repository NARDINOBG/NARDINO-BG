import {permittedAdminPage} from './account-gate.mjs?v=admin-identity-790';
import {origin,key} from './nardino-auth-config.mjs';
import {verifiedAdminSession} from './portal-session.mjs?v=admin-identity-790';
import {nardinoDraft} from './legal-nardino.mjs?v=530';
import {version} from './legal-documents.mjs?v=room-age-access';
import {baseline,moveBlock,visibleBlocks,validateDraft} from './legal-editor-model.mjs';
import {selectLocale,interfaceText,policyLabels,originalLanguages} from './legal-editor-locales.mjs?v=2';
const root=document.querySelector('#legal-admin');
let savedLanguage='';try{savedLanguage=localStorage.getItem('nardino-language')||localStorage.getItem('nardino_lang')||'';}catch{}
const uiLocale=selectLocale(new URLSearchParams(location.search).get('lang'),savedLanguage);
const t=k=>interfaceText(uiLocale,k);
const withLang=href=>{const u=new URL(href,location.href);u.searchParams.set('lang',uiLocale);return u.href;};
document.documentElement.lang=uiLocale;
document.documentElement.dir=['fa','ar'].includes(uiLocale)?'rtl':'ltr';
document.title='NARDINO · '+t('page');
const back=document.querySelector('#legal-nav-back');
back.textContent=t('back');back.href=withLang('./admin.html?admin=1#editor');
document.querySelector('#legal-nav-public').textContent=t('viewPolicy');document.querySelector('#legal-nav-public').href=withLang('./legal.html');
root.textContent=t('loading');
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n};
const btn=(text,fn,cls='')=>{const n=el('button',text,cls);n.type='button';n.onclick=fn;return n};
const link=(text,href)=>Object.assign(el('a',text),{href});
let session,docs,rev=0,chosen=0,locale=uiLocale==='fa'?'fa':'en',dirty=false,preview=false,mode='draft',message='';
back.addEventListener('click',event=>{if(preview){event.preventDefault();preview=false;render();return;}if(busy){event.preventDefault();return;}if(dirty){event.preventDefault();if(confirm(t('discardDraft'))){dirty=false;location.assign(back.href);}}});
async function rpc(name,body){
 const response=await fetch(origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw Error(t('requestError'));
 const data=await response.json();return data;
}
async function check(){
 session=await verifiedAdminSession();
 if(!session||sessionStorage.getItem('nardino-admin-unlock')!==session.user.id||!await rpc('nardino_admin_enter',{})||!await permittedAdminPage(location.href,session))throw Error(t('auth'));
}
function field(label,value,onChange,multiline=false){
 const wrap=el('label',label),input=el(multiline?'textarea':'input');input.value=value;input.dir='auto';input.placeholder=label;input.setAttribute('aria-label',label);input.maxLength=multiline?12000:500;input.oninput=()=>{onChange(input.value);dirty=true;};wrap.append(input);return wrap;
}
function add(idx){
 docs[chosen].blocks.splice(idx,0,{id:crypto.randomUUID(),title1:'',title2:'',body:'',hidden:false});dirty=true;render();
}
function move(from,to){docs[chosen].blocks=moveBlock(docs[chosen].blocks,from,to);dirty=true;render()}
let busy=false;
async function save(review){
 if(busy)return;
 if(!validateDraft(docs)){message=t('invalid');render();return;}
 if(review&&!confirm(t('reviewConfirm')))return;
 busy=true;render();
 try{
  await check();
  const result=await rpc('nardino_legal_draft_save',{p_base_revision:rev,p_locale:locale,p_documents:docs,p_review:review,p_policy_version:version});
  rev=result.revision;mode=result.status;dirty=false;message=review?t('savedReview'):t('saved');
 }catch(e){message=[t('auth'),t('requestError')].includes(e.message)?e.message:t('requestError');}finally{busy=false;render();}
}
function render(){
 back.textContent=t(preview?'backEditor':'back');
 back.setAttribute('aria-label',back.textContent);
 const panel=el('section','','legal-admin-panel');panel.append(el('h1',t('page')));
 panel.append(el('p',t('notice'),'policy-notice'));
 panel.append(el('p',t('policyVersion')+': '+version+' · '+t('revision')+': '+rev+' · '+t(mode==='review'?'review':'draft'),'policy-status'));
 const controls=el('div','','policy-actions');
 if(rev===0&&!dirty){controls.append(btn(t('draftEnglish'),()=>{locale='en';docs=baseline(nardinoDraft,locale);render()}),btn(t('draftPersian'),()=>{locale='fa';docs=baseline(nardinoDraft,locale);render()}))}
 controls.append(btn(preview?t('edit'):t('preview'),()=>{preview=!preview;render()}),link(t('viewPolicy'),withLang('./legal.html')));
 panel.append(controls);
 const nav=el('nav','','policy-nav');nav.setAttribute('aria-label',t('policyNav'));docs.forEach((doc,i)=>{const b=btn(policyLabels[uiLocale][doc.id],()=>{chosen=i;render()});b.setAttribute('aria-current',String(i===chosen));nav.append(b)});panel.append(nav);
 const doc=docs[chosen];const sourceInfo=el('p',t('source')+': '+originalLanguages[uiLocale][locale]+' · '+t('langOriginal'),'policy-notice');const originalTitle=el('h2',doc.title,'legal-policy-title');originalTitle.dir='auto';panel.append(sourceInfo,originalTitle);
 if(preview){
  for(const b of visibleBlocks(doc.blocks)){const c=el('section','','policy-block');c.dir='auto';if(b.title1)c.append(el('h3',b.title1,'policy-title1'));if(b.title2)c.append(el('h4',b.title2,'policy-title2'));c.append(el('p',b.body,'policy-body'));panel.append(c);}
 }else{
  panel.append(btn('+ '+t('add'),()=>add(0),'policy-add'));
  doc.blocks.forEach((block,i)=>{
   const box=el('section','','policy-block'+(block.hidden?' is-hidden':''));box.dataset.blockIndex=String(i);
   const actions=el('div','','policy-actions');
   const handle=btn('↕ '+t('drag'),()=>{},'drag-handle');handle.setAttribute('aria-label',t('drag')+' '+(i+1));
   handle.onpointerdown=e=>{handle.setPointerCapture(e.pointerId);e.preventDefault();};
   handle.onpointermove=e=>{if(!handle.hasPointerCapture(e.pointerId))return;document.querySelectorAll('.drop-target').forEach(n=>n.classList.remove('drop-target'));document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-block-index]')?.classList.add('drop-target');};
   handle.onpointerup=e=>{if(!handle.hasPointerCapture(e.pointerId))return;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-block-index]');if(target)move(i,Number(target.dataset.blockIndex));else render();};
   handle.onpointercancel=()=>render();
   const up=btn('↑',()=>move(i,i-1)),down=btn('↓',()=>move(i,i+1));up.setAttribute('aria-label',t('up')+' '+(i+1));down.setAttribute('aria-label',t('down')+' '+(i+1));up.disabled=i===0;down.disabled=i===doc.blocks.length-1;
   actions.append(handle,up,down,btn(block.hidden?t('show'):t('hide'),()=>{block.hidden=!block.hidden;dirty=true;render()}),btn('× '+t('delete'),()=>{if(confirm(t('deleteConfirm'))){doc.blocks.splice(i,1);dirty=true;render()}}));
   box.append(actions,field(t('title1'),block.title1,v=>block.title1=v),field(t('title2'),block.title2,v=>block.title2=v),field(t('message'),block.body,v=>block.body=v,true));
   panel.append(box,btn('+ '+t('addHere'),()=>add(i+1),'policy-add'));
  });
 }
 const footer=el('div','','policy-actions');
 const saveBtn=btn(busy?t('busy'):t('save'),()=>save(false)),reviewBtn=btn(t('saveReview'),()=>save(true));
 saveBtn.disabled=reviewBtn.disabled=busy;
 footer.append(saveBtn,reviewBtn);
 panel.append(footer,el('p',message,'policy-status'),el('p',t('disabled'),'policy-notice'));
 if(busy)panel.querySelectorAll('button,input,textarea').forEach(n=>n.disabled=true);
 root.replaceChildren(panel);
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
try{
 await check();
 const current=await rpc('nardino_legal_draft_read',{});
 if(current){docs=current.documents;rev=current.revision;locale=current.locale;mode=current.status;if(!validateDraft(docs))throw Error(t('invalidSaved'));}
 else docs=baseline(nardinoDraft,locale);
 render();
}catch(e){
 root.replaceChildren(el('p',[t('auth'),t('requestError'),t('invalidSaved')].includes(e.message)?e.message:t('requestError')),link(t('signIn'),withLang('./account.html?admin=1&return='+encodeURIComponent(new URL('./legal-admin.html',location.href).pathname+'?admin=1&lang='+uiLocale))));
}
