import {origin,key} from '/nardino-auth-config.mjs';
import {verifiedSession,accountURL} from '/portal-session.mjs';

const params=new URLSearchParams(location.search);
const room=params.get('room');
const booking=params.get('booking');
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

let snapshot=null, busy=false, finished=false, returnTimer;
window.nardinoOnlineBoard={read:()=>snapshot};
board.src='./board-preview/index.html?online=1&watch=1&rev=flat-keys-v1';
const session=booking?await verifiedSession().catch(()=>null):null;
let client=null,voiceEnabled=false;
if(booking){
 back.href='./friendly-invitations.html?booking='+encodeURIComponent(booking);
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
 if(finished&&!document.hidden)returnTimer=setTimeout(()=>location.replace(back.href),6000);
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
 if(!client||!room||!/^[0-9a-f-]{36}$/i.test(room)){
  status.textContent=label('Match unavailable.','بازی در دسترس نیست.');
  return;
 }
 busy=true;
 try{
  if(booking&&snapshot===null){
   const {data:items,error:inviteError}=await client.rpc('nardino_friendly_invitations',{p_booking:booking});
   if(inviteError)throw inviteError;
   const invitation=items?.[0];
   if(invitation?.finished||invitation?.expired){
    finished=true;
    status.textContent=invitation.finished?label('This match has ended.','این بازی به اتمام رسیده است.'):
     label('This room expired because a player arrived late.','اتاق به‌دلیل دیر رسیدن بازیکن منقضی شد.');
    return;
   }
  }
  const {data,error}=await client.rpc('nardino_backgammon_spectator_state',{p_room_id:room});
  if(error)throw error;
  if(!data){status.textContent=label('Match unavailable.','بازی در دسترس نیست.');return;}
  if(data.amount){
   const title=document.getElementById('title');
   title.textContent=label('Live match · Demo amount USD $','بازی زنده · مبلغ آزمایشی دلار آمریکا ')+data.amount;
  }
  if(data.private&&!voiceEnabled){voiceEnabled=true;import('./friendly-voice.mjs').then(m=>m.attachFriendlyVoice(room)).catch(()=>{});}
  const game=data.game;
  if(!Array.isArray(game?.points)||game.points.length!==24){
   status.textContent=label('Waiting for the players to start…','در انتظار شروع بازی…');return;
  }
  snapshot={game,version:data.version,role:'w',readOnly:true,fa,
   traditional:data.style==='traditional',moves:[],messages:{w:'',b:''},
   names:{w:data.host,b:data.guest},pips:{w:pip(game,'w'),b:pip(game,'b')},
   clock:()=>({seconds:12,bank:0,bankLabel:''})};
  finished=game.matchFinished===true;
  if(finished)showResult(data);
  else status.textContent='';
 }catch(error){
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
addEventListener('online',refresh);
addEventListener('focus',refresh);
addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',()=>{
 if(finished)scheduleReturn();
 else refresh();
});
