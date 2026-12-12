import {Chess} from './vendor/chess.mjs';
import {bestMove} from './engine.mjs';
import {origin,key} from '../nardino-auth-config.mjs';
import {refreshStoredSession} from '../portal-session.mjs';
import {recordMatch} from './match-history.mjs?v=300';

const $=id=>document.getElementById(id);
const stage=$('stage'), board=$('board'), status=$('status'), notice=$('room-notice');
const modes=[...document.querySelectorAll('[data-mode]')];
const glyphs={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const pieceNames={k:['king','شاه'],q:['queen','وزیر'],r:['rook','رخ'],b:['bishop','فیل'],n:['knight','اسب'],p:['pawn','سرباز']};
const read=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch{return fallback;}};
const save=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
let language=new URL(location.href).searchParams.get('lang')||read('nardino-language','en');
const tr=(en,fa)=>language==='fa'?fa:en;
const translations=[...document.querySelectorAll('[data-fa]')].map(n=>[n,n.textContent]);
let game=new Chess(), mode='computer', selected=null, pending=false, epoch=0, round=1, room=null, poll=null;
let error='', promotion=null;
let matchId='', recordEligible=false, recorded=false;
const newMatchId=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
const melbourneDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Melbourne',dateStyle:'short'});
const dailyKey='nardino-chess-daily-'+melbourneDate.format(new Date());
const dailyStarts=[[],['e4','e5'],['d4','d5'],['c4','e5'],['Nf3','d5'],['e4','c5'],['e4','e6']];
const day=[...melbourneDate.format(new Date())].reduce((n,c)=>n+c.charCodeAt(0),0);
const computerModes=['computer','daily','tournament'];

function translate(){
 document.documentElement.lang=tr('en','fa');
 document.documentElement.dir='ltr';
 $('language').value=tr('en','fa');
 for(const [node,en] of translations)node.textContent=tr(en,node.dataset.fa);
 $('room-code').placeholder=tr('Room code','کد اتاق');
 document.dispatchEvent(new Event('languagechange'));
 render();
}
$('language').addEventListener('change',e=>{
 language=e.target.value;save('nardino-language',language);translate();
});
for(const [id,allowed] of [['theme',['classic','modern']],['view',['2d','3d']],['difficulty',['easy','medium','hard','expert']]]){
 const field=$(id), stored=read('nardino-chess-'+id,allowed[id==='difficulty'?1:0]);
 field.value=allowed.includes(stored)?stored:allowed[0];
 const apply=()=>{save('nardino-chess-'+id,field.value);if(id!=='difficulty')stage.dataset[id]=field.value;};
 field.addEventListener('change',apply);apply();
}

