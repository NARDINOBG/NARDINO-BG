import {gameSound,installGameAudio} from './audio-settings.mjs?v=sound-menu-1';
import {bindPlayerProfile,recordPlayerGame} from './player-friends.mjs';
import {entryControls} from './poker-entry.mjs';
import {pokerTurn,flyFold} from './poker-turn.mjs';
import {placeSeat,dealerView,flyChips,profileClock,portrait} from './poker-presentation.mjs';
import {origin,key} from './nardino-auth-config.mjs';
import {face} from './card-face.mjs';
import {l,element,action,row} from './practice-ui.mjs';
import {suits} from './rules.mjs';
import {collectTrick,presentHandScore} from './trick-presentation.mjs?v=recorded-foley';
import {createTrickOnlineChat} from './trick-online-chat.mjs?v=306';

const page=location.pathname.split('/').pop();
const kind=page.replace('.html','').replace('poker-table','poker');
if(kind==='poker'||kind==='blackjack')installGameAudio();
const bounds={poker:2,blackjack:1,hokm:4,shalam:4};
const trickGame=kind==='hokm'||kind==='shalam';
let trickChat=null, onlinePiles=[0,0], lastTrickSettled='';
const trickSignature=trick=>(trick??[]).map(entry=>entry.seat+':'+entry.card?.id).join(',');
const phases={
 entry:['Hand entry','ورودی دست'],complete:['Table complete','پایان میز'],
 bet:['Place bets','ثبت شرط‌ها'],bid:['Bidding','مزایده'],trump:['Choose trump','انتخاب حکم'],
 exchange:['Exchange cards','تعویض ورق'],play:['In play','در حال بازی'],street:['Dealing','پخش ورق'],
 showdown:['Showdown','رو کردن دست‌ها'],dealer:['Dealer’s turn','نوبت دیلر'],
 result:['Hand complete','پایان دست'],done:['Hand complete','پایان دست'],
 'hand-over':['Hand complete','پایان دست'],'match-over':['Match complete','پایان مسابقه']
};
const host=document.querySelector('main');
const parameters=new URLSearchParams(location.search);
const pokerMode=parameters.get('mode');
let invite=parameters.get('room');
const settings=row('room-options'), privateArea=row('private-area');
privateArea.hidden=true;
const sessionKey='nardino-staging-account';
const pokerRules={hands:20,buyIn:500,entry:5,bet:10};
let publicTables=null,animatedResult=null;
let recordedGameRoom;
let room,error='',busy=false,poll,selected=new Set(),trump=null;
const source=()=>host.querySelector(kind==='poker'?'#pokerGame':'.table-workspace:not(.private-area)');
source().after(privateArea);
function sessionStorageFor(){
 return localStorage.getItem(sessionKey)?localStorage:sessionStorage;
}
function currentSession(){try{return JSON.parse(sessionStorageFor().getItem(sessionKey));}catch{return null;}}
let refresh;
async function token(){
 const session=currentSession();
 if(!session)throw new Error(l('Sign in and verify your email to play privately.','برای بازی خصوصی وارد شو و ایمیلت را تأیید کن.'));
 if(session.expires_at>Date.now()/1000+45)return session.access_token;
 if(!refresh)refresh=(async()=>{
  const storage=sessionStorageFor();
  const res=await fetch(origin+'/auth/v1/token?grant_type=refresh_token',{method:'POST',
   headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:session.refresh_token})});
  if(!res.ok)throw new Error(l('Sign in again.','دوباره وارد شو.'));
  const value=await res.json();storage.setItem(sessionKey,JSON.stringify(value));return value.access_token;
 })().finally(()=>{refresh=null;});
 return refresh;
}
function gameUrl(id){
 const url=new URL(location.href);url.searchParams.set('room',id);url.hash='';
 return url;
}
function accountLink(){
 const link=element('a',l('Sign in or register','ورود یا ثبت‌نام'));
 const next=new URL('./account.html',location.href);
 next.searchParams.set('return',location.pathname+location.search+location.hash);
 link.href=next.href;return link;
}
function syncRoomSounds(old,fresh,op,move){
 if(!old?.game||!fresh.game||old.room!==fresh.room||old.version===fresh.version||!['poker','blackjack'].includes(kind))return;
 if(localStorage.getItem('nardino-hokm-muted')==='true')return;
 const a=old.game,b=fresh.game;
 if(b.phase==='result'&&a.phase!=='result')gameSound('chipCollect');
 const cards=g=>JSON.stringify((g.board??g.dealer??[]).map(card=>card?.id??card?.rank??null));
 const ids=list=>(list??[]).map(card=>card?.id??card?.rank??null);
 const viewerCards=g=>{
  const player=g.players?.[fresh.you];
  return JSON.stringify(player?.cards?ids(player.cards):(player?.hands??[]).map(hand=>ids(hand.cards)));
 };
 if(cards(a)!==cards(b)||viewerCards(a)!==viewerCards(b))gameSound('cards');
 let action=op==='move'?move?.type:null;
 if(action&&kind==='poker'&&b.players?.[fresh.you]?.last==='allin')action='allin';
 if(!action&&kind==='poker'){
  const seat=a.turn;
  if(Number.isInteger(seat)&&b.players?.[seat]?.last!==a.players?.[seat]?.last)action=b.players?.[seat]?.last;
 }
 const key=({check:'pokerCheck',fold:'pokerFold',allin:'chipAllIn',raise:'chipPlace',call:'chipPlace',bet:'chipPlace',double:'chipPlace',split:'chipPlace'})[action];
 if(key)gameSound(key);
}
async function roomAction(op,extra={},quiet=false){
 if(busy&&trickGame&&(op==='chat'||op.startsWith('voice_'))){
  const until=Date.now()+2400;
  while(busy&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,60));
 }
 if(busy)return null;
 busy=true;
 const previousVersion=room?.version;
 const foldedCards=op==='move'&&extra.move?.type==='fold'?room?.game?.players?.[room.you]?.cards:null;
 try{
  const res=await fetch(origin+'/functions/v1/nardino-card-room',{method:'POST',
   headers:{apikey:key,Authorization:'Bearer '+await token(),'Content-Type':'application/json'},
   body:JSON.stringify({op,room:invite,kind,...(trickGame&&trickChat?.cursor!==undefined?{voiceAfter:trickChat.cursor}:{}),...extra})});
  const body=await res.json();
  if(!res.ok){
   const message=body.error??body.message;
   throw new Error(message==='NARDINO_ONLINE_MATCH_ACTIVE'
    ?l('A player is already in an online match. Finish that match before starting another.',
       'یکی از بازیکنان در مسابقهٔ آنلاین دیگری است. برای شروع مسابقهٔ بعدی، اول آن بازی را تمام کنید.')
    :message??'Room unavailable');
  }
  if(op==='list'){
   if(JSON.stringify(publicTables)!==JSON.stringify(body)||error){publicTables=body;error='';paint();}
   return;
  }
  if(op==='leave'||body.left){trickChat?.dispose();trickChat=null;room=null;const url=new URL(location.href);url.searchParams.delete('room');location.assign(url.href);return;}
  if(body.kind!==kind)throw new Error(l('Open the original link for this game.','لینک اصلی این بازی را باز کن.'));
  const withoutVoice=state=>{if(!state)return state;const {voice,...rest}=state;return rest;};
  const changed=!room||JSON.stringify(trickGame?withoutVoice(room):room)!==JSON.stringify(trickGame?withoutVoice(body):body)||error;
  let completedTrick=null, scoreSide=null;
  if(trickGame&&room?.room===body.room&&room.game&&body.game&&previousVersion!==body.version){
   const a=room.game,b=body.game;
   const signature=list=>JSON.stringify((list??[]).map(entry=>[entry.seat,entry.card?.id]));
   const played=state=>signature(state.trick?.length?state.trick:state.last);
   if(played(a)!==played(b)&&(b.trick?.length||b.last?.length))document.dispatchEvent(new Event('trick-room-card-played'));
   if(!b.trick?.length&&b.last?.length===4&&signature(a.last)!==signature(b.last)){
    const side=a.tricks&&b.tricks?b.tricks.findIndex((n,i)=>n>a.tricks[i]):a.capture&&b.capture?b.capture.findIndex((n,i)=>n>a.capture[i]):-1;
    const winner=Number.isInteger(b.lastWinner)?b.lastWinner%2:side;
    if(winner===0||winner===1){
     completedTrick=winner;
     if(b.tricks)onlinePiles=b.tricks.slice();
     else if(b.collect)onlinePiles=b.collect.slice();
     else onlinePiles[winner]++;
     if(a.scores&&b.scores&&a.scores.some((n,i)=>n!==b.scores[i])){
      scoreSide=kind==='hokm'?winner:
       Number.isInteger(b.bidder)&&b.capture? (b.capture[b.bidder%2]>=b.bid?b.bidder%2:1-b.bidder%2):winner;
     }
    }
   }else if(b.phase!==a.phase&&['bid','trump','exchange'].includes(b.phase)){onlinePiles=[0,0];lastTrickSettled='';}
  }else if(trickGame&&room?.room!==body.room){
   lastTrickSettled='';
   onlinePiles=(body.game?.tricks??body.game?.collect??[0,0]).slice();
  }
  try{syncRoomSounds(room,body,op,extra.move);}catch{}
  room=body;invite=body.room;error='';
  if(body.game&&body.you>=0&&recordedGameRoom!==body.room){
   recordedGameRoom=body.room;
   void recordPlayerGame('cards',body.room).catch(()=>{recordedGameRoom=null;});
  }
  if(op==='join'||op==='create'||op==='move')selected=new Set();
  if(changed&&!(op==='state'&&previousVersion===body.version&&privateArea.querySelector('.poker-turn:focus-within,.turn-dial:not([hidden])'))){
   history.replaceState(null,'',gameUrl(invite));const before=room.game?.scores&&scoreSide!==null?[...privateArea.querySelectorAll('[data-trick-score]')].map(n=>[n.dataset.trickScore,n.textContent]):[];paint();
   for(const [side,label] of before){const score=privateArea.querySelector('[data-trick-score="'+side+'"]');if(score){score.dataset.priorScore=label;score.textContent=label;}}
   if(completedTrick!==null){
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
     const pile=privateArea.querySelector('[data-trick-pile="'+completedTrick+'"]');
     if(pile?.lastElementChild)pile.lastElementChild.style.visibility='hidden';
    }
    presentOnlineTrick(completedTrick,scoreSide);
   }
   if(foldedCards){
    const felt=privateArea.querySelector('.poker-felt');
    flyFold(felt,foldedCards,felt.querySelector('[data-room-seat="'+room.you+'"]'));
   }
  }
  if(trickGame)trickChat?.update(body);
  return body;
 }catch(reason){
  if(!quiet||!error){error=reason.message;paint();}
  return null;
 }finally{busy=false;}
}
function startPoll(){
 clearInterval(poll);
 poll=setInterval(()=>{if(document.visibilityState==='hidden')return;
  if(room&&!trickChat?.voicePending)roomAction('state',{},true);},1600);
}
function rulesText(rules){
 const {hands,buyIn,entry,bet}=rules??{hands:20,buyIn:500,entry:5,bet:10};
 return l('Hands ','دست‌ها ')+hands+' · '+l('Buy-in ','موجودی ورود ')+buyIn+' · '+
  l('Hand entry ','ورودی دست ')+entry+' · '+l('Minimum bet ','حداقل شرط ')+bet;
}
function modePicker(){
 const publicFormOpen=Boolean(settings.querySelector('details[open]'));
 const config=row('room-poker-config');
 if(kind==='poker'&&!invite){
  for(const [id,en,fa,min,max] of [['hands','Hands','تعداد دست',1,100],['buyIn','Buy-in chips','چیپ ورود',3,10000],
   ['entry','Hand entry','ورودی هر دست',1,10000],['bet','Minimum bet','حداقل شرط',2,10000]]){
   const label=element('label',l(en,fa));
   const input=element('input');Object.assign(input,{type:'number',min,max,step:1,value:pokerRules[id],required:true});
   input.oninput=()=>{pokerRules[id]=input.valueAsNumber;};label.append(input);config.append(label);
  }
 }
 const create=visibility=>{
  if(kind==='blackjack'&&!currentSession()){
   location.assign(accountLink().href);return;
  }
  const size=kind==='poker'?(visibility==='public'||parameters.get('seats')==='9'?9:2):kind==='blackjack'?7:4;
  if(kind==='poker'){
   const invalid=[...config.querySelectorAll('input')].find(input=>!input.validity.valid);
   if(invalid){invalid.reportValidity();return;}
   if(pokerRules.buyIn<pokerRules.entry+pokerRules.bet){
    error=l('Buy-in must cover the hand entry and minimum bet.','چیپ ورود باید ورودی دست و حداقل شرط را پوشش دهد.');paint();return;
   }
  }
  roomAction('create',{size,visibility,rules:kind==='poker'?pokerRules:undefined,mode:host.querySelector('#gameMode')?.value});
 };
 const aside=row('room-settings',element('h3',invite?l('Invited room','اتاق دعوت‌شده'):l('Private game','بازی خصوصی')));
 if(invite){
  aside.append(currentSession()?action(l('Join invited room','ورود به اتاق دعوت‌شده'),()=>roomAction('join')):accountLink());
 }else if(kind!=='poker'||pokerMode==='private'){
  if(kind==='poker')aside.append(config);
  aside.append(action(l('Create private room','ساخت اتاق خصوصی'),()=>create('private')));
 }
 if(!invite&&(kind!=='poker'||pokerMode==='public')){
  const publicSection=row('room-settings',element('h3',l('Public rooms','اتاق‌های عمومی')));
  if(kind==='poker'){
   aside.replaceChildren();
   const createSettings=element('details');createSettings.open=publicFormOpen;
   createSettings.append(element('summary',l('Create public room','ساخت اتاق عمومی')),config,
    action(l('Create table','ساخت میز'),()=>create('public')));
   publicSection.append(createSettings);
  }
  publicSection.append(action(l('Browse / refresh','نمایش یا تازه‌سازی'),()=>roomAction('list')));
  if(kind!=='poker')publicSection.append(action(l('Create public room','ساخت اتاق عمومی'),()=>create('public')));
  if(publicTables?.length===0)publicSection.append(element('p',l('No public tables yet','هنوز میز عمومی ساخته نشده')));
  for(const entry of publicTables??[]){
   const full=entry.count>=entry.size;
   const stake=kind==='poker'?rulesText(entry.rules):kind==='blackjack'?l('Minimum 5','حداقل ۵'):'';
   publicSection.append(row('public-room-row',bindPlayerProfile(element('strong',entry.host+' · '+entry.count+'/'+entry.size),()=>({playerKey:entry.host,name:entry.host,game:'cards'})),
    element('span',stake),action(full?l('Table full','میز پر است'):l('Take a seat','نشستن'),()=>roomAction('join',{room:entry.id}),full)));
  }
  aside.append(publicSection);
 }
 if(error){const notice=element('p',error);notice.setAttribute('role','status');aside.append(notice,accountLink());}
 settings.replaceChildren(aside);
}
function cards(list,choose){
 return row('poker-hole',...list.map(card=>{
  const holder=row('poker-card');
  if(!card){holder.classList.add('back');holder.textContent='✦';return holder;}
  const button=face(card);
  button.tabIndex=choose?0:-1;button.disabled=!choose?.available(card);
  if(choose)button.onclick=()=>choose.tap(card);
  if(selected.has(card.id)&&choose)button.classList.add('room-selected');
  holder.append(button);return holder;
 }));
}
function chip(name){
 return row('poker-chip-sum',element('i','','poker-chip'),element('span',String(name)));
}
function community(stage,game){
 if(!game)return;
 if(kind==='poker'){
  stage.append(cards(game.board),row('poker-pot',element('strong',l('Pot','پات')),chip(game.pot)));
  for(const award of game.awards??[]){
   stage.append(element('p',award.amount+' · '+award.seats.map(seat=>room.players[seat]?.name).join(', ')));
  }
 }else if(kind==='blackjack'){
  stage.append(element('strong',l('Dealer','دیلر')),cards(game.dealer));
 }else{
  if(game.trump)stage.append(element('strong',l('Trump ','حکم ')+game.trump));
  if(game.bid>95)stage.append(element('span',l('Bid ','پیشنهاد ')+game.bid));
  const entries=game.trick.length?game.trick:game.last;
  const played=cards(entries.map(entry=>entry.card));
  played.classList.add('trick-room-drop');
  if(!game.trick.length&&lastTrickSettled&&trickSignature(game.last)===lastTrickSettled)played.style.visibility='hidden';
  for(const [index,entry] of entries.entries()){
   played.children[index].classList.add('played'+((entry.seat-room.you+4)%4));
  }
  stage.append(played);
  if(game.scores&&!trickGame)stage.append(element('span',game.scores.join(' · ')));
  if(game.capture)stage.append(element('span',game.capture.join(' / ')));
 }
}
function seatView(member,seat,game,size){
 const active=game?.turn===seat&&['play','trump','bid','exchange'].includes(game.phase);
 const position=(seat-room.you+size)%size;
 const angle=2*Math.PI*position/size;
 const node=row('poker-seat private-seat'+(active?' is-turn':'')+(game?.players?.[seat]?.folded?' is-folded':''));
 node.style.left=(50-39*Math.sin(angle))+'%';
 node.style.top=(50+38*Math.cos(angle))+'%';
 if(member&&!member.left){
  const avatar=element('span',member.name[0].toUpperCase(),'avatar'+(member.online&&(!game||kind!=='poker'||(game.players[seat]?.inHand||game.players[seat]?.entryChoice==='accept'))?' room-online':''));
  if(member.avatar&&member.avatar.startsWith('https://')){
   const img=element('img');img.src=member.avatar;img.referrerPolicy='no-referrer';img.alt='';
   img.onerror=()=>img.remove();avatar.append(img);
  }else if(['hokm','shalam'].includes(kind)){
   avatar.append(portrait(2+seat%4));
  }
  const clock=kind==='poker'?(active?game.turnDeadline:seat===room.you?game?.entry?.deadline:null):null;
  const profile=()=>({playerKey:member.id||member.name,name:member.name,game:'cards'});
  node.append(profileClock(bindPlayerProfile(avatar,profile),clock),bindPlayerProfile(element('strong',member.name),profile),element('span','#'+member.id));
  const player=game?.players?.[seat];
  if(kind==='poker'&&!player&&game)node.append(element('span',l('Next hand','دست بعد')));
  if(kind==='poker'&&player){
   if(game.phase==='result')node.classList.add(player.won?'is-winner':'is-loser');
   if(player.rank){
    const names=[['High card','ورق بالا'],['One pair','یک جفت'],['Two pair','دو جفت'],['Three of a kind','سه‌تایی'],['Straight','استریت'],['Flush','فلاش'],['Full house','فول‌هاوس'],['Four of a kind','چهارتایی'],['Straight flush','استریت فلاش']];
    node.append(element('span',l(...names[player.rank[0]]),'poker-seat-status'));
   }
   node.append(chip(player.stack));
   if(player.bet)node.append(chip(player.bet));
   if(game.button===seat){
    const marker=element('span','D','poker-dealer-tag');marker.title=l('Dealer button','دکمهٔ دیلر');
    node.querySelector('strong').append(marker);
   }
   if(player.cards.length&&!player.folded)node.append(cards(player.cards));
   if(player.won)node.append(element('strong','+'+player.won,'poker-won'));
  }
  if(kind==='blackjack'&&player){
   node.append(chip(player.credits));
   if(player.bet)node.append(chip(player.bet));
   if(seat!==room.you)node.append(...player.hands.map(hand=>cards(hand.cards)));
  }
  if(game?.counts&&seat!==room.you&&game.counts[seat])node.append(element('span',game.counts[seat]+' '+l('cards','ورق')));
 }else node.append(element('span',l('Open seat','صندلی خالی')));
 return node;
}
const move=(type,data={})=>roomAction('move',{version:room.version,move:{type,...data}});
function chipsInput(min,max,submitLabel,submit,step=1){
 const number=element('input');number.type='number';number.min=min;number.max=max;number.step=step;
 number.value=min;number.inputMode='numeric';number.setAttribute('aria-label',submitLabel);
 return row('room-number',number,action(submitLabel,()=>{if(number.checkValidity())submit(number.valueAsNumber);}));
}
function playOptions(game){
 const options=row('poker-actions');
 const acting=game.turn===room.you;
 if(kind==='blackjack'){
  const player=game.players[room.you];
  if(game.phase==='bet'&&player.bet===null&&player.credits>=5){
   options.append(chipsInput(5,Math.floor(player.credits),l('Place bet','ثبت شرط'),amount=>move('bet',{amount})));
  }
  if(game.phase==='play'&&acting){
   const hand=player.hands[player.active];
   const value=card=>card.rank==='A'?11:Math.min(10,card.value+2);
   options.append(...[['hit','Hit','ورق بگیر'],['stand','Stand','بایست'],
    ['double','Double','دو برابر'],['split','Split','تقسیم']].map(([id,en,fa])=>
    action(l(en,fa),()=>move(id),id==='split'?(player.hands.length!==1||hand.cards.length!==2||
     value(hand.cards[0])!==value(hand.cards[1])||player.credits<hand.bet):id==='double'&&(hand.cards.length!==2||player.credits<hand.bet))));
  }
 }else if(acting){
  if(game.phase==='trump'||game.phase==='exchange'){
   options.append(...suits.map(suit=>action((trump===suit?'✓ ':'')+suit,()=>{
    if(game.phase==='trump')move('trump',{trump:suit});
    else{trump=suit;paint();}
   })));
   if(game.phase==='exchange')options.append(action(l('Exchange four cards','تعویض چهار ورق'),()=>
    move('exchange',{trump,cards:[...selected]}),selected.size!==4||!trump));
  }
  if(game.phase==='bid'){
   const select=element('select');select.setAttribute('aria-label',l('Bid amount','مبلغ پیشنهاد'));
   for(let bid=game.bid+5;bid<=165;bid+=5){
    const option=element('option',String(bid));option.value=bid;select.append(option);
   }
   options.append(select,action(l('Bid','پیشنهاد'),()=>move('bid',{amount:Number(select.value)})),
    action(l('Pass','پاس'),()=>move('pass')));
  }
 }
 return options;
}
function presentOnlineTrick(side,scoreSide){
 const cards=privateArea.querySelector('.trick-room-drop');
 const box=privateArea.querySelector('[data-trick-pile="'+side+'"]');
 if(!cards||!box)return;
 const marker=box.lastElementChild;
 setTimeout(()=>{
  if(!cards.isConnected)return;
  document.dispatchEvent(new Event('trick-room-card-collected'));
  const duration=collectTrick([...cards.children],marker??box);
  setTimeout(()=>{
   if(!cards.isConnected)return;
   lastTrickSettled=trickSignature(room.game?.last);
   cards.style.visibility='hidden';
   marker?.style.removeProperty('visibility');
   if(scoreSide===null)return;
   const piles=[0,1].map(i=>privateArea.querySelectorAll('[data-trick-pile="'+i+'"] .back'));
   const scores=[0,1].map(i=>privateArea.querySelector('[data-trick-score="'+i+'"]'));
   for(const chip of scores){if(chip?.dataset.priorScore){chip.textContent=chip.dataset.priorScore;}}
   document.dispatchEvent(new Event('trick-room-hand-points'));
   const travel=presentHandScore(piles,scores,[scoreSide]);
   onlinePiles=[0,0];
   setTimeout(()=>{if(cards.isConnected)paint();},travel);
  },duration);
 },400);
}
function paint(){
 modePicker();
 if(!room)return;
 source().hidden=true;privateArea.hidden=false;
 const game=room.game;
 const stage=row('poker-stage');
 community(stage,game);
 const capacity=room.size;
 const members=room.players.map((member,index)=>({member,index})).filter(({member})=>!member.left);
 const ownIndex=members.findIndex(({index})=>index===room.you);
 const trickRoom=['hokm','shalam'].includes(kind);
 const felt=row('poker-felt poker-nine private-felt'+(trickRoom?' trick-room-felt':''),stage,...Array.from({length:capacity},(_,slot)=>{
  const {member,index}=members[slot]??{index:room.players.length+slot};
  const seat=seatView(member,index,game,capacity);
  seat.dataset.roomSeat=index;
  return seat;
 }));
 if(kind==='poker'){
  felt.classList.add('poker-oval');
  felt.append(dealerView(parseInt(room.room[0],16)%2));
  const turn=game?.entry?entryControls(game.entry,choice=>choice==='leave'?roomAction('leave'):move(choice),room.size>2):pokerTurn(game?.options,(type,amount)=>{
   if(busy)return;
   felt.querySelector('.poker-turn')?.remove();
   move(type,{amount});
  },!game?.target,room.rules?.bet,game?.turnDeadline);
  if(turn)felt.append(turn);
  for(const [index,node] of [...felt.querySelectorAll('.private-seat')].entries())placeSeat(node,(index-ownIndex+capacity)%capacity,capacity);
 }
 felt.dataset.face='nard';felt.dataset.back='ruby';
 if(trickRoom)for(const key of ['theme','face','back']){
  felt.dataset[key]=document.querySelector('[name='+key+']:checked')?.value??felt.dataset[key]??'traditional';
 }
 if(trickRoom&&game){
  const own=Math.max(0,room.you)%2;
  for(let side=0;side<2;side++){
   const pile=row('online-trick-pile '+(side===own?'near':'right'));
   pile.dataset.trickPile=side;
   for(let n=0;n<Math.min(7,onlinePiles[side]);n++)pile.append(element('i','✦','back'));
   felt.append(pile);
  }
 }
 const table=row('poker-play-area',felt);
 if(trickRoom)Object.assign(table.dataset,felt.dataset);
 if(game){
  const hand=game.hand;
  if(hand){
   table.classList.add('trick-room-hand');
   const choosing=game.turn===room.you&&['exchange','play'].includes(game.phase)&&['hokm','shalam'].includes(kind);
   table.append(cards(hand,choosing?{
    available:card=>game.phase==='exchange'?(selected.size<4||selected.has(card.id)):game.legal.includes(card.id),
    tap:card=>{
     if(game.phase==='play')move('card',{card:card.id});
     else{if(selected.has(card.id))selected.delete(card.id);else selected.add(card.id);paint();}
    }
   }:null));
  }
  if(kind==='blackjack'){
   table.append(...game.players[room.you].hands.map(hand=>row('private-bj-hand',cards(hand.cards),
    element('p',hand.total+' · '+l('Bet ','شرط ')+hand.bet+(hand.result?' · '+hand.result+' · '+hand.returned:'')))));
  }
 }
 const seated=room.players.filter(player=>player.online).length;
 const status=element('p',game?
  [game.turn==null?'':room.players[game.turn]?.name,l(...(phases[game.phase]??[game.phase,game.phase]))].filter(Boolean).join(' · '):
  l('Seated ','نشسته ')+room.players.length+'/'+room.size+' · '+l('Online ','آنلاین ')+seated,'poker-status');
 status.setAttribute('role','status');
 if(trickRoom){
  const points=game?.scores??[0,0], team=Math.max(0,room.you)%2;
  const mine=element('span',l('Your team','تیم شما')+' · '+points[team]);
  const theirs=element('span',l('Opponents','حریفان')+' · '+points[1-team]);
  mine.dataset.trickScore=team;theirs.dataset.trickScore=1-team;
  table.prepend(row('practice-score trick-room-score',mine,theirs));
  felt.after(status);
 }else table.prepend(status);
 const side=row('table-options',element('h2',room.visibility==='public'?l('Public room','اتاق عمومی'):l('Private game','بازی خصوصی')));
 if(kind==='poker')side.append(element('p',l('Hand ','دست ')+(game?.round??0)+' / '+(room.rules?.hands??20)));
 const link=element('input');link.type='url';link.readOnly=true;link.value=gameUrl(invite).href;
 link.setAttribute('aria-label',l('Invitation link','لینک دعوت'));
 const copy=action(l('Copy invite link','کپی لینک دعوت'),async()=>{
  try{await navigator.clipboard.writeText(link.value);copy.textContent=l('Copied','کپی شد');}
  catch{link.focus();link.select();}
 });
 const back=action(l('Back to system table','بازگشت به بازی با سیستم'),()=>roomAction('leave'));
 side.append(link,copy);
 if(kind!=='poker')side.append(back);
 if(room.visibility==='private'){
  const friends=element('details');
  friends.append(element('summary',l('Friends','دوستان')));
  const menu=element('select');menu.setAttribute('aria-label',l('Choose friend','انتخاب دوست'));
  const session=currentSession();
  if(session?.access_token)void (async()=>{
   const response=await fetch(origin+'/rest/v1/rpc/nardino_friend_inbox',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'}).catch(()=>null);
   if(response?.ok){for(const friend of (await response.json()).filter(item=>item.status==='accepted')){const option=element('option',friend.username);option.value=friend.username;menu.append(option);}}
  })();
  friends.append(menu,action(l('Share invite','اشتراک دعوت'),async()=>{
   const text=menu.value?menu.value+' · NARDINO':'NARDINO';
   if(navigator.share){try{await navigator.share({text,url:link.value});}catch{}}
   else copy.click();
  }));
  side.append(friends);
 }
 const finished=!game||['complete','result','done','hand-over','match-over'].includes(game.phase);
 if(kind!=='poker')side.append(action(l('Leave seat','ترک صندلی'),()=>roomAction('leave'),!finished));
 const messages=row('room-chat-log',...(room.messages??[]).map(message=>element('p',message.name+' · '+message.text)));
 const quickChat=row('table-quick-chat',...['👋','👍','😂','👏','🍀','Thanks','Good luck'].map(value=>action(value,()=>roomAction('chat',{text:value}))));
 if(!trickRoom)side.append(element('h3',l('Table reactions','واکنش‌های میز')),messages,quickChat);
 else {
  const soundControl=document.getElementById('tableSound');
  const toggle=action(soundControl?.textContent||'🔊',()=>{soundControl?.click();syncSound();});
  toggle.className='room-game-sound';toggle.setAttribute('aria-label',l('Game sounds','صدای بازی'));
  function syncSound(){toggle.textContent=soundControl?.textContent||'🔊';toggle.setAttribute('aria-pressed',soundControl?.getAttribute('aria-pressed')||'true');}
  syncSound();side.prepend(row('trick-game-settings',row('',element('strong',l('Game sounds','صدای بازی')),element('small',l('Cards and game alerts','صدای ورق و اعلان‌های بازی'))),toggle));
  const appearance=row('trick-online-appearance');
  for(const [key,en,fa] of [['theme','Table color','رنگ زمینه'],['back','Card back','طرح پشت ورق'],['face','Card face','طرح روی ورق']]){
   const control=element('select');control.setAttribute('aria-label',l(en,fa));
   for(const radio of document.querySelectorAll('#setup [name="'+key+'"]')){
    const option=element('option',radio.closest('label')?.textContent.trim()||radio.value);
    option.value=radio.value;option.selected=radio.checked;option.disabled=radio.disabled;control.append(option);
   }
   control.onchange=()=>{const radio=document.querySelector('#setup [name="'+key+'"][value="'+control.value+'"]');if(radio){radio.checked=true;radio.dispatchEvent(new Event('change',{bubbles:true}));paint();}};
   appearance.append(row('trick-online-setting',element('span',l(en,fa)),control));
  }
  side.append(appearance);
 }
 if(error)side.append(element('p',error));
 if(room.you===0&&!game&&room.players.length>=3){
  const choices=room.players.slice(1).map((member,index)=>{
   const control=element('option',member.name);control.value=index+1;return control;
  });
  const partner=element('select');partner.setAttribute('aria-label',l('Select seat opposite you','انتخاب صندلی روبه‌رو'));
  partner.append(...choices);
  if(['hokm','shalam'].includes(kind))side.append(partner,
   action(l('Set partner','انتخاب یار'),()=>roomAction('seat',{from:Number(partner.value),to:2})));
 }
 if((kind!=='poker'||room.visibility!=='public')&&room.you===room.players.findIndex(player=>!player.left)&&room.players.filter(player=>!player.left).length>=bounds[kind]&&(!game||kind!=='poker'&&['result','done','hand-over','match-over'].includes(game.phase))){
  const start=action(game?l('Next hand','دست بعد'):l('Start game','شروع بازی'),()=>roomAction('start'));
  if(kind==='poker')felt.append(row('poker-turn',start));else if(trickRoom)table.insertBefore(row('trick-live-actions',start),table.querySelector(':scope > .poker-hole'));else side.append(start);
 }
 if(game&&kind!=='poker'){
  const options=playOptions(game);
  if(trickRoom&&options.childElementCount)table.insertBefore(row('trick-live-actions',options),table.querySelector(':scope > .poker-hole'));
  else if(!trickRoom)side.append(options);
 }
 if(kind==='poker'){
  document.querySelector('.poker-page').classList.add('poker-live');
  if(room.size===9){
   document.getElementById('modeTitle').textContent=l('Texas Hold’em · Nine seats','تگزاس هولدم · میز ۹ صندلی');
   document.getElementById('pokerModeEmblem').src='./poker-nine-seat-emblem.webp';
  }
  const dialog=element('dialog');dialog.className='poker-room-dialog';
  const wasOpen=Boolean(privateArea.querySelector('dialog[open]'));
  dialog.append(action(l('Close','بستن'),()=>dialog.close()),side);
  felt.append(row('poker-room-controls',
   action(l('Room','اتاق'),()=>dialog.showModal()),
   action(l('Leave seat','ترک صندلی'),()=>roomAction('leave'))));
  privateArea.replaceChildren(table,dialog);
  if(wasOpen)dialog.showModal();
 }else if(trickRoom){
  if(!trickChat)trickChat=createTrickOnlineChat(roomAction);
  const workspace=privateArea.querySelector('.trick-online-workspace');
  if(workspace){
   workspace.querySelector('.poker-play-area')?.replaceWith(table);
   workspace.querySelector('.table-options')?.replaceWith(side);
  }else privateArea.replaceChildren(row('table-workspace trick-online-workspace',table,trickChat.panel,side));
  trickChat.update(room);
 }else privateArea.replaceChildren(row('table-workspace',table,side));
 if(!trickRoom)messages.scrollTop=messages.scrollHeight;
 if(kind==='poker'&&game?.phase==='result'&&animatedResult!==room.version){
  animatedResult=room.version;
  flyChips(felt,game.players.flatMap((player,index)=>{
   const node=felt.querySelector('[data-room-seat="'+index+'"]');
   return player.won&&node?[{amount:player.won,node}]:[];
  }));
 }
}
function mount(){
 const options=kind==='poker'?source():host.querySelector('#setup.table-options,#blackjackOptions');
 if(options&&!options.contains(settings))options.append(settings);
}
modePicker();mount();startPoll();
setInterval(()=>{if(!room&&publicTables&&document.visibilityState!=='hidden')roomAction('list',{},true);},5000);
new MutationObserver(mount).observe(source(),{childList:true,subtree:true});
document.addEventListener('languagechange',()=>{paint();mount();});
if(invite&&currentSession())roomAction('join');
else if(kind==='poker'&&pokerMode==='public'&&currentSession())roomAction('list');


