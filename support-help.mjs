import {placeBoardControl} from './site-toolbar.mjs?v=392-no-duplicate-back';
import {origin,key} from './nardino-auth-config.mjs';
import {accountURL,sendSupport,verifiedSession} from './portal-session.mjs';
import {helpOptions,matchQuickTopic,quickAnswer,supportPage,topicAnswer,topicTitle} from './support-guide.mjs?v=622';

const iconURL=(name)=>new URL(name,import.meta.url).href;
const svg='<img width="26" height="26" aria-hidden="true" alt="" style="pointer-events:none" src="'+iconURL('nardino-help-gold-v5.svg')+'">';
const headsetSvg='<img class="help-headset-icon" width="34" height="34" aria-hidden="true" alt="" src="'+iconURL('nardino-help-color-v5.svg')+'">';
const node=(name,text)=>Object.assign(document.createElement(name),{textContent:text??''});
const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b;};
const dialogCss=new URL('./support-help.css?v=654',import.meta.url).href;
const base=new URL('./',import.meta.url);
const previewOnly=new URLSearchParams(location.search).has('help-preview');
const fa=()=>document.documentElement.lang.toLowerCase().startsWith('fa');
const l=(en,f)=>fa()?f:en;
const inlineHelp=new WeakMap();
export function openInlineHelp(trigger,view='menu'){
 if(!trigger?.isConnected||trigger.hidden||!trigger.closest('.lab-entry:not([hidden])'))return false;
 let controller=inlineHelp.get(trigger);
 if(!controller){controller=install(trigger);inlineHelp.set(trigger,controller);}
 return controller?.open(view)??false;
}
function install(inlineTrigger=null){
 const inBackgammonLab=location.pathname.endsWith('/backgammon-board-lab.html');
 if(window.top!==window||(!inlineTrigger&&(inBackgammonLab||document.querySelector('[data-nardino-help]'))))return;
 let css=document.head.querySelector('link[data-nardino-help-style]');
 if(!css){css=node('link');css.rel='stylesheet';css.href=dialogCss;css.dataset.nardinoHelpStyle='';document.head.append(css);}
 const trigger=inlineTrigger||button('',()=>open());
 trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','nardino-help-panel');
 if(!inlineTrigger){
  trigger.dataset.nardinoHelp='';trigger.className='nardino-toolbar-button';trigger.style.borderRadius='50%';trigger.innerHTML=svg;trigger.hidden=true;
  const label=()=>{trigger.title=l('Help','راهنما');trigger.setAttribute('aria-label',trigger.title);};
  document.addEventListener('languagechange',label);label();document.body.append(trigger);
  if(document.documentElement.classList.contains('local-backgammon-board')&&document.querySelector('#board #flag'))placeBoardControl(trigger,'help');
  css.addEventListener('load',()=>{trigger.hidden=false;},{once:true});
 }
 let inlineView='menu';
 let dialog,history=[],lastQuestion="",busy=false,render;
 function open(view='menu'){
  const gate=document.documentElement.dataset.access;
  if(gate==='pending'||gate==='error')return false;
  if(['menu','invitation','lobby','tournament','daily'].includes(view))inlineView=view;
  if(!dialog)build();
  render();
  if(!dialog.open){dialog.show();document.dispatchEvent(new Event('nardino-orbit-obstacles'));}
  dialog.querySelector('[data-close-help]').focus();
  return true;
 }
 function build(){
  dialog=node('dialog');dialog.id='nardino-help-panel';dialog.setAttribute('aria-labelledby','nardino-help-title');
  const frame=node('section');frame.className='nardino-help-frame help-assist-frame';dialog.dataset.helpView='main';
  const header=node('header');const title=node('h2');title.id='nardino-help-title';
  const heading=node('div');heading.className='help-heading';
  const avatar=node('span');avatar.className='help-heading-avatar';avatar.setAttribute('aria-hidden','true');avatar.innerHTML=headsetSvg;
  heading.append(avatar,title);
  const close=button('×',()=>dialog.close());close.dataset.closeHelp='';const back=button('‹',()=>dialog.close());back.dataset.backHelp='';const headerTools=node('div');headerTools.className='help-header-tools';headerTools.append(back,close);header.append(heading,headerTools);
  const intro=node('p');intro.className='help-main-intro';const contextChip=node('p');contextChip.className='help-context';
  const question=node('h3');question.id='nardino-help-question';
  const prompts=node('div');prompts.className='help-actions help-options';
  prompts.setAttribute('role','group');prompts.setAttribute('aria-labelledby',question.id);
  const rules=node('a');rules.href=new URL('legal.html',base).href;rules.target='_blank';rules.rel='noopener noreferrer';rules.hidden=true;
  const thread=node('div');thread.className='help-messages';thread.setAttribute('role','log');thread.setAttribute('aria-live','polite');thread.tabIndex=0;
  const form=node('form');form.noValidate=true;
  const fieldLabel=node('label');fieldLabel.htmlFor='nardino-help-message';
  const entry=node('textarea');entry.id=fieldLabel.htmlFor;entry.rows=3;entry.maxLength=1200;entry.required=true;
  const actions=node('div');actions.className='help-actions';
  const ask=node('button');ask.type='submit';
  const report=button('',prepareReport);report.className='help-support-button';actions.append(ask);
  const message=node('p');message.setAttribute('role','status');message.className='help-status';
  const privacy=node('p');privacy.className='help-privacy';
  const review=node('section');review.className='help-review';review.hidden=false;
  const reviewTitle=node('h3');const reviewBody=node('p');const ticketLabel=node('label');ticketLabel.htmlFor='nardino-ticket-description';const ticketEntry=node('textarea');ticketEntry.id=ticketLabel.htmlFor;ticketEntry.rows=4;ticketEntry.maxLength=1200;ticketEntry.required=true;
  const reviewActions=node('div');reviewActions.className='help-actions';
  const submitReport=button('',reportToManagement),keep=button('',closeTicket);
  reviewActions.append(submitReport);review.append(reviewBody,ticketLabel,ticketEntry,reviewActions);
  const photoBox=node('section');photoBox.className='help-photo';photoBox.hidden=false;
  const photoLabel=node('label');photoLabel.htmlFor='nd-help-photo';const file=node('input');file.id=photoLabel.htmlFor;file.type='file';file.accept='image/*';file.className='help-photo-input';const choosePhoto=button('',()=>file.click());choosePhoto.className='help-choose-photo';const fileName=node('span');fileName.className='help-photo-name';const photoRow=node('div');photoRow.className='help-photo-row';photoRow.append(file,choosePhoto,fileName);const photoStatus=node('p');photoStatus.className='help-photo-status';photoStatus.setAttribute('role','status');
  const canvas=node('canvas');canvas.className='help-markup';canvas.hidden=true;const ctx=canvas.getContext('2d');let image=null,original=null,strokes=[],active=false,photoLoad=0;
  const redraw=()=>{if(!image)return;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);ctx.strokeStyle='#ff2846';ctx.lineWidth=Math.max(4,canvas.width/170);ctx.lineCap='round';ctx.lineJoin='round';for(const s of strokes){if(!s.length)continue;ctx.beginPath();ctx.moveTo(...s[0]);for(const point of s.slice(1))ctx.lineTo(...point);if(s.length===1)ctx.lineTo(s[0][0]+1,s[0][1]+1);ctx.stroke();}};
  const point=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];};
  canvas.onpointerdown=e=>{if(!image)return;active=true;canvas.setPointerCapture(e.pointerId);strokes.push([point(e)]);redraw();};
  canvas.onpointermove=e=>{if(active){strokes.at(-1).push(point(e));redraw();}};canvas.onpointerup=canvas.onpointercancel=()=>{active=false;};
  const undo=button('',()=>{strokes.pop();redraw();});const clear=button('',()=>{strokes=[];redraw();});const remove=button('',()=>{photoLoad++;file.value='';fileName.textContent=l('No file selected','هنوز عکسی انتخاب نشده');image?.close?.();image=original=null;strokes=[];canvas.hidden=true;photoActions.hidden=true;photoStatus.textContent='';});
  const photoActions=node('div');photoActions.className='help-actions';photoActions.hidden=true;photoActions.append(undo,clear,remove);
  const decodePhoto=async f=>{
   if(typeof createImageBitmap==='function')try{return await createImageBitmap(f,{imageOrientation:'from-image'});}catch{}
   const url=URL.createObjectURL(f);try{return await new Promise((resolve,reject)=>{const img=new Image();const timeout=setTimeout(()=>reject(new Error('Image decode timeout')),12000);img.onload=()=>{clearTimeout(timeout);resolve(img);};img.onerror=()=>{clearTimeout(timeout);reject(new Error('Image decode failed'));};img.src=url;});}finally{URL.revokeObjectURL(url);}
  };
  file.onchange=async()=>{ticketMode=true;const f=file.files?.[0];if(!f)return;const token=++photoLoad;
   const type=(f.type||'').toLowerCase(),ext=f.name.toLowerCase().split('.').pop();
   const allowed=/^image\/(?:jpeg|jpg|pjpeg|png|x-png|webp|avif|heic|heif|heic-sequence|heif-sequence|gif|bmp|x-ms-bmp|tiff|x-tiff)$/.test(type)||(!type&&/^(?:jpe?g|png|webp|avif|heic|heif|gif|bmp|tiff?)$/.test(ext));
   image?.close?.();image=original=null;strokes=[];active=false;canvas.hidden=true;photoActions.hidden=true;
   if(f.size>24*1024*1024||!allowed){photoStatus.textContent=l('Choose a supported image under 24 MB.','یک عکس با فرمت پشتیبانی‌شده زیر ۲۴ مگابایت انتخاب کن.');file.value='';fileName.textContent=l('No file selected','هنوز عکسی انتخاب نشده');return;}
   fileName.textContent=f.name;photoStatus.textContent=l('Opening photo…','در حال باز کردن عکس…');
   try{const bmp=await decodePhoto(f);if(token!==photoLoad){bmp.close?.();return;}const w=bmp.naturalWidth||bmp.width,h=bmp.naturalHeight||bmp.height;if(!w||!h)throw new Error('Empty image');image=original=bmp;const scale=Math.min(1,1600/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));canvas.hidden=false;photoActions.hidden=false;redraw();photoStatus.textContent=l('Draw on the photo with your finger or mouse.','با انگشت یا ماوس روی عکس علامت بزن.');
    requestAnimationFrame(()=>{if(canvas.hidden||!canvas.isConnected)return;const stacked=matchMedia('(max-width:620px) and (orientation:portrait)').matches;const scroller=stacked?dialog:supportFrame;const box=photoBox.getBoundingClientRect(),viewport=scroller.getBoundingClientRect();const bottom=photoActions.getBoundingClientRect().bottom;const top=box.top;if(top<viewport.top+8||bottom>viewport.bottom-8){const target=Math.max(0,scroller.scrollTop+top-viewport.top-8);scroller.scrollTo({top:target,behavior:'smooth'});}});}
   catch{if(token!==photoLoad)return;image=original=null;photoStatus.textContent=l('This image format could not be opened by your browser. Try a screenshot or JPEG.','مرورگر نتوانست این فرمت عکس را باز کند؛ اسکرین‌شات یا JPEG را امتحان کن.');file.value='';fileName.textContent=l('No file selected','هنوز عکسی انتخاب نشده');}
  };
  photoBox.append(photoLabel,photoRow,photoStatus,canvas,photoActions);review.insertBefore(photoBox,reviewActions);
  const kind=node('select');kind.className='help-ticket-kind';const kinds=[['bug','Report a Bug','گزارش ایراد'],['player','Report a Player','گزارش بازیکن'],['suggestion','Suggestion','پیشنهاد'],['account','Account / Other','حساب / موارد دیگر']];for(const [v,en,fa] of kinds){const opt=node('option',en);opt.value=v;kind.append(opt);}kind.hidden=true;
  const login=node('a');login.hidden=true;login.target='_blank';login.rel='noopener noreferrer';const ticketLogin=node('a');ticketLogin.hidden=true;ticketLogin.target='_blank';ticketLogin.rel='noopener noreferrer';ticketLogin.href=accountURL(location.pathname);const ticketStatus=node('p');ticketStatus.className='help-status';ticketStatus.setAttribute('role','status');let ticketMode=false;
  login.href=accountURL(location.pathname);
  form.append(fieldLabel,entry,actions);
  const supportFrame=node('section');supportFrame.className='nardino-help-frame help-support-frame';const supportHeader=node('header');const supportHeading=node('div');supportHeading.className='help-heading';const supportAvatar=node('span');supportAvatar.className='help-heading-avatar';const supportPicture=node('img');supportPicture.className='help-headset-icon';supportPicture.src=iconURL('nardino-contact-support-color.svg');supportPicture.alt='';supportAvatar.append(supportPicture);const supportTitle=node('h2');supportHeading.append(supportAvatar,supportTitle);supportHeader.append(supportHeading);supportFrame.append(supportHeader,review,ticketStatus,ticketLogin);frame.append(header,intro,contextChip,question,prompts,thread,rules,form,privacy,message,login);dialog.append(frame,supportFrame);document.body.append(dialog);
  dialog.addEventListener('close',()=>{trigger.focus();document.dispatchEvent(new Event('nardino-orbit-obstacles'));});dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();dialog.close();}});dialog.addEventListener('scroll',()=>document.dispatchEvent(new Event('nardino-orbit-obstacles')),{passive:true});
  // iPhone portrait: a swipe on panel content scrolls the stack, not just the scrollbar.
  const portraitTouch=()=>matchMedia('(orientation:portrait) and (max-width:620px) and (any-pointer:coarse)').matches;let helpSwipe=null;
  dialog.addEventListener('touchstart',e=>{if(!portraitTouch()||e.touches.length!==1||e.target.closest('canvas,input,textarea,select,[contenteditable]')){helpSwipe=null;return;}const t=e.touches[0];helpSwipe={id:t.identifier,x:t.clientX,y:t.clientY,lastY:t.clientY,active:false};},{passive:true});
  dialog.addEventListener('touchmove',e=>{if(!helpSwipe||!portraitTouch())return;const t=Array.from(e.touches).find(p=>p.identifier===helpSwipe.id);if(!t)return;const dy=t.clientY-helpSwipe.y,dx=t.clientX-helpSwipe.x;if(!helpSwipe.active){if(Math.abs(dy)<6||Math.abs(dy)<Math.abs(dx))return;helpSwipe.active=true;}const delta=helpSwipe.lastY-t.clientY;helpSwipe.lastY=t.clientY;if(e.cancelable)e.preventDefault();dialog.scrollTop+=delta;},{passive:false});
  for(const event of ['touchend','touchcancel'])dialog.addEventListener(event,()=>{helpSwipe=null;},{passive:true});if(typeof ResizeObserver==='function'){const watch=new ResizeObserver(()=>document.dispatchEvent(new Event('nardino-orbit-obstacles')));watch.observe(frame);watch.observe(supportFrame);}
  document.addEventListener('languagechange',()=>{if(dialog.open)render();});
  const context=()=>({...(inlineTrigger?{game:'backgammon',view:inlineView}:supportPage(location.pathname,location.search)),online:navigator.onLine});
  const gameLabels={chess:['Chess','شطرنج'],backgammon:['Backgammon','تخته‌نرد'],nardino:['Nardino','ناردینو'],poker:['Poker','پوکر'],blackjack:['Blackjack','بلک‌جک'],hokm:['Hokm','حکم'],shalam:['Shalam','شلم'],'card-games':['Card Games','بازی‌های ورق']};
  const viewLabels={shop:['Shop','فروشگاه'],lobby:['Online lobby','لابی آنلاین'],menu:['Menu','منو'],daily:['Daily Game','بازی روزانه'],tournament:['Tournaments','تورنمنت‌ها'],rules:['Rules','قوانین'],account:['Account','حساب'],history:['History','تاریخچه'],cards:['Card game','بازی ورق'],invitation:['Invitation','دعوت'],request:['Join request','درخواست ورود'],match:['Match','مسابقه'],spectator:['Spectator','تماشا']};
  render=()=>{
   const {game,view}=context();dialog.dir=fa()?'rtl':'ltr';
   contextChip.textContent=l(...gameLabels[game])+' · '+l(...viewLabels[view]);
   title.textContent=l('Nardino Help','راهنمای ناردینو');supportTitle.textContent=l('Contact Support','تماس با پشتیبانی');close.setAttribute('aria-label',l('Close help','بستن راهنما'));
   intro.textContent=l('How can we help?','چطور می‌تونیم کمکت کنیم؟');back.setAttribute('aria-label',l('Back','برگشت'));
   question.textContent=l('What’s the problem?','چه مشکلی پیش اومده؟');
   prompts.replaceChildren(...helpOptions(context()).map(kind=>{
    const opt=button(topicTitle(kind,fa()),()=>selectTopic(kind));
    opt.dataset.helpTopic=kind;opt.disabled=busy;
    return opt;
   }));
   rules.textContent=l('Open Nardino Rules','باز کردن قوانین ناردینو');
   fieldLabel.textContent=l('Chat with NARDINO','چت با ناردینو');
   entry.placeholder=l('Write what you saw…','بنویس چه چیزی دیدی…');
   ask.textContent=l('Send','ارسال');report.replaceChildren();const supportIcon=node('img');supportIcon.src=iconURL('nardino-contact-support.svg');supportIcon.alt='';supportIcon.width=22;supportIcon.height=22;report.append(supportIcon);report.setAttribute('aria-label',l('Contact Support','تماس با پشتیبانی'));report.title=l('Contact Support','تماس با پشتیبانی');photoLabel.textContent=l('Photo or Screenshot','عکس یا اسکرین‌شات');choosePhoto.replaceChildren();const photoGlyph=document.createElementNS('http://www.w3.org/2000/svg','svg');photoGlyph.setAttribute('viewBox','0 0 24 24');photoGlyph.setAttribute('width','22');photoGlyph.setAttribute('height','22');photoGlyph.setAttribute('aria-hidden','true');photoGlyph.innerHTML='<rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="8" cy="9" r="1.6" fill="currentColor"/><path d="M4 17l5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>';choosePhoto.append(photoGlyph,document.createTextNode(l('Choose File','انتخاب عکس')));fileName.textContent=file.files?.[0]?.name||l('No file selected','هنوز عکسی انتخاب نشده');undo.textContent=l('Undo','برگرداندن');clear.textContent=l('Clear marks','پاک کردن علامت‌ها');remove.textContent=l('Remove photo','حذف عکس');[...kind.options].forEach((o,i)=>o.textContent=l(kinds[i][1],kinds[i][2]));
   privacy.textContent=l('If an answer needs AI, the text and game section go to the AI provider when enabled. Do not include passwords or private links.','اگر پاسخ به AI نیاز داشته باشه و سرویس فعال باشه، متن گفتگو و نام بخش بازی به اون سرویس فرستاده می‌شه. رمز یا لینک خصوصی وارد نکن.');
   reviewTitle.textContent=l('New support ticket','تیکت پشتیبانی جدید');reviewBody.textContent=previewOnly?l('Ticket preview · no real message sent.','پیش‌نمایش تیکت · پیام واقعی ارسال نمی‌شود.'):l('Send a request. Support will answer later.','درخواست بفرست. پشتیبانی بعداً پاسخ می‌دهد.');ticketLabel.textContent=l('Describe your issue','مشکل را توضیح بده');ticketEntry.placeholder=l('What happened?','چه اتفاقی افتاد؟');
   submitReport.textContent=l('Submit ticket','ثبت تیکت');keep.textContent=l('Cancel','انصراف');login.textContent=ticketLogin.textContent=l('Sign in to Nardino','ورود به ناردینو');
  };
  function add(text,own=false){
   const item=node('div');item.className=own?'help-line own':'help-line';item.append(node('strong',own?l('You','شما'):l('Nardino Help','راهنمای ناردینو')),node('div',text));thread.append(item);
   while(thread.children.length>16)thread.firstElementChild.remove();
   thread.scrollTop=thread.scrollHeight;
  }
  function answerQuick(kind){add(quickAnswer(kind,context(),fa()));}
  function selectTopic(kind,typed){
   if(busy)return;ticketMode=false;
   lastQuestion=typed||topicTitle(kind,fa());
   message.textContent='';login.hidden=true;
   add(lastQuestion,true);rules.hidden=kind!=='rules';
   if(kind==='myRooms'){void checkMyRooms();return;}
   add(topicAnswer(kind,context(),fa()));
  }
  function setBusy(state){busy=state;prompts.querySelectorAll('button').forEach(b=>{b.disabled=state;});ask.disabled=report.disabled=submitReport.disabled=state;entry.readOnly=ticketEntry.readOnly=state;}
  function note(en,f){(ticketMode?ticketStatus:message).textContent=l(en,f);}
  function cleanInput(){return entry.value.trim();}
  function validate(draft,field=entry){
   if(!draft){note('Describe the problem first.','اول مشکل را بنویس.');field.focus();return false;}
   if(/(?:https?:\/\/\S+[?&#](?:token|code|t|key|invite|opponent|spectator|viewer|watch|token_hash|password|session|access_token|refresh_token)=|\b(?:sk-[\w-]{12,}|sb_secret_[\w-]+)\b)/i.test(draft)){
    note('Remove private links and keys before sending.','قبل از ارسال، لینک خصوصی یا کلید دسترسی را بردار.');return false;
   }return true;
  }
  ticketEntry.addEventListener('focus',()=>{ticketMode=true;});choosePhoto.addEventListener('click',()=>{ticketMode=true;});file.addEventListener('change',()=>{ticketMode=true;});entry.addEventListener('focus',()=>{ticketMode=false;});
  async function checkMyRooms(){
   if(busy)return;
   if(!navigator.onLine){answerQuick('connection');return;}
   const {game}=context();if(!['chess','backgammon'].includes(game))return;
   setBusy(true);login.hidden=true;note('Checking your rooms…','در حال بررسی اتاق‌های شما…');
   try{
    const account=await verifiedSession();
    if(!account){login.hidden=false;note('Sign in to check your rooms.','برای بررسی اتاق‌ها وارد حساب شو.');return;}
    const id=account.user.id;if(!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))throw new Error('Invalid account');
    const chess=game==='chess';
    const table=chess?'nardino_chess_rooms':'nardino_lobby_rooms';
    const params=new URLSearchParams(chess?{select:'game_status,offer_expires_at',white_id:'eq.'+id,is_public:'eq.true',game_status:'in.(playing,waiting)'}:{select:'status,expires_at',host_id:'eq.'+id,friendly_private:'eq.false',app_friendly:'eq.false',tournament_match_id:'is.null',status:'in.(active,requested,waiting,expired)'});
    params.set('limit','100');
    const res=await fetch(origin+'/rest/v1/'+table+'?'+params,{headers:{apikey:key,Authorization:'Bearer '+account.token},signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw new Error('Rooms not available');
    const rows=await res.json();if(!Array.isArray(rows)||rows.length>=100)throw new Error('Room lookup incomplete');
    let live=0,past=0,active=0,unknown=0;
    for(const row of rows){
     const status=chess?row.game_status:row.status;
     const deadline=Date.parse(chess?row.offer_expires_at:row.expires_at);
     if(status==='playing'||status==='active')active++;
     else if(status==='expired'||Number.isFinite(deadline)&&deadline<=Date.now()&&status==='waiting')past++;
     else if(status==='requested'||status==='waiting'&&Number.isFinite(deadline))live++;
     else unknown++;
    }
    add(l('Public rooms you created: '+live+' open, '+past+' expired, '+active+' in play.','اتاق‌های عمومی که ساختی: '+live+' باز، '+past+' منقضی‌شده، '+active+' در حال بازی.')+(unknown?l(' Some room deadlines could not be confirmed.',' زمان بعضی از اتاق‌ها قابل تأیید نبود.'):'')+(past?l(' Check My Rooms → Expired.',' بخش My Rooms → Expired را ببین.'):''));
    message.textContent='';
   }catch{note('Could not verify your rooms right now. No room was changed.','فعلاً وضعیت اتاق‌ها تأیید نشد. هیچ اتاقی تغییر نکرد.');}
   finally{setBusy(false);}
  }
  function closeTicket(){if(busy)return;dialog.dataset.helpView='main';review.hidden=true;photoBox.hidden=true;avatar.innerHTML=headsetSvg;message.textContent='';login.hidden=true;render();dialog.scrollTop=0;report.focus({preventScroll:true});document.dispatchEvent(new Event('nardino-orbit-obstacles'));}
  function prepareReport(){
   if(busy)return;
   if(!ticketEntry.value.trim())ticketEntry.value=cleanInput()||lastQuestion||'';
   dialog.dataset.helpView='ticket';review.hidden=false;photoBox.hidden=false;message.textContent='';login.hidden=true;
   avatar.replaceChildren();const icon=node('img');icon.className='help-headset-icon';icon.src=iconURL('nardino-contact-support.svg');icon.alt='';avatar.append(icon);
   render();dialog.scrollTop=0;ticketEntry.focus({preventScroll:true});document.dispatchEvent(new Event('nardino-orbit-obstacles'));
  }
  async function reportToManagement(){
   ticketMode=true;const draft=ticketEntry.value.trim();if(busy||!validate(draft,ticketEntry))return;
   const {game,view,online}=context();
   setBusy(true);ticketLogin.hidden=true;note('Sending…','در حال ارسال…');
   try{
    const number='ND-'+crypto.randomUUID().slice(0,8).toUpperCase();
    if(previewOnly){note('Preview only · ticket '+number+' (not sent to management).','پیش‌نمایش تیکت '+number+' (برای مدیریت ارسال نشد).');return;}
    if(original){note('Photo attachment storage is not activated yet. Your photo stays on this device.','فضای امن ذخیره عکس هنوز فعال نشده؛ عکس روی دستگاه شما می‌ماند.');return;}
    const sent=await sendSupport('contact',number+' · '+game+' / '+view,draft+'\n\nDevice reports network: '+(online?'connected':'offline'));
    if(!sent){ticketLogin.hidden=false;note('Sign in, then come back and send the report.','اول وارد حساب شو، بعد برگرد و گزارش را بفرست.');return;}
    ticketEntry.value='';note('Ticket '+number+' sent to Nardino support.','تیکت '+number+' برای پشتیبانی ناردینو ارسال شد.');
   }catch{note('Could not send. Your report is still here.','ارسال نشد. متن گزارش هنوز اینجاست.');}
   finally{setBusy(false);}
  }
  form.onsubmit=async event=>{
   event.preventDefault();ticketMode=false;
   const draft=cleanInput();
   if(busy||!validate(draft))return;
   const common=matchQuickTopic(draft,context());
   if(common){selectTopic(common,draft);entry.value='';return;}
   rules.hidden=true;setBusy(true);login.hidden=true;note('Checking…','در حال بررسی…');
   try{
    if(!navigator.onLine){answerQuick('connection');message.textContent='';return;}
    if(previewOnly){note('AI is not connected in this preview. Quick help still works.','اتصال AI در این پیش‌نمایش فعال نیست؛ راهنمای فوری کار می‌کند.');return;}
    const account=await verifiedSession();
    if(!account){login.hidden=false;note('Sign in to use AI chat. Quick help still works.','برای گفت‌وگو با AI وارد حساب شو. راهنمای فوری بدون ورود هم کار می‌کند.');return;}
    const messages=[...history,{role:'user',content:draft}];
    const res=await fetch(origin+'/functions/v1/nardino-game-help',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+account.token,'Content-Type':'application/json'},body:JSON.stringify({messages,context:context(),language:fa()?'fa':'en'}),signal:AbortSignal.timeout(25000)});
    if(res.status===404||res.status===503){note('AI chat is not connected yet. Use quick help or send a report.','چت AI هنوز وصل نیست. از راهنمای فوری استفاده کن یا گزارش بفرست.');return;}
    if(res.status===429){note('The AI usage limit was reached. Try later or send a report.','سقف استفاده از AI پر شده. بعداً امتحان کن یا گزارش بفرست.');return;}
    if(!res.ok)throw new Error('AI unavailable');
    const {answer}=await res.json();if(typeof answer!=='string'||!answer.trim())throw new Error('Empty reply');
    lastQuestion=draft;add(draft,true);add(answer);history=[...messages,{role:'assistant',content:answer.slice(0,1200)}].slice(-6);entry.value='';message.textContent='';
   }catch{note('AI did not reply. Your message is still here.','AI جواب نداد. متن پیام هنوز اینجاست.');}
   finally{setBusy(false);}
  };
 }
 return {open};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>install(),{once:true});else install();