function canPlay(){
 if(pending||game.isGameOver())return false;
 if(room)return room.ready&&game.turn()===room.color;
 return !clockExpired&&(mode==='local'||(mode!=='room'&&game.turn()==='w'));
}
function recordFinished(){
 if(recorded||!recordEligible||!game.isGameOver()||document.documentElement.dataset.access!=='allowed')return;
 const winner=game.isCheckmate()?(game.turn()==='b'?'w':'b'):null;
 const result=winner===null?'draw':mode==='local'?(winner==='w'?'white':'black'):winner===(room?.color||'w')?'win':'loss';
 recorded=recordMatch({id:room?'online-'+room.id:matchId,mode,result,date:new Date().toISOString(),plies:game.history().length});
}
function render(){
 recordFinished();
 const color=game.turn()==='w'?tr('White','سفید'):tr('Black','مشکی');
 $('room-controls').hidden=mode!=='room';$('local-controls').hidden=mode!=='local';
 $('difficulty').disabled=mode==='room'||mode==='tournament';
 $('new-game').hidden=Boolean(room);
 $('copy-room').hidden=!room;
 $('next-round').hidden=!(mode==='tournament'&&game.isCheckmate()&&game.turn()==='b'&&round<3);
 for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
 let message=tr(color+' to move','نوبت '+color);
 if(game.isCheck())message+=tr(' · Check',' · کیش');
 if(game.isDraw())message=tr('Draw','مساوی');
 if(game.isCheckmate())message=game.turn()==='b'?tr('White wins by checkmate','سفید با کیش‌ومات برد'):tr('Black wins by checkmate','مشکی با کیش‌ومات برد');
 if(pending&&computerModes.includes(mode))message=tr('Computer is thinking…','کامپیوتر در حال فکر کردن است…');
 if(room&&!room.ready)message=tr('Waiting for your opponent','منتظر ورود حریف');
 if(mode==='tournament'){
  message=tr('Round '+round+' of 3 · ','دور '+round+' از ۳ · ')+message;
  if(round===3&&game.isCheckmate()&&game.turn()==='b')message=tr('Practice tournament champion','قهرمان تورنمنت تمرینی');
 }
 status.textContent=message;
 $('engine-status').textContent=error;
 const moves=selected?game.moves({square:selected,verbose:true}):[];
 const squares=game.board().flat();
 if(room?.color==='b')squares.reverse();
 for(let i=0;i<64;i++){
  const rank=room?.color==='b'?1+Math.floor(i/8):8-Math.floor(i/8);
  const file=room?.color==='b'?7-i%8:i%8;
  const square='abcdefgh'[file]+rank;
  const tile=board.children[i], piece=squares[i];
  tile.dataset.square=square;
  tile.classList.toggle('dark',(file+rank)%2===1);
  tile.toggleAttribute('data-selected',selected===square);
  tile.toggleAttribute('data-target',moves.some(m=>m.to===square));
  tile.toggleAttribute('data-capture',Boolean(piece));
  tile.setAttribute('aria-label',piece?square+' '+tr(piece.color==='w'?'White':'Black',piece.color==='w'?'سفید':'مشکی')+' '+tr(...pieceNames[piece.type]):square);
  const mark=tile.firstChild;
  mark.textContent=piece?glyphs[piece.type]:'';
  mark.className='piece '+(piece?.color==='w'?'white':'black');
 }
 $('moves').replaceChildren(...game.history().map(move=>{const item=document.createElement('li');item.textContent=move;return item;}));
}
for(let i=0;i<64;i++){
 const cell=document.createElement('button'), glyph=document.createElement('span');
 cell.type='button';cell.className='square';glyph.setAttribute('aria-hidden','true');
 cell.append(glyph);board.append(cell);
}
function uci(move){return {from:move.slice(0,2),to:move.slice(2,4),...(move.length===5?{promotion:move[4]}:{})};}
function persist(){if(mode==='daily')save(dailyKey,game.pgn());}
async function think(){
 if(!computerModes.includes(mode)||game.turn()!=='b'||game.isGameOver())return;
 const id=epoch, level=mode==='tournament'?['medium','hard','expert'][round-1]:$('difficulty').value;
 pending=true;error='';render();
 try{
  const move=await bestMove(game.fen(),level);
  if(epoch!==id)return;
  game.move(uci(move));persist();
 }catch{
  if(epoch!==id)return;
  error=tr('Stockfish is unavailable. Select New game to retry.','موتور شطرنج در دسترس نیست. برای تلاش دوباره بازی تازه را بزن.');
 }finally{if(epoch===id){pending=false;render();}}
}
function reset(next,{keepRound=false}={}){
 stopClock();epoch++;clearTimeout(poll);room=null;mode=next;selected=null;pending=false;error='';promotion=null;matchId=newMatchId();recordEligible=false;recorded=false;
 if($('promotion').open)$('promotion').close();
 if(!keepRound)round=1;
 notice.textContent='';
 game=new Chess();
 if(mode==='daily'){
  const saved=read(dailyKey,'');
  if(saved){try{game.loadPgn(saved);}catch{game=new Chess();}}
  if(!game.history().length)for(const move of dailyStarts[day%dailyStarts.length])game.move(move);
 }
 render();
 if(game.turn()==='b')void think();
}
function showChessPlay(){ $('chess-lobby').hidden=true;$('chess-play').hidden=false;$('chess-credits').hidden=false; }
function showChessMenu(){reset('computer');$('chess-lobby').hidden=false;$('chess-play').hidden=true;$('chess-credits').hidden=true;}
document.addEventListener('click',event=>{
 if(!$('chess-play').hidden&&event.target.closest('.site-back-button,.bg-back')){
  event.preventDefault();event.stopImmediatePropagation();showChessMenu();
 }
},true);
for(const b of modes)b.addEventListener('click',()=>{showChessPlay();reset(b.dataset.mode);});

