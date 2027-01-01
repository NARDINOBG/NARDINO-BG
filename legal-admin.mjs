import {origin,key} from './nardino-auth-config.mjs';
import {verifiedAdminSession} from './portal-session.mjs?v=player-session-1';
import {nardinoDraft} from './legal-nardino.mjs?v=530';
import {documents,version} from './legal-documents.mjs?v=room-age-access';
import {baseline,moveBlock,visibleBlocks,validateDraft} from './legal-editor-model.mjs';
const root=document.querySelector('#legal-admin');
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n};
const btn=(text,fn,cls='')=>{const n=el('button',text,cls);n.type='button';n.onclick=fn;return n};
const link=(text,href)=>Object.assign(el('a',text),{href});
let session,docs,rev=0,chosen=0,locale='en',dirty=false,preview=false,mode='draft',message='';
async function rpc(name,body){
 const response=await fetch(origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw Error('Access expired or revision changed; reload before retrying.');
 const data=await response.json();return data;
}
async function check(){
 session=await verifiedAdminSession();
 if(!session||sessionStorage.getItem('nardino-admin-unlock')!==session.user.id||!await rpc('nardino_admin_enter',{}))throw Error('Fresh admin sign-in required.');
}
function field(label,value,onChange,multiline=false){
 const wrap=el('label',label),input=el(multiline?'textarea':'input');input.value=value;input.maxLength=multiline?12000:500;input.oninput=()=>{onChange(input.value);dirty=true;};wrap.append(input);return wrap;
}
function add(idx){
 docs[chosen].blocks.splice(idx,0,{id:crypto.randomUUID(),title1:'',title2:'',body:'',hidden:false});dirty=true;render();
}
function move(from,to){docs[chosen].blocks=moveBlock(docs[chosen].blocks,from,to);dirty=true;render()}
let busy=false;
async function save(review){
 if(busy)return;
 if(!validateDraft(docs)){message='Every block needs a title or message. Check empty blocks and field limits.';render();return;}
 if(review&&!confirm('Save this private draft for policy review? This will not change the public policies or registration consent.'))return;
 busy=true;render();
 try{
  await check();
  const result=await rpc('nardino_legal_draft_save',{p_base_revision:rev,p_locale:locale,p_documents:docs,p_review:review,p_policy_version:version});
  rev=result.revision;mode=result.status;dirty=false;message=review?'Saved for review. No public changes.':'Private draft saved. No public changes.';
 }catch(e){message=e.message;}finally{busy=false;render();}
}
function render(){
 const panel=el('section','','legal-admin-panel');panel.append(el('h1','Legal & Policies'));
 panel.append(el('p','PRIVATE DRAFT — Existing public policies and registration consent are not edited by this tool. Formal release requires reviewed translations, a new policy version and a coordinated registration/acceptance update.','policy-notice'));
 panel.append(el('p','Current registration policy version: '+version+' · Draft revision: '+rev+' · '+mode,'policy-status'));
 const controls=el('div','','policy-actions');
 if(rev===0&&!dirty){controls.append(btn('Draft in English',()=>{locale='en';docs=baseline(nardinoDraft,locale);render()}),btn('Draft in فارسی',()=>{locale='fa';docs=baseline(nardinoDraft,locale);render()}))}
 controls.append(btn(preview?'Edit draft':'Preview visible draft',()=>{preview=!preview;render()}),link('Read current public policy','./legal.html'));
 panel.append(controls);
 const nav=el('nav','','policy-nav');docs.forEach((doc,i)=>{const b=btn(doc.title,()=>{chosen=i;render()});b.setAttribute('aria-current',String(i===chosen));nav.append(b)});panel.append(nav);
 const doc=docs[chosen];panel.append(el('h2',doc.title,'legal-policy-title'));
 if(preview){
  for(const b of visibleBlocks(doc.blocks)){const c=el('section','','policy-block');if(b.title1)c.append(el('h3',b.title1,'policy-title1'));if(b.title2)c.append(el('h4',b.title2,'policy-title2'));c.append(el('p',b.body,'policy-body'));panel.append(c);}
 }else{
  panel.append(btn('+ Add block',()=>add(0),'policy-add'));
  doc.blocks.forEach((block,i)=>{
   const box=el('section','','policy-block'+(block.hidden?' is-hidden':''));box.dataset.blockIndex=String(i);
   const actions=el('div','','policy-actions');
   const handle=btn('↕ Drag',()=>{},'drag-handle');handle.setAttribute('aria-label','Drag block '+(i+1));
   handle.onpointerdown=e=>{handle.setPointerCapture(e.pointerId);e.preventDefault();};
   handle.onpointermove=e=>{if(!handle.hasPointerCapture(e.pointerId))return;document.querySelectorAll('.drop-target').forEach(n=>n.classList.remove('drop-target'));document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-block-index]')?.classList.add('drop-target');};
   handle.onpointerup=e=>{if(!handle.hasPointerCapture(e.pointerId))return;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-block-index]');if(target)move(i,Number(target.dataset.blockIndex));else render();};
   handle.onpointercancel=()=>render();
   const up=btn('↑',()=>move(i,i-1)),down=btn('↓',()=>move(i,i+1));up.disabled=i===0;down.disabled=i===doc.blocks.length-1;
   actions.append(handle,up,down,btn(block.hidden?'Show':'Hide',()=>{block.hidden=!block.hidden;dirty=true;render()}),btn('× Delete',()=>{if(confirm('Remove this block from the private draft?')){doc.blocks.splice(i,1);dirty=true;render()}}));
   box.append(actions,field('Title 1',block.title1,v=>block.title1=v),field('Title 2 (optional)',block.title2,v=>block.title2=v),field('Message',block.body,v=>block.body=v,true));
   panel.append(box,btn('+ Add block here',()=>add(i+1),'policy-add'));
  });
 }
 const footer=el('div','','policy-actions');
 const saveBtn=btn('Save draft',()=>save(false)),reviewBtn=btn('Save for review',()=>save(true));
 saveBtn.disabled=reviewBtn.disabled=busy;
 footer.append(saveBtn,reviewBtn);
 panel.append(footer,el('p',message,'policy-status'),el('p','Publication and automatic legal translation are intentionally unavailable here until policy and consent review is complete.','policy-notice'));
 if(busy)panel.querySelectorAll('button,input,textarea').forEach(n=>n.disabled=true);
 root.replaceChildren(panel);
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
try{
 await check();
 const current=await rpc('nardino_legal_draft_read',{});
 if(current){docs=current.documents;rev=current.revision;locale=current.locale;mode=current.status;if(!validateDraft(docs))throw Error('Saved draft cannot be safely displayed.');}
 else docs=baseline(nardinoDraft,locale);
 render();
}catch(e){
 root.replaceChildren(el('p',e.message),link('Sign in to Admin','./account.html?admin=1&return='+encodeURIComponent(new URL('./legal-admin.html',location.href).pathname+'?admin=1')));
}
