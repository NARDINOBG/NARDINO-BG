import {permittedAdminPage} from './account-gate.mjs?v=admin-identity-790';
import {verifiedAdminSession} from './portal-session.mjs';
import {origin,key} from './nardino-auth-config.mjs';
import {shopLocale,shopDirection,shopText,shopAnchorText,isShopStaging} from './shop-i18n.mjs?v=2';
const params=new URLSearchParams(location.search),manage=params.get('admin')==='1';
let storage;try{storage=localStorage}catch{}
const locale=shopLocale(location.search,storage),t=(key,vars)=>shopText(locale,key,vars);
const adminURL=new URL('./admin.html',location.href);adminURL.searchParams.set('lang',locale);adminURL.hash='editor';
if(isShopStaging(new URL(location.href))){
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,label)=>{const b=el('button',text);b.type='button';if(label)b.setAttribute('aria-label',label);b.addEventListener('click',fn);return b;};
let admin=null,publicCopy={};
const request=async(path,body,priv=false)=>{
 const r=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{apikey:key,...(priv?{Authorization:'Bearer '+admin.token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store'});
 if(!r.ok)throw Error(t('requestFailed'));return r.json();
};
const refresh=async()=>{const rows=await request('/rest/v1/nardino_shop_copy?select=anchor,blocks&locale=eq.'+encodeURIComponent(locale));publicCopy=Object.fromEntries(rows.map(r=>[r.anchor,r.blocks]));};
const modal=el('dialog','','shop-copy-editor');modal.dir=shopDirection(locale);modal.setAttribute('aria-label',t('editShowroom'));document.body.append(modal);
let editor=null;const draftChanged=()=>!!editor&&JSON.stringify(editor.blocks)!==editor.original;modal.addEventListener('cancel',e=>{if(draftChanged()&&!confirm(t('discard')))e.preventDefault();});
function renderEditor(){
 const {anchor,blocks}=editor;modal.replaceChildren();
 const title=el('h2',t('editShowroom')+' · '+shopAnchorText(locale,anchor));modal.append(title,el('p',t('catalogueUnchanged')));
 const list=el('div','','shop-copy-list');modal.append(list);
 function repaint(){list.replaceChildren();const add=i=>button(t('addBlock'),()=>{blocks.splice(i,0,{id:crypto.randomUUID(),title1:'',title2:'',message:'',hidden:false});repaint();});list.append(add(0));
 const move=(from,to)=>{if(from===to||to<0||to>=blocks.length)return;blocks.splice(to,0,blocks.splice(from,1)[0]);repaint();};
 blocks.forEach((b,i)=>{
  const card=el('section','','shop-copy-block');if(b.hidden)card.classList.add('is-hidden');
  const controls=el('div','','shop-copy-controls');const grip=button('↕',()=>{});grip.draggable=true;grip.setAttribute('aria-label',t('dragBlock'));
  grip.addEventListener('dragstart',e=>e.dataTransfer.setData('text/plain',String(i)));
  card.addEventListener('dragover',e=>e.preventDefault());card.addEventListener('drop',e=>{e.preventDefault();move(Number(e.dataTransfer.getData('text/plain')),i);});
  let pointer=null;
  grip.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;pointer=e.pointerId;grip.setPointerCapture(pointer)});
  grip.addEventListener('pointerup',e=>{if(pointer!==e.pointerId)return;pointer=null;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.shop-copy-block');if(target)move(i,Number(target.dataset.index));});
  grip.addEventListener('pointercancel',()=>{pointer=null;});card.dataset.index=i;
  controls.append(grip,button('↑',()=>move(i,i-1),t('moveUp')),button('↓',()=>move(i,i+1),t('moveDown')),button(b.hidden?t('show'):t('hide'),()=>{b.hidden=!b.hidden;repaint();}),button('×',()=>{if(confirm(t('deleteConfirm'))){blocks.splice(i,1);repaint();}},t('deleteBlock')));
  card.append(controls);
  for(const [field,label,max] of [['title1',t('title1'),200],['title2',t('title2'),200],['message',t('message'),3000]]){
   const labelNode=el('label',label),input=el(field==='message'?'textarea':'input');input.value=b[field];input.placeholder=label;input.dir='auto';input.maxLength=max;input.addEventListener('input',()=>b[field]=input.value);labelNode.append(input);card.append(labelNode);
  }
  list.append(card,add(i+1));
 });}repaint();
 const status=el('p');status.setAttribute('role','status');
 const save=button(t('save'),async()=>{if(blocks.some(b=>!b.title1.trim())){status.textContent=t('titleRequired');return;}if(!confirm(t('publishConfirm')))return;save.disabled=true;status.textContent=t('saving');
 try{const payload={id:crypto.randomUUID(),anchor,base:editor.revision,blocks};const result=await request('/functions/v1/nardino-shop-copy',payload,true);if(result.state!=='published')throw Error('Publication incomplete');await refresh();mount();editor.original=JSON.stringify(editor.blocks);modal.close();}catch{status.textContent=t('notPublished');}finally{save.disabled=false;}});
 modal.append(status,save,button(t('cancel'),()=>{if(!draftChanged()||confirm(t('discard')))modal.close()}));
}
async function open(anchor){try{admin=await verifiedAdminSession();if(!admin||await request('/rest/v1/rpc/nardino_admin_enter',{},true)!==true||!await permittedAdminPage(location.href,admin))throw Error('Admin');const row=await request('/rest/v1/rpc/nardino_shop_copy_admin',{p_anchor:anchor},true);editor={anchor,revision:row.revision,blocks:row.blocks.map(({id,title1,title2,message,hidden})=>({id,title1,title2,message,hidden}))};editor.original=JSON.stringify(editor.blocks);renderEditor();modal.showModal();}catch{alert(t('adminRequired'));}}
function mount(){
 const anchors=[['hero',document.querySelector('.heroText')],['collection',document.querySelector('#collection .sectionHead')],...Array.from(document.querySelectorAll('[data-copy-anchor]')).map(n=>[n.dataset.copyAnchor,n])];
 const active=document.querySelector('[data-category][aria-pressed=true]')?.dataset.category;
 if(active&&active!=='all')anchors.push(['category-'+active,document.querySelector('#collection .notice')]);
 document.querySelectorAll('.shop-copy-slot').forEach(n=>n.remove());
 for(const [anchor,node] of anchors){if(!node)continue;const slot=el('div','','shop-copy-slot');slot.dataset.anchor=anchor;for(const b of publicCopy[anchor]||[]){const section=el('section','','shop-copy-public');section.append(el('h3',b.title1),el('h4',b.title2),el('p',b.message));slot.append(section);}
 if(admin)slot.append(button(t('editCopy'),()=>open(anchor)));
 if(slot.childNodes.length){if(anchor==='hero')node.append(slot);else node.after(slot);}
 }
}
if(manage){try{admin=await verifiedAdminSession();if(admin&&await request('/rest/v1/rpc/nardino_admin_enter',{},true)===true&&await permittedAdminPage(location.href,admin)){const header=el('p',t('adminShowroom'),'shop-copy-admin-label');header.append(button(t('backAdmin'),()=>location.assign(adminURL.href)));document.querySelector('main').prepend(header);const topBack=document.querySelector('#back');topBack.href=adminURL.href;topBack.textContent=t('backAdmin');document.querySelector('#cartOpen').hidden=true;}else{admin=null;const a=el('a',t('signAdmin'));a.href='./account.html?admin=1&lang='+encodeURIComponent(locale)+'&return='+encodeURIComponent(location.pathname+location.search);document.querySelector('main').prepend(a);}}catch{admin=null;}}
try{await refresh();}catch{}
mount();document.addEventListener('nardinoShopCategory',mount);

}
