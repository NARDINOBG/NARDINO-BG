import {watchTiming,spectatorClock,rememberTurn} from './watch-timing.mjs?v=reconnect-budget1';
import {makeCalendarButton} from '../invite-calendar.mjs?v=1';
import {spectatorCountdown} from './watch-countdown.mjs?v=1';
import {origin,key} from '../nardino-auth-config.mjs';
import {verifiedSession,accountURL} from '../portal-session.mjs';

const params=new URLSearchParams(location.search);
const room=params.get('room');
const booking=params.get('booking'), share=params.get('spectate');
const tokenPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const fa=params.get('lang')==='fa';
const label=(en,faText)=>fa?faText:en;
const status=document.getElementById('status');
const board=document.getElementById('board');
const back=document.getElementById('back');
back.href='./play.html?'+new URLSearchParams({lobby:'1',view:'rooms',lang:fa?'fa':'en'})+'#in-progress';
document.documentElement.lang=fa?'fa':'en';
document.documentElement.dir=fa?'rtl':'ltr';
back.textContent=label('Back','برگشت');
document.getElementById('title').textContent=label('Live match · Spectator','بازی زنده · تماشاچی');

const scheduled=Boolean(booking||share);
let watchTab=scheduled?null:crypto.randomUUID(), watchToken=null, noCapacity=false, nextCapacityCheck=0, holdsSeat=false;
function leaveWatch(){
 if(scheduled||!holdsSeat||!watchToken||!watchTab||!tokenPattern.test(room||''))return;
 holdsSeat=false;
 void fetch(origin+'/rest/v1/rpc/nardino_backgammon_spectator_leave',{
  method:'POST',keepalive:true,
  headers:{apikey:key,Authorization:'Bearer '+watchToken,'Content-Type':'application/json'},
  body:JSON.stringify({p_room_id:room,p_tab_id:watchTab})
 }).catch(()=>{});
}
async function publicWatch(){
 if(Date.now()>=nextCapacityCheck){
  const tab=watchTab;
  const result=await client.rpc('nardino_backgammon_spectator_poll',{p_room_id:room,p_tab_id:tab});
  if(tab!==watchTab)return {stale:true};
  if(result.error?.code!=='PGRST202'){
   if(result.error)return result;
   if(result.data?.admission==='full')return {full:true};
   holdsSeat=Boolean(result.data?.state);
   return {data:result.data?.state??null};
  }
  // Only used during the frontend-first rollout.
  nextCapacityCheck=Date.now()+6000;
 }
 return client.rpc('nardino_backgammon_spectator_state',{p_room_id:room});
}
let snapshot=null, busy=false, finished=false, returnTimer, startsAt=null, clockOffset=0;
const startBoard={points:[-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2],
 barW:0,barB:0,offW:0,offB:0,turn:'w',phase:'opening',dice:[],remaining:[],cubeValue:1,
 cubeOwner:null,scoreWhite:0,scoreBlack:0,gameNumber:1};
