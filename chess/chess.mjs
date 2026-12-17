import {createPrivateInvitationUI} from './private-invite.mjs?v=1';
import {initBoardTheme,woodPiece} from './board-themes.mjs?v=6';
import {renderCaptures} from './captures.mjs?v=6';
import {Chess} from './vendor/chess.mjs';
import {bestMove} from './engine.mjs';
import {origin,key} from '../nardino-auth-config.mjs';
import {refreshStoredSession,storedSession} from '../portal-session.mjs';
import {recordMatch} from './match-history.mjs?v=302';
import {installChessAudio,prepareSound,playMoveSound} from './sound.mjs?v=controls5';
installChessAudio();

const $=id=>document.getElementById(id),board=$('board'),stage=$('stage'),notice=$('room-notice');
const read=(k,f)=>{try{return localStorage.getItem(k)||f}catch{return f}},save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
let language=new URL(location.href).searchParams.get('lang')||read('nardino-language','en');
const tr=(en,fa)=>language==='fa'?fa:en;
const translations=[...document.querySelectorAll('[data-fa]')].map(n=>[n,n.textContent]);
const glyphs={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'},pieceNames={k:['king','شاه'],q:['queen','وزیر'],r:['rook','رخ'],b:['bishop','فیل'],n:['knight','اسب'],p:['pawn','سرباز']};
const colorName=c=>c==='w'?tr('White','سفید'):tr('Black','سیاه');
const computerModes=['computer','daily','tournament'];
const titles={menu:['Chess','شطرنج'],online:['Online Game','بازی آنلاین'],create:['Create Room','ساخت اتاق'],rooms:['Join Room','ورود به اتاق‌ها'],invite:['Private Chess','شطرنج خصوصی'],play:['Chess','شطرنج']};
const views={menu:'chess-lobby',online:'chess-online',create:'chess-create',rooms:'chess-rooms',invite:'chess-invite',play:'chess-play'};
let game=new Chess(),mode='computer',view='menu',selected=null,pending=false,connecting=false,epoch=0,poll=null,error='',promotion=null,room=null,round=1,roomListSequence=0;
let clock=null,clockExpired=false,localWinner=null,matchId='',recordEligible=false,recorded='';
const newMatchId=()=>globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
const dailyKey=()=>{const id=storedSession()?.session?.user?.id;return id?'nardino-chess-daily-active:'+id:null};
const melbourneDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Melbourne',dateStyle:'short'});
const day=[...melbourneDate.format(new Date())].reduce((n,c)=>n+c.charCodeAt(0),0);
const dailyStarts=[[],['e4','e5'],['d4','d5'],['c4','e5'],['Nf3','d5'],['e4','c5'],['e4','e6']];
const legacyDailyKey='nardino-chess-daily-'+melbourneDate.format(new Date());
const codePattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

initBoardTheme($('theme'),stage);
const difficulty=$('difficulty'),savedLevel=read('nardino-chess-difficulty','medium');
difficulty.value=['easy','medium','hard','expert'].includes(savedLevel)?savedLevel:'medium';
difficulty.addEventListener('change',()=>save('nardino-chess-difficulty',difficulty.value));
for(let i=0;i<64;i++){const cell=document.createElement('button'),glyph=document.createElement('span');cell.type='button';cell.className='square';glyph.setAttribute('aria-hidden','true');cell.append(glyph);board.append(cell);}
function translate(){document.documentElement.lang=language==='fa'?'fa':'en';document.documentElement.dir='ltr';$('language').value=document.documentElement.lang;for(const [node,en] of translations)node.textContent=tr(en,node.dataset.fa);$('room-code').placeholder=tr('Room code or link','کد یا لینک اتاق');if(view==='invite')privateInvite.paint();$('chess-heading').textContent=tr(...titles[view]);document.dispatchEvent(new Event('languagechange'));render();}
$('language').addEventListener('change',e=>{language=e.target.value;save('nardino-language',language);translate();});

function persist(){if(mode==='daily'&&dailyKey())save(dailyKey(),JSON.stringify({pgn:game.pgn(),clock,clockExpired,localWinner,matchId,recordEligible}));}
function record(){
 if(mode==='watch'||!recordEligible||document.documentElement.dataset.access!=='allowed')return;
 const ended=game.isGameOver()||clockExpired||room?.timing?.game_status==='completed';
 const winner=game.isCheckmate()?(game.turn()==='b'?'w':'b'):game.isDraw()?null:room?.timing?.winner_color||localWinner;
 const result=!ended?'unfinished':room?.timing?.end_reason==='both_disconnected'?'abandoned':winner===null?'draw':mode==='local'?(winner==='w'?'white':'black'):winner===(room?.color||'w')?'win':'loss';
 const moves=game.history({verbose:true}).map(m=>({from:m.from,to:m.to,san:m.san,color:m.color})),fingerprint=mode+'|'+moves.length+'|'+result;
 if(recorded===fingerprint)return;
 if(recordMatch({id:room?'online-'+room.id:matchId,mode,result,date:new Date().toISOString(),plies:moves.length,moves,pgn:game.pgn(),reason:room?.timing?.end_reason||(clockExpired?'timeout':null)}))recorded=fingerprint;
}
function canPlay(){if(pending||game.isGameOver()||mode==='watch'||clockExpired)return false;if(room)return room.ready&&room.timing?.game_status==='playing'&&!room.timing.awaiting_press&&game.turn()===room.color&&!timeExpired(room.timing);return !clock?.awaiting&&(mode==='local'||(mode!=='room'&&game.turn()==='w'));}
function render(){
 record();const t=room?.timing,history=game.history({verbose:true}),last=history.at(-1);
 $('room-controls').hidden=!['room','watch'].includes(mode);$('local-controls').hidden=mode!=='local';$('daily-time-setting').hidden=mode!=='daily';$('legacy-recover').hidden=mode!=='daily'||!read(legacyDailyKey,'')||Boolean(dailyKey()&&read(dailyKey(),''));
 $('difficulty-setting').hidden=['room','watch'].includes(mode);$('difficulty').disabled=['room','watch','tournament'].includes(mode);
 $('new-game').hidden=['room','watch'].includes(mode);$('copy-room').hidden=!room||room.watch;$('copy-watch').hidden=!room||room.watch||!room.watchToken;
 $('next-round').hidden=!(mode==='tournament'&&game.isCheckmate()&&game.turn()==='b'&&round<3);
 let message=tr(colorName(game.turn())+' to move','نوبت '+colorName(game.turn()));
 if(game.isCheck())message+=tr(' · Check',' · کیش');
 if(game.isDraw())message=tr('Draw','مساوی');
 if(game.isCheckmate())message=colorName(game.turn()==='b'?'w':'b')+tr(' wins by checkmate',' با کیش‌ومات برد');
 if(pending&&computerModes.includes(mode)&&!game.isGameOver())message=tr('Computer is thinking…','کامپیوتر در حال فکر کردن است…');
 if(room&&!room.ready)message=mode==='watch'?tr('Waiting for players','منتظر بازیکنان'):tr('Waiting for your opponent','منتظر حریف');
 if(t?.game_status==='completed'&&!game.isGameOver())message=(t.winner_color?colorName(t.winner_color)+tr(' wins',' برنده شد'):tr('Game ended','بازی پایان یافت'))+' · '+(t.end_reason==='timeout'?tr('Time expired','اتمام زمان'):tr('Connection grace expired','اتمام مهلت اتصال'));
 else if(clockExpired&&!game.isGameOver())message=colorName(localWinner)+tr(' wins · Time expired',' برنده شد · اتمام زمان');
 else if(t?.awaiting_press&&!game.isGameOver())message=colorName(t.clock_turn)+tr(' · press clock',' · ساعت را بزنید');
 else if(clock?.awaiting&&!game.isGameOver())message=tr('Press your clock','ساعت خود را بزنید');
 if(mode==='watch')message=tr('Spectating · ','تماشا · ')+message;
 if(mode==='tournament')message=tr('Practice round '+round+' of 3 · ','دور تمرینی '+round+' از ۳ · ')+message;
 $('status').textContent=message;$('engine-status').textContent=error;
 board.toggleAttribute('data-spectating',mode==='watch');
 const possible=selected?game.moves({square:selected,verbose:true}):[],squares=game.board().flat(),flipped=room?.color==='b'&&!room.watch;
 if(flipped)squares.reverse();
 renderCaptures(history,flipped,$('captures-top'),$('captures-bottom'),language==='fa');
 for(let i=0;i<64;i++){
  const rank=flipped?1+Math.floor(i/8):8-Math.floor(i/8),file=flipped?7-i%8:i%8,square='abcdefgh'[file]+rank,tile=board.children[i],piece=squares[i];
  tile.dataset.square=square;tile.classList.toggle('dark',(file+rank)%2===1);tile.toggleAttribute('data-selected',selected===square);tile.toggleAttribute('data-target',possible.some(m=>m.to===square));tile.toggleAttribute('data-capture',Boolean(piece));tile.toggleAttribute('data-last-from',last?.from===square);tile.toggleAttribute('data-last-to',last?.to===square);tile.setAttribute('aria-disabled',String(mode==='watch'));tile.tabIndex=mode==='watch'?-1:0;
  tile.setAttribute('aria-label',piece?square+' '+colorName(piece.color)+' '+tr(...pieceNames[piece.type]):square);tile.firstChild.textContent=piece?glyphs[piece.type]+'\uFE0E':'';tile.firstChild.className='piece '+(piece?.color==='w'?'white':'black');
  const styleKey=piece?piece.color+piece.type:'';
  if((tile.dataset.pieceArtwork||'')!==styleKey){tile.dataset.pieceArtwork=styleKey;tile.querySelector('.wood-piece')?.remove();if(piece)tile.append(woodPiece(piece.type,piece.color));}
 }
 const log=$('moves'),logKey=language+'|'+history.map(m=>m.san).join(' ');
 if(log.dataset.key!==logKey){
  const follow=!log.dataset.key||log.scrollHeight-log.scrollTop-log.clientHeight<36,top=log.scrollTop;
  log.dataset.key=logKey;
  log.replaceChildren(...history.map((m,i)=>{
   const li=document.createElement('li'), num=document.createElement('span'), san=document.createElement('strong'), route=document.createElement('span');
   num.className='move-number';num.textContent=Math.floor(i/2)+1+(m.color==='w'?'.':'…');
   san.textContent=m.san;route.className='move-coordinates';route.textContent=m.from+' → '+m.to;
   li.title=colorName(m.color)+' · '+m.san+' · '+route.textContent;
   li.append(num,san,route);return li;
  }));
  log.scrollTop=follow?log.scrollHeight:top;
 }
 renderClock();
}
function uci(move){return{from:move.slice(0,2),to:move.slice(2,4),...(move.length===5?{promotion:move[4]}:{})};}
function reset(next,{fresh=false,config=null,keepRound=false}={}){
 persist();clearTimeout(poll);epoch++;room=null;connecting=false;pending=false;selected=null;promotion=null;error='';mode=next;clock=null;clockExpired=false;localWinner=null;recorded='';recordEligible=false;matchId=newMatchId();game=new Chess();notice.textContent='';if($('promotion').open)$('promotion').close();if(!keepRound)round=1;
 if(next==='daily'){
  const saved=!fresh&&dailyKey()?read(dailyKey(),''):'';
  if(saved){try{const state=JSON.parse(saved);game.loadPgn(state.pgn);clock=state.clock||null;clockExpired=Boolean(state.clockExpired);localWinner=state.localWinner||null;recordEligible=Boolean(state.recordEligible);matchId=state.matchId||matchId;$('daily-clock-preset').value=clock?clock.minutes+','+clock.increment/1000:'0,0';}catch{game=new Chess();}}
  else if(!config)for(const move of dailyStarts[day%dailyStarts.length])game.move(move);
  if(config&&config[0]>0)startClock(config[0],config[1]);
  if(fresh)persist();
 }
 if(clock&&!clock.stopped&&!game.isGameOver()&&localLeft(clock.turn)<=0)expireLocal();
 render();if(game.turn()==='b'&&!clock?.awaiting&&!clockExpired)void think();
}
async function think(){
 if(!computerModes.includes(mode)||game.turn()!=='b'||game.isGameOver()||clockExpired||clock?.awaiting)return;
 const id=epoch,level=mode==='tournament'?['medium','hard','expert'][round-1]:$('difficulty').value;pending=true;error='';render();
 try{const move=await bestMove(game.fen(),level);if(id!==epoch||clockExpired)return;game.move(uci(move));recordEligible=true;
  if(clock&&!game.isGameOver()){clock.awaiting=true;pressLocal('b',true);}else{if(clock)freezeLocal();playMoveSound();}persist();}
 catch{if(id===epoch)error=tr('Stockfish is unavailable. Select New game to retry.','موتور شطرنج در دسترس نیست؛ بازی تازه را بزنید.');}
 finally{if(id===epoch){pending=false;render();}}
}
function routeURL(next,extras={}){const url=new URL(location.href);for(const k of ['view','mode','room','watch','practice','invite'])url.searchParams.delete(k);if(next!=='menu')url.searchParams.set('view',next);for(const [k,v] of Object.entries(extras))if(v!=null)url.searchParams.set(k,v);return url;}
function display(next){if(view==='invite'&&next!=='invite')privateInvite.stop();view=next;for(const [name,id] of Object.entries(views))$(id).hidden=name!==next;$('chess-credits').hidden=next!=='play';document.body.classList.toggle('chess-playing',next==='play');$('chess-heading').textContent=tr(...titles[next]);scrollTo(0,0);if(next==='rooms'){void refreshRooms();void privateInvite.loadList();}if(next==='invite')privateInvite.startView(new URL(location.href).searchParams.get('invite'));}
function go(next,extras={}){history.pushState({nardinoChess:true,view:next,parent:view,...extras},'',routeURL(next,extras));display(next);}
function backOne(){if(view==='menu')return false;if(history.state?.nardinoChess&&history.state.parent){history.back();return true;}const next=view==='invite'?'rooms':view==='play'?(['room','watch'].includes(mode)?'rooms':'menu'):view==='online'?'menu':'online';reset('computer');history.replaceState({nardinoChess:true,view:next},'',routeURL(next));display(next);return true;}
document.addEventListener('click',e=>{if(e.target.closest('.site-back-button,.bg-back')&&backOne()){e.preventDefault();e.stopImmediatePropagation();}},true);
function restoreRoute(){const p=new URLSearchParams(location.search),next=p.get('view')||'menu',invitation=p.get('room')||p.get('watch');reset('computer');if(p.has('invite')){display('invite');return;}if(invitation){display('rooms');void openRoom(invitation,{watch:p.has('watch'),fromHistory:true});}else if(next==='play'||p.get('practice')==='1'){reset(p.get('mode')==='tournament'||p.get('practice')==='1'?'tournament':'daily');display('play');}else display(Object.hasOwn(views,next)?next:'menu');}
addEventListener('popstate',restoreRoute);
for(const b of document.querySelectorAll('[data-mode]'))b.addEventListener('click',()=>{prepareSound();reset(b.dataset.mode);go('play',{mode:b.dataset.mode});});
for(const b of document.querySelectorAll('[data-view-target]'))b.addEventListener('click',()=>go(b.dataset.viewTarget));
$('new-game').addEventListener('click',()=>{
 if(['room','watch'].includes(mode))return;
 if(mode==='local'){
  const preset=$('clock-preset').value;
  const [m,i]=preset==='custom'?[Number($('clock-minutes').value),Number($('clock-increment').value)]:preset.split(',').map(Number);
  if(!Number.isFinite(m)||!Number.isFinite(i)||m<0||m>1440||i<0||i>600)return;
  if(!confirmNewGame())return;
  reset('local');
  if(m>0)startClock(m,i);
  render();return;
 }
 if(!confirmNewGame())return;
 if(mode==='daily'){
  const config=$('daily-clock-preset').value.split(',').map(Number);
  reset('daily',{fresh:true,config});
 }else reset(mode,{keepRound:true});
});
function confirmNewGame(){
 return !game.history().length||game.isGameOver()||clockExpired||
  confirm(tr('Start a new game? Your existing move log stays saved.','بازی جدید شروع شود؟ حرکت‌های قبلی باقی می‌مانند.'));
}
$('next-round').addEventListener('click',()=>{round++;reset('tournament',{keepRound:true});});

board.addEventListener('click',e=>{const square=e.target.closest('button')?.dataset.square;if(!square||!canPlay())return;const moves=selected?game.moves({square:selected,verbose:true}).filter(m=>m.to===square):[];if(moves.length){if(moves[0].promotion){promotion={from:selected,to:square};$('promotion').returnValue='';$('promotion').showModal();}else void play({from:selected,to:square});}else{selected=selected===square?null:game.get(square)?.color===game.turn()?square:null;render();}});
$('promotion').addEventListener('close',()=>{const move=promotion,choice=$('promotion').returnValue;promotion=null;if(move&&choice&&'qrbn'.includes(choice))void play({...move,promotion:choice});});
async function play(move){
 if(!canPlay())return;selected=null;
 if(room){const current=room;pending=true;render();try{if(!await request('rpc/nardino_chess_move',{room_id:current.id,expected_ply:game.history().length,move_text:move.from+move.to+(move.promotion||'')}))throw Error('MOVE');if(room===current)await syncRoom(current);}catch{if(room===current)notice.textContent=tr('Move not confirmed. Reconnecting…','حرکت تأیید نشد. اتصال دوباره…');}finally{if(room===current){pending=false;render();}}return;}
 game.move(move);recordEligible=true;if(clock&&!game.isGameOver()){clock.awaiting=true;persist();render();return;}if(game.isGameOver()&&clock)freezeLocal();persist();playMoveSound();render();void think();
}
async function request(path,data){const session=await refreshStoredSession();if(!session?.access_token)throw Error('SIGN_IN');const headers={apikey:key,Authorization:'Bearer '+session.access_token};if(data!==undefined)headers['Content-Type']='application/json';const response=await fetch(origin+'/rest/v1/'+path,{headers,method:data===undefined?'GET':'POST',body:data===undefined?undefined:JSON.stringify(data)});if(!response.ok){
 const failure=await response.json().catch(()=>null);
 throw Error(failure?.code==='23505'&&failure?.message==='NARDINO_CHESS_PUBLIC_LIMIT'?'PUBLIC_LIMIT':'REQUEST');
 }return response.json();}
async function syncRoom(current){
 const row=current.watch?await request('rpc/nardino_chess_watch_v302',{watch_id:current.id}):await request('rpc/nardino_chess_state_v302',{p_room:current.id});
 if(room!==current)return;if(!row)throw Error('ROOM');
 const next=new Chess();for(const move of row.moves)next.move(uci(move));const previous=game.history().length,delta=next.history().length-previous,old=current.timing;
 current.ready=current.watch?Boolean(row.ready):Boolean(row.black_id);current.color=current.watch?'w':row.white_id===current.user?'w':'b';current.name=row.room_name;
 if(!current.watch)current.watchToken=row.is_public&&row.game_status==='playing'?current.id:null;
 row.server_offset=Date.parse(row.server_time)-Date.now();current.timing=row;
 if(next.fen()!==game.fen())selected=null;game=next;recordEligible=!current.watch;
 if(current.loaded){if(row.base_minutes>0){if((old?.clock_turn!==row.clock_turn&&!row.awaiting_press)||(delta>0&&game.isGameOver()))playMoveSound();}else if(delta>0)playMoveSound(delta);}
 current.loaded=true;render();
 if(!current.watch&&game.isGameOver()&&row.game_status==='playing'&&!current.claimed){current.claimed=true;const outcome=game.isCheckmate()?(game.turn()==='b'?'w':'b'):'d';try{if(!await request('rpc/nardino_chess_claim_v302',{p_room:current.id,p_ply:game.history().length,p_result:outcome}))current.claimed=false;}catch{current.claimed=false;}}
}
function pollRoom(current){clearTimeout(poll);poll=setTimeout(async()=>{if(room!==current)return;try{if(!pending)await syncRoom(current);if(room===current)notice.textContent=current.watch?tr('Read-only spectator · no chat','تماشاچی فقط بازی را می‌بیند؛ بدون چت'):tr('Game and clock saved on the server.','بازی و ساعت روی سرور محفوظ است.');}catch{if(room===current)notice.textContent=tr('Connection interrupted. Reconnecting…','اتصال قطع شد. در حال اتصال دوباره…');}if(room===current&&current.timing?.game_status!=='completed')pollRoom(current);},1800);}
function parseCode(value,watch=false){const raw=String(value||'').trim();if(codePattern.test(raw))return raw;try{const code=new URL(raw).searchParams.get(watch?'watch':'room');return codePattern.test(code||'')?code:null}catch{return null}}
function formMessage(msg){$(view==='create'?'create-notice':view==='invite'?'chess-invite-status':'rooms-notice').textContent=msg;}
async function openRoom(id,{watch=false,settings=null,fromHistory=false,invited=false}={}){
 const creating=!id&&!watch;
 if(connecting)return;if(id&&!codePattern.test(id)){formMessage(tr('Invalid room code.','کد نامعتبر اتاق.'));return;}
 connecting=true;let generation=++epoch;formMessage(tr('Connecting…','در حال اتصال…'));prepareSound();
 try{const session=await refreshStoredSession();if(!session?.user?.id)throw Error('SIGN_IN');
  if(!watch){if(id){if(!await request('rpc/nardino_chess_join',{room_id:id}))throw Error('ROOM');}else id=await request('rpc/nardino_chess_create_v302',{p_name:settings.name,p_public:settings.public,p_minutes:settings.minutes,p_increment:settings.increment});}
  if(generation!==epoch)return;reset(watch?'watch':'room');generation=epoch;connecting=true;
  room={id,user:session.user.id,color:'w',ready:false,watch,loaded:false};const current=room;
  if(creating){
   go('play',{room:id});connecting=false;render();
   notice.textContent=tr('Room created. Waiting for an opponent.','اتاق ساخته شد؛ منتظر حریف.');
   try{await syncRoom(current);}catch{if(room===current)notice.textContent=tr('Room created. Reconnecting…','اتاق ساخته شد؛ در حال اتصال دوباره…');}
   if(room===current)pollRoom(current);return;
  }
  await syncRoom(current);if(room!==current)return;
  if(fromHistory)display('play');else if(invited){history.replaceState({nardinoChess:true,view:'play'},'',routeURL('play',{room:id}));display('play');}else go('play',watch?{watch:id}:{room:id});notice.textContent=watch?tr('Read-only spectator · no chat or controls','تماشاچی فقط بازی را می‌بیند؛ بدون چت یا کنترل'):tr('Share the player link.','لینک بازیکن را به اشتراک بگذارید.');connecting=false;pollRoom(current);render();
 }catch(e){if(generation!==epoch)return;room=null;connecting=false;render();
 formMessage(e.message==='PUBLIC_LIMIT'?tr('You already have a public room waiting. Open or delete it in My Rooms.','یک اتاق عمومی منتظر داری. از اتاق‌های من واردش شو یا حذفش کن.'):e.message==='SIGN_IN'?tr('Sign in to play or watch.','برای بازی یا تماشا وارد حساب شوید.'):tr('Could not open this room. Check the code or retry.','اتاق باز نشد؛ کد را بررسی کنید.'));}
}
function roomRow(row,mine){
 const item=document.createElement('div');item.className='chess-room-item';
 const info=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('small'),actions=document.createElement('div');
 const waiting=mine?row.game_status==='waiting'&&!row.black_id:!row.ready;
 const live=mine?row.game_status==='playing'&&Boolean(row.black_id):Boolean(row.ready);
 const myId=storedSession()?.session?.user?.id;
 title.textContent=row.room_name||tr('Chess room','اتاق شطرنج');
 detail.className='chess-room-state';detail.dataset.state=waiting?'waiting':live?'live':'ended';
 detail.textContent=waiting?tr('Waiting for opponent','منتظر حریف'):live?tr('In progress','در حال بازی'):tr('Closed','بسته شده');
 info.append(title,detail);actions.className='chess-room-actions';
 function button(text,callback,labelClass){
  const b=document.createElement('button');b.type='button';b.className='bg-button';
  if(labelClass){const label=document.createElement('span');label.className=labelClass;label.textContent=text;b.append(label);}
  else b.textContent=text;
  b.addEventListener('click',()=>callback(b));actions.append(b);
 }
 if(waiting)button(mine?tr('Enter room','ورود به اتاق'):tr('Join','ورود'),()=>void openRoom(row.id),mine?'chess-enter-label':null);
 if(live&&mine)button(tr('Resume game','ادامهٔ بازی'),()=>void openRoom(row.id));
 if(live&&!mine)button(tr('Watch','تماشا'),()=>void openRoom(row.id,{watch:true}));
 if(waiting&&mine&&row.white_id===myId){
  button(tr('Delete','حذف'),async b=>{
   if(!confirm(tr('Delete this waiting room?','این اتاقِ منتظر حذف شود؟')))return;
   b.disabled=true;
   try{
    const deleted=await request('rpc/nardino_chess_delete_waiting',{p_room:row.id});
    formMessage(deleted?'':tr('This room is no longer waiting or cannot be deleted.','این اتاق دیگر منتظر نیست یا نمی‌شود حذفش کرد.'));
    await refreshRooms();
   }catch{formMessage(tr('Could not delete the room. Try again.','اتاق حذف نشد؛ دوباره امتحان کن.'));b.disabled=false;}
  },'chess-delete-label');
 }
 item.append(info,actions);return item;
}
let roomsSignature='';
async function refreshRooms(quiet=false){if(quiet&&$('refresh-rooms').disabled)return;const seq=++roomListSequence,my=$('my-rooms'),pub=$('public-rooms');$('refresh-rooms').disabled=true;if(!quiet){roomsSignature='';my.textContent=pub.textContent=tr('Loading…','در حال بارگذاری…');}try{const [mine,available]=await Promise.all([request('nardino_chess_rooms?select=id,room_name,is_public,watch_token,white_id,black_id,moves,game_status,updated_at&order=updated_at.desc&limit=100'),request('rpc/nardino_chess_discover_v301',{})]);if(seq!==roomListSequence)return;const sig=JSON.stringify([mine,available]);if(quiet&&sig===roomsSignature)return;roomsSignature=sig;for(const [root,rows,owned] of [[my,mine,true],[pub,available.filter(r=>!mine.some(m=>m.id===r.id)),false]]){root.replaceChildren(...rows.map(r=>roomRow(r,owned)));if(!rows.length)root.textContent=tr('No rooms available.','اتاقی موجود نیست.');}}catch{if(!quiet&&seq===roomListSequence)my.textContent=pub.textContent=tr('Could not load rooms. Refresh to retry.','اتاق‌ها بارگذاری نشدند؛ تازه‌سازی کنید.');}finally{if(seq===roomListSequence)$('refresh-rooms').disabled=false;}}
$('refresh-rooms').addEventListener('click',()=>{void refreshRooms();void privateInvite.loadList();});
setInterval(()=>{if(view==='rooms'&&!document.hidden)void refreshRooms(true);},4000);
$('my-rooms-shortcut').addEventListener('click',()=>go('rooms'));
$('host-form').addEventListener('submit',e=>{
 e.preventDefault();const name=$('room-name').value.trim(),[minutes,increment]=$('online-clock-preset').value.split(',').map(Number);
 if(!name)return;
 if(privateInvite.options())void privateInvite.create(name,minutes,increment);
 else void openRoom(null,{settings:{name,public:true,minutes,increment}});
});
$('join-room').addEventListener('submit',e=>{e.preventDefault();const id=parseCode($('room-code').value);if(id)void openRoom(id);else formMessage(tr('Invalid room code.','کد اتاق نامعتبر است.'));});
async function copyLink(watch){if(!room||room.watch)return;const url=routeURL('play',watch?{watch:room.watchToken}:{room:room.id});try{await navigator.clipboard.writeText(url.href);notice.textContent=tr('Link copied','لینک کپی شد');}catch{notice.textContent=url.href;}}
$('copy-room').addEventListener('click',()=>void copyLink(false));$('copy-watch').addEventListener('click',()=>void copyLink(true));
function startClock(minutes,increment){clock={minutes,increment:increment*1000,left:{w:minutes*60000,b:minutes*60000},turn:game.turn(),anchor:Date.now(),awaiting:false,stopped:false};clockExpired=false;localWinner=null;persist();}
function localLeft(c){return Math.max(0,clock.left[c]-(clock.turn===c&&!clock.stopped?Math.max(0,Date.now()-clock.anchor):0));}
function freezeLocal(){if(clock&&!clock.stopped){clock.left[clock.turn]=localLeft(clock.turn);clock.stopped=true;}}
function expireLocal(){if(clockExpired||!clock)return;clock.left[clock.turn]=0;clockExpired=true;localWinner=clock.turn==='w'?'b':'w';clock.stopped=true;recordEligible=true;persist();render();}
function pressLocal(c,automatic=false){if(!clock||clockExpired||clock.stopped||clock.turn!==c||!clock.awaiting||(!automatic&&mode!=='local'&&c!=='w'))return;const remaining=localLeft(c);if(remaining<=0){expireLocal();return;}clock.left[c]=remaining+clock.increment;clock.turn=c==='w'?'b':'w';clock.anchor=Date.now();clock.awaiting=false;persist();playMoveSound();render();if(!automatic)void think();}
function onlineLeft(t,c){let value=Number(c==='w'?t.white_ms:t.black_ms)||0;if(t.game_status==='playing'&&t.clock_started_at&&t.clock_turn===c&&!game.isGameOver())value-=Math.max(0,Date.now()+(t.server_offset||0)-Date.parse(t.clock_started_at));return Math.max(0,value);}
function timeExpired(t){return t?.base_minutes>0&&t.game_status==='playing'&&onlineLeft(t,t.clock_turn)<=0;}
function clockText(ms){const sec=Math.ceil(ms/1000);return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');}
function renderClock(){const t=room?.timing,online=Boolean(t&&t.base_minutes>0),local=Boolean(clock);const seen=room&&!room.watch&&t?.game_status==='playing'?Date.parse(room.color==='w'?t.black_seen_at:t.white_seen_at):NaN,gap=Number.isFinite(seen)?Math.max(0,Date.now()+(t.server_offset||0)-seen):0;$('reconnect-note').textContent=gap>10000?tr('Opponent connection interrupted · grace ','اتصال حریف قطع شده · مهلت ')+clockText(Math.max(0,180000-gap)):'';$('physical-clock').hidden=!(online||local);if(!(online||local))return;
 const turn=online?t.clock_turn:clock.turn,awaiting=online?t.awaiting_press:clock.awaiting,ended=game.isGameOver()||(online?t.game_status!=='playing'||timeExpired(t):clockExpired||clock.stopped);
 for(const [c,long] of [['w','white'],['b','black']]){const face=$(long+'-press'),running=!ended&&turn===c,can=running&&awaiting&&!pending&&(online?!room.watch&&room.color===c:mode==='local'||c==='w');$(long+'-time').textContent=clockText(online?onlineLeft(t,c):localLeft(c));face.toggleAttribute('data-running',running);face.toggleAttribute('data-can-press',can);face.disabled=!can;$(long+'-clock-note').textContent=can?tr('Press clock','ساعت را بزن'):running?tr('Running','در حال شمارش'):tr('Stopped','متوقف');}
 $('clock-note').textContent=online&&t.game_status==='waiting'?tr('Waiting for opponent','منتظر حریف'):online?tr('Server clock · 3 min reconnect grace','ساعت سرور · مهلت اتصال ۳ دقیقه'):tr('Time continues while away','زمان هنگام خروج ادامه دارد');
}
async function pressClock(c){if(!room){pressLocal(c);return;}const current=room,t=current.timing;if(current.watch||pending||!t||t.game_status!=='playing'||t.clock_turn!==c||current.color!==c||!t.awaiting_press||game.isGameOver())return;pending=true;render();try{if(!await request('rpc/nardino_chess_press_v302',{p_room:current.id,p_ply:game.history().length}))throw Error('PRESS');if(room===current)await syncRoom(current);}catch{if(room===current)notice.textContent=tr('Clock press not confirmed. Reconnecting…','فشار ساعت تأیید نشد. اتصال دوباره…');}finally{if(room===current){pending=false;render();}}}
$('white-press').addEventListener('click',()=>void pressClock('w'));$('black-press').addEventListener('click',()=>void pressClock('b'));
$('legacy-recover').addEventListener('click',()=>{if(!confirm(tr('Restore the earlier daily game only if it belongs to you?','فقط اگر بازی قبلی متعلق به شماست، آن را بازگردانید.')))return;try{const old=new Chess();old.loadPgn(read(legacyDailyKey,''));game=old;recordEligible=true;matchId=newMatchId();persist();render();if(game.turn()==='b')void think();}catch{error=tr('Could not restore earlier game.','بازی پیشین بازیابی نشد.');render();}});
setInterval(()=>{if(view==='play'){if(clock&&!clock.stopped&&!game.isGameOver()&&localLeft(clock.turn)<=0)expireLocal();else renderClock();}},200);
addEventListener('pagehide',persist);addEventListener('online',()=>{if(room?.timing?.game_status!=='completed'&&room)pollRoom(room);});
const privateInvite=createPrivateInvitationUI({request,$,tr,go,openRoom,routeURL,activeView:()=>view});
translate();restoreRoute();
