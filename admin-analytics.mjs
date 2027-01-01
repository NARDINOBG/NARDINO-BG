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
`;
export function mountAdminAnalytics(root,{api,token,l=(en,fa)=>en}){
 const uiLocale=document.documentElement.lang||'en';const intlLocale=uiLocale==='en'?'en-AU':uiLocale;
 const style=node('style');style.textContent=css;document.head.append(style);
 const section=node('section','','guide');section.id='admin-analytics';
 section.append(node('h2',l('Site and player analytics','آمار سایت و بازیکنان')));
 const controls=node('div','','nd-stat-controls');
 const periodLabel=node('label',l('Period','بازه'));const period=node('select');
 for(const days of [7,30,90]){const o=node('option',l(days+' days',days+' روز'));o.value=String(days);period.append(o);}
 period.value='30';periodLabel.append(period);
 const envLabel=node('label',l('Visitor data','آمار بازدید'));const env=node('select');
 for(const [id,en,fa] of [['test','Test site','نسخهٔ آزمایشی'],['production','Main site','سایت اصلی']]){const o=node('option',l(en,fa));o.value=id;env.append(o);}
 env.value=location.hostname==='nardino.games'||location.hostname==='www.nardino.games'?'production':'test';envLabel.append(env);
 const refresh=node('button',l('Refresh','به‌روز رسانی'));refresh.type='button';controls.append(periodLabel,envLabel,refresh);section.append(controls);
 const status=node('p','','nd-stat-status');status.setAttribute('role','status');section.append(status);
 const cards=node('div','','nd-stat-cards');section.append(cards);
 const accountList=node('div','','nd-day-detail');accountList.id='nd-admin-account-list';accountList.hidden=true;section.append(accountList);
 const note=node('p','','nd-stat-hint');section.append(note);
 const chart=node('div','','nd-stat-scroll');section.append(chart);
 const countryPane=node('section','','guide');countryPane.append(node('h3',l('Active accounts by profile country and hour','حساب‌های فعال بر اساس کشور پروفایل و ساعت')));
 const countryNote=node('p',l('Country means selected profile flag, not verified location or residence. Anonymous browser locations are unknown. Dates use Melbourne time; hour labels use selected time zone.','کشور یعنی پرچم انتخابی پروفایل، نه مکان یا اقامت تأییدشده. محل مرورگرهای ناشناس معلوم نیست. تاریخ‌ها به وقت ملبورن و ساعت‌ها به وقت انتخابی‌اند.'));countryPane.append(countryNote);
 const countryControls=node('div','','nd-stat-controls'),countryLabel=node('label',l('Profile country','کشور پروفایل')),countrySelect=node('select'),zoneLabel=node('label',l('Hour time zone','منطقهٔ زمانی ساعت')),zoneSelect=node('select');
 const selectOption=(select,id,label)=>{const option=node('option',label);option.value=id;select.append(option);};
 selectOption(countrySelect,'ALL',l('All countries','همهٔ کشورها'));selectOption(zoneSelect,'Australia/Melbourne',l('Melbourne local time','وقت ملبورن'));selectOption(zoneSelect,'UTC','UTC');
 countryLabel.append(countrySelect);zoneLabel.append(zoneSelect);countryControls.append(countryLabel,zoneLabel);countryPane.append(countryControls);
 const countryStatus=node('p','','nd-stat-status'),hourRows=node('div','','nd-stat-scroll'),hourDetails=node('div','','nd-day-detail');hourDetails.hidden=true;
 countryPane.append(countryStatus,hourRows,hourDetails);section.append(countryPane);
 const details=node('div','','nd-day-detail');details.hidden=true;section.append(details);root.append(section);

 const numFmt=new Intl.NumberFormat(intlLocale,{maximumFractionDigits:1});
 const hourFmt=new Intl.NumberFormat(intlLocale,{minimumIntegerDigits:2,useGrouping:false});
 const percentFmt=new Intl.NumberFormat(intlLocale,{style:'percent',maximumFractionDigits:1});
 const fmt=x=>x==null?l('Not measured','اندازه‌گیری نشده'):formatMetric(x,numFmt);
 const min=x=>x==null?fmt(null):fmt(asMinutes(x))+' '+l('min','دقیقه');
 const dformat=new Intl.DateTimeFormat(intlLocale+'-u-ca-gregory',{timeZone:'Australia/Melbourne',dateStyle:'medium'});
 const tformat=new Intl.DateTimeFormat(intlLocale+'-u-ca-gregory',{timeZone:'Australia/Melbourne',dateStyle:'medium',timeStyle:'short'});
 const dayfmt=d=>dformat.format(new Date(d+'T12:00:00Z'));
 let generation=0,detailGeneration=0,selectedDay=null,countryGeneration=0,selectedHour=null,accountGeneration=0;
 function countryName(code){if(code==='ZZ')return l('Unknown profile country','کشور پروفایل نامشخص');try{return new Intl.DisplayNames([intlLocale],{type:'region'}).of(code)||code;}catch{return code;}}
 async function loadCountry(hour=null){
  selectedHour=hour;const g=++countryGeneration;const selection=countrySelect.value;
  countryStatus.textContent=l('Loading measured account hours…','در حال بارگذاری ساعت‌های ثبت‌شده…');
  if(hour===null){hourRows.replaceChildren();hourDetails.hidden=true;hourDetails.replaceChildren();}
  try{
   const data=await api('rpc/nardino_admin_analytics_country_hours',token,{...dateWindow(Number(period.value)),p_deployment:env.value,p_zone:zoneSelect.value,p_country:selection,p_hour:hour});
   if(g!==countryGeneration)return;
   if(!Array.isArray(data?.hours)||!Array.isArray(data?.countries)||!Array.isArray(data?.days))throw Error('Country analytics unavailable');
   countrySelect.replaceChildren();selectOption(countrySelect,'ALL',l('All countries','همهٔ کشورها'));
   for(const c of data.countries)selectOption(countrySelect,c.country,countryName(c.country)+' · '+fmt(c.accounts));
   countrySelect.value=[...countrySelect.options].some(o=>o.value===selection)?selection:'ALL';
   countryStatus.textContent=data.measured?l('Recorded account activity only; select an hour for daily detail. Accounts are distinct across the date range, not across hourly columns.','فقط فعالیت ثبت‌شدهٔ حساب‌ها؛ برای جزئیات روزانه یک ساعت را انتخاب کن. حساب‌های یکتا در بازه محاسبه شده‌اند، نه مجموع ستون‌های ساعت‌ها.'):l('No account-hour measurements available for this selection.','برای این انتخاب، زمان فعالیت حساب‌ها هنوز ثبت نشده است.');
   const table=node('table'),head=node('thead'),heading=node('tr');for(const h of [l('Hour','ساعت'),l('Unique accounts','حساب‌های یکتا'),l('Active minutes','دقایق فعالیت'),l('Played minutes','دقایق بازی')])heading.append(node('th',h));head.append(heading);table.append(head);
   const body=node('tbody'),max=Math.max(1,...data.hours.map(h=>Number(h.accounts)||0));
   for(const h of data.hours){const tr=node('tr'),first=node('td'),btn=node('button',hourFmt.format(h.hour)+':'+hourFmt.format(0),'nd-daily-btn');btn.type='button';btn.disabled=h.accounts==null;btn.setAttribute('aria-selected',String(h.hour===selectedHour));btn.onclick=()=>void loadCountry(h.hour);first.append(btn);
    const acc=node('td',fmt(h.accounts));if(h.accounts!=null)acc.append(bar(h.accounts,max,'visit'));tr.append(first,acc,node('td',min(h.active_seconds)),node('td',min(h.playing_seconds)));body.append(tr);}
   table.append(body);hourRows.replaceChildren(table);
   if(hour!==null){hourDetails.hidden=false;hourDetails.replaceChildren(node('h4',l('Daily detail · ','جزئیات روزانه · ')+hourFmt.format(hour)+':'+hourFmt.format(0)+' '+zoneSelect.value));
    for(const d of data.days){const card=node('div','','nd-stat-card');card.append(node('strong',dayfmt(d.day)),node('small',fmt(d.accounts)+' '+l('unique accounts','حساب یکتا')+' · '+min(d.active_seconds)+' '+l('active','فعال')+' · '+min(d.playing_seconds)+' '+l('played','بازی')));hourDetails.append(card);}
   }
  }catch{if(g!==countryGeneration)return;countryStatus.textContent=l('Country and hour analytics unavailable. No figures substituted.','آمار کشور و ساعت در دسترس نیست. هیچ عدد جایگزینی نمایش داده نمی‌شود.');}
 }
 countrySelect.onchange=zoneSelect.onchange=()=>void loadCountry();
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
    api(search?'rpc/nardino_admin_analytics_account_search':'rpc/nardino_admin_analytics_accounts',token,{p_filter:filter,p_offset:offset,p_limit:40,...dateWindow(Number(period.value)),p_deployment:env.value,...(search?{p_search:search}:{})}),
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
      node('small',l('Selected period · active: ','بازهٔ انتخابی · فعالیت: ')+min(p.active_seconds)+' · '+l('played: ','بازی: ')+min(p.playing_seconds)));
    if(capabilities&&capabilities.can_moderate!==false)mountModerationButtons(card,p,{api,token,l,capabilities,onChanged:()=>{const q=state.search;void load().then(()=>loadAccounts(filter,0,false,q));}});
    state.records.append(card);
   }
  }catch{if(request===accountGeneration&&accountState===state)state.status.textContent=l('Account details unavailable. Refresh your admin login and retry.','جزئیات حساب‌ها در دسترس نیست؛ ورود مدیریت را تازه کن.');}
  finally{if(request===accountGeneration&&accountState===state)state.loading=false;}
 }
 const refreshOpenAccounts=()=>{if(root.isConnected&&accountState&&!accountList.hidden&&!moderationDialogOpen()&&document.visibilityState==='visible'&&Date.now()-lastAccountRefresh>5000)void loadAccounts(accountState.filter,0,false,accountState.input.value);};
 document.addEventListener('visibilitychange',refreshOpenAccounts);window.addEventListener('focus',refreshOpenAccounts);window.addEventListener('pageshow',refreshOpenAccounts);
 async function fetchGuestCount(current){
  try{
   const data=await api('rpc/nardino_admin_analytics_accounts',token,{p_filter:'all',p_offset:0,p_limit:0,...dateWindow(Number(period.value)),p_deployment:env.value});
   if(current!==generation)return;
   const value=cards.querySelector('[data-guest-auth-count] strong');if(value)value.textContent=fmt(data?.guest_auth_count);
  }catch{}
 }
 function bar(amount,max,kind){
  const outer=node('div','','nd-bar-bg'),inner=node('div','','nd-bar '+kind);inner.style.width=(amount==null||!max?0:Math.min(100,100*amount/max))+'%';outer.append(inner);return outer;
 }
 function renderChart(days){
  chart.replaceChildren();
  const table=node('table'),thead=node('thead'),tr=node('tr');
  for(const heading of [l('Day · registered accounts','روز · حساب‌های ثبت‌نام‌شده'),l('Visitors','بازدیدکنندگان'),l('Active accounts','حساب‌های فعال'),l('Played minutes','دقایق بازی')])tr.append(node('th',heading));
  thead.append(tr);table.append(thead);
  const body=node('tbody'),maxSign=Math.max(1,...days.map(d=>Number(d.confirmed_signups)||0)),maxVisitors=Math.max(1,...days.map(d=>Number(d.visitors)||0));
  for(const d of [...days].reverse()){
   const line=node('tr'),date=node('td'),b=node('button','','nd-daily-btn');b.type='button';b.setAttribute('aria-selected',String(d.day===selectedDay));
   b.setAttribute('aria-label',dayfmt(d.day)+' · '+fmt(d.confirmed_signups)+' '+l('registered accounts','حساب ثبت‌نام‌شده'));b.append(node('span',dayfmt(d.day)),node('strong',fmt(d.confirmed_signups)),bar(d.confirmed_signups,maxSign,''));
   b.onclick=()=>{for(const other of body.querySelectorAll('button'))other.setAttribute('aria-selected',String(other===b));selectedDay=d.day;void loadDetails(d.day,0);};
   date.append(b);line.append(date);
   const visitors=node('td',fmt(d.visitors));if(d.visitors!=null)visitors.append(bar(d.visitors,maxVisitors,'visit'));line.append(visitors,node('td',fmt(d.active_players)),node('td',min(d.playing_seconds)));body.append(line);
  }
  table.append(body);chart.append(table);
 }
 async function loadDetails(day,offset){
  const current=++detailGeneration;details.hidden=false;details.replaceChildren(node('h3',l('Signups on ','ثبت‌نام‌های ')+dayfmt(day)),node('p',l('Loading…','در حال بارگذاری…')));
  try{
   const data=await api('rpc/nardino_admin_analytics_signups',token,{p_day:day,p_offset:offset,p_limit:40,...dateWindow(Number(period.value)),p_deployment:env.value});
   if(current!==detailGeneration)return;
   if(!data||!Array.isArray(data.items))throw Error('Invalid analytics response');
   details.replaceChildren(node('h3',l('Signups on ','ثبت‌نام‌های ')+dayfmt(day)),node('p',fmt(data.total)+' '+l('confirmed accounts registered that day','حساب تأییدشدهٔ ثبت‌شده در آن روز')));
   for(const p of data.items){
    const card=node('div','','nd-stat-card');
    card.append(node('strong',p.username||l('Profile incomplete','پروفایل تکمیل نشده')),
        node('small',[p.email_masked,p.player_id,p.country,tformat.format(new Date(p.created_at))].filter(Boolean).join(' · ')));
    card.append(node('small',l('Last seen: ','آخرین حضور: ')+(p.last_seen?tformat.format(new Date(p.last_seen)):l('Not recorded','ثبت نشده'))),
      node('small',l('Last recorded gameplay: ','آخرین بازی ثبت‌شده: ')+(p.last_gameplay?tformat.format(new Date(p.last_gameplay)):l('Not recorded','ثبت نشده'))),
      node('small',l('Selected period · active: ','بازهٔ انتخابی · فعالیت: ')+min(p.active_seconds)+' · '+l('played: ','بازی: ')+min(p.playing_seconds)));
    details.append(card);
   }
   if(offset>0){const prev=node('button',l('Previous','قبلی'));prev.type='button';prev.onclick=()=>void loadDetails(day,Math.max(0,offset-40));details.append(prev);}
   if(offset+40<data.total){const next=node('button',l('Next','بعدی'));next.type='button';next.onclick=()=>void loadDetails(day,offset+40);details.append(next);}
  }catch{
   if(current!==detailGeneration)return;details.replaceChildren(node('p',l('Signup details are unavailable. Refresh your admin login and retry.','جزئیات در دسترس نیست؛ ورود مدیریت را تازه کن و دوباره تلاش کن.')));
  }
 }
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
   const guestCard=makeCard(l('Anonymous Auth accounts','حساب‌های احراز هویت ناشناس'),fmt(null),l('Account records only, not browser visitors or people','فقط رکورد حساب، نه بازدید مرورگر یا تعداد افراد'));guestCard.dataset.guestAuthCount='';cards.append(guestCard);
 }
 async function load(){
  const current=++generation;detailGeneration++;closeAccounts();selectedDay=null;void loadCountry();details.hidden=true;details.replaceChildren();
  refresh.disabled=true;status.textContent=l('Loading real analytics…','در حال بارگذاری آمار واقعی…');renderCards();chart.replaceChildren();note.textContent='';
  try{
   const data=await api('rpc/nardino_admin_analytics_summary',token,{...dateWindow(Number(period.value)),p_deployment:env.value});
   if(current!==generation)return;
   if(!data||!Array.isArray(data.days))throw Error('Invalid analytics response');
   renderCards(data);void fetchGuestCount(current);
   status.textContent=data.collection_enabled===false?l('Collection is disabled for the selected site. Prior measured periods may remain.','ثبت آمار در این نسخه غیرفعال است. داده‌های قبلی ممکن است در دسترس باشند.'):data.coverage_start?l('Tracking began ','ثبت بازدید از ')+tformat.format(new Date(data.coverage_start)):l('Visitor and active-time collection has not begun on this site.','ثبت بازدید و زمان فعالیت هنوز روی این نسخه شروع نشده است.');
   note.textContent=l('Dates use Melbourne time. Signup and completed-match history come from the shared project; visitor and time data use the selected site and may omit opted-out, offline or blocked clients. Current accounts only; removed accounts and historical play time are not reconstructed.','تاریخ‌ها به وقت ملبورن‌اند. ثبت‌نام و نتیجه‌ها از پروژهٔ مشترک است؛ بازدید و زمان برای نسخهٔ انتخابی است و ممکن است مرورگرهای غیرفعال یا مسدود را شامل نشود. حساب‌های حذف‌شده یا زمان بازی تاریخی بازسازی نمی‌شوند.');
   renderChart(data.days);
  }catch{
   if(current!==generation)return;
   renderCards();chart.append(node('p',l('Daily chart and signup details require the analytics server connection.','نمودار روزانه و جزئیات ثبت‌نام نیاز به اتصال سرور آمار دارند.')));
   status.textContent=l('Analytics not enabled or temporarily unavailable. No statistics have been substituted.','آمار هنوز فعال نشده یا موقتاً در دسترس نیست. هیچ عدد جایگزینی نمایش داده نمی‌شود.');
  }finally{if(current===generation)refresh.disabled=false;}
 }
 period.onchange=env.onchange=refresh.onclick=()=>void load();
 void load();
 section.disposeAnalytics=()=>{generation++;detailGeneration++;countryGeneration++;closeAccounts();document.removeEventListener('visibilitychange',refreshOpenAccounts);window.removeEventListener('focus',refreshOpenAccounts);window.removeEventListener('pageshow',refreshOpenAccounts);style.remove();};
 return section;
}
