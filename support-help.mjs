import {placeBoardControl} from './site-toolbar.mjs?v=392-no-duplicate-back';
import {origin,key} from './nardino-auth-config.mjs';
import {accountURL,sendSupport,verifiedSession} from './portal-session.mjs';
import {helpOptions,matchQuickTopic,quickAnswer,supportPage,topicAnswer,topicTitle} from './support-guide.mjs?v=2';

const svg='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.2 9a2.8 2.8 0 1 1 4.6 2.2c-1 .75-1.8 1.3-1.8 2.8m0 2.8h.01"/></svg>';
const headsetSvg='<svg class="help-headset-icon" width="34" height="34" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M14 10c2-3 7-4 10-1.5 2.5 2 3.4 5 3.4 8l3.1 4.7h-3.6v2.4c0 3-1.6 4.6-4.2 4.6H21v3.6M14 27v4.8m-8.5 5c.5-3 3.5-4.8 8.5-5l3.5 3 3.5-3c5.4.3 8.6 2.2 9 5"/><path d="M8 18v-2a10 10 0 0 1 17-7.1"/><rect x="6.5" y="17" width="6" height="10" rx="2.6"/><path d="M12 24.5c1.3 1.8 3.2 2.4 5.4 2l3.4-.6"/><path d="m20.8 25.9 2.8-.45" stroke-width="2.7"/></svg>';
const node=(name,text)=>Object.assign(document.createElement(name),{textContent:text??''});
const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b;};
const dialogCss=new URL('./support-help.css?v=5',import.meta.url).href;
const base=new URL('./',import.meta.url);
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
  if(!dialog.open)dialog.showModal();
  dialog.querySelector('[data-close-help]').focus();
  return true;
 }
 function build(){
  dialog=node('dialog');dialog.id='nardino-help-panel';dialog.setAttribute('aria-labelledby','nardino-help-title');
  const frame=node('section');frame.className='nardino-help-frame';
  const header=node('header');const title=node('h2');title.id='nardino-help-title';
  const heading=node('div');heading.className='help-heading';
  const avatar=node('span');avatar.className='help-heading-avatar';avatar.setAttribute('aria-hidden','true');avatar.innerHTML=headsetSvg;
  heading.append(avatar,title);
  const close=button('×',()=>dialog.close());close.dataset.closeHelp='';header.append(heading,close);
  const intro=node('p');const contextChip=node('p');contextChip.className='help-context';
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
  const report=button('',prepareReport);actions.append(ask,report);
  const message=node('p');message.setAttribute('role','status');message.className='help-status';
  const privacy=node('p');privacy.className='help-privacy';
  const review=node('section');review.className='help-review';review.hidden=true;
  const reviewTitle=node('strong');const reviewBody=node('p');
  const reviewActions=node('div');reviewActions.className='help-actions';
  const submitReport=button('',reportToManagement),keep=button('',()=>{review.hidden=true;entry.focus();});
  reviewActions.append(submitReport,keep);review.append(reviewTitle,reviewBody,reviewActions);
  const login=node('a');login.hidden=true;login.target='_blank';login.rel='noopener noreferrer';
  login.href=accountURL(location.pathname);
  form.append(fieldLabel,entry,actions);
  frame.append(header,intro,contextChip,question,prompts,thread,rules,form,privacy,review,message,login);dialog.append(frame);document.body.append(dialog);
  dialog.addEventListener('close',()=>trigger.focus());
  document.addEventListener('languagechange',()=>{if(dialog.open)render();});
  const context=()=>({...(inlineTrigger?{game:'backgammon',view:inlineView}:supportPage(location.pathname,location.search)),online:navigator.onLine});
  const gameLabels={chess:['Chess','شطرنج'],backgammon:['Backgammon','تخته‌نرد'],nardino:['Nardino','ناردینو'],poker:['Poker','پوکر'],blackjack:['Blackjack','بلک‌جک'],hokm:['Hokm','حکم'],shalam:['Shalam','شلم'],'card-games':['Card Games','بازی‌های ورق']};
  const viewLabels={lobby:['Online lobby','لابی آنلاین'],menu:['Menu','منو'],daily:['Daily Game','بازی روزانه'],tournament:['Tournaments','تورنمنت‌ها'],rules:['Rules','قوانین'],account:['Account','حساب'],history:['History','تاریخچه'],cards:['Card game','بازی ورق'],invitation:['Invitation','دعوت'],request:['Join request','درخواست ورود'],match:['Match','مسابقه'],spectator:['Spectator','تماشا']};
  render=()=>{
   const {game,view}=context();dialog.dir=fa()?'rtl':'ltr';
   contextChip.textContent=l(...gameLabels[game])+' · '+l(...viewLabels[view]);
   title.textContent=l('Nardino Help','راهنمای ناردینو');close.setAttribute('aria-label',l('Close help','بستن راهنما'));
   intro.textContent=l('Get help without leaving this page. An online match keeps running.','بدون خروج از صفحه راهنمایی بگیر. بازی آنلاین همچنان ادامه دارد.');
   question.textContent=l('What’s the problem?','چه مشکلی پیش اومده؟');
   prompts.replaceChildren(...helpOptions(context()).map(kind=>{
    const opt=button(topicTitle(kind,fa()),()=>selectTopic(kind));
    opt.dataset.helpTopic=kind;opt.disabled=busy;
    return opt;
   }));
   rules.textContent=l('Open Nardino Rules','باز کردن قوانین ناردینو');
   fieldLabel.textContent=l('Or describe a different problem','یا مشکل دیگه‌ای رو بنویس');
   entry.placeholder=l('Write what you saw…','بنویس چه چیزی دیدی…');
   ask.textContent=l('Ask Help','از راهنما بپرس');report.textContent=l('Report to management','گزارش به مدیریت');
   privacy.textContent=l('If an answer needs AI, the text and game section go to the AI provider when enabled. Do not include passwords or private links.','اگر پاسخ به AI نیاز داشته باشه و سرویس فعال باشه، متن گفتگو و نام بخش بازی به اون سرویس فرستاده می‌شه. رمز یا لینک خصوصی وارد نکن.');
   reviewTitle.textContent=l('Only this report and the game section go to management.','فقط همین گزارش و نام بخش بازی برای مدیریت می‌رود.');
   submitReport.textContent=l('Send report','ارسال گزارش');keep.textContent=l('Cancel','انصراف');login.textContent=l('Sign in to Nardino','ورود به ناردینو');
  };
  function add(text,own=false){
   const item=node('div');item.className=own?'help-line own':'help-line';item.append(node('strong',own?l('You','شما'):l('Nardino Help','راهنمای ناردینو')),node('div',text));thread.append(item);
   while(thread.children.length>16)thread.firstElementChild.remove();
   thread.scrollTop=thread.scrollHeight;
  }
  function answerQuick(kind){add(quickAnswer(kind,context(),fa()));}
  function selectTopic(kind,typed){
   if(busy)return;
   lastQuestion=typed||topicTitle(kind,fa());
   message.textContent='';review.hidden=true;login.hidden=true;
   add(lastQuestion,true);rules.hidden=kind!=='rules';
   if(kind==='myRooms'){void checkMyRooms();return;}
   add(topicAnswer(kind,context(),fa()));
  }
  function setBusy(state){busy=state;prompts.querySelectorAll('button').forEach(b=>{b.disabled=state;});ask.disabled=report.disabled=submitReport.disabled=state;entry.readOnly=state;}
  function note(en,f){message.textContent=l(en,f);}
  function cleanInput(){return entry.value.trim();}
  function validate(draft){
   if(!draft){note('Describe the problem first.','اول مشکل را بنویس.');entry.focus();return false;}
   if(/(?:https?:\/\/\S+[?&#](?:token|code|t|key|invite|opponent|spectator|viewer|watch|token_hash|password|session|access_token|refresh_token)=|\b(?:sk-[\w-]{12,}|sb_secret_[\w-]+)\b)/i.test(draft)){
    note('Remove private links and keys before sending.','قبل از ارسال، لینک خصوصی یا کلید دسترسی را بردار.');return false;
   }return true;
  }
  entry.addEventListener('input',()=>{review.hidden=true;});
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
  function prepareReport(){
   if(busy)return;
   if(!cleanInput()&&lastQuestion)entry.value=lastQuestion;
   if(!validate(cleanInput()))return;
   reviewBody.textContent=cleanInput();review.hidden=false;message.textContent='';submitReport.focus();
  }
  async function reportToManagement(){
   if(busy||review.hidden||reviewBody.textContent!==cleanInput()||!validate(cleanInput()))return;
   const {game,view,online}=context();
   setBusy(true);login.hidden=true;note('Sending…','در حال ارسال…');
   try{
    const sent=await sendSupport('contact','Game Help · '+game+' / '+view,cleanInput()+'\n\nDevice reports network: '+(online?'connected':'offline'));
    if(!sent){login.hidden=false;note('Sign in, then come back and send the report.','اول وارد حساب شو، بعد برگرد و گزارش را بفرست.');return;}
    review.hidden=true;entry.value='';note('Report sent to Nardino management.','گزارش برای مدیریت ناردینو ارسال شد.');
   }catch{note('Could not send. Your report is still here.','ارسال نشد. متن گزارش هنوز اینجاست.');}
   finally{setBusy(false);}
  }
  form.onsubmit=async event=>{
   event.preventDefault();
   const draft=cleanInput();
   if(busy||!validate(draft))return;
   const common=matchQuickTopic(draft,context());
   if(common){selectTopic(common,draft);entry.value='';return;}
   review.hidden=true;rules.hidden=true;setBusy(true);login.hidden=true;note('Checking…','در حال بررسی…');
   try{
    if(!navigator.onLine){answerQuick('connection');message.textContent='';return;}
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
