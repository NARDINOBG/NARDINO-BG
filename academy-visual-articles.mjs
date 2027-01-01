import {adminBackURL} from './admin-back.mjs?v=1';
import {verifiedAdminSession} from './portal-session.mjs?v=player-session-1';
import {origin,key} from './nardino-auth-config.mjs';
const staticIds=['history','culture','federations','events','sources'];
const sources=[
 ['WBGF — event calendar','WBGF — تقویم مسابقات','https://wbgf.info/calendar/'],
 ['WBGF — player rankings','WBGF — رتبه‌بندی بازیکنان','https://results.wbgf.info/'],
 ['WBGF — national rankings','WBGF — رتبه‌بندی کشورها','https://wbgf.info/ranknat'],
 ['Monte Carlo World Championship','قهرمانی جهان مونت‌کارلو','https://www.backgammonworldchampionship.com/'],
 ['WBGF — official regulations','WBGF — مقررات رسمی','https://wbgf.info/regulations/']
];
const clone=v=>JSON.parse(JSON.stringify(v));
export const initialManifest=(baseline=null)=>((baseline?.learningIds)??staticIds).map(id=>({id,kind:'static',hidden:false}));
export function staticContent(data,id,lang){
 if(data?.learning){const index=lang==='fa'?1:0;if(id==='sources')return {title1:lang==='fa'?'منابع':'Sources',title2:'',sections:data.sources.map(s=>({type:'link',text:s[index],url:s[2]}))};const chapter=data.chapters.find(c=>c.id===id);return chapter?{title1:chapter.title[index],title2:'',sections:chapter.paragraphs.map(p=>({type:'paragraph',text:p[index]}))}:null;}
 if(id==='sources')return {title1:lang==='fa'?'منابع':'Sources',title2:'',sections:sources.map(([en,fa,url])=>({type:'link',text:lang==='fa'?fa:en,url}))};
 const a=data[lang==='fa'?'fa':'en'].articles.find(x=>x.id===id);return a?{title1:a.title,title2:a.subtitle??'',sections:clone(a.sections)}:null;
}
export function moveBlock(items,from,to){if(from<0||to<0||from>=items.length||to>=items.length)return items;const next=[...items];next.splice(to,0,next.splice(from,1)[0]);return next;}
export function draftFromManifest(manifest){return manifest.map(b=>b.kind==='static'?clone(b):{kind:'reuse',id:b.id,hidden:!!b.hidden});}
export function editableContent(entry,manifest,baseline,locale){
 if(entry.kind==='edit')return clone(entry);
 if(entry.kind==='static'){const source=locale==='fa'?'fa':'en';return {id:entry.id,kind:'edit',source,hidden:!!entry.hidden,...staticContent(baseline,entry.id,source)};}
 const block=manifest.find(b=>b.id===entry.id);return block?{...clone(block.source),hidden:!!entry.hidden}:null;
}
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
const safeLink=url=>typeof url==='string'&&/^https:\/\/[^\s]+$/.test(url);
const safeImage=url=>typeof url==='string'&&/^[A-Za-z0-9_/-]+\.(webp|png|jpg|jpeg|svg)$/.test(url);
function contentNode(block,id,locale,staticBlock=false,editor=false,referenceRenderer=null){
 const section=el('section','','guide academy-prose'+(staticBlock?'':' academy-published-note'));section.id=id;section.lang=staticBlock?(locale==='fa'?'fa':'en'):locale;section.dir=section.lang==='fa'||section.lang==='ar'?'rtl':'ltr';
 if(block.title1)section.append(el('h2',block.title1));
 if(block.title2&&(!staticBlock||editor)){const title2=el('h3',block.title2);title2.style.fontWeight='400';section.append(title2);}
 for(const item of block.sections){
  if(item.type==='link'&&safeLink(item.url)){const link=el('a',item.text,'portal-action');link.href=item.url;section.append(link);}
  else if(item.type==='image'&&safeImage(item.url)){const img=el('img','','academy-image');img.src=item.url;img.alt=item.text;img.loading='lazy';section.append(img);}
  else if(item.type==='heading')section.append(el('h3',item.text));
  else if(item.type==='caption')section.append(el('small',item.text,'academy-caption'));
  else if(item.type==='paragraph')section.append(el('p',item.text));
 }
 if(referenceRenderer){const refs=referenceRenderer(id,locale);if(refs)section.append(refs);}
 return section;
}
function readBlock(entry,manifest,baseline,locale,editor=false){
 if(entry.kind==='static')return {block:staticContent(baseline,entry.id,locale),staticBlock:true};
 if(entry.kind==='edit')return {block:entry,staticBlock:false};
 const row=manifest.find(x=>x.id===entry.id);
 return {block:row?.translations?.[locale]??row?.translations?.en??row?.source,staticBlock:false};
}
export function renderVisualArticles(root,manifest,baseline,locale,options={}){
 const links=el('nav','','portal-actions');root.append(links);
 for(const item of manifest){
  if(item.hidden)continue;
  const r=readBlock(item,manifest,baseline,locale);if(!r.block)continue;
  if(item.id!=='sources'&&r.block.title1){const link=el('a',r.block.title1,'portal-action');link.href='#'+item.id;links.append(link);}
  root.append(contentNode(r.block,item.id,locale,r.staticBlock,false,options.referenceRenderer));
 }
}
const testSite=()=>location.hostname==='nardinobg.github.io'&&location.pathname.startsWith('/NARDINO-BG/');
export async function fetchVisualPublication(page='backgammon'){
 if(!testSite())return null;
 const r=await fetch(origin+'/rest/v1/nardino_articles_publication_stage?select=revision,manifest&page=eq.'+encodeURIComponent(page),{headers:{apikey:key}});
 if(!r.ok)throw Error('Publication unavailable');const rows=await r.json();return rows[0]??null;
}
export async function mountVisualArticles(root,baseline,locale,l=(en,fa)=>en,options={}){
 const format=options.format??null;const adminGet=format?'nardino_learning_admin_get':'nardino_articles_admin_get';const adminArgs=format?{p_format:format}:{};
 const status=el('p');status.setAttribute('role','status');root.append(status);
 let admin=null;
 if(!testSite()){status.textContent=l('Editing is available only on the test site.','ویرایش فقط در سایت آزمایشی در دسترس است.');return;}
 const rpc=async(name,body={})=>{const r=await fetch(origin+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+admin.token,'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error('Admin request rejected');return r.json();};
 let current;
 try{admin=await verifiedAdminSession();if(!admin)throw Error('Admin login required');current=await rpc(adminGet,adminArgs);}
 catch{status.textContent=l('Fresh administrator login required.','ورود تازهٔ مدیریت لازم است.');const back=el('a',l('Back','بازگشت'),'portal-action');back.href=adminBackURL();root.append(back);return;}
 let manifest=current?.manifest??initialManifest(baseline),draft=draftFromManifest(manifest),base=current?.revision??null,requestId=null,signature='',busy=false,dirty=false,editing=false;
 const toolbar=el('div','','portal-actions'),back=el('a',l('Back','بازگشت'),'portal-action');back.href=adminBackURL();
 const publish=el('button',l('Save & Publish','ذخیره و انتشار'));publish.type='button';toolbar.append(back,publish);root.append(toolbar);
 const list=el('div');root.append(list);
 const resetDirty=()=>{dirty=true;requestId=null;signature='';};
 const guard=e=>{if(dirty&&!busy){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',guard);
 function draw(){
  list.replaceChildren();publish.disabled=busy||editing||!dirty;
  const addAt=index=>{const b=el('button',l('+ Add block here','+ افزودن بخش در اینجا'));b.type='button';b.disabled=busy||editing;b.onclick=()=>{const id='block-'+crypto.randomUUID();draft.splice(index,0,{id,kind:'edit',source:null,hidden:false,title1:'',title2:'',sections:[{type:'paragraph',text:''}]});resetDirty();draw();edit(index);};return b;};
  list.append(addAt(0));
  draft.forEach((entry,index)=>{
   const result=readBlock(entry,manifest,baseline,locale,true);if(!result.block)return;
   const card=contentNode(result.block,entry.id,locale,result.staticBlock,true,options.referenceRenderer);card.dataset.blockId=entry.id;if(entry.hidden){card.style.opacity='.55';card.append(el('small',l('Hidden from public','از دید عمومی پنهان')));}
   const controls=el('div','','portal-actions');
   const button=(label,fn,disabled=false)=>{const b=el('button',label);b.type='button';b.disabled=busy||editing||disabled;b.onclick=fn;controls.append(b);return b;};
   button(l('Edit','ویرایش'),()=>edit(index));
   const drag=button(l('↕ Drag','↕ جابه‌جایی'),()=>{});drag.style.touchAction='none';drag.setAttribute('aria-label',l('Drag block or use move buttons','بخش را بکش یا دکمه‌های حرکت را بزن'));
   drag.addEventListener('pointerdown',e=>{if(drag.disabled)return;drag.setPointerCapture(e.pointerId);let target=index;const moved=ev=>{const hit=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('[data-block-id]');const j=draft.findIndex(x=>x.id===hit?.dataset.blockId);if(j>=0)target=j;};
    const finish=()=>{drag.removeEventListener('pointermove',moved);drag.removeEventListener('pointerup',finish);drag.removeEventListener('pointercancel',cancel);if(target!==index){draft=moveBlock(draft,index,target);resetDirty();draw();}};
    const cancel=()=>{drag.removeEventListener('pointermove',moved);drag.removeEventListener('pointerup',finish);drag.removeEventListener('pointercancel',cancel);};
    drag.addEventListener('pointermove',moved);drag.addEventListener('pointerup',finish);drag.addEventListener('pointercancel',cancel);
   });
   button('↑',()=>{draft=moveBlock(draft,index,index-1);resetDirty();draw();},index===0).setAttribute('aria-label',l('Move up','انتقال به بالا'));
   button('↓',()=>{draft=moveBlock(draft,index,index+1);resetDirty();draw();},index===draft.length-1).setAttribute('aria-label',l('Move down','انتقال به پایین'));
   button(entry.hidden?l('Show','نمایش'):l('Hide','پنهان'),()=>{draft[index]={...entry,hidden:!entry.hidden};resetDirty();draw();});
   button(l('× Delete block','× حذف بخش'),()=>{if(!confirm(l('Remove this entire block from the draft? Public page stays unchanged until Publish.','کل این بخش از پیش‌نویس حذف شود؟ صفحهٔ عمومی تا انتشار تغییر نمی‌کند.')))return;draft.splice(index,1);resetDirty();draw();});
   card.prepend(controls);list.append(card,addAt(index+1));
  });
 }
 function edit(index){
  if(editing||busy)return;editing=true;draw();const entry=draft[index],value=editableContent(entry,manifest,baseline,locale);if(!value){editing=false;draw();return;}
  const card=[...list.querySelectorAll('[data-block-id]')].find(x=>x.dataset.blockId===entry.id);const form=el('form','','portal-panel portal-fields');form.append(el('h2',l('Edit block','ویرایش بخش')));
  const field=(label,tag,text,limit)=>{const wrap=el('label');wrap.append(el('span',label));const input=el(tag);input.value=text;input.dir='auto';input.maxLength=limit;wrap.append(input);form.append(wrap);return input;};
  const title1=field(l('Title 1','عنوان ۱'),'input',value.title1,500),title2=field(l('Title 2 (optional)','عنوان ۲ (اختیاری)'),'input',value.title2,500);
  const fields=value.sections.map(s=>{const input=field(s.type==='link'?l('Link label','عنوان لینک'):s.type==='heading'?l('Subheading','زیرعنوان'):s.type==='image'?l('Image caption','توضیح تصویر'):l('Body / message','متن / پیام'),'textarea',s.text,4000);if(s.url)form.append(el('small',s.url));return {s,input};});
  const addText=el('button',l('+ Add paragraph','+ افزودن پاراگراف'));addText.type='button';form.append(addText);
  const save=el('button',l('Save draft block','ذخیرهٔ بخش پیش‌نویس'));save.type='submit';const cancel=el('button',l('Cancel','انصراف'));cancel.type='button';cancel.onclick=()=>{editing=false;draw();};form.append(save,cancel);
  addText.onclick=()=>{const s={type:'paragraph',text:''},input=field(l('Body / message','متن / پیام'),'textarea','',4000);fields.push({s,input});form.append(addText,save,cancel);};
  form.onsubmit=e=>{e.preventDefault();const next={...value,title1:title1.value,title2:title2.value,sections:fields.map(({s,input})=>({...s,text:input.value}))};if(JSON.stringify(next)!==JSON.stringify(value)){next.source=null;draft[index]=next;resetDirty();}editing=false;draw();};
  card?.after(form);form.scrollIntoView({block:'nearest'});
 }
 publish.onclick=async()=>{
  if(!dirty||busy)return;
  if(!confirm(l('Publish this whole page? Every changed or new block must translate successfully.','کل صفحه منتشر شود؟ تمام بخش‌های تغییرکرده یا جدید باید ترجمه شوند.')))return;
  busy=true;draw();const sig=JSON.stringify([base,draft]);if(sig!==signature||!requestId){signature=sig;requestId=crypto.randomUUID();}
  status.textContent=l('Publishing page atomically…','در حال انتشار یکپارچهٔ صفحه…');
  try{
   const r=await fetch(origin+'/functions/v1/nardino-library-translate',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+admin.token,'Content-Type':'application/json'},body:JSON.stringify({action:format?'publishLearning':'publishArticles',format,id:requestId,base,draft})});
   const result=await r.json();
   if(result.state==='published'){dirty=false;current=await rpc(adminGet,adminArgs);manifest=current.manifest;base=current.revision;draft=draftFromManifest(manifest);status.textContent=l('Published.','منتشر شد.');}
   else if(result.state==='pending')status.textContent=l('Pending. Publish again to check the same request.','در حال انجام؛ برای بررسی همان درخواست دوباره انتشار بده.');
   else{if(result.state==='failed')requestId=null;status.textContent=l('Not published. Previous public page remains. Check quota or reload if another editor changed it.','منتشر نشد. صفحهٔ قبلی عمومی باقی است. سهمیه یا تغییرات دیگر را بررسی کن.');}
  }catch{status.textContent=l('Response unavailable; retry checks the same request.','پاسخ در دسترس نیست؛ تلاش دوباره همان درخواست را بررسی می‌کند.');}
  finally{busy=false;draw();}
 };
 draw();return {draft};
}
