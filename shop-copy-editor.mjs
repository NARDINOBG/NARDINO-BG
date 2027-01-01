import {verifiedAdminSession} from './portal-session.mjs';
import {origin,key} from './nardino-auth-config.mjs';
const params=new URLSearchParams(location.search),manage=params.get('admin')==='1';
const supported=['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
const locale=(()=>{let l=params.get('lang');try{l=l||localStorage.getItem('nardino-language')||localStorage.getItem('lang')}catch{}return supported.includes(l)?l:'en';})();
const fa=locale==='fa', l=(en,ps)=>fa?ps:en;
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.addEventListener('click',fn);return b;};
let admin=null,publicCopy={};
const request=async(path,body,priv=false)=>{
 const r=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers:{apikey:key,...(priv?{Authorization:'Bearer '+admin.token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store'});
 if(!r.ok)throw Error(l('Request failed','درخواست ناموفق بود'));return r.json();
};
const refresh=async()=>{const rows=await request('/rest/v1/nardino_shop_copy?select=anchor,blocks&locale=eq.'+encodeURIComponent(locale));publicCopy=Object.fromEntries(rows.map(r=>[r.anchor,r.blocks]));};
const modal=el('dialog','','shop-copy-editor');document.body.append(modal);
let editor=null;
function renderEditor(){
 const {anchor,blocks}=editor;modal.replaceChildren();
 const title=el('h2',l('Edit showroom copy','ویرایش متن پیش‌نمایش')+' · '+anchor);modal.append(title,el('p',l('Sample catalogue details and prices are not changed.','مشخصات نمونه و قیمت تغییر نمی‌کنند.')));
 const list=el('div','','shop-copy-list');modal.append(list);
 function repaint(){list.replaceChildren();const add=i=>button(l('+ Add block','+ افزودن بلوک'),()=>{blocks.splice(i,0,{id:crypto.randomUUID(),title1:'',title2:'',message:'',hidden:false});repaint();});list.append(add(0));
 const move=(from,to)=>{if(from===to||to<0||to>=blocks.length)return;blocks.splice(to,0,blocks.splice(from,1)[0]);repaint();};
 blocks.forEach((b,i)=>{
  const card=el('section','','shop-copy-block');if(b.hidden)card.classList.add('is-hidden');
  const controls=el('div','','shop-copy-controls');const grip=button('↕',()=>{});grip.draggable=true;grip.setAttribute('aria-label',l('Drag block','کشیدن بلوک'));
  grip.addEventListener('dragstart',e=>e.dataTransfer.setData('text/plain',String(i)));
  card.addEventListener('dragover',e=>e.preventDefault());card.addEventListener('drop',e=>{e.preventDefault();move(Number(e.dataTransfer.getData('text/plain')),i);});
  let pointer=null;
  grip.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;pointer=e.pointerId;grip.setPointerCapture(pointer)});
  grip.addEventListener('pointerup',e=>{if(pointer!==e.pointerId)return;pointer=null;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.shop-copy-block');if(target)move(i,Number(target.dataset.index));});
  grip.addEventListener('pointercancel',()=>{pointer=null;});card.dataset.index=i;
  controls.append(grip,button('↑',()=>move(i,i-1)),button('↓',()=>move(i,i+1)),button(b.hidden?l('Show','نمایش'):l('Hide','مخفی'),()=>{b.hidden=!b.hidden;repaint();}),button('×',()=>{if(confirm(l('Delete this draft block?','بلوک پیش‌نویس حذف شود؟'))){blocks.splice(i,1);repaint();}}));
  card.append(controls);
  for(const [field,label,max] of [['title1','Title 1',200],['title2','Title 2',200],['message','Message',3000]]){
   const labelNode=el('label',label),input=el(field==='message'?'textarea':'input');input.value=b[field];input.maxLength=max;input.addEventListener('input',()=>b[field]=input.value);labelNode.append(input);card.append(labelNode);
  }
  list.append(card,add(i+1));
 });}repaint();
 const status=el('p');status.setAttribute('role','status');
 const save=button(l('Save & Publish','ذخیره و انتشار'),async()=>{if(blocks.some(b=>!b.title1.trim())){status.textContent=l('Title 1 required for every block','عنوان اول الزامی است');return;}if(!confirm(l('Publish these changes to the test showroom in 11 languages?','تغییرات پیش‌نمایش در ۱۱ زبان منتشر شود؟')))return;save.disabled=true;status.textContent=l('Saving…','در حال ذخیره…');
 try{const payload={id:crypto.randomUUID(),anchor,base:editor.revision,blocks};const result=await request('/functions/v1/nardino-shop-copy',payload,true);if(result.state!=='published')throw Error('Publication incomplete');await refresh();mount();modal.close();}catch{status.textContent=l('Not published. Previous copy remains unchanged. Reload before retrying.','منتشر نشد. متن قبلی دست‌نخورده است. پیش از تلاش دوباره صفحه را تازه کنید.');}finally{save.disabled=false;}});
 modal.append(status,save,button(l('Cancel','انصراف'),()=>modal.close()));
}
async function open(anchor){try{admin=await verifiedAdminSession();if(!admin)throw Error('Admin');const row=await request('/rest/v1/rpc/nardino_shop_copy_admin',{p_anchor:anchor},true);editor={anchor,revision:row.revision,blocks:row.blocks.map(({id,title1,title2,message,hidden})=>({id,title1,title2,message,hidden}))};renderEditor();modal.showModal();}catch{alert(l('Fresh admin login required or service unavailable.','ورود تازهٔ ادمین لازم است یا سرویس در دسترس نیست.'));}}
function mount(){
 const anchors=[['hero',document.querySelector('.heroText')],['collection',document.querySelector('#collection .sectionHead')],...Array.from(document.querySelectorAll('[data-copy-anchor]')).map(n=>[n.dataset.copyAnchor,n])];
 const active=document.querySelector('[data-category][aria-pressed=true]')?.dataset.category;
 if(active&&active!=='all')anchors.push(['category-'+active,document.querySelector('#collection .notice')]);
 document.querySelectorAll('.shop-copy-slot').forEach(n=>n.remove());
 for(const [anchor,node] of anchors){if(!node)continue;const slot=el('div','','shop-copy-slot');slot.dataset.anchor=anchor;for(const b of publicCopy[anchor]||[]){const section=el('section','','shop-copy-public');section.append(el('h3',b.title1),el('h4',b.title2),el('p',b.message));slot.append(section);}
 if(admin)slot.append(button(l('Edit copy','ویرایش متن'),()=>open(anchor)));
 if(slot.childNodes.length){if(anchor==='hero')node.append(slot);else node.after(slot);}
 }
}
if(manage){try{admin=await verifiedAdminSession();if(admin&&await request('/rest/v1/rpc/nardino_admin_enter',{},true)===true){const header=el('p',l('Admin showroom editor · test catalogue only','ویرایش پیش‌نمایش ادمین · فقط نمونه'),'shop-copy-admin-label');header.append(button(l('Back to Admin','بازگشت به ادمین'),()=>location.assign('./admin.html')));document.querySelector('main').prepend(header);document.querySelector('#cartOpen').hidden=true;}else{admin=null;const a=el('a',l('Sign in as Admin','ورود ادمین'));a.href='./account.html?admin=1&return='+encodeURIComponent(location.pathname+location.search);document.querySelector('main').prepend(a);}}catch{}}
try{await refresh();}catch{}
mount();document.addEventListener('nardinoShopCategory',mount);