$('new-game').addEventListener('click',()=>{
 if(mode==='daily')save(dailyKey,'');
 reset(mode,{keepRound:true});
});
$('next-round').addEventListener('click',()=>{round++;reset('tournament',{keepRound:true});});
board.addEventListener('click',event=>{
 const square=event.target.closest('button')?.dataset.square;
 if(!square||!canPlay())return;
 const moves=selected?game.moves({square:selected,verbose:true}).filter(m=>m.to===square):[];
 if(moves.length){
  if(moves[0].promotion){promotion={from:selected,to:square};$('promotion').returnValue='';$('promotion').showModal();}
  else void play({from:selected,to:square});
 }else{
  selected=selected===square?null:game.get(square)?.color===game.turn()?square:null;
  render();
 }
});
$('promotion').addEventListener('close',()=>{
 const move=promotion, choice=$('promotion').returnValue;promotion=null;
 if(move&&'qrbn'.includes(choice)&&choice)void play({...move,promotion:choice});
});
async function play(move){
 if(!canPlay())return;
 selected=null;
 if(room){
  const current=room;
  pending=true;render();
  try{
   const accepted=await request('rpc/nardino_chess_move',{room_id:current.id,expected_ply:game.history().length,move_text:move.from+move.to+(move.promotion||'')});
   if(room!==current)return;
   if(!accepted)throw new Error('Move rejected');
   await syncRoom(current);
  }catch{if(room===current)notice.textContent=tr('Move could not be sent. Try again.','حرکت ارسال نشد. دوباره امتحان کن.');}
  finally{if(room===current){pending=false;render();}}
  return;
 }
 const mover=game.turn();game.move(move);recordEligible=true;if(mode==='local')switchClock(mover);persist();render();void think();
}