const persons=document.getElementById('watchPlayers');
const scheduledTitle=label('Scheduled match · Spectator','بازی زمان‌بندی‌شده · تماشاچی');
const liveTitle=label('Live match · Spectator','بازی زنده · تماشاچی');
const title=document.getElementById('title');
const countdown=document.getElementById('watchCountdown');
const countdownLabel=document.getElementById('watchCountdownLabel');
const calendar=makeCalendarButton();document.querySelector('header').append(calendar.button);
const units=document.getElementById('watchCountdownUnits');
const number=new Intl.NumberFormat(fa?'fa-IR':'en',{minimumIntegerDigits:2,useGrouping:false});
const unitValues=[label('Years','سال'),label('Months','ماه'),label('Days','روز'),label('Hours','ساعت'),label('Minutes','دقیقه'),label('Seconds','ثانیه')].map(text=>{
 const cell=document.createElement('div'),value=document.createElement('b'),caption=document.createElement('span');
 caption.textContent=text;cell.append(value,caption);units.append(cell);return value;
});
let lastClock='';
function hideCountdown(){
 countdown.hidden=true;delete countdown.dataset.stage;lastClock='';
}
function tick(){
 if(startsAt===null||finished||status.dataset.waiting!=='true'){hideCountdown();return;}
 const view=spectatorCountdown(startsAt,Date.now()+clockOffset);
 if(!view){hideCountdown();return;}
 const stamp=[view.stage,...view.units].join(':');
 if(stamp!==lastClock){
  lastClock=stamp;
  unitValues.forEach((node,i)=>{const text=number.format(view.units[i]);if(node.textContent!==text)node.textContent=text;});
  if(countdown.dataset.stage!==view.stage){
   countdown.dataset.stage=view.stage;
   countdownLabel.textContent=view.stage==='holding'?label('Waiting for the players to start…','در انتظار شروع بازی…')
    :view.stage==='final'?label('Final five minutes until start','پنج دقیقهٔ پایانی تا شروع')
    :view.stage==='ready'?label('Match approaching · the board is ready','بازی نزدیک است؛ تخته آماده است')
    :label('Countdown to scheduled start','شمارش معکوس تا زمان شروع');
  }
 }
 countdown.hidden=false;
}
let lastProfiles;
function showPlayers(data){
 const fields=[data.host,data.guest,data.avatars?.host,data.avatars?.guest];
 const fingerprint=JSON.stringify(fields);
 if(fingerprint===lastProfiles)return;
 lastProfiles=fingerprint;
 for(const [i,side] of ['host','guest'].entries()){
  const row=persons.children[i];
  const name=fields[i]||label(i?'Opponent not assigned':'Host',i?'حریف هنوز مشخص نیست':'میزبان');
  const avatar=row.querySelector('.watch-avatar');
  avatar.textContent=[...name][0]||'•';
  const source=data.avatars?.[side];
  if(typeof source==='string'&&source.startsWith('https://')){
   const img=document.createElement('img');img.alt='';img.referrerPolicy='no-referrer';
   img.onerror=()=>img.remove();img.src=source;avatar.append(img);
  }
  row.querySelector('strong').textContent=name;
 }
 persons.hidden=false;
}
let spectatorPortraits={};
window.nardinoOnlineBoard={read:()=>snapshot,get portraits(){return spectatorPortraits;}};
board.src='../backgammon-board-lab.html?stage=online&watch=1&v=405&lang='+(fa?'fa':'en');
const session=(booking||share)?await verifiedSession().catch(()=>null):null;
let client=null,voiceEnabled=false;
if(booking||share){
 if(booking&&!share)back.href='../board-preview-menu.html?menu=1';
 if(!session)location.replace(accountURL(location.pathname+location.search));
 else client=window.supabase?.createClient(origin,key,{accessToken:async()=>session.token});
}else{
 client=window.supabase?.createClient(origin,key,{auth:{storageKey:'nardino_staging_lobby_auth_v70',detectSessionInUrl:false}});
 if(client){
  const session=(await client.auth.getSession()).data.session
   || (await client.auth.signInAnonymously()).data.session;
  watchToken=session?.access_token??null;
  client.auth.onAuthStateChange((_,session)=>{if(session?.access_token)watchToken=session.access_token;});
 }
}
const timingPanel=document.getElementById('watchTiming'), turnLabel=document.getElementById('watchTurn');
timingPanel.setAttribute('aria-label',label('Match clocks','ساعت‌های بازی'));
let timingState=null, timingRx=0, timingNames=null, observerLost=false, lastObserved={w:null,b:null};
const fmtClock=(seconds,elapsed=false)=>{
 if(seconds===null)return '—';
 const n=(elapsed?Math.floor:Math.ceil)(seconds);
 return number.format(Math.floor(n/60))+':'+number.format(n%60);
};
const put=(node,text)=>{if(node.textContent!==text)node.textContent=text};
function renderLiveClock(){
 if(!timingState||!timingNames){timingPanel.hidden=true;return;}
 const now=timingState.now+(observerLost?0:Math.max(0,performance.now()-timingRx));
 const f=spectatorClock(timingState,now,lastObserved);
 const reconnect=f.reconnect;
 const disconnected=f.disconnectedSide?timingNames[f.disconnectedSide]:null;
 const text=observerLost?label('Spectator connection lost · Clock data unavailable','اتصال تماشاچی قطع است؛ زمان فعلی در دسترس نیست'):
  reconnect!==null?(disconnected?label(disconnected+' disconnected', 'ارتباط '+disconnected+' قطع شد'):label('Player connection lost','ارتباط یک بازیکن قطع شد'))+' · '+label('Reconnect','اتصال دوباره')+' '+fmtClock(reconnect):
  f.paused?label('Game paused','بازی متوقف است'):
  f.turn?timingNames[f.turn]+' · '+label('Turn elapsed','زمان این نوبت')+' '+fmtClock(f.used,true)+' · '+label('Turn clock','ثانیه‌شمار نوبت')+' '+fmtClock(f.turnLeft):'';
 put(turnLabel,text);turnLabel.hidden=!text;
 for(const [i,side] of ['w','b'].entries()){
  const p=f.players[side], row=document.getElementById('watchTimeCards').children[i];
  row.toggleAttribute('data-active',f.turn===side&&!observerLost);
  row.toggleAttribute('data-offline',!observerLost&&p.connected===false);
  put(row.querySelector('strong'),timingNames[side]);
  put(row.querySelector('span'),label('Bank','ذخیرهٔ زمانی')+' '+fmtClock(observerLost?null:p.bank)+
   (!observerLost&&p.connected!==null?' · '+(p.connected?label('Connected','متصل'):label('Disconnected','قطع اتصال')):'')+
   (!observerLost&&p.last!==null?' · '+label('Last seen turn','آخرین نوبتِ دیده‌شده')+' '+fmtClock(p.last,true):''));
 }
 timingPanel.hidden=false;
}
const pip=(game,side)=>game.points.reduce((total,n,i)=>
 total+(side==='w'?Math.max(0,n)*(i+1):Math.max(0,-n)*(24-i)),25*(game[side==='w'?'barW':'barB']||0));

