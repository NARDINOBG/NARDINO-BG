import {insightRange,cappedAccountRange,renderInsights,leaderCards} from './admin-insight-charts.mjs?v=788';
import {mountModerationButtons,moderationDialogOpen} from './admin-account-moderation.mjs?v=1';
// Admin analytics lives inside the existing password-fresh, server-authorized
// dashboard. No individual records are loaded until an authorized admin
// selects an account metric or date. Existing admin functions remain independent.
export const formatMetric=(x,fmt=new Intl.NumberFormat('en-AU'))=>x==null?'—':fmt.format(Number(x));
export function melbourneDay(d=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Melbourne',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);
 const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 return [values.year,values.month,values.day].join('-');
}
export function dateWindow(days,today=melbourneDay()){
 const end=new Date(today+'T12:00:00Z');const start=new Date(end);
 start.setUTCDate(start.getUTCDate()-days+1);
 return {p_from:start.toISOString().slice(0,10),p_to:today};
}
export const asMinutes=n=>n==null?null:Math.round(Number(n)/60*10)/10;
function node(tag,label='',cls=''){
 const x=document.createElement(tag);x.textContent=label;if(cls)x.className=cls;return x;
}
const css=`
#admin-analytics {display:grid;gap:13px;margin-block:16px;min-width:0;text-align:start}
#admin-analytics .nd-stat-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:9px}
#admin-analytics .nd-stat-card{display:grid;gap:5px;padding:11px;background:#152844ba;border:1px solid #bb9257;border-radius:12px;min-width:0}
#admin-analytics .nd-stat-card strong{color:#ffdc90;font-size:1.45rem}
#admin-analytics .nd-stat-card small,#admin-analytics .nd-stat-hint{font-size:.79rem;color:#e5dac6;line-height:1.4}
#admin-analytics .nd-stat-controls{display:flex;gap:8px;flex-wrap:wrap;align-items:end}
#admin-analytics .nd-account-search{display:block;width:min(100%,36rem);box-sizing:border-box;margin:.8rem auto;min-height:46px;border-radius:12px!important;}
#admin-analytics .nd-account-list-status:empty{display:none}
#admin-analytics input[type=search]{color:#fff;background:#12223b;border:1px solid #be9655;border-radius:8px;padding:7px 10px;font:inherit;min-width:0;flex:1 1 220px} 
#admin-analytics button,#admin-analytics select{color:#ffe5ac;background:#12223b;border:1px solid #be9655;border-radius:8px;padding:7px 10px;font:inherit}
#admin-analytics button[aria-selected=true]{outline:2px solid #f0c575}
#admin-analytics .nd-stat-scroll{max-height:360px;overflow:auto;overscroll-behavior:contain}
#admin-analytics table{width:100%;border-collapse:collapse;min-width:400px;text-align:start}
#admin-analytics th,#admin-analytics td{padding:6px 5px;border-bottom:1px solid #c0965566;text-align:start;font-size:.82rem;vertical-align:middle}
#admin-analytics .nd-daily-btn{display:grid;grid-template-columns:minmax(75px,1fr) auto;align-items:center;gap:8px;width:100%;text-align:start}
#admin-analytics .nd-bar-bg{height:8px;background:#3c4856;overflow:hidden;border-radius:5px;width:100%}
#admin-analytics .nd-bar{height:100%;background:linear-gradient(90deg,#b98641,#f8ce74);border-radius:5px}
#admin-analytics .nd-bar.visit{background:linear-gradient(90deg,#4277a2,#70c8d8)}
#admin-analytics .nd-day-detail{border-top:1px solid #c0965577;padding-block-start:10px}
#admin-analytics .nd-stat-status{color:#ffe3a7}
#admin-analytics .nd-stat-unavailable{opacity:.7}
#admin-analytics .nd-insight-panel{padding:12px;border:1px solid #a17d48;border-radius:12px;background:#142238;min-width:0;overflow:hidden}
#admin-analytics .nd-insight-panel h3,#admin-analytics .nd-insight-panel h4{margin:.25rem 0 .7rem;color:#ffe3a3}
#admin-analytics .nd-insight-layout{display:grid;gap:12px;min-width:0}
#admin-analytics .nd-insight-panels{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px}
#admin-analytics .nd-insight-bar-row{display:grid;gap:4px;margin:.7rem 0}
#admin-analytics .nd-insight-bar-label{display:flex;justify-content:space-between;gap:8px;align-items:center;font-size:.88rem}
#admin-analytics .nd-insight-bar-label strong{color:#ffe4a4;white-space:nowrap}
#admin-analytics .nd-insight-bar-track{height:.65rem;background:#31425c;border-radius:10px;overflow:hidden}
#admin-analytics .nd-insight-bar-fill{height:100%;background:linear-gradient(90deg,#a87935,#f2cc80);border-radius:10px}
#admin-analytics .nd-insight-line{display:block;width:100%;height:auto;max-height:220px}
#admin-analytics .nd-insight-donut{width:112px;aspect-ratio:1;border-radius:50%;margin:.5rem auto 1rem;display:grid;place-items:center}
#admin-analytics .nd-insight-donut>span{background:#142238;width:68%;aspect-ratio:1;display:grid;place-items:center;border-radius:50%;color:#ffe3a3;font-weight:750}
#admin-analytics .nd-donut-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-inline-end:6px}
#admin-analytics .nd-donut-legend{display:grid;gap:6px}
#admin-analytics .nd-breakdown{border-top:1px solid #6e5838;margin-top:10px;padding-top:8px}
#admin-analytics .nd-hour-graph{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:2px;align-items:end;height:135px}
#admin-analytics .nd-hour-bin{display:grid;grid-template-rows:110px 1rem;min-width:0}
#admin-analytics .nd-hour-pair{display:flex;align-items:end;gap:1px;justify-content:center;background:#23314a55}
#admin-analytics .nd-hour-active,#admin-analytics .nd-hour-play{width:46%;border-radius:3px 3px 0 0;background:#e9c476}
#admin-analytics .nd-hour-play{background:#67bce1}
#admin-analytics .nd-hour-bin small{font-size:.62rem;text-align:center}
#admin-analytics .nd-heatmap{display:grid;grid-template-columns:36px repeat(24,minmax(0,1fr));gap:2px;align-items:center}
#admin-analytics .nd-heatmap small{font-size:.64rem;white-space:nowrap;overflow:hidden}
#admin-analytics .nd-heat-cell{aspect-ratio:1;min-width:0;border-radius:2px;background:#25364e}
#admin-analytics input[type=date]{color-scheme:dark;color:#ffe5ac;background:#12223b;border:1px solid #be9655;border-radius:8px;padding:7px 10px;font:inherit}

`;
export function mountAdminAnalytics(root,{api,token,l=(en,fa)=>en}){
 const uiLocale=document.documentElement.lang||'en';const intlLocale=uiLocale==='en'?'en-AU':uiLocale;
 const style=node('style');style.textContent=css;document.head.append(style);
 const section=node('section','','guide');section.id='admin-analytics';
 section.append(node('h2',l('Site and player analytics','آمار سایت و بازیکنان')));
 const controls=node('div','','nd-stat-controls');
 const periodLabel=node('label',l('Period','بازه'));const period=node('select');
 for(const [id,en,fa] of [['day','Daily','روزانه'],['week','Weekly','هفتگی'],['month','Monthly','ماهانه'],['year','Yearly','سالانه']]){const o=node('option',l(en,fa));o.value=id;period.append(o);}
 period.value='month';periodLabel.append(period);
 const dateLabel=node('label',l('Choose date','انتخاب تاریخ')),anchor=node('input');anchor.type='date';anchor.max=melbourneDay();anchor.value=anchor.max;dateLabel.append(anchor);
 const selectedRange=()=>insightRange(period.value,anchor.value,melbourneDay());
 const accountRange=()=>cappedAccountRange(selectedRange());
 const envLabel=node('label',l('Visitor data','آمار بازدید'));const env=node('select');
 for(const [id,en,fa] of [['test','Test site','نسخهٔ آزمایشی'],['production','Main site','سایت اصلی']]){const o=node('option',l(en,fa));o.value=id;env.append(o);}
 env.value=location.hostname==='nardino.games'||location.hostname==='www.nardino.games'?'production':'test';envLabel.append(env);
 const refresh=node('button',l('Refresh','به‌روز رسانی'));refresh.type='button';controls.append(periodLabel,dateLabel,envLabel,refresh);section.append(controls);
 const status=node('p','','nd-stat-status');status.setAttribute('role','status');section.append(status);
 const cards=node('div','','nd-stat-cards');section.append(cards);
 const accountList=node('div','','nd-day-detail');accountList.id='nd-admin-account-list';accountList.hidden=true;section.append(accountList);
 const note=node('p','','nd-stat-hint');section.append(note);
 const insightHost=node('div','','nd-insight-layout');section.append(insightHost);root.append(section);

 const numFmt=new Intl.NumberFormat(intlLocale,{maximumFractionDigits:1});
 const hourFmt=new Intl.NumberFormat(intlLocale,{minimumIntegerDigits:2,useGrouping:false});
 const percentFmt=new Intl.NumberFormat(intlLocale,{style:'percent',maximumFractionDigits:1});
 const fmt=x=>x==null?l('Not measured','اندازه‌گیری نشده'):formatMetric(x,numFmt);
 const min=x=>x==null?fmt(null):fmt(asMinutes(x))+' '+l('min','دقیقه');
 const dformat=new Intl.DateTimeFormat(intlLocale+'-u-ca-gregory',{timeZone:'Australia/Melbourne',dateStyle:'medium'});
 const tformat=new Intl.DateTimeFormat(intlLocale+'-u-ca-gregory',{timeZone:'Australia/Melbourne',dateStyle:'medium',timeStyle:'short'});
 const dayfmt=d=>dformat.format(new Date(d+'T12:00:00Z'));
 let generation=0,accountGeneration=0;
 function countryName(code){if(code==='ZZ')return l('Unknown profile country','کشور پروفایل نامشخص');try{return new Intl.DisplayNames([intlLocale],{type:'region'}).of(code)||code;}catch{return code;}}
 const hourLabel=h=>hourFmt.format(h)+':00 – '+hourFmt.format((Number(h)+1)%24)+':00';
 const chartContext={l,fmt,min,countryName,hourLabel,zoneLabel:l('Melbourne local time','وقت ملبورن')};
 function makeCard(label,value,caption,filter=null){
  const x=node(filter?'button':'article','','nd-stat-card');x.append(node('span',label),node('strong',value),node('small',caption));
  if(filter){x.type='button';x.style.textAlign='start';x.style.cursor='pointer';x.setAttribute('aria-controls',accountList.id);x.append(node('small',l('View accounts ›','نمایش حساب‌ها ›')));x.onclick=()=>void loadAccounts(filter,0,true,'');}
  return x;
 }
 const accountTitles={all:l('Registered accounts','حساب‌های ثبت‌نام‌شده'),verified:l('Registered accounts','حساب‌های ثبت‌نام‌شده'),profiles:l('Completed profiles','پروفایل‌های تکمیل‌شده')};
 let accountView=null,accountState=null,lastAccountRefresh=0;
 function closeAccounts(){
  if(accountState?.timer)clearTimeout(accountState.timer);
  accountView=null;accountState=null;accountGeneration++;accountList.hidden=true;accountList.replaceChildren();
 }
 function openAccountState(filter,search){
  if(accountState?.timer)clearTimeout(accountState.timer);
  const title=accountTitles[filter]||accountTitles.verified,header=node('div','','nd-stat-controls');
  const close=node('button',l('Close list','بستن فهرست'));close.type='button';close.onclick=closeAccounts;
  const refreshAccount=node('button',l('Refresh accounts','به‌روزرسانی حساب‌ها'));refreshAccount.type='button';
  refreshAccount.onclick=()=>{if(accountState)void loadAccounts(filter,0,false,accountState.input.value);};
  header.append(node('h3',title),refreshAccount,close);
  const input=node('input','','nd-account-search');input.type='search';input.autocomplete='off';input.maxLength=80;input.value=search;input.placeholder=l('Search account','جست‌وجوی حساب');input.setAttribute('aria-label',l('Search by username or Player ID','جست‌وجو با نام کاربری یا شناسه بازیکن'));
  const status=node('p','','nd-account-list-status');status.setAttribute('role','status');const records=node('div','','nd-stat-scroll nd-account-records');records.tabIndex=0;
  const state={filter,input,status,records,offset:0,total:0,search,loading:false,timer:null};
  accountState=state;accountList.replaceChildren(header,input,status,records);
  input.addEventListener('input',()=>{if(accountState!==state)return;clearTimeout(state.timer);state.search=input.value.trim().slice(0,80);accountGeneration++;state.loading=false;state.offset=state.total=0;records.replaceChildren();status.textContent='';accountView={filter,offset:0,search:state.search};lastAccountRefresh=Date.now();state.timer=setTimeout(()=>void loadAccounts(filter,0,false,state.search),220);});
  const nextPage=()=>{if(accountState===state&&!state.loading&&state.offset<state.total&&records.scrollTop+records.clientHeight>=records.scrollHeight-64)void loadAccounts(filter,state.offset,false,state.search);};
  records.addEventListener('scroll',nextPage);records.addEventListener('keydown',e=>{if(e.key==='End')nextPage();});
  return state;
 }
 async function loadAccounts(filter,offset=0,scroll=false,search=accountView?.filter===filter?accountView.search:''){
  search=String(search??'').trim().slice(0,80);
  const state=!accountState||accountState.filter!==filter||scroll?openAccountState(filter,search):accountState;
  if(offset>0&&state.loading)return;
  clearTimeout(state.timer);state.timer=null;state.search=search;accountView={filter,offset,search};lastAccountRefresh=Date.now();
  const request=++accountGeneration;state.loading=true;accountList.hidden=false;
  if(offset===0){state.offset=state.total=0;state.records.replaceChildren();state.status.textContent='';}
  if(scroll)accountList.scrollIntoView({block:'nearest',behavior:'smooth'});
  try{
   const [data,capabilities]=await Promise.all([
    api(search?'rpc/nardino_admin_analytics_account_search':'rpc/nardino_admin_analytics_accounts',token,{p_filter:filter,p_offset:offset,p_limit:40,...accountRange(),p_deployment:env.value,...(search?{p_search:search}:{})}),
    api('rpc/nardino_moderation_capabilities',token,{}).catch(()=>null)
   ]);
   if(request!==accountGeneration||accountState!==state)return;
   if(!data||!Array.isArray(data.items))throw Error('Invalid analytics response');
   state.total=Number(data.total)||0;state.offset=offset+data.items.length;
   if(!data.items.length){state.total=state.offset;state.status.textContent=offset===0?(search?l('No matching accounts.','حساب منطبقی پیدا نشد.'):l('No accounts in this list.','حسابی در این فهرست نیست.')):'';}
   for(const p of data.items){
    const card=node('div','','nd-stat-card');
    card.append(node('strong',p.username||l('Profile incomplete','پروفایل تکمیل نشده')),
      node('small',[p.email_masked,p.player_id,p.country?l('Profile country: ','کشور پروفایل: ')+countryName(p.country):'',tformat.format(new Date(p.created_at))].filter(Boolean).join(' · ')),
      node('small',l('Last seen: ','آخرین حضور: ')+(p.last_seen?tformat.format(new Date(p.last_seen)):l('Not recorded','ثبت نشده'))),
      node('small',l('Last recorded gameplay: ','آخرین بازی ثبت‌شده: ')+(p.last_gameplay?tformat.format(new Date(p.last_gameplay)):l('Not recorded','ثبت نشده'))),
      node('small',l('Available raw period · active: ','بازهٔ دادهٔ خام موجود · فعالیت: ')+min(p.active_seconds)+' · '+l('played: ','بازی: ')+min(p.playing_seconds)));
    if(capabilities&&capabilities.can_moderate!==false)mountModerationButtons(card,p,{api,token,l,capabilities,onChanged:()=>{const q=state.search;void load().then(()=>loadAccounts(filter,0,false,q));}});
    state.records.append(card);
   }
  }catch{if(request===accountGeneration&&accountState===state)state.status.textContent=l('Account details unavailable. Refresh your admin login and retry.','جزئیات حساب‌ها در دسترس نیست؛ ورود مدیریت را تازه کن.');}
  finally{if(request===accountGeneration&&accountState===state)state.loading=false;}
 }
 const refreshOpenAccounts=()=>{if(root.isConnected&&accountState&&!accountList.hidden&&!moderationDialogOpen()&&document.visibilityState==='visible'&&Date.now()-lastAccountRefresh>5000)void loadAccounts(accountState.filter,0,false,accountState.input.value);};
 document.addEventListener('visibilitychange',refreshOpenAccounts);window.addEventListener('focus',refreshOpenAccounts);window.addEventListener('pageshow',refreshOpenAccounts);
 function renderCards(data={}){
  cards.replaceChildren();
   for(const [label,value,caption,filter] of [
    [accountTitles.verified,fmt(data.confirmed_accounts),l('Email-confirmed registrations · both sites','ثبت‌نام‌های تأییدشده با ایمیل · هر دو نسخه'),'verified'],
    [accountTitles.profiles,fmt(data.completed_profiles),l('Confirmed accounts with completed profile','حساب‌های تأییدشده با پروفایل تکمیل‌شده'),'profiles'],
    [l('Unique visitors','بازدیدکنندگان یکتا'),fmt(data.visitors),l('Approx. browsers in period · selected site','تقریبیِ مرورگرها · نسخهٔ انتخابی')],
    [l('Page views','بازدید صفحات'),fmt(data.page_views),l('Measured since tracking began','از آغاز ثبت آمار')],
    [l('Active verified players','بازیکنان تأییدشدهٔ فعال'),fmt(data.active_players),l('Visible active-time signal','زمان فعال در صفحهٔ قابل مشاهده')],
    [l('Active share','درصد فعال'),data.active_rate==null?fmt(null):percentFmt.format(Number(data.active_rate)/100),l('Of eligible verified current accounts','نسبت به حساب‌های فعلی تأییدشده')],
    [l('Total active minutes','دقایق فعالیت'),min(data.active_seconds),l('30-second telemetry estimates','برآورد با بازه‌های ۳۰ ثانیه')],
    [l('Total played minutes','دقایق بازی'),min(data.playing_seconds),l('Instrumented games only · visible play','فقط بازی‌های متصل به ثبت زمان')],
    [l('Backgammon players with results','بازیکنان تخته‌نرد با نتیجه'),fmt(data.historical_completed_players),l('Recorded completions · both sites','نتیجه‌های ثبت‌شده · هر دو نسخه')],
    [l('Backgammon participations','مشارکت در تخته‌نرد'),fmt(data.historical_participations),l('One player per completed-match record','یک بازیکن در هر ثبت نتیجه')]
   ])cards.append(makeCard(label,value,caption,filter));
   const guestCard=makeCard(l('Anonymous Auth accounts','حساب‌های احراز هویت ناشناس'),fmt(data.guest_auth_count),l('Account records only, not browser visitors or people','فقط رکورد حساب، نه بازدید مرورگر یا تعداد افراد'));guestCard.dataset.guestAuthCount='';cards.append(guestCard);
   for(const [name,value,caption] of leaderCards(data,chartContext))cards.append(makeCard(name,value,caption));
 }
 async function load(){
  const current=++generation;closeAccounts();
  refresh.disabled=true;status.textContent=l('Loading real analytics…','در حال بارگذاری آمار واقعی…');renderCards();insightHost.replaceChildren();note.textContent='';
  try{
   const range=selectedRange();const data=await api('rpc/nardino_admin_insights',token,{...range,p_deployment:env.value});
   if(current!==generation)return;
   if(!data||!Array.isArray(data.trend)||!Array.isArray(data.top_players))throw Error('Invalid analytics report');
   renderCards(data);renderInsights(insightHost,data,chartContext);
   status.textContent=dayfmt(range.p_from)+' – '+dayfmt(range.p_to)+' · '+(data.collection_enabled===false?l('Visitor measurement is off for this site.','ثبت بازدید این نسخه خاموش است.'):data.coverage_start?l('Tracking began ','ثبت بازدید از ')+tformat.format(new Date(data.coverage_start)):l('Activity tracking has not begun.','ثبت فعالیت هنوز شروع نشده است.'));
   note.textContent=l('Dates and hours use Melbourne time. Game results are shared across both sites. Visitor/time reports reflect the chosen site and consent, not all users. Individual raw data is kept 90 days; annual reports use anonymous aggregates where available. No missing figures have been invented.','تاریخ و ساعت به وقت ملبورن است. نتایج بازی از پروژهٔ مشترک هر دو نسخه است. بازدید و زمان فقط از نسخهٔ انتخابی و حساب‌های موافق ثبت آمار است. دادهٔ خام ۹۰ روز و آمار سالانه به‌صورت تجمیعی نگهداری می‌شود. اعداد ناموجود حدس زده نمی‌شوند.');
  }catch{
   if(current!==generation)return;
   renderCards();insightHost.append(node('p',l('Report temporarily unavailable. No figures substituted.','گزارش موقتاً در دسترس نیست. عدد جایگزین نمایش داده نمی‌شود.')));
   status.textContent=l('Refresh or sign in again to Administration.','صفحه را به‌روز کن یا دوباره وارد مدیریت شو.');
  }finally{if(current===generation)refresh.disabled=false;}
 }
 period.onchange=anchor.onchange=env.onchange=refresh.onclick=()=>void load();
 void load();
 section.disposeAnalytics=()=>{generation++;closeAccounts();document.removeEventListener('visibilitychange',refreshOpenAccounts);window.removeEventListener('focus',refreshOpenAccounts);window.removeEventListener('pageshow',refreshOpenAccounts);style.remove();};
 return section;
}