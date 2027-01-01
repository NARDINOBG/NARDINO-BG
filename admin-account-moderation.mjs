import {origin,key} from './nardino-auth-config.mjs';
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;};
export const moderationDialogOpen=()=>Boolean(document.querySelector('.nd-moderation-dialog[open]'));
export function mountModerationButtons(card,account,{api,token,l,capabilities,onChanged}){
 const row=el('div','','nd-stat-controls');card.append(row);
 const protectedRow=account.protected===true, available=typeof account.action_ref==='string';
 if(protectedRow)row.append(el('small',l('Protected administrator or own account.','حساب مدیریت یا حساب خودت محافظت شده است.')));
 if(!available)row.append(el('small',l('Moderation unavailable.','مدیریت حساب در دسترس نیست.')));
 const button=(name,fa,action)=>{const b=el('button',l(name,fa));b.type='button';b.disabled=protectedRow||!available;b.onclick=()=>void open(action);row.append(b);};
 button('Notice','هشدار','notice');button('Ban','مسدود کردن','ban');button('Delete account','حذف حساب','delete');
 async function open(action){
  const dialog=el('dialog','','nd-moderation-dialog');dialog.style.cssText='max-width:min(92vw,540px);width:100%;background:#152844;color:#fff;border:1px solid #c5a266;border-radius:12px;padding:16px;';
  const form=el('form','','portal-fields'),status=el('p');status.setAttribute('role','status');
  const title=action==='notice'?l('Private notice','هشدار خصوصی'):action==='ban'?l('Ban','مسدود کردن'):l('Delete NARDINO account','حذف حساب ناردینو');
  form.append(el('h3',title),el('small',account.username||account.email_masked||l('Profile incomplete','پروفایل تکمیل نشده')));
  const field=(label,tag,limit)=>{const wrap=el('label'),input=el(tag);wrap.append(el('span',label),input);input.required=true;input.maxLength=limit;input.dir='auto';form.append(wrap);return input;};
  let reason,titleInput,days,ack,permitted=false;
  if(action==='notice'){
   titleInput=field(l('Warning title','عنوان هشدار'),'input',140);reason=field(l('Warning message','متن هشدار'),'textarea',3000);permitted=capabilities?.notice_enabled===true&&account.confirmed;
  }else if(action==='ban'){
   reason=field(l('Ban reason','دلیل مسدود کردن'),'textarea',3000);days=field(l('Ban duration (days)','مدت مسدودیت (روز)'),'input',3);days.type='number';days.min=1;days.max=365;days.value=7;
   status.textContent=l('Ban is not enabled. Complete server enforcement is still required.','مسدودیت فعال نیست. اجرای کامل در سرور لازم است.');
  }else{
   form.append(el('p',l('This permanently closes the NARDINO login across its games. Existing history, registration and stale room records are retained.','این کار ورود ناردینو را برای همه بازی‌ها دائماً می‌بندد. سوابق، ثبت‌نام و اتاق‌های قدیمی باقی می‌مانند.')),
    el('small',l('Only profile-less inactive accounts are eligible.','فقط حساب‌های غیرفعال بدون پروفایل قابل حذف‌اند.')));
   reason=field(l('Delete reason (required)','دلیل حذف (الزامی)'),'textarea',3000);ack=field(l('Type DELETE NARDINO ACCOUNT to confirm','برای تأیید عبارت DELETE NARDINO ACCOUNT را بنویس'),'input',32);ack.dir='ltr';
  }
  const controls=el('div','','nd-stat-controls'),submit=el('button',action==='notice'?l('Send notice','ارسال هشدار'):action==='ban'?l('Ban','مسدود کردن'):l('Delete permanently','حذف دائمی'));submit.type='submit';submit.disabled=!permitted;
  const cancel=el('button',l('Cancel','انصراف'));cancel.type='button';cancel.onclick=()=>dialog.close();controls.append(submit,cancel);form.append(status,controls);dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  if(action==='delete'){
   status.textContent=l('Loading moderation permission…','در حال بررسی دسترسی مدیریت…');
   try{const permission=await api('rpc/nardino_moderation_delete_eligibility',token,{p_ref:account.action_ref});permitted=permission?.eligible===true&&permission?.enabled===true;submit.disabled=!permitted;
    status.textContent=permission?.eligible===false?l('Account has linked or active data; manual review required.','حساب دادهٔ مرتبط یا فعال دارد؛ بررسی دستی لازم است.'):permitted?'':l('Shared-account moderation is disabled.','مدیریت حساب‌های مشترک غیرفعال است.');
   }catch{status.textContent=l('Moderation unavailable.','مدیریت حساب در دسترس نیست.');}
  }else if(action==='notice'&&!permitted){status.textContent=l('Shared-account moderation is disabled.','مدیریت حساب‌های مشترک غیرفعال است.');}
  let requestId=null,signature='';
  form.onsubmit=async e=>{
   e.preventDefault();if(!permitted||submit.disabled)return;
   if(!reason.value.trim()){status.textContent=l('The reason is required.','دلیل الزامی است.');return;}
   if(action==='delete'&&ack.value!=='DELETE NARDINO ACCOUNT')return;
   if(!confirm(action==='notice'?l('Send this private notice to the selected account?','این هشدار خصوصی به حساب انتخاب‌شده ارسال شود؟'):l('Confirm irreversible account deletion?','حذف غیرقابل بازگشت حساب تأیید شود؟')))return;
   const signatureNew=JSON.stringify([reason.value.trim(),titleInput?.value.trim(),account.action_ref,action]);if(signature!==signatureNew||!requestId){signature=signatureNew;requestId=crypto.randomUUID();}
   submit.disabled=true;cancel.disabled=true;form.querySelectorAll('input,textarea').forEach(n=>n.disabled=true);
   try{
    if(action==='notice'){
     const result=await api('rpc/nardino_moderation_notice',token,{p_request:requestId,p_ref:account.action_ref,p_title:titleInput.value.trim(),p_message:reason.value.trim(),p_confirmed:true});
     if(result!==true)throw Error('Notice failed');status.textContent=l('Private notice delivered.','هشدار خصوصی ارسال شد.');permitted=false;
    }else if(action==='delete'){
     const r=await fetch(origin+'/functions/v1/nardino-admin-moderation-delete',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({id:requestId,ref:account.action_ref,reason:reason.value.trim(),ack:ack.value})});
     const result=await r.json().catch(()=>null);
     if(result?.state==='deleted'){status.textContent=l('Account login deleted.','ورود حساب حذف شد.');permitted=false;onChanged?.();}
     else if(result?.state==='unknown'||result?.state==='claimed'){status.textContent=l('Deletion outcome unknown. Do not retry; contact support.','نتیجه حذف نامشخص است؛ دوباره تلاش نکن و با پشتیبانی تماس بگیر.');permitted=false;}
     else{status.textContent=l('Action unavailable or blocked. No change was confirmed.','اقدام در دسترس نیست یا مسدود شده؛ تغییری تأیید نشد.');}
    }
   }catch{status.textContent=l('Action unavailable or blocked. No change was confirmed.','اقدام در دسترس نیست یا مسدود شده؛ تغییری تأیید نشد.');}
   finally{submit.disabled=!permitted;cancel.disabled=false;form.querySelectorAll('input,textarea').forEach(n=>n.disabled=!permitted);}
  };
 }
}
