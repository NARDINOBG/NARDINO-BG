import {verifiedSession} from './portal-session.mjs';
import {origin,key} from './nardino-auth-config.mjs';
const root=document.getElementById('newsPage');
const fa=()=>document.documentElement.lang==='fa';
const l=(en,faText)=>fa()?faText:en;
const el=(tag,content='')=>{const node=document.createElement(tag);node.textContent=content;return node;};
let session=null;
try{session=await verifiedSession();}catch{}
const headers={apikey:key,...(session?{Authorization:'Bearer '+session.token}:{})};
const request=async(path,method='GET',body)=>{
 const response=await fetch(origin+'/rest/v1/'+path,{method,headers:{...headers,...(body?{'Content-Type':'application/json','Prefer':'return=representation'}:{})},body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw new Error(await response.text());
 return response.status===204?[]:response.json();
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
 if(!translated&&!['en','fa'].includes(locale))article.append(el('small','Original English version · translation not available'));
 if(item.category==='in_person'){
  article.append(el('p',l('In-person tournament','مسابقهٔ حضوری')));
  if(item.location)article.append(el('p',l('Location: ','مکان: ')+item.location));
  if(item.starts_at)article.append(el('time',new Date(item.starts_at).toLocaleString(document.documentElement.lang)));
 }
 article.append(el('small',new Date(item.created_at).toLocaleDateString(document.documentElement.lang)));
 return article;
}
async function load(){
 const filter=new URLSearchParams({select:'*',published:'eq.true',order:'created_at.desc'});
 try{
  const items=await request('nardino_news?'+filter);
  // A notification may link to a news item older than the default API page.
  const id=location.hash.match(/^#news-([0-9a-f-]{36})$/i)?.[1];
  if(id&&!items.some(x=>x.id===id)){
   const exact=await request('nardino_news?'+new URLSearchParams({select:'*',published:'eq.true',id:'eq.'+id}));
   if(exact[0])items.push(exact[0]);
  }
  published.replaceChildren(...items.map(renderItem));
  if(!items.length)published.append(el('p',l('No announcements yet.','هنوز اعلانی منتشر نشده است.')));
  if(id)requestAnimationFrame(()=>document.getElementById('news-'+id)?.scrollIntoView({block:'start'}));
 }catch{status.textContent=l('News could not be loaded.','بارگذاری اخبار انجام نشد.');}
}
async function adminForm(){
 if(!session)return;
 try{
  const admins=await request('nardino_admins?select=user_id&user_id=eq.'+session.user.id);
  if(!admins.length)return;
 }catch{return;}
 const form=el('form');form.className='portal-fields';
 const field=(label,type='text',limit)=>{const wrap=el('label');wrap.append(el('span',label));const input=el(type==='textarea'?'textarea':'input');input.required=true;if(type==='datetime-local')input.type=type;if(limit)input.maxLength=limit;wrap.append(input);form.append(wrap);return input;};
 form.append(el('h2',l('Publish an in-person tournament','انتشار مسابقهٔ حضوری')));
 const titleEn=field('Title · English','text',140),titleFa=field('عنوان · فارسی','text',140),bodyEn=field('Announcement · English','textarea',3000),bodyFa=field('اعلان · فارسی','textarea',3000);
 const category=el('select');category.append(new Option('In-person backgammon tournament','in_person'));
 const categoryLabel=el('label');categoryLabel.append(el('span',l('Type','نوع')),category);form.append(categoryLabel);
 const location=field('Location'),starts=field('Start date and time','datetime-local');
 const publish=el('input');publish.type='checkbox';publish.checked=true;publish.defaultChecked=true;const publishLabel=el('label');publishLabel.append(publish,el('span',l('Publish now — notify all signed-in members','انتشار و اعلان به همهٔ اعضا')));form.append(publishLabel);
 const save=el('button',l('Save announcement','ذخیرهٔ اعلان'));save.type='submit';form.append(save);
 const update=()=>{const event=category.value==='in_person';for(const input of [location,starts]){input.closest('label').hidden=!event;input.disabled=!event;input.required=event;}};category.onchange=update;update();
 form.onsubmit=async event=>{
  event.preventDefault();if(save.disabled)return;save.disabled=true;
  try{
   await request('nardino_news','POST',{title_en:titleEn.value.trim(),title_fa:titleFa.value.trim(),body_en:bodyEn.value.trim(),body_fa:bodyFa.value.trim(),category:category.value,location:category.value==='in_person'?location.value.trim():null,starts_at:category.value==='in_person'&&starts.value?new Date(starts.value).toISOString():null,published:publish.checked,created_by:session.user.id});
   status.textContent=l('Announcement saved.','اعلان ذخیره شد.');form.reset();update();await load();
  }catch{status.textContent=l('Announcement could not be saved.','ذخیرهٔ اعلان انجام نشد.');}
  finally{save.disabled=false;}
 };
 root.prepend(form);
}
await load();await adminForm();
document.addEventListener('languagechange',load);
document.addEventListener('backgammonlanguage',load);
window.addEventListener('hashchange',load);
