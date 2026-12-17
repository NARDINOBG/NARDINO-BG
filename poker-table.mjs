import {readProgress,saveProgress,clearProgress} from './practice-progress.mjs';
import {entryControls} from './poker-entry.mjs';
import {pokerTurn,flyFold} from './poker-turn.mjs';
import {placeSeat,portrait,dealerView,flyChips,profileClock} from './poker-presentation.mjs';
import {pokerDecision} from './poker-strategy.mjs';
import {face} from './card-face.mjs';
import {tableSound} from './sound.mjs?v=individual-audio';
import {l,element,row,action} from './practice-ui.mjs';
import {Holdem,STREETS,STARTING_STACK,compareHands,definingCards} from './poker-engine.mjs';

const nineSeats=new URLSearchParams(location.search).get('seats')==='9';
const board=document.getElementById('pokerGame');
if(nineSeats)document.getElementById('pokerModeEmblem').src='./poker-nine-seat-emblem.webp';
const sound=tableSound(document.getElementById('tableSound'));
const ENTRY_AMOUNT=5;
const WINNER_DISPLAY_MS=7000;
const count=Number(new URLSearchParams(location.search).get('count'));
const seatCount=nineSeats&&(count>=2&&count<=9&&Number.isInteger(count))?count:nineSeats?9:2;
const table=new Holdem(seatCount);
const paidEntry=new Set();
let winningSeats=[], winnerStep=-1;
let timer,entryTimer,entry=null,started=false,stopped=false;
let seated=false,sectionsPaid=false,dealing=false,openingSeat=null,openingLabel=null,turnDeadline=null;
const dealer=Math.floor(Math.random()*2);
const players=[['Mehrdad','مهرداد'],['Sara','سارا'],['Navid','نوید'],['Mina','مینا'],['Omid','امید'],['Roya','رویا'],['Dara','دارا'],['Shirin','شیرین'],['Kian','کیان']];
const entryFor=index=>paidEntry.has(index)?0:ENTRY_AMOUNT;
const canPlay=(player,index)=>player.stack>0&&player.stack>=entryFor(index);
const availableBots=()=>table.players.filter((player,index)=>index!==0&&canPlay(player,index)).length;
function nextHand(){
 const available=table.players.flatMap((player,index)=>canPlay(player,index)&&(index!==0||seated)?[index]:[]);
 if(!table.deal(available,entryFor)){
  stopped=true;render();return;
 }
 for(const index of available)paidEntry.add(index);
 winningSeats=[];winnerStep=-1;
 openingSeat=table.turn;
 openingLabel=table.playerCount>2&&openingSeat===table.next(table.big,player=>player.inHand)?'UTG':'ACT';
 sectionsPaid=false;dealing=true;
 sound.pull();update();dealing=false;
}
const texts={
 ready:['Ready to deal','آمادهٔ پخش ورق'],preflop:['Preflop','پیش از فلاپ'],flop:['Flop','فلاپ'],
 turn:['Turn','ترن'],river:['River','ریور'],showdown:['Showdown','رو کردن دست‌ها'],
 sb:['Small blind','اسمال بلایند'],bb:['Big blind','بیگ بلایند'],bet:['Bet','شرط'],
 check:['Check','پاس'],call:['Call','کال'],raise:['Raise','افزایش'],allin:['All-in','آل‌این'],fold:['Fold','کنار کشید']
};
const rankings=[
 ['High card','ورق بالا'],['One pair','یک جفت'],['Two pair','دو جفت'],['Three of a kind','سه‌تایی'],
 ['Straight','استریت'],['Flush','فلاش'],['Full house','فول‌هاوس'],['Four of a kind','چهارتایی'],['Straight flush','استریت فلاش']
];
const label=key=>l(...texts[key]);
const handName=rank=>rank[0]===8&&rank[1]===14?l('Royal flush','رویال فلاش'):l(...rankings[rank[0]]);
function explainWinner(seat){
 const player=table.players[seat];
 const pots=table.awards.flatMap(({seats},index)=>seats.includes(seat)?
  [index===0?l('Main pot','پات اصلی'):l('Side pot ','پات جانبی ')+index]:[]);
 return [name(seat),'+'+player.won,...pots].join(' · ');
}
function name(index){
 if(index===0)return l('You','شما');
 return nineSeats?l(...players[index]):l('Dealer','دیلر')+' · '+l(...(dealer===0?['Leila','لیلا']:['Arman','آرمان']));
}
function graphic(card,small=false,animate=false){
 const holder=row('poker-card'+(small?' poker-mini':'')+(animate?' poker-arrival':''));
 if(card){
  holder.dataset.cardId=card.id;
  const graphic=face(card);graphic.disabled=true;graphic.tabIndex=-1;
  holder.append(graphic);
 }else{
  holder.classList.add('back');holder.textContent='✦';
  holder.setAttribute('aria-label',l('Face-down card','ورق رو به پایین'));
 }
 return holder;
}
function chipSum(total,type=''){
 const icon=element('i','', 'poker-chip');
 icon.setAttribute('aria-hidden','true');
 return row('poker-chip-sum '+type,icon,element('span',String(total)));
}
function seatView(player,index){
 let status=player.last?label(player.last):'';
 if(table.phase==='result'&&player.rank)status=handName(player.rank);
 if(player.inHand&&player.stack===0&&!player.folded&&table.phase!=='result')status=label('allin');
 if(table.phase!=='ready'&&!player.inHand)status=l('Sitting out','خارج از دست');
 if(entry)status=index===0?l('Entry pending','در انتظار ورودی'):
  canPlay(player,index)?l('Ready','آماده')+' · '+entryFor(index):l('Sitting out','خارج از دست');
 const marker=index===table.button?element('span','D','poker-dealer-tag'):null;
 const result=table.phase==='result';
 const seat=row('poker-seat'+(index===table.turn?' is-turn':'')+(player.folded?' is-folded':'')+
  (result?(player.won?' is-winner':' is-loser'):''),
  profileClock(portrait(!nineSeats&&index===1?dealer:2+index%7),index===0&&entry?entry.deadline:index===table.turn?turnDeadline:null,index===0?10000:botTurnDuration),
  row('poker-name',element('strong',name(index))),chipSum(player.stack-(result&&!sectionsPaid?player.won:0),'poker-stack-total'),element('span',status,'poker-seat-status'));
 seat.dataset.seat=index;
 if(marker){
  marker.title=l('Dealer button','دکمهٔ دیلر');
  seat.querySelector('.poker-name').append(marker);
 }
 if(index===openingSeat&&!entry){
  const opener=element('span',openingLabel,'poker-opening-position');
  opener.setAttribute('role','img');
  opener.setAttribute('aria-label',openingLabel==='UTG'
   ?l('Under the Gun · First to act before the flop','UTG · اولین نوبت پیش از فلاپ')
   :l('First to act before the flop','اولین نوبت پیش از فلاپ'));
  opener.title=opener.getAttribute('aria-label');
  opener.dataset.edge=index===0?'top':'bottom';
  seat.append(opener);
 }
 if(player.cards?.length&&!player.folded){
  const show=index===0||table.showdown;
  seat.append(row('poker-hole',...player.cards.map(card=>graphic(show?card:null,index!==0,dealing))));
 }
 if(player.bet&&table.phase!=='result')seat.append(chipSum(player.bet,'poker-wager'));
 if(player.won&&sectionsPaid)seat.append(element('span','+'+player.won,'poker-won'));
 return seat;
}
function playTableAction(type){
 const key=({check:'pokerCheck',fold:'pokerFold',allin:'chipAllIn',call:'chipPlace',bet:'chipPlace',raise:'chipPlace'})[type];
 if(key)sound.effect(key);
}
function choose(type,amount){
 const cards=type==='fold'?table.players[0].cards:null;
 if(!table.act(0,type,amount))return;
 playTableAction(table.players[0].last||type);update();
 const felt=board.querySelector('.poker-felt');
 if(cards)flyFold(felt,cards,felt.querySelector('[data-seat="0"]'));
}
function openEntry(){
 winnerStep=-1;
 started=true;
 stopped=false;
 entry={amount:ENTRY_AMOUNT,deadline:Date.now()+10000,skips:0,affordable:canPlay(table.players[0],0)};
 render();
 entryTimer=setTimeout(()=>entryChoice('watch'),10000);
}
function entryChoice(choice){
 if(!entry)return;
 entry=null;
 clearTimeout(entryTimer);
 if(choice==='leave'){leaveTable();return;}
 seated=choice==='accept';
 nextHand();
}
function leaveTable(){clearProgress();location.assign('./poker.html');}
function canRebuy(){
 return stopped&&seated&&table.players[0].stack===0;
}
function openRebuy(){
 if(!canRebuy()||document.querySelector('.poker-rebuy-dialog'))return;
 const dialog=element('dialog','','poker-room-dialog poker-rebuy-dialog');
 const title=element('h2',l('Rebuy','افزودن ژتون'));
 title.id='poker-rebuy-title';
 dialog.setAttribute('aria-labelledby',title.id);
 dialog.dir=l('ltr','rtl');
 const confirm=action(l('Add ','افزودن ')+STARTING_STACK+l(' chips',' ژتون'),()=>{
  if(!canRebuy())return;
  table.players[0].stack=STARTING_STACK;
  dialog.close();
  stopped=false;
  nextHand();
 });
 dialog.append(title,element('p',l('Practice chips for this table','ژتون تمرینی برای همین میز')),
  row('poker-actions',confirm,action(l('Cancel','لغو'),()=>dialog.close())));
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 dialog.showModal();
}
function afterHand(){
 if(seated&&table.players[0].stack===0){
  stopped=true;render();return;
 }
 if(!seated&&canPlay(table.players[0],0)&&availableBots()>0){
  openEntry();
 }else nextHand();
}
function controls(){
 const bar=row('poker-actions');
 if(!started)bar.append(action(l('Start game','شروع بازی'),openEntry));
 else if(canRebuy()){
  bar.append(action(l('Rebuy','افزودن ژتون'),openRebuy),action(l('Leave Table','ترک میز'),leaveTable));
 }
 else if(stopped&&!seated&&canPlay(table.players[0],0)&&availableBots()>0){
  bar.append(action(l('Join table','ورود به میز'),openEntry));
 }
 return bar;
}
function statusText(){
 if(canRebuy())return l('You’re out of chips','ژتون‌هایت تمام شده');
 if(stopped)return l('Waiting for another eligible player','در انتظار بازیکن واجد شرایط دیگر');
 if(table.phase==='ready')return label('ready');
 if(table.phase==='result'){
  if(winnerStep>=0)return explainWinner(winningSeats[winnerStep]);
  const winners=table.players.flatMap((player,index)=>player.won?[name(index)+' · '+(player.rank?handName(player.rank)+' · ':'')+'+'+player.won]:[]);
  return (table.showdown?label('showdown'):l('Won by folding','برد پس از فولد حریف'))+' · '+winners.join(' / ');
 }
 if(table.phase==='street')return l('Dealing community cards…','در حال پخش ورق‌های مشترک…');
 if(table.phase==='showdown')return label('showdown');
 return table.turn===0?l('Your turn','نوبت شما'):name(table.turn)+' · '+l('thinking…','در حال تصمیم…');
}
let visibleBoard=[],botTurnDuration=560;
function render(animatePayout=false){
 if(started||entry)saveProgress({table,paidEntry:[...paidEntry],started,stopped,seated,entry,
  sectionsPaid,openingSeat,openingLabel,winningSeats,winnerStep,visibleBoard,turnDeadline});
 document.getElementById('modeTitle').textContent=nineSeats?l('Texas Hold’em · Up to nine seats','تگزاس هولدم · تا ۹ نفر'):l('Texas Hold’em · Heads-up','تگزاس هولدم · هدزآپ');
 const community=row('poker-board',...Array.from({length:5},(_,index)=>table.board[index]?graphic(table.board[index],false,table.board[index]!==visibleBoard[index]):row('poker-card poker-placeholder')));
 const boardGroup=row('poker-board-group',community);
 const stage=row('poker-stage',element('span',table.street===undefined?l('Blinds 5 / 10','بلایند ۵ / ۱۰'):label(STREETS[table.street])),
  boardGroup,row('poker-pot',element('strong',l('Pot','پات')),chipSum(table.phase==='result'&&sectionsPaid?0:table.pot)));
 const felt=row('poker-felt'+(nineSeats?' poker-nine':' poker-heads'),stage,...table.players.map(seatView));
 if(nineSeats){
  felt.classList.add('poker-oval');
  felt.append(dealerView(dealer));
  for(const seat of felt.querySelectorAll('.poker-seat')){
   placeSeat(seat,Number(seat.dataset.seat),seatCount);
   const opener=seat.querySelector('.poker-opening-position');
   if(opener){
    const x=parseFloat(seat.style.left),y=parseFloat(seat.style.top);
    opener.dataset.edge=x<28?'right':x>72?'left':y>50?'top':'bottom';
   }
  }
 }
 if(winnerStep>=0){
  const selected=winningSeats[winnerStep];
  const winner=table.players[selected];
  const title=element('strong',handName(winner.rank),'poker-winning-rank');
  title.setAttribute('dir','auto');
  title.setAttribute('role','status');
  boardGroup.append(title);
  const winningCards=new Set(winner.bestCards.map(card=>String(card.id)));
  const defining=new Set(definingCards(winner.rank,winner.bestCards).map(card=>String(card.id)));
  felt.classList.add('poker-winner-review');
  for(const card of felt.querySelectorAll('.poker-board .poker-card, .poker-seat .poker-card')){
   const seat=card.closest('.poker-seat');
   if((!seat||Number(seat.dataset.seat)===selected)&&winningCards.has(card.dataset.cardId)){
    card.classList.add('poker-winning-card');
    if(defining.has(card.dataset.cardId))card.classList.add('poker-defining-card');
   }
  }
  felt.querySelector('[data-seat="'+selected+'"]').classList.add('poker-reviewed-seat');
 }
 const canWatch=entry&&availableBots()>1;
 const turn=entry?entryControls(entry,entryChoice,canWatch):pokerTurn(table.options(0),choose,!table.target,table.blind,turnDeadline);
 if(turn)felt.append(turn);
 felt.dataset.face='nard';felt.dataset.back='ruby';
 const status=element('p',entry?(canWatch?l('Accept entry or watch the next hand','ورودی را قبول کن یا دست بعد را تماشا کن'):l('Accept entry to play','برای بازی ورودی دست را قبول کن')):statusText(),'poker-status');
 status.setAttribute('role','status');
 const recap=row('poker-recap');
 if(table.phase==='result'&&winnerStep<0){
  for(const [index,player] of table.players.entries()){
   if(player.rank)recap.append(element('span',name(index)+' · '+handName(player.rank)+(player.won?' · +'+player.won:'')));
  }
  const pots=table.awards.map(({amount,seats},index)=>l(index===0?'Main pot':'Side pot',index===0?'پات اصلی':'پات جانبی')+
   ' '+amount+' · '+seats.map(name).join(' / '));
  const returned=table.players.flatMap((player,index)=>player.refund?[name(index)+' · '+l('Uncalled chips returned','چیپ بی‌پاسخ برگشت')+' '+player.refund]:[]);
  recap.append(...[...pots,...returned].map(text=>element('span',text)));
 }
 const launch=controls();
 if(launch.firstChild)felt.append(row('poker-turn',...launch.childNodes));
 if(winnerStep>=0)stage.append(status);
 board.replaceChildren(winnerStep>=0?row('poker-play-area',felt,recap):row('poker-play-area',felt,status,recap));
 visibleBoard=table.board.slice();
 if(animatePayout&&table.phase==='result'){
  const awards=table.players.flatMap((player,index)=>player.won?[{amount:player.won,node:felt.querySelector('[data-seat="'+index+'"]')}]:[]);
  const payoutDuration=flyChips(felt,awards,node=>{
   const player=table.players[Number(node.dataset.seat)];
   node.querySelector('.poker-stack-total span').textContent=player.stack;
   sound.effect('chipCollect');
  });
  if(winningSeats.length){
   timer=setTimeout(advanceWinner,WINNER_DISPLAY_MS);
  }else{
   timer=setTimeout(()=>{
    sectionsPaid=true;render();
    timer=setTimeout(afterHand,600);
   },payoutDuration);
  }
 }
}
function finishWinnerReview(){
 clearTimeout(timer);
 sectionsPaid=true;
 winnerStep=-1;
 afterHand();
}
function advanceWinner(){
 sectionsPaid=true;
 if(winnerStep+1===winningSeats.length){finishWinnerReview();return;}
 winnerStep++;
 render();
 timer=setTimeout(advanceWinner,WINNER_DISPLAY_MS);
}
document.addEventListener('click',event=>{
 if(winnerStep<0)return;
 event.preventDefault();
 event.stopPropagation();
 finishWinnerReview();
},true);
function bot(){const seat=table.turn,[kind,value]=pokerDecision(table);if(table.act(seat,kind,value))playTableAction(table.players[seat].last||kind);}
function update(savedTime){
 clearTimeout(timer);
 botTurnDuration=dealing?1400:560;
 turnDeadline=table.phase==='play'?Date.now()+(savedTime??(table.turn===0?10000:botTurnDuration)):null;
 if(table.phase==='result'&&table.showdown){
  winningSeats=table.players.flatMap((player,index)=>player.won&&player.bestCards?[index]:[]);
  winningSeats.sort((a,b)=>table.players[b].won-table.players[a].won||
   compareHands(table.players[b].rank,table.players[a].rank));
  if(winningSeats.length)winnerStep=0;
 }
 render(true);
 if(table.phase==='street'||table.phase==='showdown'){
  timer=setTimeout(()=>{table.reveal();sound.pull();update();},780);
 }else if(table.phase==='play'&&table.turn!==0){
  timer=setTimeout(()=>{bot();update();},savedTime??botTurnDuration);
 }else if(turnDeadline){
  timer=setTimeout(()=>choose('fold'),savedTime??10000);
 }
}
document.addEventListener('languagechange',()=>render());
const savedProgress=readProgress();
if(savedProgress?.table?.players?.length===seatCount){
 Object.assign(table,savedProgress.table);
 for(const index of savedProgress.paidEntry)paidEntry.add(index);
 ({started,stopped,seated,entry,sectionsPaid,openingSeat,openingLabel,winningSeats,winnerStep,visibleBoard}=savedProgress);
}
if(entry){
 render();
 entryTimer=setTimeout(()=>entryChoice('watch'),Math.max(0,entry.deadline-Date.now()));
}else if(stopped){
 render();
}else if(table.phase==='result'){
 render();
 timer=winnerStep>=0?setTimeout(advanceWinner,WINNER_DISPLAY_MS):setTimeout(finishWinnerReview,600);
}else{
 update(savedProgress?.turnDeadline==null?undefined:Math.max(0,savedProgress.turnDeadline-Date.now()));
}