function scheduleReturn(){
 clearTimeout(returnTimer);
 if(finished&&!scheduled&&!document.hidden)returnTimer=setTimeout(()=>location.replace(back.href),6000);
}
function showResult(data){
 const {game}=data;
 const w=Number(game.scoreWhite), b=Number(game.scoreBlack);
 const winner=game.winner==='w'||game.winner==='b'?game.winner:w>b?'w':b>w?'b':null;
 const name=winner==='w'?data.host:data.guest;
 const number=new Intl.NumberFormat(fa?'fa-IR':'en');
 const score=Number.isFinite(w)&&Number.isFinite(b)?
  ' · '+number.format(winner==='b'?b:w)+'–'+number.format(winner==='b'?w:b):'';
 status.dataset.result='';
 status.textContent=(winner&&name?label(name+' wins',name+' برنده شد'):label('Match ended','بازی پایان یافت'))+score;
 scheduleReturn();
}
async function refresh(){
 if(busy||finished||noCapacity||document.hidden)return;
 if(!client||!tokenPattern.test((share||booking||room)||'')){
  status.textContent=label('Match unavailable.','بازی در دسترس نیست.');
  return;
 }
 busy=true;
 try{
  const sent=Date.now();
  const {data,error,full,stale}=await (share
   ?client.rpc('nardino_friendly_watch_link_state',{p_token:share})
   :booking?client.rpc('nardino_friendly_invited_watch_state',{p_booking:booking})
   :publicWatch());
  if(stale)return;
  if(error)throw error;
  if(full){
   noCapacity=true;timingState=null;snapshot=null;board.hidden=true;renderLiveClock();
   status.textContent=label('Full · All 15 spectator spots are taken. Go back to the lobby and try when a spot opens.','تکمیل · هر ۱۵ جای تماشا پر است. به لابی برگرد و بعد از خالی شدن جا دوباره وارد شو.');
   return;
  }
  observerLost=false;
  if(data)board.hidden=false;
  if(!data){leaveWatch();timingState=null;renderLiveClock();calendar.set(null);delete status.dataset.waiting;hideCountdown();if(scheduled){snapshot=null;persons.hidden=true;}status.textContent=label('Match unavailable.','بازی در دسترس نیست.');return;}
  if(scheduled){
   showPlayers(data);
   calendar.set(data.status==='waiting'&&data.guest&&Date.parse(data.starts_at)>Date.now()+clockOffset?
    {startsAt:data.starts_at,game:'backgammon',role:'spectator',id:booking||undefined,lang:fa?'fa':'en'}:null);
   if(data.status==='expired'||(data.status==='ended'&&!data.game)){
    delete status.dataset.waiting;hideCountdown();finished=true;
    status.textContent=data.status==='expired'?label('This invitation expired.','مهلت این دعوت‌نامه تمام شد.'):label('Match ended.','بازی پایان یافت.');
    return;
   }
   const start=Date.parse(data.starts_at), server=Date.parse(data.server_now);
   if(Number.isFinite(server))clockOffset=server-(sent+Date.now())/2;
   startsAt=Number.isFinite(start)?start:null;
   title.textContent=data.status==='waiting'?scheduledTitle:liveTitle;
  }
  if(data.amount)title.textContent=label('Live match · Demo amount USD $','بازی زنده · مبلغ آزمایشی دلار آمریکا ')+data.amount;
  if(!scheduled&&data.private&&!voiceEnabled){voiceEnabled=true;import('./friendly-voice.mjs').then(m=>m.attachFriendlyVoice(room)).catch(()=>{});}
  const waiting=scheduled&&data.status==='waiting';
  const game=waiting?startBoard:data.game;
  if(!Array.isArray(game?.points)||game.points.length!==24){
   timingState=null;renderLiveClock();
   status.textContent=label('Waiting for the players to start…','در انتظار شروع بازی…');return;
  }
  const nextTiming=!scheduled&&!waiting?watchTiming(data):null;
  lastObserved=rememberTurn(lastObserved,timingState,nextTiming);
  timingState=nextTiming;
  timingNames={w:data.host||label('Host','میزبان'),b:data.guest||label('Opponent','حریف')};
  timingRx=performance.now()-(Date.now()-sent)/2;
  renderLiveClock();
  spectatorPortraits={white:data.avatars?.w,black:data.avatars?.b};
  snapshot={game,version:data.version,role:'w',readOnly:true,fa,
   traditional:data.style==='traditional',moves:[],messages:{w:'',b:''},
   names:{w:data.host,b:data.guest},pips:{w:pip(game,'w'),b:pip(game,'b')},
   clock:()=>({seconds:12,bank:0,bankLabel:''})};
  finished=game.matchFinished===true;
  if(waiting){status.textContent='';status.dataset.waiting='true';tick();}
  else {
   delete status.dataset.waiting;
   hideCountdown();
   if(finished){leaveWatch();showResult(data);}
   else status.textContent='';
  }
 }catch(error){
  if(scheduled&&error.code==='42501'){
   delete status.dataset.waiting;hideCountdown();snapshot=null;persons.hidden=true;
   status.textContent=label('Complete your player profile to watch.','برای تماشا پروفایل بازیکنت را کامل کن.');
   const link=Object.assign(document.createElement('a'),{href:accountURL(location.pathname+location.search),textContent:label('Open account','رفتن به حساب')});
   status.append(' ',link);finished=true;return;
  }
  if(error.message==='NARDINO_ROOM_ADULT_REQUIRED'){
   snapshot=null;finished=true;delete status.dataset.waiting;hideCountdown();persons.hidden=true;
   status.textContent=label('You must be 18 or older to access this section.','برای ورود به این بخش باید دست‌کم ۱۸ سال داشته باشی.');
   return;
  }
  observerLost=true;renderLiveClock();
  status.textContent=label('Spectator reconnecting…','تماشاچی در حال اتصال دوباره است…');
 }finally{busy=false;}
}
refresh();
setInterval(refresh,1300);
if(scheduled)setInterval(tick,250);
else setInterval(()=>{if(!document.hidden)renderLiveClock();},250);
addEventListener('offline',()=>{observerLost=true;renderLiveClock()});
addEventListener('online',refresh);
addEventListener('focus',refresh);
back.addEventListener('click',event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)leaveWatch();});
addEventListener('pagehide',()=>{leaveWatch();if(!scheduled)watchTab=crypto.randomUUID();});
addEventListener('pageshow',event=>{if(event.persisted&&!scheduled){noCapacity=false;nextCapacityCheck=0;}refresh();});
document.addEventListener('visibilitychange',()=>{
 if(finished)scheduleReturn();
 else refresh();
});
