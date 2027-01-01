// Admin analytics lives inside the existing password-fresh, server-authorized
// dashboard. No individual records are loaded until an authorized admin
// selects a date. Existing admin functions remain independent.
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
 const note=node('p','','nd-stat-hint');section.append(note);
 const chart=node('div','','nd-stat-scroll');section.append(chart);
 const details=node('div','','nd-day-detail');details.hidden=true;section.append(details);root.append(section);

 const numFmt=new Intl.NumberFormat(document.documentElement.lang==='fa'?'fa-IR':'en-AU',{maximumFractionDigits:1});
 const fmt=x=>x==null?l('Not measured','اندازه‌گیری نشده'):formatMetric(x,numFmt);
 const min=x=>x==null?fmt(null):fmt(asMinutes(x))+' '+l('min','دقیقه');
 const dformat=new Intl.DateTimeFormat(document.documentElement.lang==='fa'?'fa-IR-u-ca-gregory':'en-AU',{timeZone:'Australia/Melbourne',dateStyle:'medium'});
 const tformat=new Intl.DateTimeFormat(document.documentElement.lang==='fa'?'fa-IR-u-ca-gregory':'en-AU',{timeZone:'Australia/Melbourne',dateStyle:'medium',timeStyle:'short'});
 const dayfmt=d=>dformat.format(new Date(d+'T12:00:00Z'));
 let generation=0,detailGeneration=0,selectedDay=null;
 function makeCard(label,value,caption){
  const x=node('article','','nd-stat-card');x.append(node('span',label),node('strong',value),node('small',caption));return x;
 }
 function bar(amount,max,kind){
  const outer=node('div','','nd-bar-bg'),inner=node('div','','nd-bar '+kind);inner.style.width=(amount==null||!max?0:Math.min(100,100*amount/max))+'%';outer.append(inner);return outer;
 }
 function renderChart(days){
  chart.replaceChildren();
  const table=node('table'),thead=node('thead'),tr=node('tr');
  for(const heading of [l('Day · signups','روز · ثبت‌نام'),l('Visitors','بازدیدکنندگان'),l('Active accounts','حساب‌های فعال'),l('Played minutes','دقایق بازی')])tr.append(node('th',heading));
  thead.append(tr);table.append(thead);
  const body=node('tbody'),maxSign=Math.max(1,...days.map(d=>Number(d.signups)||0)),maxVisitors=Math.max(1,...days.map(d=>Number(d.visitors)||0));
  for(const d of [...days].reverse()){
   const line=node('tr'),date=node('td'),b=node('button','','nd-daily-btn');b.type='button';b.setAttribute('aria-selected',String(d.day===selectedDay));
   b.setAttribute('aria-label',dayfmt(d.day)+' · '+fmt(d.signups)+' '+l('signups','ثبت‌نام'));b.append(node('span',dayfmt(d.day)),node('strong',fmt(d.signups)),bar(d.signups,maxSign,''));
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
   details.replaceChildren(node('h3',l('Signups on ','ثبت‌نام‌های ')+dayfmt(day)),node('p',fmt(data.total)+' '+l('current accounts created that day','حساب فعلی ساخته‌شده در آن روز')));
   for(const p of data.items){
    const card=node('div','','nd-stat-card');
    card.append(node('strong',p.username||l('Profile incomplete','پروفایل تکمیل نشده')),
        node('small',[p.email_masked,p.player_id,p.country,p.confirmed?l('Email verified','ایمیل تأیید شده'):l('Not verified','تأیید نشده'),tformat.format(new Date(p.created_at))].filter(Boolean).join(' · ')));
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
   for(const [label,value,caption] of [
    [l('Registered accounts','حساب‌های ثبت‌نام‌شده'),fmt(data.registered_accounts),l('All existing accounts · both deployments','کل حساب‌های فعلی · هر دو نسخه')],
    [l('Verified emails','ایمیل‌های تأیید شده'),fmt(data.confirmed_accounts),l('Separate from account creation','جدا از ایجاد حساب')],
    [l('Completed profiles','پروفایل‌های تکمیل‌شده'),fmt(data.completed_profiles),l('Current player profiles','پروفایل فعلی بازیکن')],
    [l('Unique visitors','بازدیدکنندگان یکتا'),fmt(data.visitors),l('Approx. browsers in period · selected site','تقریبیِ مرورگرها · نسخهٔ انتخابی')],
    [l('Page views','بازدید صفحات'),fmt(data.page_views),l('Measured since tracking began','از آغاز ثبت آمار')],
    [l('Active verified players','بازیکنان تأییدشدهٔ فعال'),fmt(data.active_players),l('Visible active-time signal','زمان فعال در صفحهٔ قابل مشاهده')],
    [l('Active share','درصد فعال'),data.active_rate==null?fmt(null):fmt(data.active_rate)+'%',l('Of eligible verified current accounts','نسبت به حساب‌های فعلی تأییدشده')],
    [l('Total active minutes','دقایق فعالیت'),min(data.active_seconds),l('30-second telemetry estimates','برآورد با بازه‌های ۳۰ ثانیه')],
    [l('Total played minutes','دقایق بازی'),min(data.playing_seconds),l('Instrumented games only · visible play','فقط بازی‌های متصل به ثبت زمان')],
    [l('Backgammon players with results','بازیکنان تخته‌نرد با نتیجه'),fmt(data.historical_completed_players),l('Recorded completions · both sites','نتیجه‌های ثبت‌شده · هر دو نسخه')],
    [l('Backgammon participations','مشارکت در تخته‌نرد'),fmt(data.historical_participations),l('One player per completed-match record','یک بازیکن در هر ثبت نتیجه')]
   ])cards.append(makeCard(label,value,caption));
 }
 async function load(){
  const current=++generation;detailGeneration++;selectedDay=null;details.hidden=true;details.replaceChildren();
  refresh.disabled=true;status.textContent=l('Loading real analytics…','در حال بارگذاری آمار واقعی…');renderCards();chart.replaceChildren();note.textContent='';
  try{
   const data=await api('rpc/nardino_admin_analytics_summary',token,{...dateWindow(Number(period.value)),p_deployment:env.value});
   if(current!==generation)return;
   if(!data||!Array.isArray(data.days))throw Error('Invalid analytics response');
   renderCards(data);
   status.textContent=data.coverage_start?l('Tracking began ','ثبت بازدید از ')+tformat.format(new Date(data.coverage_start)):l('Visitor and active-time collection has not begun on this site.','ثبت بازدید و زمان فعالیت هنوز روی این نسخه شروع نشده است.');
   note.textContent=l('Dates use Melbourne time. Signup and completed-match history come from the shared project; visitor and time data use the selected site and may omit opted-out, offline or blocked clients. Current accounts only; removed accounts and historical play time are not reconstructed.','تاریخ‌ها به وقت ملبورن‌اند. ثبت‌نام و نتیجه‌ها از پروژهٔ مشترک است؛ بازدید و زمان برای نسخهٔ انتخابی است و ممکن است مرورگرهای غیرفعال یا مسدود را شامل نشود. حساب‌های حذف‌شده یا زمان بازی تاریخی بازسازی نمی‌شوند.');
   renderChart(data.days);
  }catch{
   if(current!==generation)return;
   renderCards();chart.append(node('p',l('Daily chart and signup details require the analytics server connection.','نمودار روزانه و جزئیات ثبت‌نام نیاز به اتصال سرور آمار دارند.')));
   status.textContent=l('Analytics not enabled or temporarily unavailable. No statistics have been substituted.','آمار هنوز فعال نشده یا موقتاً در دسترس نیست. هیچ عدد جایگزینی نمایش داده نمی‌شود.');
  }finally{if(current===generation)refresh.disabled=false;}
 }
 period.onchange=env.onchange=refresh.onclick=()=>void load();
 void load();return section;
}
