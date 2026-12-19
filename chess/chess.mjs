import {createPrivateInvitationUI} from './private-invite.mjs?v=expired-tools1';
import {initBoardTheme,woodPiece} from './board-themes.mjs?v=6';
import {renderCaptures} from './captures.mjs?v=6';
import {Chess} from './vendor/chess.mjs';
import {bestMove} from './engine.mjs';
import {origin,key} from '../nardino-auth-config.mjs';
import {refreshStoredSession,storedSession} from '../portal-session.mjs';
import {recordMatch} from './match-history.mjs?v=302';
import {installChessAudio,prepareSound,playMoveSound,playPositionSound} from './sound.mjs?v=volume20';
installChessAudio();

const $=id=>document.getElementById(id),board=$('board'),stage=$('stage'),notice=$('room-notice');
const read=(k,f)=>{try{return localStorage.getItem(k)||f}catch{return f}},save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
let language=new URL(location.href).searchParams.get('lang')||read('nardino-language','en');
const tr=(en,fa)=>language==='fa'?fa:en;
const translations=[...document.querySelectorAll('[data-fa]')].map(n=>[n,n.textContent]);
const glyphs={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'},pieceNames={k:['king','شاه'],q:['queen','وزیر'],r:['rook','رخ'],b:['bishop','فیل'],n:['knight','اسب'],p:['pawn','سرباز']};
const colorName=c=>c==='w'?tr('White','سفید'):tr('Black','سیاه');
const mateFlash=$('chess-mate-flash'),checkLabel=$('chess-check-label');
let mateTimer;
mateFlash.addEventListener('animationend',event=>{if(event.animationName==='chess-mate-approach')clearMateFlash();});
function clearMateFlash(){clearTimeout(mateTimer);mateFlash.hidden=true;}
function moveFeedback(){
 if(game.isCheckmate()){
  if(view==='play'&&!document.hidden){
   clearMateFlash();mateFlash.textContent=tr('Checkmate','کیش‌ومات');mateFlash.hidden=false;
   mateTimer=setTimeout(clearMateFlash,3400);
  }
  playPositionSound('mate');return true;
 }
 if(game.isCheck()){playPositionSound('check');return true;}
 return false;
}
const computerModes=['computer','daily','tournament'];
const titles={menu:['Chess','شطرنج'],rooms:['Online Games','بازی‌های آنلاین'],invite:['Private Chess','شطرنج خصوصی'],play:['Chess','شطرنج']};
const views={menu:'chess-lobby',rooms:'chess-rooms',invite:'chess-invite',play:'chess-play'};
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
const boardSizeButton=$('chess-board-size');
const expandedLabel=$('chess-expanded-label');
function showBoardSize(expanded){
 document.body.classList.toggle('chess-board-expanded',expanded);
 const action=expanded?tr('Restore board size','بازگشت به اندازهٔ قبلی تخته'):tr('Expand board','بزرگ کردن تخته');
 boardSizeButton.setAttribute('aria-pressed',String(expanded));
 boardSizeButton.setAttribute('aria-label',action);
 boardSizeButton.title=action;
 expandedLabel.textContent=mode==='daily'?tr('Daily Game','بازی روزانه'):mode==='tournament'?tr('Tournament','مسابقه'):tr('Chess','شطرنج');
}
boardSizeButton.addEventListener('animationend',event=>{
 if(event.animationName==='chess-board-size-hint')boardSizeButton.removeAttribute('data-size-hint');
});
boardSizeButton.addEventListener('click',()=>{
 if(view!=='play')return;
 boardSizeButton.removeAttribute('data-size-hint');
 showBoardSize(boardSizeButton.getAttribute('aria-pressed')!=='true');
 scrollTo(0,0);
});
function translate(){document.documentElement.lang=language==='fa'?'fa':'en';document.documentElement.dir='ltr';$('language').value=document.documentElement.lang;for(const [node,en] of translations)node.textContent=tr(en,node.dataset.fa);if(view==='rooms'){configureRoomForm(false);paintPublicRooms();privateInvite.paintExpired?.();}if(view==='invite')privateInvite.paint();$('chess-heading').textContent=tr(...titles[view]);showBoardSize(document.body.classList.contains('chess-board-expanded'));document.dispatchEvent(new Event('languagechange'));render();}
$('language').addEventListener('change',e=>{language=e.target.value;save('nardino-language',language);translate();});

function persist(){if(mode==='daily'&&dailyKey())save(dailyKey(),JSON.stringify({pgn:game.pgn(),matchId,recordEligible}));}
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
 $('room-controls').hidden=!['room','watch'].includes(mode);$('local-controls').hidden=mode!=='local';$('legacy-recover').hidden=mode!=='daily'||!read(legacyDailyKey,'')||Boolean(dailyKey()&&read(dailyKey(),''));
 $('difficulty-setting').hidden=['room','watch'].includes(mode);$('difficulty').disabled=['room','watch','tournament'].includes(mode);
 $('new-game').hidden=['room','watch'].includes(mode);$('copy-room').hidden=!room||room.watch;$('copy-watch').hidden=!room||room.watch||!room.watchToken;
 $('next-round').hidden=!(mode==='tournament'&&game.isCheckmate()&&game.turn()==='b'&&round<3);
 const checked=game.isCheck(),mated=game.isCheckmate();
 const checkText=tr('Check','کیش'),mateText=tr('Checkmate','کیش‌ومات');
 checkLabel.hidden=!checked||mated;checkLabel.textContent=checkText;
 let message=tr(colorName(game.turn())+' to move','نوبت '+colorName(game.turn()));
 if(game.isDraw())message=tr('Draw','مساوی');
 if(mated)message=mateText+' · '+colorName(game.turn()==='b'?'w':'b')+tr(' wins',' برد');
 if(pending&&computerModes.includes(mode)&&!game.isGameOver())message=tr('Computer is thinking…','کامپیوتر در حال فکر کردن است…');
 if(room&&!room.ready)message=mode==='watch'?tr('Waiting for players','منتظر بازیکنان'):tr('Waiting for your opponent','منتظر حریف');
 if(t?.game_status==='completed'&&!game.isGameOver())message=(t.winner_color?colorName(t.winner_color)+tr(' wins',' برنده شد'):tr('Game ended','بازی پایان یافت'))+' · '+(t.end_reason==='timeout'?tr('Time expired','اتمام زمان'):tr('Connection grace expired','اتمام مهلت اتصال'));
 else if(clockExpired&&!game.isGameOver())message=colorName(localWinner)+tr(' wins · Time expired',' برنده شد · اتمام زمان');
 else if(t?.awaiting_press&&!game.isGameOver())message=colorName(t.clock_turn)+tr(' · press clock',' · ساعت را بزنید');
 else if(clock?.awaiting&&!game.isGameOver())message=tr('Press your clock','ساعت خود را بزنید');
 if(checked&&!mated&&!game.isGameOver())message=checkText+' · '+message;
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
  const checkedKing=checked&&piece?.type==='k'&&piece.color===game.turn();
  tile.toggleAttribute('data-in-check',checkedKing);
  tile.setAttribute('aria-label',piece?square+' '+colorName(piece.color)+' '+tr(...pieceNames[piece.type])+(checkedKing?' · '+(mated?mateText:checkText):''):square);tile.firstChild.textContent=piece?glyphs[piece.type]+'\uFE0E':'';tile.firstChild.className='piece '+(piece?.color==='w'?'white':'black');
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
function reset(next,{fresh=false,keepRound=false}={}){
 clearMateFlash();persist();clearTimeout(poll);epoch++;room=null;connecting=false;pending=false;selected=null;promotion=null;error='';mode=next;clock=null;clockExpired=false;localWinner=null;recorded='';recordEligible=false;matchId=newMatchId();game=new Chess();notice.textContent='';if($('promotion').open)$('promotion').close();if(!keepRound)round=1;
 if(next==='daily'){
  const saved=!fresh&&dailyKey()?read(dailyKey(),''):'';
  if(saved){try{const state=JSON.parse(saved);game.loadPgn(state.pgn);recordEligible=Boolean(state.recordEligible);matchId=state.matchId||matchId;}catch{game=new Chess();}}
  else if(!fresh)for(const move of dailyStarts[day%dailyStarts.length])game.move(move);
  if(fresh)persist();
 }
 if(clock&&!clock.stopped&&!game.isGameOver()&&localLeft(clock.turn)<=0)expireLocal();
 render();if(game.turn()==='b'&&!clock?.awaiting&&!clockExpired)void think();
}
async function think(){
 if(!computerModes.includes(mode)||game.turn()!=='b'||game.isGameOver()||clockExpired||clock?.awaiting)return;
 const id=epoch,level=mode==='tournament'?['medium','hard','expert'][round-1]:$('difficulty').value;pending=true;error='';render();
 try{const move=await bestMove(game.fen(),level);if(id!==epoch||clockExpired)return;game.move(uci(move));recordEligible=true;
  if(clock&&!game.isGameOver()){clock.awaiting=true;pressLocal('b',true);}else{if(clock)freezeLocal();if(!moveFeedback())playMoveSound();}persist();}
 catch{if(id===epoch)error=tr('Stockfish is unavailable. Select New game to retry.','موتور شطرنج در دسترس نیست؛ بازی تازه را بزنید.');}
 finally{if(id===epoch){pending=false;render();}}
}
function hasOpponentReturn(){return new URLSearchParams(location.search).has('opponent_return');}
function opponentToken(){if(!hasOpponentReturn())return null;try{return sessionStorage.getItem('nardino-chess-opponent-return');}catch{return null;}}
function forgetOpponent(){try{sessionStorage.removeItem('nardino-chess-opponent-return');}catch{}}
function routeURL(next,extras={}){const url=new URL(location.href);for(const k of ['view','mode','room','watch','practice','invite','edit','expired','opponent_return'])url.searchParams.delete(k);if(next!=='menu')url.searchParams.set('view',next);for(const [k,v] of Object.entries(extras))if(v!=null)url.searchParams.set(k,v);return url;}
function display(next){if(view==='invite'&&next!=='invite')privateInvite.stop();const enteringPlay=view!=='play'&&next==='play';const stayExpanded=view==='play'&&next==='play'&&document.body.classList.contains('chess-board-expanded');view=next;boardSizeButton.hidden=next!=='play';if(enteringPlay||next!=='play')boardSizeButton.toggleAttribute('data-size-hint',enteringPlay);showBoardSize(stayExpanded);for(const [name,id] of Object.entries(views))$(id).hidden=name!==next;$('chess-credits').hidden=next!=='play';document.body.classList.toggle('chess-playing',next==='play');document.body.classList.toggle('chess-joined-view',next==='rooms');$('chess-heading').textContent=tr(...titles[next]);scrollTo(0,0);if(next==='rooms'){
  const params=new URL(location.href).searchParams;
  if(params.get('expired')==='1'){$('chess-my-column').open=true;$('chess-expired-rooms').open=true;}
  if(params.has('edit'))$('chess-create-column').open=true;
  configureRoomForm(true);paintPublicRooms();void refreshRooms();void privateInvite.loadList();
 }if(next==='invite')privateInvite.startView(new URL(location.href).searchParams.get('invite'),opponentToken(),hasOpponentReturn());}
function go(next,extras={}){history.pushState({nardinoChess:true,view:next,parent:view,...extras},'',routeURL(next,extras));display(next);}
function backOne(){
 if(view==='menu'){
  const home=new URL('../index.html?menu=1',location.href);
  if(new URLSearchParams(location.search).has('lang'))home.searchParams.set('lang',language);
  location.assign(home.href);return;
 }
 const next=view==='play'?(['room','watch'].includes(mode)?'rooms':'menu'):
  ({invite:'rooms'})[view]||'menu';
 reset('computer');
 history.replaceState({nardinoChess:true,view:next},'',routeURL(next));
 display(next);
}
document.addEventListener('click',e=>{
 if(e.target.closest('.site-back-button,.bg-back')){e.preventDefault();e.stopImmediatePropagation();backOne();}
},true);
function restoreRoute(){const p=new URLSearchParams(location.search),next=p.get('view')||'menu',invitation=p.get('room')||p.get('watch');reset('computer');if(p.has('invite')||hasOpponentReturn()){display('invite');return;}if(invitation){display('rooms');void openRoom(invitation,{watch:p.has('watch'),fromHistory:true});}else if(next==='play'||p.get('practice')==='1'){reset(p.get('mode')==='tournament'||p.get('practice')==='1'?'tournament':'daily');display('play');}else if(next==='online'||next==='create'){
 const extras={edit:p.get('edit'),expired:p.get('expired')};
 history.replaceState({nardinoChess:true,view:'rooms'},'',routeURL('rooms',extras));display('rooms');
 }else display(Object.hasOwn(views,next)?next:'menu');}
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
 if(mode==='daily')reset('daily',{fresh:true});
 else reset(mode,{keepRound:true});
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
 game.move(move);recordEligible=true;const special=moveFeedback();if(clock&&!game.isGameOver()){clock.awaiting=true;persist();render();return;}if(game.isGameOver()&&clock)freezeLocal();persist();if(!special)playMoveSound();render();void think();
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
 if(row.is_public&&row.game_status==='waiting'&&!row.black_id){
  const expiry=Date.parse(row.offer_expires_at)||Date.parse(row.updated_at)+300000;
  if(Number.isFinite(expiry)&&expiry<=Date.now()+(row.server_offset||0)){
   reset('computer');
   history.replaceState({nardinoChess:true,view:'rooms'},'',routeURL('rooms',{expired:'1'}));
   display('rooms');return;
  }
 }
 if(next.fen()!==game.fen())selected=null;game=next;recordEligible=!current.watch;
 if(current.loaded){
  const special=delta>0&&moveFeedback();
  if(!special){
   if(row.base_minutes>0){if((old?.clock_turn!==row.clock_turn&&!row.awaiting_press&&!game.isCheck())||(delta>0&&game.isGameOver()))playMoveSound();}
   else if(delta>0)playMoveSound(delta);
  }
 }
 current.loaded=true;render();
 if(!current.watch&&game.isGameOver()&&row.game_status==='playing'&&!current.claimed){current.claimed=true;const outcome=game.isCheckmate()?(game.turn()==='b'?'w':'b'):'d';try{if(!await request('rpc/nardino_chess_claim_v302',{p_room:current.id,p_ply:game.history().length,p_result:outcome}))current.claimed=false;}catch{current.claimed=false;}}
}
function pollRoom(current){clearTimeout(poll);poll=setTimeout(async()=>{if(room!==current)return;try{if(!pending)await syncRoom(current);if(room===current)notice.textContent=current.watch?tr('Read-only spectator · no chat','تماشاچی فقط بازی را می‌بیند؛ بدون چت'):tr('Game and clock saved on the server.','بازی و ساعت روی سرور محفوظ است.');}catch{if(room===current)notice.textContent=tr('Connection interrupted. Reconnecting…','اتصال قطع شد. در حال اتصال دوباره…');}if(room===current&&current.timing?.game_status!=='completed')pollRoom(current);},1800);}
function parseCode(value,watch=false){const raw=String(value||'').trim();if(codePattern.test(raw))return raw;try{const code=new URL(raw).searchParams.get(watch?'watch':'room');return codePattern.test(code||'')?code:null}catch{return null}}
function formMessage(msg){$(view==='invite'?'chess-invite-status':'rooms-notice').textContent=msg;}
function hostMessage(msg,showOwn=false){
 $('create-notice').textContent=msg;$('chess-show-own').hidden=!showOwn;
}
function showMyRooms(){
 const panel=$('chess-my-column');panel.open=true;
 if(matchMedia('(max-width:600px)').matches)panel.scrollIntoView({block:'start'});
}
function setRoomEdit(id){
 const extras=id?{edit:id}:{};
 history.replaceState({nardinoChess:true,view:'rooms',...extras},'',routeURL('rooms',extras));
 $('chess-create-column').open=true;configureRoomForm(true);
 if(id)$('room-name').focus();
}
async function openRoom(id,{watch=false,fromHistory=false,invited=false}={}){
 if(connecting)return;if(id&&!codePattern.test(id)){formMessage(tr('Invalid room code.','کد نامعتبر اتاق.'));return;}
 connecting=true;let generation=++epoch;formMessage(tr('Connecting…','در حال اتصال…'));prepareSound();
 try{const session=await refreshStoredSession();if(!session?.user?.id)throw Error('SIGN_IN');
  if(!watch&&!await request('rpc/nardino_chess_join',{room_id:id}))throw Error('ROOM');
  if(generation!==epoch)return;reset(watch?'watch':'room');generation=epoch;connecting=true;
  room={id,user:session.user.id,color:'w',ready:false,watch,loaded:false};const current=room;
  await syncRoom(current);if(room!==current)return;
  if(!watch&&current.timing?.is_public&&current.timing.game_status==='waiting'){
   reset('computer');
   history.replaceState({nardinoChess:true,view:'rooms'},'',routeURL('rooms'));display('rooms');return;
  }
  if(fromHistory)display('play');else if(invited){history.replaceState({nardinoChess:true,view:'play'},'',routeURL('play',{room:id}));display('play');}else go('play',watch?{watch:id}:{room:id});notice.textContent=watch?tr('Read-only spectator · no chat or controls','تماشاچی فقط بازی را می‌بیند؛ بدون چت یا کنترل'):tr('Share the player link.','لینک بازیکن را به اشتراک بگذارید.');connecting=false;pollRoom(current);render();
 }catch(e){if(generation!==epoch)return;room=null;connecting=false;render();
 formMessage(e.message==='PUBLIC_LIMIT'?tr('You already have a public room waiting. Open or delete it in My Rooms.','یک اتاق عمومی منتظر داری. از اتاق‌های من واردش شو یا حذفش کن.'):e.message==='SIGN_IN'?tr('Sign in to play or watch.','برای بازی یا تماشا وارد حساب شوید.'):tr('Could not open this room. Check the code or retry.','اتاق باز نشد؛ کد را بررسی کنید.'));}
}
const publicLifetime=300000;
let publicRooms=null,publicOffset=0,loadingPublic=false,publicSignature='',editRoom=null,expiredOnly=false;
const pendingRoomActions=new Set();
let outgoingWrite=false;
let lastJoinFocus=null;
const liveUntil=(d,now=Date.now()+publicOffset)=>Date.parse(d)>now;
const activeOutgoing=(rows=publicRooms?.outgoing,now=Date.now()+publicOffset)=>rows?.find(x=>x.status==='pending'&&liveUntil(x.expires_at,now));
const remainingRequest=(date,now=Date.now()+publicOffset)=>Math.max(0,Math.ceil((Date.parse(date)-now)/1000)||0);
function requestClock(date){
 const clock=document.createElement('time');
 clock.dataset.chessWaitRequest=date;
 clock.textContent=num().format(remainingRequest(date))+tr(' s',' ثانیه');
 clock.setAttribute('aria-label',tr('Join request time remaining','زمان باقی‌ماندهٔ درخواست'));
 return clock;
}
const attemptedRoomKey='nardino-chess-public-join:'+ (storedSession()?.session?.user?.id||'');
const requestedRoom=()=>{try{return sessionStorage.getItem(attemptedRoomKey);}catch{return null;}};
function setRequestedRoom(id){try{if(id)sessionStorage.setItem(attemptedRoomKey,id);else sessionStorage.removeItem(attemptedRoomKey);}catch{}}
const num=()=>new Intl.NumberFormat(language==='fa'?'fa-IR':'en',{useGrouping:false});
const waitTime=ms=>{const elapsed=Math.floor(Math.max(0,Math.min(publicLifetime,ms))/1000),n=num(),s=String(elapsed%60).padStart(2,'0');return n.format(Math.floor(elapsed/60))+':'+[...s].map(x=>n.format(+x)).join('');};
function timerValue(expiry,offset=publicOffset){return waitTime(Date.now()+offset-(expiry-publicLifetime))+' / '+waitTime(publicLifetime);}
function paintBoardWait(){
 const t=room?.timing,clock=$('chess-board-wait');
 const expires=Date.parse(t?.offer_expires_at)||Date.parse(t?.updated_at)+publicLifetime;
 const show=t?.is_public&&t.game_status==='waiting'&&!t.black_id&&Number.isFinite(expires);
 clock.hidden=!show;
 if(show)clock.textContent=tr('Waiting for player','منتظر بازیکن')+' · '+timerValue(expires,t.server_offset||0);
}
function action(label,fn,style='secondary'){
 const b=document.createElement('button');b.type='button';b.className=style;b.textContent=label;
 b.addEventListener('click',()=>fn(b));return b;
}
async function roomAction(button,name,row,success,failure){
 if(pendingRoomActions.has(row.id))return;
 pendingRoomActions.add(row.id);button.disabled=true;
 try{
  const ok=await request('rpc/'+name,{p_room:row.id});
  if(ok===true&&name==='nardino_chess_delete_waiting'&&publicRooms){
   publicRooms.mine=publicRooms.mine.filter(r=>r.id!==row.id);
   publicRooms.expired=publicRooms.expired.filter(r=>r.id!==row.id);
   paintPublicRooms();
  }
  if(view==='rooms'){await refreshRooms();formMessage(ok===true?success:failure);}
 }catch{if(view==='rooms')formMessage(failure);}
 finally{pendingRoomActions.delete(row.id);button.disabled=false;paintPublicRooms();}
}
function roomRow(row,owned,expired=false){
 const item=document.createElement('div');item.className='room';item.id='chess-room-'+row.id;
 const info=document.createElement('div'),avatar=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small'),detail=document.createElement('small'),actions=document.createElement('div');
 const waiting=row.game_status==='waiting'&&!row.black_id&&!expired;
 const live=row.game_status==='playing'&&Boolean(row.black_id);
 const mine=row.white_id===storedSession()?.session?.user?.id;
 const displayName=row.host_name||tr('Player','بازیکن');
 title.textContent=displayName;
 avatar.className='bg-room-avatar';avatar.textContent=[...displayName][0]?.toUpperCase()||'♟';
 if(typeof row.avatar_url==='string'&&row.avatar_url.startsWith('https://')){
  const picture=document.createElement('img');picture.alt='';picture.referrerPolicy='no-referrer';
  picture.onerror=()=>picture.remove();picture.src=row.avatar_url;avatar.append(picture);
 }
 void import('../player-friends.mjs').then(({bindPlayerProfile})=>{
  for(const n of [avatar,title])bindPlayerProfile(n,()=>({userId:row.white_id,name:displayName}));
 }).catch(()=>{});
 const time=row.base_minutes?num().format(row.base_minutes)+' + '+num().format(row.increment_seconds||0):tr('Unlimited','بدون محدودیت');
 meta.className='room-meta';meta.textContent=[row.room_name,time].filter(Boolean).join(' · ');
 detail.className='room-state';detail.dataset.state=expired?'expired':live?'active':'waiting';
 detail.textContent=expired?tr('Your room expired.','مهلت اتاق تمام شد.'):live?tr('In progress','در حال بازی'):tr('Waiting for player','منتظر بازیکن');
 info.append(avatar,title,meta,detail);
 if(waiting&&row.expires_at){
  const clock=document.createElement('time');clock.dataset.chessWaitRoom=row.expires_at;
  clock.textContent=timerValue(Date.parse(row.expires_at));clock.setAttribute('aria-label',tr('Room waiting time','زمان انتظار اتاق'));
  info.append(clock);
 }
 actions.className='room-actions';
 const incoming=owned&&waiting?publicRooms?.incoming?.find(x=>x.room_id===row.id&&Date.parse(x.expires_at)>Date.now()+publicOffset):null;
 if(waiting&&owned&&mine&&!incoming)actions.append(action(tr('Change','تغییر'),()=>setRoomEdit(row.id),'secondary nardino-enter-match'));
 if(expired&&owned)actions.append(action(tr('Edit','ویرایش'),()=>setRoomEdit(row.id),'secondary'));
 if(expired&&owned)actions.append(action(tr('Re-list','ثبت دوباره'),b=>void roomAction(b,'nardino_chess_public_relist',row,tr('Room re-listed.','اتاق دوباره لیست شد.'),tr('Could not re-list. You can have only one waiting room.','اتاق دوباره لیست نشد؛ فقط یک اتاق منتظر می‌توانی داشته باشی.'))));
 if(owned&&(expired||(waiting&&mine&&!incoming)))actions.append(action(tr('Delete','حذف'),b=>{
  if(confirm(tr('Delete this room?','این اتاق حذف شود؟')))void roomAction(b,'nardino_chess_delete_waiting',row,tr('Room deleted.','اتاق حذف شد.'),tr('This room cannot be deleted.','نمی‌شود این اتاق را حذف کرد.'));
 },expired?'danger chess-expired-delete':'danger'));
 if(waiting&&!owned){
  const current=activeOutgoing();
  const ownRequest=current?.room_id===row.id?current:null;
  const otherRequest=liveUntil(row.request_pending_until)&&!ownRequest;
  const recent=publicRooms?.outgoing?.find(x=>x.room_id===row.id);
  const antiSpam=Boolean(recent&&['declined','expired','pending'].includes(recent.status)&&
    (!recent.offer_deadline||recent.offer_deadline===row.expires_at));
  if(ownRequest||otherRequest){
   const pending=action(tr('Join Request Pending','درخواست ورود در انتظار پاسخ'),()=>{});
   pending.disabled=true;actions.append(pending);
   const expiry=ownRequest?.expires_at||row.request_pending_until;
   if(expiry)info.append(requestClock(expiry));
   if(ownRequest?.request_id){
    const cancel=action(tr('Cancel','لغو'),()=>void cancelPublicRequest(ownRequest),'danger');
    cancel.dataset.chessJoinFocus='cancel';
    cancel.disabled=outgoingWrite;actions.append(cancel);
   }
  }else{
   const label=antiSpam
    ?recent.status==='declined'?tr('Request declined','درخواست رد شد'):tr('Request expired','مهلت درخواست تمام شد')
    :tr('Join','ورود');
   const join=action(label,()=>void requestPublicRoom(row));
   join.dataset.chessJoinFocus='join';join.disabled=antiSpam||outgoingWrite||Boolean(current);
   actions.append(join);
  }
 }
 if(incoming){
  const summary=document.createElement('small');summary.className='room-meta';
  summary.textContent=tr('Join request from ','درخواست ورود از طرف ')+(incoming.requester_name||tr('Player','بازیکن'));
  info.append(summary,requestClock(incoming.expires_at));
  const yes=action(tr('Accept','پذیرش'),()=>void respondPublicRoom(row,incoming.request_id,true),'secondary nardino-enter-match');
  const no=action(tr('Decline','رد درخواست'),()=>void respondPublicRoom(row,incoming.request_id,false),'danger');
  yes.disabled=no.disabled=pendingRoomActions.has(row.id);actions.append(yes,no);
 }
 if(live)actions.append(action(owned?tr('Resume game','ادامهٔ بازی'):tr('Watch','تماشا'),()=>void openRoom(row.id,{watch:!owned})));
 if(pendingRoomActions.has(row.id))for(const control of actions.children)control.disabled=true;
 item.append(info,actions);return item;
}
function updateRoomAvailability(hasCurrent,hasExpired){
 const expiredPanel=$('chess-expired-rooms'),wasExpiredOnly=expiredOnly;
 expiredOnly=hasExpired&&!hasCurrent;
 if(view==='rooms'&&expiredOnly&&(!wasExpiredOnly||expiredPanel.hidden))expiredPanel.open=true;
 expiredPanel.hidden=!hasExpired;
}
function paintPublicRooms(){
 const hasPrivate=privateInvite.hasOwnRooms?.(),hasPrivateExpired=privateInvite.hasExpiredRooms?.();
 if(!publicRooms){updateRoomAvailability(hasPrivate,hasPrivateExpired);return;}
 const now=Date.now()+publicOffset;
 const elapsed=r=>r.game_status==='waiting'&&!r.black_id&&Date.parse(r.expires_at)<=now&&!liveUntil(r.request_pending_until,now);
 const {mine,other,expired,incoming,outgoing}=publicRooms;
 const pending=mine.filter(r=>!elapsed(r)),old=[...new Map([...expired,...mine.filter(elapsed)].map(r=>[r.id,r])).values()];
 const listingTime=r=>Date.parse(r.expires_at)||Date.parse(r.created_at)||0;
 const others=other.filter(r=>r.game_status==='waiting'&&!r.black_id&&!elapsed(r)).sort((a,b)=>listingTime(a)-listingTime(b));
 const ownId=storedSession()?.session?.user?.id;
 const hasCurrent=hasPrivate||pending.some(r=>r.white_id===ownId);
 // The authenticated public listing returns expired offers only to their host.
 updateRoomAvailability(hasCurrent,hasPrivateExpired||old.length>0);
 const active=activeOutgoing(outgoing,now);
 const sig=JSON.stringify([language,pending,others,old,incoming?.filter(x=>Date.parse(x.expires_at)>now),outgoing,active,
  others.filter(x=>liveUntil(x.request_pending_until,now)).map(x=>x.id),outgoingWrite,[...pendingRoomActions]]);
 if(sig===publicSignature)return;
 publicSignature=sig;
 $('my-rooms').replaceChildren(...pending.map(r=>roomRow(r,true)));
 $('public-rooms').replaceChildren(...others.map(r=>roomRow(r,false)));
 if(active?.request_id&&!others.some(r=>r.id===active.room_id)){
  const line=document.createElement('div');line.className='room';
  const info=document.createElement('span');info.append(tr('Join Request Pending','درخواست ورود در انتظار پاسخ'),requestClock(active.expires_at));
  const cancel=action(tr('Cancel','لغو'),()=>void cancelPublicRequest(active),'danger');
  cancel.disabled=outgoingWrite;line.append(info,cancel);$('public-rooms').prepend(line);
 }
 if(lastJoinFocus&&!outgoingWrite){
  const target=$('chess-room-'+lastJoinFocus.room)?.querySelector('[data-chess-join-focus="'+lastJoinFocus.action+'"]:not(:disabled)');
  if(target){target.focus({preventScroll:true});lastJoinFocus=null;}
 }
 if(!pending.length)$('my-rooms').textContent=tr('No public rooms of yours.','اتاق عمومی نداری.');
 if(!others.length&&!active?.request_id)$('public-rooms').textContent=tr('No waiting rooms right now.','فعلاً اتاقی منتظر نیست.');
 $('chess-expired-list').replaceChildren(...old.map(r=>roomRow(r,true,true)));
 const count=pending.some(r=>r.game_status==='waiting')?1:0;
 $('chess-room-slots').textContent=num().format(count)+(language==='fa'?' از ':' / ')+num().format(1);
}
async function refreshRooms(quiet=false,preserveNotice=false){
 if(quiet&&loadingPublic)return;
 const seq=++roomListSequence;loadingPublic=true;
 if(!publicRooms&&!quiet)$('rooms-notice').textContent=tr('Connecting to online rooms…','در حال اتصال به اتاق‌های آنلاین…');
 try{
  const sent=Date.now(),rows=await request('rpc/nardino_chess_public_list',{});
  if(seq!==roomListSequence||view!=='rooms')return;
  publicOffset=(Date.parse(rows.server_time)||Date.now())-(sent+Date.now())/2;
  publicRooms={mine:rows.mine||[],other:rows.other||[],expired:rows.expired||[],incoming:rows.incoming||[],outgoing:rows.outgoing||[]};
  paintPublicRooms();
  if(new URL(location.href).searchParams.has('edit')&&!editRoom)configureRoomForm(true);
  const retry=$('refresh-rooms'),hadError=!retry.hidden;retry.hidden=true;
  if(hadError||(!quiet&&!preserveNotice))$('rooms-notice').textContent='';
  if(view==='rooms')void checkJoinResponse();
 }catch{
  if(view==='rooms'&&seq===roomListSequence&&(!quiet||!publicRooms)){
   formMessage(tr('Could not load rooms. Try again.','اتاق‌ها بارگذاری نشدند؛ دوباره تلاش کن.'));$('refresh-rooms').hidden=false;
  }
 }
 finally{if(seq===roomListSequence)loadingPublic=false;}
}
async function checkJoinResponse(){
 if(outgoingWrite)return;
 const active=activeOutgoing();
 const id=requestedRoom()||active?.room_id;
 if(!id||pendingRoomActions.has(id))return;
 if(active?.room_id===id)setRequestedRoom(id);
 const status=publicRooms.outgoing.find(x=>x.room_id===id)?.status;
 const self=storedSession()?.session?.user?.id;
 if(publicRooms.mine.some(r=>r.id===id&&r.game_status==='playing'&&r.black_id===self)){
  setRequestedRoom(null);await openRoom(id);
 }else if(status==='declined'||status==='expired'||status==='canceled'){
  setRequestedRoom(null);
  formMessage(status==='canceled'?tr('Request canceled.','درخواست لغو شد.'):status==='declined'?tr('The host declined your request.','سازندهٔ اتاق درخواستت را رد کرد.'):tr('Your join request expired.','مهلت درخواست ورود تمام شد.'));
 }
}
async function requestPublicRoom(row){
 if(view!=='rooms'||outgoingWrite||activeOutgoing()||liveUntil(row.request_pending_until))return;
 outgoingWrite=true;paintPublicRooms();
 try{
  if(!await request('rpc/nardino_chess_public_request',{p_room:row.id}))throw Error('REQUEST');
  setRequestedRoom(row.id);
  lastJoinFocus={room:row.id,action:'cancel'};
  if(view==='rooms')formMessage(tr('Join Request Pending. Waiting for the host.','درخواست ورود در انتظار پاسخ سازندهٔ اتاق است.'));
 }catch{if(view==='rooms')formMessage(tr('Request not sent. Another request may be pending, or the room is unavailable.','درخواست ارسال نشد؛ شاید درخواست دیگری در انتظار است یا اتاق در دسترس نیست.'));}
 finally{
  if(view==='rooms')await refreshRooms(false,true);
  outgoingWrite=false;paintPublicRooms();
  if(view==='rooms'&&publicRooms)void checkJoinResponse();
 }
}
async function cancelPublicRequest(ticket){
 if(view!=='rooms'||outgoingWrite||!ticket?.request_id||ticket.request_id!==activeOutgoing()?.request_id)return;
 outgoingWrite=true;paintPublicRooms();
 try{
  const canceled=await request('rpc/nardino_chess_public_cancel',{p_room:ticket.room_id,p_request:ticket.request_id});
  if(canceled){
   if(requestedRoom()===ticket.room_id)setRequestedRoom(null);
   if(publicRooms){
    const latest=publicRooms.outgoing.find(x=>x.request_id===ticket.request_id);
    if(latest)latest.status='canceled';
    const row=publicRooms.other.find(x=>x.id===ticket.room_id);
    if(row&&row.request_pending_until===ticket.expires_at)row.request_pending_until=null;
   }
   lastJoinFocus={room:ticket.room_id,action:'join'};
   if(view==='rooms')formMessage(tr('Request canceled. You can join another room.','درخواست لغو شد. می‌توانی وارد اتاق دیگری شوی.'));
  }else if(view==='rooms')formMessage(tr('This request was already resolved. Checking the room…','درخواست قبلاً تعیین تکلیف شد. وضعیت اتاق در حال بررسی است…'));
 }catch{if(view==='rooms')formMessage(tr('Could not confirm cancellation. Checking the room…','لغو تأیید نشد. وضعیت اتاق در حال بررسی است…'));}
 finally{
  if(view==='rooms')await refreshRooms(false,true);
  outgoingWrite=false;paintPublicRooms();
  if(view==='rooms'&&publicRooms)void checkJoinResponse();
 }
}
async function respondPublicRoom(row,requestId,accept){
 if(view!=='rooms'||pendingRoomActions.has(row.id))return;
 pendingRoomActions.add(row.id);paintPublicRooms();
 try{
  if(!await request('rpc/nardino_chess_public_respond',{p_room:row.id,p_accept:accept,p_request:requestId}))throw Error('RESPONSE');
  if(view!=='rooms')return;
  if(accept){await openRoom(row.id);return;}
  formMessage(tr('Request declined. Your room is still open.','درخواست رد شد؛ اتاقت هنوز باز است.'));
 }catch{if(view==='rooms')formMessage(tr('This request is no longer available.','این درخواست دیگر در دسترس نیست.'));}
 finally{
  pendingRoomActions.delete(row.id);
  if(view==='rooms')await refreshRooms(true);
  paintPublicRooms();
 }
}
async function createPublicRoom(name,minutes,increment){
 const submit=$('host-room');if(submit.disabled)return;submit.disabled=true;
 try{
  const id=await request('rpc/nardino_chess_create_v302',{p_name:name,p_public:true,p_minutes:minutes,p_increment:increment});
  if(!codePattern.test(id||''))throw Error('CREATE');
  if(view!=='rooms')return;
  hostMessage(tr('Room created. Waiting for a join request.','اتاق ساخته شد؛ منتظر درخواست ورود.'));
  showMyRooms();void refreshRooms(false,true);
 }catch(e){
  if(view==='rooms'){
   const atLimit=e.message==='PUBLIC_LIMIT';
   hostMessage(atLimit?tr('You already have a public room waiting.','یک اتاق عمومی منتظر داری.'):tr('Room could not be created. Please try again.','اتاق ساخته نشد؛ دوباره امتحان کن.'),atLimit);
   void refreshRooms(true);
  }
 }finally{submit.disabled=false;}
}
function configureRoomForm(fill){
 const id=new URL(location.href).searchParams.get('edit');
 if(fill){
  const wasEditing=editRoom!==null;
  const active=publicRooms?.mine.find(r=>r.id===id&&r.game_status==='waiting');
  const expired=publicRooms?.expired.find(r=>r.id===id)||(active&&!liveUntil(active.expires_at,Date.now()+publicOffset)&&!liveUntil(active.request_pending_until,Date.now()+publicOffset)?active:null);
  editRoom=expired?{...expired,relist:true}:active||null;
  if(editRoom){
   $('chess-visibility').querySelector('[value=public]').click();
   $('chess-private-fields').hidden=true;
   $('room-name').value=editRoom.room_name;
   const preset=$('online-clock-preset'),value=editRoom.base_minutes+','+editRoom.increment_seconds;
   if(![...preset.options].some(o=>o.value===value))preset.add(new Option(value.replace(',',' + '),value));
   preset.value=value;
  }else if(wasEditing&&!id){$('room-name').value='Chess room';$('online-clock-preset').value='10,5';}
  hostMessage(id&&!editRoom?(publicRooms?tr('This room is no longer available to change.','این اتاق دیگر قابل تغییر نیست.'):tr('Loading room…','در حال بارگذاری اتاق…')):'');
  $('host-room').disabled=Boolean(id&&!editRoom);
 }
 const editing=Boolean(id);
 $('chess-visibility').hidden=editing;$('chess-cancel-edit').hidden=!editing;
 $('chess-create-heading').textContent=editing?(editRoom?.relist?tr('Edit expired room','ویرایش اتاق منقضی‌شده'):tr('Change','تغییر')):tr('Create Room','ساخت اتاق');
 $('host-room').textContent=editing?(editRoom?.relist?tr('Save & Re-list','ذخیره و ثبت دوباره'):tr('Change','تغییر')):tr('Create Room','ساخت اتاق');
}
$('refresh-rooms').addEventListener('click',()=>{void refreshRooms();void privateInvite.loadList();});
setInterval(()=>{if(view==='rooms'&&!document.hidden)void refreshRooms(true);},2200);
setInterval(()=>{if(document.hidden)return;if(view==='play'){paintBoardWait();return;}if(view!=='rooms')return;paintPublicRooms();for(const el of document.querySelectorAll('[data-chess-wait-room]'))el.textContent=timerValue(Date.parse(el.dataset.chessWaitRoom));for(const el of document.querySelectorAll('[data-chess-wait-request]'))el.textContent=num().format(remainingRequest(el.dataset.chessWaitRequest))+tr(' s',' ثانیه');},500);
$('chess-cancel-edit').addEventListener('click',()=>setRoomEdit(null));
$('chess-show-own').addEventListener('click',()=>{showMyRooms();$('chess-my-column').querySelector('summary').focus();});
$('host-form').addEventListener('submit',async e=>{
 e.preventDefault();if(view!=='rooms')return;const name=$('room-name').value.trim(),[minutes,increment]=$('online-clock-preset').value.split(',').map(Number);
 if(!name)return;
 if(new URL(location.href).searchParams.has('edit')){
  const row=editRoom,submit=$('host-room');if(!row||submit.disabled)return;submit.disabled=true;
  try{
   let ok,oldRemoved=true;
   if(row.relist){
    if(row.room_name===name&&row.base_minutes===minutes&&row.increment_seconds===increment){
     ok=await request('rpc/nardino_chess_public_relist',{p_room:row.id});
    }else{
     const id=await request('rpc/nardino_chess_create_v302',{p_name:name,p_public:true,p_minutes:minutes,p_increment:increment});
     ok=codePattern.test(id||'');
     if(ok){try{oldRemoved=await request('rpc/nardino_chess_delete_waiting',{p_room:row.id})===true;}catch{oldRemoved=false;}}
    }
   }else ok=await request('rpc/nardino_chess_public_change',{p_room:row.id,p_name:name,p_minutes:minutes,p_increment:increment});
   if(view!=='rooms'||editRoom!==row)return;
   if(!ok)throw Error('CHANGE_ROOM');
   setRoomEdit(null);
   hostMessage(!row.relist?tr('Room updated.','اتاق به‌روز شد.'):oldRemoved?tr('Room re-listed.','اتاق دوباره ثبت شد.'):tr('Room re-listed. The old copy is still in Expired.','اتاق دوباره ثبت شد؛ نسخهٔ قبلی هنوز در منقضی‌شده‌هاست.'));
   showMyRooms();void refreshRooms(false,true);
  }catch(e){if(view==='rooms'&&editRoom===row){
   const limited=/PUBLIC_LIMIT/.test(e.message);
   hostMessage(limited?tr('You already have a public room waiting.','یک اتاق عمومی منتظر داری.'):row.relist?tr('Could not re-list this room. The expired room was kept.','اتاق دوباره ثبت نشد؛ نسخهٔ منقضی‌شده دست‌نخورده است.'):tr('Could not change this room. It may have expired.','اتاق تغییر نکرد؛ شاید مهلتش گذشته باشد.'));
  }}
  finally{if(editRoom===row)submit.disabled=false;}
  return;
 }
 if(privateInvite.options())void privateInvite.create(name,minutes,increment);
 else void createPublicRoom(name,minutes,increment);
});
async function copyLink(watch){if(!room||room.watch)return;const url=routeURL('play',watch?{watch:room.watchToken}:{room:room.id});try{await navigator.clipboard.writeText(url.href);notice.textContent=tr('Link copied','لینک کپی شد');}catch{notice.textContent=url.href;}}
$('copy-room').addEventListener('click',()=>void copyLink(false));$('copy-watch').addEventListener('click',()=>void copyLink(true));
function startClock(minutes,increment){clock={minutes,increment:increment*1000,left:{w:minutes*60000,b:minutes*60000},turn:game.turn(),anchor:Date.now(),awaiting:false,stopped:false};clockExpired=false;localWinner=null;persist();}
function localLeft(c){return Math.max(0,clock.left[c]-(clock.turn===c&&!clock.stopped?Math.max(0,Date.now()-clock.anchor):0));}
function freezeLocal(){if(clock&&!clock.stopped){clock.left[clock.turn]=localLeft(clock.turn);clock.stopped=true;}}
function expireLocal(){if(clockExpired||!clock)return;clock.left[clock.turn]=0;clockExpired=true;localWinner=clock.turn==='w'?'b':'w';clock.stopped=true;recordEligible=true;persist();render();}
function pressLocal(c,automatic=false){if(!clock||clockExpired||clock.stopped||clock.turn!==c||!clock.awaiting||(!automatic&&mode!=='local'&&c!=='w'))return;const remaining=localLeft(c);if(remaining<=0){expireLocal();return;}clock.left[c]=remaining+clock.increment;clock.turn=c==='w'?'b':'w';clock.anchor=Date.now();clock.awaiting=false;persist();if(automatic){if(!moveFeedback())playMoveSound();}else if(!game.isCheck())playMoveSound();render();if(!automatic)void think();}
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
const privateInvite=createPrivateInvitationUI({request,$,tr,go,openRoom,routeURL,activeView:()=>view,forgetOpponent,onOwnRooms:paintPublicRooms,onCreated:()=>{hostMessage(tr('Private room created. Open Invite Opponent in My Rooms.','اتاق خصوصی ساخته شد؛ از اتاق‌های من دعوت حریف رو باز کن.'));showMyRooms();},replaceInvite:id=>{
 forgetOpponent();
 history.replaceState({nardinoChess:true,view:'invite'},'',routeURL('invite',{invite:id}));display('invite');
}});
translate();restoreRoute();

