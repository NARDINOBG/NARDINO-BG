import {local,word} from '/NARDINO-BG/backgammon-shell.mjs?v=support-categories-2';
import {origin,key} from '/NARDINO-BG/nardino-auth-config.mjs';
import {accountURL,verifiedSession} from '/NARDINO-BG/portal-session.mjs';
import {formatName,matchName,tournamentTime} from './tournament-calendar.mjs?v=support-categories-2';
import {isTournamentTestSite} from './tournament-preview-model.mjs?v=1';
import {tournamentText} from './tournament-admin-locales.mjs?v=4';
const stage=isTournamentTestSite(location);
let previewItems=[],previewUnavailable=false;
const pt=key=>tournamentText(key,document.documentElement.lang||'en');

const params=new URLSearchParams(location.search);
const id=params.get('t');
const groups={active:7,upcoming:8,completed:9};
let recognized=Object.hasOwn(groups,params.get('group'))?params.get('group'):null;
const root=document.querySelector('#events'), status=document.querySelector('#status');
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const route='/NARDINO-BG/backgammon-online/tournaments.html';
const categories=document.querySelector('#categories');
const cards=[...categories.querySelectorAll('[data-tour-group]')];
const back=document.querySelector('.bg-back');
let feed='loading',listingRequest;
const descriptions={active:['active','فعال'],upcoming:['upcoming','آینده'],completed:['completed','پایان‌یافته']};
const groupURL=name=>{
 const url=new URL(location.href);
 url.searchParams.delete('t');
 if(name)url.searchParams.set('group',name);else url.searchParams.delete('group');
 url.hash='';
 return url.href;
};
const emptyMessage=name=>local('No '+descriptions[name][0]+' tournaments','تورنمنت '+descriptions[name][1]+' موجود نیست');
const visibleEvents=name=>events.filter(event=>group(event)===name&&(name!=='upcoming'||event.schedule_state!=='needs_entries'));
function updateCards(){
 for(const card of cards){
  const name=card.dataset.tourGroup,n=visibleEvents(name).length;
  const state=feed==='ready'?(n?'available':'empty'):feed;
  const number=new Intl.NumberFormat(document.documentElement.lang).format(n);
  card.dataset.state=state;
  card.setAttribute('aria-disabled',String(state==='empty'||state==='loading'));
  card.querySelector('.tournament-count').textContent=state==='loading'?local('Checking tournaments…','در حال شمارش…'):
   state==='error'?local('Could not check. Tap to retry.','شمارش ممکن نشد؛ برای تلاش دوباره بزن.'):
   state==='empty'?emptyMessage(name):local(number+' '+descriptions[name][0]+' tournament'+(n===1?'':'s'),number+' تورنمنت '+descriptions[name][1]);
 }
}
for(const card of cards)card.addEventListener('click',()=>{
 const name=card.dataset.tourGroup;
 if(card.dataset.state==='empty'){status.textContent=emptyMessage(name);return;}
 if(card.dataset.state==='error'){void load();return;}
 if(card.dataset.state==='available')location.assign(groupURL(name));
});

