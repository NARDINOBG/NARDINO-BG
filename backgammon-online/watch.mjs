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
let snapshot=null, busy=false, finished=false, returnTimer, startsAt=null, clockOffset=0;
const startBoard={points:[-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2],
 barW:0,barB:0,offW:0,offB:0,turn:'w',phase:'opening',dice:[],remaining:[],cubeValue:1,
 cubeOwner:null,scoreWhite:0,scoreBlack:0,gameNumber:1};
const persons=document.getElementById('watchPlayers');
const scheduledTitle=label('Scheduled match · Spectator','بازی زمان‌بندی‌شده · تماشاچی');
const liveTitle=label('Live match · Spectator','بازی زنده · تماشاچی');
const title=document.getElementById('title');
const localizedDigits=value=>fa?value.replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)]):value;
function tick(){
 if(startsAt===null||finished||status.dataset.waiting!=='true')return;
 const left=Math.max(0,Math.ceil((startsAt-Date.now()-clockOffset)/1000));
 if(left===0)status.textContent=label('Waiting for the players to start…','در انتظار شروع بازی…');
 else if(left<=300){
  const time=localizedDigits(Math.floor(left/60)+':'+String(left%60).padStart(2,'0'));
  status.textContent=label('Starts in ','شروع تا ')+time;
 }else{
  const time=new Intl.DateTimeFormat(fa?'fa-IR':'en',{dateStyle:'medium',timeStyle:'short'}).format(startsAt);
  status.textContent=label('Scheduled for ','زمان شروع: ')+time;
 }
}
let lastProfiles;
function showPlayers(data){
 const fields=[data.host,data.guest,data.avatars?.host,data.avatars?.guest];
 const fingerprint=JSON.stringify(fields);
 if(fingerprint===lastProfiles)return;
 lastProfiles=fingerprint;
 for(const [i,side] of ['host','guest'].entries()){
  const row=persons.children[i];
  const name=fields[i]||label(i?'Guest':'Host',i?'مهمان':'میزبان');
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
window.nardinoOnlineBoard={read:()=>snapshot};
board.src='./board-preview/index.html?online=1&watch=1&rev=flat-keys-v1';
const session=(booking||share)?await verifiedSession().catch(()=>null):null;
let client=null,voiceEnabled=false;
if(booking||share){
 if(booking&&!share)back.href='./friendly-invitations.html?booking='+encodeURIComponent(booking);
 if(!session)location.replace(accountURL(location.pathname+location.search));
 else client=window.supabase?.createClient(origin,key,{accessToken:async()=>session.token});
}else{
 client=window.supabase?.createClient(origin,key,{auth:{storageKey:'nardino_staging_lobby_auth_v70',detectSessionInUrl:false}});
 if(client&&!(await client.auth.getSession()).data.session)await client.auth.signInAnonymously();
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
 if(busy||finished||document.hidden)return;
 if(!client||!tokenPattern.test((share||booking||room)||'')){
  status.textContent=label('Match unavailable.','بازی در دسترس نیست.');
  return;
 }
 busy=true;
 try{
  const sent=Date.now();
  const {data,error}=await (share
   ?client.rpc('nardino_friendly_watch_link_state',{p_token:share})
   :booking?client.rpc('nardino_friendly_invited_watch_state',{p_booking:booking})
   :client.rpc('nardino_backgammon_spectator_state',{p_room_id:room}));
  if(error)throw error;
  if(!data){delete status.dataset.waiting;status.textContent=label('Match unavailable.','بازی در دسترس نیست.');return;}
  if(scheduled){
   showPlayers(data);
   if(data.status==='expired'||(data.status==='ended'&&!data.game)){
    delete status.dataset.waiting;finished=true;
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
   status.textContent=label('Waiting for the players to start…','در انتظار شروع بازی…');return;
  }
  snapshot={game,version:data.version,role:'w',readOnly:true,fa,
   traditional:data.style==='traditional',moves:[],messages:{w:'',b:''},
   names:{w:data.host,b:data.guest},pips:{w:pip(game,'w'),b:pip(game,'b')},
   clock:()=>({seconds:12,bank:0,bankLabel:''})};
  finished=game.matchFinished===true;
  if(waiting){status.dataset.waiting='true';tick();}
  else {
   delete status.dataset.waiting;
   if(finished)showResult(data);
   else status.textContent='';
  }
 }catch(error){
  delete status.dataset.waiting;
  if(scheduled&&error.code==='42501'){
   status.textContent=label('Complete your player profile to watch.','برای تماشا پروفایل بازیکنت را کامل کن.');
   const link=Object.assign(document.createElement('a'),{href:accountURL(location.pathname+location.search),textContent:label('Open account','رفتن به حساب')});
   status.append(' ',link);finished=true;return;
  }
  if(error.message==='NARDINO_ROOM_ADULT_REQUIRED'){
   snapshot=null;finished=true;
   status.textContent=label('You must be 18 or older to access this section.','برای ورود به این بخش باید دست‌کم ۱۸ سال داشته باشی.');
   return;
  }
  status.textContent=label('Reconnecting…','در حال اتصال دوباره…');
 }finally{busy=false;}
}
refresh();
setInterval(refresh,1300);
if(scheduled)setInterval(tick,250);
addEventListener('online',refresh);
addEventListener('focus',refresh);
addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',()=>{
 if(finished)scheduleReturn();
 else refresh();
});
