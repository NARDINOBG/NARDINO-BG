import {documents,documentStatus} from './legal-documents.mjs?v=room-age-access';

const t=(en,fa)=>document.documentElement.lang==='fa'?fa:en;
function node(tag,text,cls){
 const element=document.createElement(tag);
 if(text)element.textContent=text;
 if(cls)element.className=cls;
 return element;
}
function policyText(headingLevel,source=documents,status=documentStatus){
 const content=node('div',null,'legal-text');
 for(const [id,en,fa,sections] of source){
  const section=node('section');
  section.id='policy-'+id;
  section.append(node('h'+headingLevel,t(en,fa)),node('p',status,'legal-draft'));
  for(const [heading,headingFa,body,bodyFa] of sections){
   section.append(node('h'+(headingLevel+1),t(heading,headingFa)),node('p',t(body,bodyFa)));
  }
  content.append(section);
 }
 return content;
}
export function legalPage({source=documents,status=documentStatus,tutorials=false}={}){
 const panel=node('section',null,'legal-panel');
 panel.append(node('h1',t('Legal & Policies','قوانین و سیاست‌ها')));
 if(tutorials){
  const info=node('p',t('This page describes using NARDINO. For the rules of backgammon, see ','این صفحه دربارهٔ استفاده از ناردینو است. برای قوانین تخته‌نرد، بخش '));
  const link=node('a',t('Tutorials & Rules','آموزش‌ها و قوانین'));
  link.href='./library.html?section=learning&group=backgammon'+(document.documentElement.lang==='fa'?'&lang=fa':'');
  info.append(link,document.createTextNode(t('.',' را ببین.')));
  panel.append(info);
 }
 panel.append(policyText(2,source,status));
 return panel;
}
export function registrationPolicies(consent){
 const panel=node('section',null,'legal-panel legal-registration');
 const opener=node('button',t('Read Legal & Policies','مطالعهٔ قوانین و سیاست‌ها'));
 opener.type='button';
 const status=node('small');
 status.setAttribute('aria-live','polite');
 const updateStatus=()=>status.textContent=consent.accepted?t('Accepted','پذیرفته شد'):documentStatus;
 updateStatus();
 const dialog=node('dialog',null,'legal-dialog');
 const title=node('h2',t('Legal & Policies','قوانین و سیاست‌ها'));
 title.id='legal-dialog-title';
 dialog.setAttribute('aria-labelledby',title.id);
 const scroll=node('div',null,'legal-scroll');
 scroll.tabIndex=0;
 scroll.append(policyText(3),node('p',t('End of Legal & Policies','پایان قوانین و سیاست‌ها'),'legal-draft'));
 const label=node('label',null,'legal-acceptance');
 const checkbox=node('input');
 checkbox.type='checkbox';
 checkbox.checked=consent.accepted;
 checkbox.disabled=!consent.accepted;
 checkbox.addEventListener('change',()=>{
  consent.accepted=checkbox.checked;
  updateStatus();
 });
 label.append(checkbox,node('span',t('I have read and agree to the Terms of Service and related policies.','شرایط استفاده و سیاست‌های مرتبط را خوانده‌ام و می‌پذیرم.')));
 const hint=node('small',t('Scroll to the end to enable acceptance.','برای فعال شدن پذیرش، تا انتهای متن اسکرول کن.'));
 const close=node('button',t('Done','تمام'));
 close.type='button';
 close.addEventListener('click',()=>dialog.close());
 const actions=node('div',null,'legal-actions');
 actions.append(close);
 dialog.append(title,scroll,hint,label,actions);
 const unlock=()=>{
  if(scroll.clientHeight&&scroll.scrollTop+scroll.clientHeight>=scroll.scrollHeight-2){
   checkbox.disabled=false;
   hint.hidden=true;
  }
 };
 scroll.addEventListener('scroll',unlock);
 opener.addEventListener('click',()=>{
  dialog.showModal();
  scroll.scrollTop=0;
  scroll.focus();
  requestAnimationFrame(unlock);
 });
 dialog.addEventListener('close',()=>opener.focus());
 panel.append(opener,status,dialog);
 return panel;
}