function countdown(date){
 const timer=E('time',undefined,'event-countdown');
 timer.dateTime=date;
 timer.dataset.start=date;
 updateTimer(timer);
 return timer;
}
function updateTimer(timer){
 const distance=Date.parse(timer.dataset.start)-Date.now();
 if(distance<=0){timer.textContent=local('Start time reached','زمان شروع رسیده است');return;}
 const total=Math.ceil(distance/1000);
 const d=Math.floor(total/86400);
 const clock=[Math.floor(total/3600)%24,Math.floor(total/60)%60,total%60].map(n=>String(n).padStart(2,'0')).join(':');
 timer.textContent=d+' '+local(d===1?'day':'days','روز')+' · '+clock;
}
setInterval(()=>document.querySelectorAll('time[data-start]').forEach(updateTimer),1000);
const pending=()=>local('Loading tournaments…','در حال دریافت تورنمنت‌ها…');
let client, session, profile, events=[], detail, participant=null;
const E=(tag,value,cls)=>{
 const el=document.createElement(tag);
 if(value!==undefined)el.textContent=value;
 if(cls)el.className=cls;
 return el;
};
function link(text,href,cls='bg-button'){const a=E('a',text,cls);a.href=href;return a;}
function panel(title,...content){const box=E('section',undefined,'bg-panel');box.append(E('h2',title),...content);return box;}
function group(event){
 if(event.status==='completed')return 'completed';
 return event.status==='running'&&(!event.starts_at||Date.parse(event.starts_at)<=Date.now())?'active':'upcoming';
}
function urlFor(event){return route+'?'+new URLSearchParams({group:group(event),t:event.id});}
const time=tournamentTime;
const duration=event=>[time(event.starts_at),time(event.ends_at)].join(' – ');
function timing(event){
 return panel(local('Schedule','زمان‌بندی'),
  E('p',local('Start · your local time','شروع · به وقت محلی شما')+' · '+time(event.starts_at)),
  E('p',local('End · your local time','پایان · به وقت محلی شما')+' · '+time(event.ends_at)),
  E('p',local('Start · GMT','شروع · گرینویچ')+' · '+time(event.starts_at,'UTC')),
  E('p',local('End · GMT','پایان · گرینویچ')+' · '+time(event.ends_at,'UTC')));
}
async function result(query){const {data,error}=await query;if(error)throw error;return data;}
function table(headers,rows){
 const wrap=E('div',undefined,'bg-table'), out=E('table'), head=E('thead'), body=E('tbody'), top=E('tr');
 top.append(...headers.map(text=>E('th',text)));head.append(top);
 for(const row of rows){
  const tr=E('tr');
  for(const value of row){const cell=E('td');cell.append(value);tr.append(cell);}
  body.append(tr);
 }
 out.append(head,body);wrap.append(out);return wrap;
}
function profileButton(entry){
 const button=E('button',entry.display_name,'bg-button');button.type='button';
 button.addEventListener('click',()=>{participant=entry.id;render();});
 return button;
}
function tournamentCard(event){
 const box=panel(event.title,E('p',(event.ends_at?duration(event):time(event.starts_at))+' · '+local(event.format==='in_person'?'In person':'Online',event.format==='in_person'?'حضوری':'آنلاین')));
 if(group(event)==='upcoming'&&Number.isFinite(Date.parse(event.starts_at)))box.append(countdown(event.starts_at));
 box.append(link(group(event)==='upcoming'?local('Register','ثبت‌نام'):local('Tournament details','جزئیات تورنمنت'),urlFor(event)+(group(event)==='upcoming'?'#registration':'')));
 return box;
}
function render(){
 root.replaceChildren();
 if(stage&&!id&&(!recognized||recognized==='upcoming')){
  const preview=panel(pt('Test tournaments'));
  preview.id='test-tournaments';
  preview.append(E('p',pt('Test only · registration disabled')));
  if(previewUnavailable)preview.append(E('p',pt('Test tournament data unavailable.')));
  for(const item of previewItems){const card=panel(item.title,E('p',pt('Start date and time (GMT)')+' · '+time(item.starts_at,'UTC')),E('p',pt('End date and time (GMT)')+' · '+time(item.ends_at,'UTC')));preview.append(card);}
  root.append(preview);
 }
 categories.hidden=Boolean(recognized||id);
 updateCards();
 back.href=participant&&detail?urlFor(detail.event):detail?route+'?group='+group(detail.event):recognized||id?groupURL(null):'/NARDINO-BG/backgammon.html';
 if(recognized&&!id&&feed==='ready'){
  root.append(E('h2',word(groups[recognized])),...visibleEvents(recognized).map(tournamentCard));
 }
 if(!detail)return;
 const {event,entries,matches,myEntry}=detail;
 const names=new Map(entries.map(entry=>[entry.id,entry.display_name]));
 const name=id=>names.get(id)||'—';
 const played=matches.filter(m=>m.completed_at&&m.entry_a&&m.entry_b);
 const records=new Map(entries.map(entry=>[entry.id,{played:0,wins:0,points:0,margin:0}]));
 for(const match of played){
  for(const [side,opponent] of [['a','b'],['b','a']]){
   const record=records.get(match['entry_'+side]);
   if(!record)continue;
   const score=Number(match['score_'+side]),other=Number(match['score_'+opponent]);
   record.played++;record.wins+=Number(match.winner_entry===match['entry_'+side]);
   record.points+=score;record.margin+=score-other;
  }
 }
 const stats=player=>records.get(player);
 const selected=entries.find(entry=>entry.id===participant);
 if(selected){
  const s=stats(selected.id);
  root.append(panel(selected.display_name,
   E('p',local('Tournament player profile','پروفایل بازیکن در این تورنمنت')),
   table([local('Matches','بازی'),local('Wins','برد'),local('Points scored','امتیاز کسب‌شده')],[[String(s.played),String(s.wins),String(s.points)]]),
   E('p',local('Account photo and level are unavailable in this tournament feed.','عکس حساب و سطح بازیکن در دادهٔ این تورنمنت موجود نیست.'))));
  return;
 }
 const summary=panel(event.title,E('p',word(groups[group(event)])));
 if(event.program_key){
  summary.append(E('p',local('Free entry','ورودی رایگان')),
   E('p',event.competition_format?formatName(event.competition_format)+' · '+matchName(event.match_target):
    local('Format and match length are set after registration closes, based on the number of players and available time.',
     'فرمت و امتیاز مسابقه پس از بسته‌شدن ثبت‌نام، بر اساس تعداد بازیکنان و زمان در دسترس تعیین می‌شود.')));
  if(event.rules_note)summary.append(E('p',event.rules_note));
  if(event.champion_entry)summary.append(E('p',local('Champion','قهرمان')+' · '+name(event.champion_entry)));
  if(event.runner_up_entry)summary.append(E('p',local('Runner-up','نفر دوم')+' · '+name(event.runner_up_entry)));
  if(event.schedule_state==='needs_entries')summary.append(E('p',local('At least two players are required.','حداقل دو بازیکن لازم است.')));
  if(event.status==='running'&&Date.parse(event.ends_at)<=Date.now())
   summary.append(E('p',local('The scheduled time has ended. Outstanding matches are under review.','زمان برنامه‌ریزی‌شده تمام شده است. بازی‌های باقی‌مانده در حال بررسی‌اند.')));
 }else if(event.match_target)summary.append(E('p',matchName(event.match_target)));
 root.append(summary,timing(event));
 if(group(event)==='upcoming'){
  const invite=new URL(urlFor(event),location.origin).href, qr=E('div');
  if(window.QRCode)new window.QRCode(qr,{text:invite,width:144,height:144});
  const actions=panel(local('Registration','ثبت‌نام'),E('p',local('Share this tournament with its registration link.','لینک ثبت‌نام همین تورنمنت را به اشتراک بگذار.')),link(local('Registration link','لینک ثبت‌نام'),invite),qr);
  actions.id='registration';
  actions.prepend(E('p',local('A verified Nardino player profile is required.','پروفایل تأییدشدهٔ ناردینو لازم است.')));
  if(event.registration_opens_at)actions.append(E('p',local('Registration opens','آغاز ثبت‌نام')+' · '+time(event.registration_opens_at)));
  if(event.registration_closes_at)actions.append(E('p',local('Registration closes','پایان ثبت‌نام')+' · '+time(event.registration_closes_at)));
  const open=event.status==='registration'&&(!event.registration_opens_at||Date.parse(event.registration_opens_at)<=Date.now())&&(!event.registration_closes_at||Date.parse(event.registration_closes_at)>Date.now())&&!event.schedule_state;
  if(myEntry)actions.append(E('p',local('You are registered.','ثبت‌نام کرده‌ای.')));
  else if(open&&!profile)actions.append(E('p',undefined),link(local('Sign in or create a player profile','ورود یا ساخت پروفایل بازیکن'),accountURL(urlFor(event))));
  else if(open){
   const register=E('button',local('Register','ثبت‌نام'),'bg-button');
   register.addEventListener('click',async()=>{
    register.disabled=true;
    try{await result(client.rpc('nardino_tournament_register',{p_id:event.id,p_name:profile.username}));await loadDetail(event);render();}
    catch{status.textContent=local('Could not register for this tournament.','ثبت‌نام انجام نشد.');register.disabled=false;}
   });
   actions.append(register);
  }
  if(open&&myEntry&&event.program_key){
   const cancel=E('button',local('Withdraw registration','انصراف از ثبت‌نام'),'bg-button');
   cancel.type='button';
   cancel.onclick=async()=>{
    cancel.disabled=true;
    try{await result(client.rpc('nardino_tournament_withdraw',{p_id:event.id}));await loadDetail(event);render();}
    catch{status.textContent=local('Could not withdraw registration.','انصراف از ثبت‌نام ممکن نشد.');cancel.disabled=false;}
   };
   actions.append(cancel);
  }
  if(!open&&!myEntry)actions.append(E('p',local('Registration is currently closed.','ثبت‌نام در حال حاضر بسته است.')));
  root.append(actions);
  if(location.hash==='#registration')actions.scrollIntoView({block:'start'});
 }
 const roster=table([local('Player','بازیکن'),local('Matches','بازی'),local('Wins','برد')],[...entries].sort((a,b)=>stats(b.id).wins-stats(a.id).wins||stats(b.id).margin-stats(a.id).margin).map(entry=>{
  const s=stats(entry.id);return [profileButton(entry),String(s.played),String(s.wins)];
 }));
 root.append(panel(local('Participants','شرکت‌کنندگان'),E('p',local('Registered players','بازیکنان ثبت‌شده')+' · '+entries.length),roster));
 const fixtures=matches.filter(m=>m.entry_a&&m.entry_b);
 const bar=E('progress',undefined,'bg-bar');bar.max=Math.max(1,fixtures.length);bar.value=played.length;bar.setAttribute('aria-label',local('Tournament progress','پیشرفت تورنمنت'));
 root.append(panel(local('Completed matches and analysis','بازی‌های کامل‌شده و تحلیل'),E('p',played.length+' / '+fixtures.length),bar,
  table([local('Round','دور'),local('Match','بازی'),local('Score','نتیجه'),local('Margin','اختلاف امتیاز')],played.map(m=>[String(m.round_no),name(m.entry_a)+' – '+name(m.entry_b),m.score_a+' – '+m.score_b,String(Math.abs(m.score_a-m.score_b))]))));
 const bracket=E('div',undefined,'bg-bracket');
 const rounds=new Map();
 for(const match of matches){
  if(!rounds.has(match.round_no))rounds.set(match.round_no,[]);
  rounds.get(match.round_no).push(match);
 }
 for(const [number,round] of rounds){
  const column=E('section');column.append(E('h3',local('Round','دور')+' '+number));
  for(const m of round){
   const line=E('p',name(m.entry_a)+' – '+name(m.entry_b)+(m.completed_at&&m.score_a!=null?' · '+m.score_a+':'+m.score_b:''));
   if(m.scheduled_at)line.append(' · '+time(m.scheduled_at));
   if((!event.ends_at||Date.parse(event.ends_at)>Date.now())&&myEntry&&[m.entry_a,m.entry_b].includes(myEntry)&&m.online_room_id&&!m.completed_at){
    line.append(' ',link(local('Enter match','ورود به بازی'),'./match.html?'+new URLSearchParams({room:m.online_room_id,tournament:event.id,lang:document.documentElement.lang})));
   }
   column.append(line);
  }
  bracket.append(column);
 }
 root.append(panel(local('Draw and match schedule','قرعه‌کشی و برنامهٔ بازی‌ها'),matches.length?bracket:E('p',local('The bracket will appear after the draw.','جدول پس از قرعه‌کشی نمایش داده می‌شود.'))));
}
async function pages(query){
 const rows=[];
 for(let start=0;;start+=500){
  const page=await result(query().range(start,start+499));
  rows.push(...page);
  if(page.length<500)return rows;
 }
}
async function loadDetail(event){
 const [entries,matches,myEntry]=await Promise.all([
  pages(()=>client.from('nardino_tournament_entries').select('id,display_name').eq('tournament_id',event.id).order('created_at').order('id')),
  pages(()=>client.from('nardino_tournament_bracket').select('*').eq('tournament_id',event.id).order('round_no').order('match_no')),
  session?result(client.rpc('nardino_tournament_my_entry',{p_id:event.id})).catch(()=>null):null
 ]);
 detail={event,entries,matches,myEntry};
}
document.addEventListener('backgammonlanguage',render);
function load(){
 if(listingRequest)return listingRequest;
 listingRequest=loadFeed().finally(()=>{listingRequest=null;});
 return listingRequest;
}
async function loadFeed(){
 if(feed!=='ready'){feed='loading';status.textContent=pending();render();}
 try{
  if(!client){
   session=await verifiedSession().catch(()=>null);
   const options=session?{accessToken:async()=>session.token}:{auth:{storageKey:'nardino_staging_lobby_auth_v70',detectSessionInUrl:false}};
   const nextClient=window.supabase?.createClient(origin,key,options);
   if(!session){
    const guest=await nextClient.auth.getSession();
    if(!guest.data.session)await result(nextClient.auth.signInAnonymously());
   }else if(id){
    profile=await result(nextClient.from('nardino_card_player_profiles').select('username').eq('user_id',session.user.id).maybeSingle()).catch(()=>null);
   }
   client=nextClient;
  }
  if(id&&!uuid.test(id)){status.textContent=local('Tournament not found.','تورنمنت پیدا نشد.');return;}
  const tournamentQuery=()=>client.from('nardino_tournaments').select('*').order('starts_at').order('id');
  const rows=id?await result(tournamentQuery().eq('id',id)):await pages(tournamentQuery);
  if(stage&&!id){try{const received=await result(client.rpc('nardino_tournament_preview_list'));if(!Array.isArray(received))throw Error('Unavailable');previewItems=received;previewUnavailable=false;}catch{previewItems=[];previewUnavailable=true;}}
  events=rows.filter(event=>!event.archived_at&&event.schedule_state!=='cancelled'&&event.status!=='cancelled'&&!/^big\s+win(?:\s+big\s+win)*$/i.test(event.title.trim()));
  let message='';
  if(id){
   const event=events.find(e=>e.id===id);
   if(event)await loadDetail(event);
   else message=local('Tournament not found.','تورنمنت پیدا نشد.');
  }else if(recognized&&!visibleEvents(recognized).length){
   message=emptyMessage(recognized);
   recognized=null;
   history.replaceState(history.state,'',groupURL(null));
  }
  feed='ready';status.textContent=message;render();
 }catch{
  feed='error';
  status.textContent=local('Tournament data is unavailable. Try again.','دادهٔ تورنمنت در دسترس نیست؛ دوباره تلاش کن.');
  render();
 }
}

load();
const refreshCards=()=>{if(!id&&!recognized&&!document.hidden)void load();};
setInterval(refreshCards,30000);
document.addEventListener('visibilitychange',refreshCards);
window.addEventListener('pageshow',event=>{if(event.persisted)refreshCards();});
let refreshing=false;
setInterval(async()=>{
 if(refreshing||document.hidden||!detail||group(detail.event)==='completed')return;
 refreshing=true;
 try{
  const updated=await result(client.from('nardino_tournaments').select('*').eq('id',detail.event.id).single());
  if(updated.archived_at){location.assign(route+'?group=upcoming');return;}
  if(group(updated)!=='upcoming'||updated.status!==detail.event.status){
   await loadDetail(updated);render();
  }
 }catch{}finally{refreshing=false;}
},30000);