async function request(path,data){
 const session=await refreshStoredSession();
 if(!session?.access_token)throw new Error('SIGN_IN');
 const headers={apikey:key,Authorization:'Bearer '+session.access_token};
 if(data)headers['Content-Type']='application/json';
 const response=await fetch(origin+'/rest/v1/'+path,{headers,method:data?'POST':'GET',body:data&&JSON.stringify(data)});
 if(!response.ok)throw new Error('REQUEST');
 return response.json();
}
async function syncRoom(current){
 const rows=await request('nardino_chess_rooms?select=white_id,black_id,moves&id=eq.'+current.id);
 if(room!==current)return;
 const row=rows[0];
 if(!row)throw new Error('ROOM');
 const next=new Chess();
 for(const move of row.moves)next.move(uci(move));
 current.ready=Boolean(row.black_id);
 current.color=row.white_id===current.user?'w':'b';
 if(next.fen()!==game.fen())selected=null;
 game=next;recordEligible=true;render();
}
function pollRoom(current){
 clearTimeout(poll);
 poll=setTimeout(async()=>{
  if(room!==current)return;
  try{if(!pending)await syncRoom(current);}catch{if(room===current)notice.textContent=tr('Connection interrupted. Reconnecting…','اتصال قطع شد. در حال اتصال دوباره…');}
  if(room===current)pollRoom(current);
 },1350);
}
async function openRoom(id){
 reset('room');
 const generation=epoch;
 notice.textContent=tr('Connecting…','در حال اتصال…');
 try{
  const session=await refreshStoredSession();
  if(!session?.user?.id)throw new Error('SIGN_IN');
  if(id){
   if(!/^[0-9a-f-]{36}$/i.test(id)||!await request('rpc/nardino_chess_join',{room_id:id}))throw new Error('ROOM');
  }else id=await request('rpc/nardino_chess_host',{});
  if(generation!==epoch)return;
  room={id,user:session.user.id,color:'w',ready:false};
  await syncRoom(room);
  if(generation!==epoch)return;
  $('room-code').value=id;
  notice.textContent=tr('Share the room link with a signed-in NARDINO player.','لینک اتاق را با بازیکنی که وارد ناردینو شده به اشتراک بگذار.');
  pollRoom(room);
 }catch(e){
  if(generation!==epoch)return;
  room=null;render();
  if(e.message==='SIGN_IN'){
   const back=new URL(location.href);
   if(id)back.searchParams.set('room',id);
   const link=document.createElement('a');
   link.href='../account.html?return='+encodeURIComponent(back.pathname+back.search);
   link.textContent=tr('Sign in to play online','برای بازی آنلاین وارد شو');
   notice.replaceChildren(link);
  }else notice.textContent=tr('Room could not be opened. Check the code or try again.','اتاق باز نشد. کد را بررسی کن یا دوباره امتحان کن.');
 }
}
$('host-room').addEventListener('click',()=>void openRoom(null));
$('local-room').addEventListener('click',()=>reset('local'));
$('join-room').addEventListener('submit',event=>{event.preventDefault();void openRoom($('room-code').value.trim());});
$('copy-room').addEventListener('click',async()=>{
 if(!room)return;
 const url=new URL(location.href);url.searchParams.set('room',room.id);
 try{await navigator.clipboard.writeText(url.href);notice.textContent=tr('Room link copied','لینک اتاق کپی شد');}
 catch{notice.textContent=url.href;}
});
let clockExpired=false,clock=null,clockTimer=null;
function stopClock(){clearInterval(clockTimer);clockTimer=null;clock=null;clockExpired=false;$('chess-clocks').hidden=true;}
function tickClock(){if(!clock)return;const now=performance.now();clock.left[clock.turn]=Math.max(0,clock.left[clock.turn]-(now-clock.last));clock.last=now;for(const [color,id] of [['w','white-clock'],['b','black-clock']]){const sec=Math.ceil(clock.left[color]/1000);$(id).textContent=(color==='w'?'White ':'Black ')+Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');}if(clock.left[clock.turn]<=0){clockExpired=true;clearInterval(clockTimer);status.textContent=(clock.turn==='w'?'Black':'White')+' wins on time (subject to mating possibility)';}}
function switchClock(mover){if(!clock)return;tickClock();if(clockExpired||game.isGameOver()){clearInterval(clockTimer);return;}clock.left[mover]+=clock.increment;clock.turn=game.turn();clock.last=performance.now();tickClock();}
$('start-local').addEventListener('click',()=>{const preset=$('clock-preset').value;const [m,i]=preset==='custom'?[Number($('clock-minutes').value),Number($('clock-increment').value)]:preset.split(',').map(Number);if(!Number.isFinite(m)||!Number.isFinite(i)||m<0||m>1440||i<0||i>600||(preset==='custom'&&m<1))return;reset('local');if(m>0){clock={left:{w:m*60000,b:m*60000},turn:'w',last:performance.now(),increment:i*1000};$('chess-clocks').hidden=false;tickClock();clockTimer=setInterval(tickClock,100);}});
translate();
const invitation=new URL(location.href).searchParams.get('room');
if(invitation){showChessPlay();void openRoom(invitation);}
