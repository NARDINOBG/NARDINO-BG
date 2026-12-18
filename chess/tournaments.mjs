import {origin,key} from '../nardino-auth-config.mjs';
import {refreshStoredSession} from '../portal-session.mjs';
const $=id=>document.getElementById(id);
let fa=false;try{fa=localStorage.getItem('nardino-language')==='fa';}catch{}
const tr=(en,farsi)=>fa?farsi:en;document.documentElement.lang=fa?'fa':'en';document.documentElement.dir='ltr';for(const n of document.querySelectorAll('[data-fa]'))if(fa)n.textContent=n.dataset.fa;document.dispatchEvent(new Event('languagechange'));
const groups={active:['Active Tournaments','تورنمنت‌های فعال'],upcoming:['Upcoming Tournaments','تورنمنت‌های آینده'],completed:['Completed Tournaments','تورنمنت‌های پایان‌یافته']};
const param=new URLSearchParams(location.search).get('group');
let group=Object.hasOwn(groups,param)?param:null;
const labels={
 active:['currently active','در حال برگزاری'],
 upcoming:['upcoming','پیشِ رو'],
 completed:['completed','پایان‌یافته']
};
const number=new Intl.NumberFormat(fa?'fa-IR':'en-AU');
const cards=[...document.querySelectorAll('[data-tour-group]')],counts=new Map();
const statusLine=$('tour-status');
const emptyMessages={active:'فعلاً تورنمنتی در حال برگزاری نیست.',upcoming:'فعلاً تورنمنتی برای آینده ثبت نشده.',completed:'هنوز تورنمنتی به پایان نرسیده.'};
const emptyMessage=key=>tr('No '+labels[key][0]+' tournaments.',emptyMessages[key]);
const pageURL=key=>{const url=new URL(location.href);if(key)url.searchParams.set('group',key);else url.searchParams.delete('group');return url;};
function switchView(key){
 $('tour-title').textContent=key?tr(...groups[key]):tr('Tournaments','مسابقات');
 $('tour-back').href=key?pageURL(null).href:'./index.html';
 $('tour-categories').hidden=Boolean(key);
 $('tour-events').hidden=!key;
}
if(group)$('tour-categories').hidden=true;else switchView(null);
function cardState(card,state,count){
 card.dataset.state=state;card.setAttribute('aria-disabled',String(state!=='available'));
 const name=labels[card.dataset.tourGroup];
 card.querySelector('.tour-count').textContent=state==='loading'?tr('Checking tournaments…','در حال شمارش…'):
  state==='error'?tr('Count unavailable','تعداد نامشخص'):
  state==='empty'?tr('0 tournaments · None available',number.format(0)+' تورنمنت · موردی موجود نیست'):
  tr(number.format(count)+' '+name[0]+' tournament'+(count===1?'':'s'),number.format(count)+' تورنمنت '+name[1]);
}
async function countGroup(key){
 const res=await request('nardino_chess_tournaments?select=id&status=eq.'+key+'&limit=1','GET',undefined,{count:true});
 const count=res.headers.get('content-range')?.match(/\/(\d+)$/)?.[1];
 if(count===undefined)throw Error('COUNT_UNAVAILABLE');
 return Number(count);
}
let countsInFlight=null;
function refreshCounts(){
 if(countsInFlight)return countsInFlight;
 countsInFlight=Promise.all(cards.map(async card=>{
  const key=card.dataset.tourGroup;
  try{const count=await countGroup(key);counts.set(key,count);cardState(card,count?'available':'empty',count);}
  catch{counts.delete(key);cardState(card,'error');}
 })).finally(()=>{countsInFlight=null;});
 return countsInFlight;
}
for(const card of cards)card.addEventListener('click',()=>{
 const key=card.dataset.tourGroup,value=counts.get(key);
 if(value>0){location.assign(pageURL(key));return;}
 if(value===0){statusLine.textContent=emptyMessage(key);void refreshCounts();return;}
 if(card.dataset.state==='error'){statusLine.textContent=tr('Could not check tournaments. Retrying…','شمارش تورنمنت‌ها ممکن نشد؛ در حال تلاش دوباره…');void refreshCounts().then(()=>{statusLine.textContent=counts.has(key)?(counts.get(key)?'':emptyMessage(key)):tr('Could not check tournaments. Try again.','شمارش تورنمنت‌ها ممکن نشد؛ دوباره تلاش کن.');});}
});
const refreshVisible=()=>{if(!group&&document.documentElement.dataset.access==='allowed'&&!document.hidden)void refreshCounts();};
window.addEventListener('pageshow',event=>{if(event.persisted)refreshVisible();});document.addEventListener('visibilitychange',refreshVisible);
setInterval(refreshVisible,30000);
async function request(path,method='GET',data,{count=false}={}){const s=await refreshStoredSession();if(!s?.access_token)throw Error('SIGN_IN');const headers={apikey:key,Authorization:'Bearer '+s.access_token};if(method!=='GET'){headers['Content-Type']='application/json';headers.Prefer='return=representation';}if(count)headers.Prefer='count=exact';const res=await fetch(origin+'/rest/v1/'+path,{method,headers,cache:count?'no-store':'default',body:data===undefined?undefined:JSON.stringify(data)});if(!res.ok)throw Error('REQUEST');if(count)return res;const raw=await res.text();return raw?JSON.parse(raw):null;}
let admin=false;const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
async function load(){$('tour-status').textContent=tr('Loading…','در حال بارگذاری…');try{try{admin=Boolean(await request('rpc/nardino_chess_admin_v301','POST',{}));}catch{admin=false;}$('tour-admin').hidden=!admin||Boolean(group);if(group){const events=await request('nardino_chess_tournaments?select=id,title,status,starts_at,description&status=eq.'+group+'&order=starts_at.asc');if(!events.length){const empty=group;group=null;history.replaceState(history.state,'',pageURL(null));switchView(null);$('tour-admin').hidden=!admin;statusLine.textContent=emptyMessage(empty);await refreshCounts();return;}const entries=group==='upcoming'?await request('nardino_chess_tournament_entries?select=tournament_id'):[];switchView(group);const joined=new Set(entries.map(e=>e.tournament_id));$('tour-events').replaceChildren();for(const event of events){const card=el('article',undefined,'bg-panel');card.append(el('h2',event.title),el('p',new Date(event.starts_at).toLocaleString(fa?'fa-IR':'en-AU')),el('p',event.description));if(group==='upcoming'&&Date.parse(event.starts_at)>Date.now()){const b=el('button',joined.has(event.id)?tr('Registered','ثبت‌نام شده'):tr('Register','ثبت‌نام'),'bg-button');b.disabled=joined.has(event.id);b.addEventListener('click',async()=>{b.disabled=true;try{await request('nardino_chess_tournament_entries','POST',{tournament_id:event.id});await load();}catch{b.disabled=false;$('tour-status').textContent=tr('Registration could not be confirmed.','ثبت‌نام تأیید نشد.');}});card.append(b);}if(admin){const select=el('select');for(const [value,label] of Object.entries(groups))select.add(new Option(tr(...label),value));select.value=event.status;const change=el('button',tr('Update status','به‌روزرسانی وضعیت'),'bg-button');change.addEventListener('click',async()=>{change.disabled=true;try{await request('nardino_chess_tournaments?id=eq.'+event.id,'PATCH',{status:select.value});await load();}catch{change.disabled=false;$('tour-status').textContent=tr('Update failed.','به‌روزرسانی ناموفق بود.');}});const row=el('div',undefined,'chess-room-actions');row.append(select,change);card.append(row);}$('tour-events').append(card);}}else{await refreshCounts();if(!counts.size){statusLine.textContent=tr('Could not check tournaments. Use a card to retry.','شمارش ممکن نشد؛ برای تلاش دوباره روی یکی از کارت‌ها بزن.');return;}}$('tour-status').textContent='';}catch{$('tour-status').textContent=tr('Could not load tournaments. Reload to retry.','مسابقات بارگذاری نشدند؛ دوباره تازه‌سازی کنید.');}}
$('tour-create').addEventListener('submit',async e=>{e.preventDefault();if(!admin)return;const name=$('tour-name').value.trim(),date=new Date($('tour-date').value);if(!name||!Number.isFinite(+date)||+date<=Date.now()){$('tour-status').textContent=tr('Choose a future start time.','زمان شروع در آینده را انتخاب کنید.');return;}try{await request('nardino_chess_tournaments','POST',{title:name,starts_at:date.toISOString(),description:$('tour-description').value,status:'upcoming'});$('tour-create').reset();await refreshCounts();$('tour-status').textContent=tr('Tournament scheduled.','زمان تورنمنت ثبت شد.');}catch{$('tour-status').textContent=tr('Could not schedule tournament.','ثبت تورنمنت ناموفق بود.');}});
if(document.documentElement.dataset.access==='allowed')void load();else new MutationObserver((_,o)=>{if(document.documentElement.dataset.access==='allowed'){o.disconnect();void load();}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-access']});
