import {verifiedSession} from './portal-session.mjs';
import {origin,key} from './nardino-auth-config.mjs';
const root=document.getElementById('newsPage');
const fa=()=>document.documentElement.lang==='fa';
const l=(en,faText)=>fa()?faText:en;
const el=(tag,content='')=>{const node=document.createElement(tag);node.textContent=content;return node;};
const session=await verifiedSession();
const headers={apikey:key,...(session?{Authorization:'Bearer '+session.token}:{})};
const request=async(path,method='GET',body)=>{
 const response=await fetch(origin+'/rest/v1/'+path,{method,headers:{...headers,...(body?{'Content-Type':'application/json','Prefer':'return=representation'}:{})},body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw new Error(await response.text());
 return response.status===204?[]:response.json();
};
const status=el('p');status.setAttribute('role','status');
function renderItem(item){
 const article=el('article');article.className='portal-panel';
 article.append(el('h2',fa()?item.title_fa:item.title_en),el('p',fa()?item.body_fa:item.body_en));
 if(item.category==='in_person'){
  article.append(el('p',l('In-person backgammon tournament','مسابقهٔ حضوری تخته‌نرد')));
  if(item.location)article.append(el('p',l('Location: ','مکان: ')+item.location));
  if(item.starts_at)article.append(el('time',new Date(item.starts_at).toLocaleString(document.documentElement.lang)));
 }
 article.append(el('small',new Date(item.created_at).toLocaleDateString(document.documentElement.lang)));
 return article;
}
async function load(){
 const filter=new URLSearchParams({select:'*',published:'eq.true',order:'created_at.desc'});
 const category=new URLSearchParams(location.search).get('category');
 if(category==='in_person')filter.set('category','eq.in_person');
 try{
  const items=await request('nardino_news?'+filter);
  root.replaceChildren(...items.map(renderItem));
  if(!items.length)root.append(el('p',l('No announcements yet.','هنوز اطلاعیه‌ای منتشر نشده است.')));
 }catch{status.textContent=l('News could not be loaded.','بارگذاری اخبار انجام نشد.');}
}
async function adminForm(){
 if(!session)return;
 try{
  const admins=await request('nardino_admins?select=user_id&user_id=eq.'+session.user.id);
  if(!admins.length)return;
 }catch{return;}
 const form=el('form');form.className='portal-fields';
 const field=(label,type='text')=>{const wrap=el('label');wrap.append(el('span',label));const input=el(type==='textarea'?'textarea':'input');input.required=true;if(type==='datetime-local')input.type=type;wrap.append(input);form.append(wrap);return input;};
 const titleEn=field('Title · English'),titleFa=field('عنوان · فارسی'),bodyEn=field('Announcement · English','textarea'),bodyFa=field('اطلاعیه · فارسی','textarea');
 const category=el('select');category.append(new Option('News and information','news'),new Option('In-person backgammon tournament','in_person'));
 const categoryLabel=el('label');categoryLabel.append(el('span','Type'),category);form.append(categoryLabel);
 const location=field('Location'),starts=field('Start date and time','datetime-local');
 const publish=el('input');publish.type='checkbox';const publishLabel=el('label');publishLabel.append(publish,el('span',l('Publish now','همین حالا منتشر کن')));form.append(publishLabel);
 const save=el('button',l('Save announcement','ذخیرهٔ اطلاعیه'));save.type='submit';form.append(save);
 const update=()=>{const event=category.value==='in_person';location.closest('label').hidden=!event;starts.closest('label').hidden=!event;};category.onchange=update;update();
 form.onsubmit=async event=>{
  event.preventDefault();save.disabled=true;
  try{
   await request('nardino_news','POST',{title_en:titleEn.value.trim(),title_fa:titleFa.value.trim(),body_en:bodyEn.value.trim(),body_fa:bodyFa.value.trim(),category:category.value,location:category.value==='in_person'?location.value.trim():null,starts_at:category.value==='in_person'&&starts.value?new Date(starts.value).toISOString():null,published:publish.checked,created_by:session.user.id});
   status.textContent=l('Announcement saved.','اطلاعیه ذخیره شد.');form.reset();update();await load();
  }catch{status.textContent=l('Announcement could not be saved.','ذخیرهٔ اطلاعیه انجام نشد.');}
  finally{save.disabled=false;}
 };
 root.prepend(form);
}
await load();await adminForm();root.append(status);
document.addEventListener('backgammonlanguage',load);
