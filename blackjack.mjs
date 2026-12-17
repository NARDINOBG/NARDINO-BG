import {readProgress,saveProgress} from './practice-progress.mjs';
import {shuffle} from './rules.mjs';
import {face} from './card-face.mjs';
import {portrait} from './poker-presentation.mjs';
import {tableSound} from './sound.mjs?v=individual-audio';
import {l,board,element,action,row} from './practice-ui.mjs';

const sound=tableSound(document.getElementById('tableSound'));
const chips=[5,10,25,50];
const STARTING_CREDITS=1000;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let bet=0, credits=STARTING_CREDITS, shoe=[], dealer=[], hands=[], active=0;
let pendingDraw=null;
let phase='bet', latest=null, dealerRevealed=false, wagerChips=[];
function addWagerChips(amount){
 for(const denomination of chips.slice().reverse()){
  const count=Math.floor(amount/denomination);
  wagerChips.push(...Array(count).fill(denomination));
  amount-=count*denomination;
 }
}
const value=card=>card.rank==='A'?11:Math.min(10,card.value+2);
function total(cards){
 let sum=cards.reduce((total,card)=>total+value(card),0);
 let aces=cards.filter(card=>card.rank==='A').length;
 while(sum>21&&aces>0){sum-=10;aces--;}
 return sum;
}
const natural=cards=>cards.length===2&&total(cards)===21;
function hand(cards,amount,fromSplit=false){
 return {cards,bet:amount,fromSplit,result:'',returned:0};
}
function replenish(){
 shoe=Array.from({length:6},shuffle).flat();
 for(let i=shoe.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [shoe[i],shoe[j]]=[shoe[j],shoe[i]];
 }
}
async function deliver(cards){
 const card=shoe.pop();
 cards.push(card);
 latest=card;
 sound.pull();render();
 await delay(390);
 latest=null;
}
async function confirmBet(){
 if(phase!=='bet'||bet<=0||bet>credits)return;
 if(shoe.length<60)replenish();
 credits-=bet;active=0;dealer=[];hands=[hand([],bet)];
 bet=0;phase='dealing';sound.effect('chipPlace');
 await finishDeal();
}
async function finishDeal(){
 const player=hands[0].cards;
 const order=[player,dealer,player,dealer];
 for(const cards of order.slice(player.length+dealer.length))await deliver(cards);
 if(natural(dealer)||natural(hands[0].cards))await dealerTurn();
 else{phase='player';render();}
}
async function dealerTurn(resuming=false){
 if(hands.every(item=>total(item.cards)>21)){settle();return;}
 if(!resuming||!dealerRevealed){
  phase='reveal';render();await delay(430);
  phase='dealer';dealerRevealed=true;latest=dealer[1];sound.pull();render();await delay(640);latest=null;
 }
 const needsDealer=hands.some(item=>total(item.cards)<=21&&(item.fromSplit||!natural(item.cards)));
 if(needsDealer&&!natural(dealer)){
  while(total(dealer)<17)await deliver(dealer);
 }
 await delay(390);
 settle();
}
function settle(){
 const dealerTotal=total(dealer);
 for(const item of hands){
  const score=total(item.cards), blackjack=!item.fromSplit&&natural(item.cards);
  if(score>21)item.result='bust';
  else if(blackjack&&!natural(dealer)){item.returned=item.bet*2.5;item.result='blackjack';}
  else if((blackjack&&natural(dealer))||(!natural(dealer)&&score===dealerTotal)){item.returned=item.bet;item.result='push';}
  else if(!natural(dealer)&&(dealerTotal>21||score>dealerTotal)){item.returned=item.bet*2;item.result='win';}
  else item.result='lose';
  credits+=item.returned;
 }
 phase='result';
 if(hands.some(item=>item.returned>0))sound.effect('chipCollect');
 if(hands.some(item=>item.returned>item.bet))sound.handPoint();
 render();
}
async function advance(){
 active++;
 while(active<hands.length&&total(hands[active].cards)===21)active++;
 if(active===hands.length)await dealerTurn();
 else{phase='player';render();}
}
async function hit(){
 if(phase!=='player')return;
 phase='drawing';pendingDraw='hit';
 await deliver(hands[active].cards);
 await finishDraw();
}
async function double(){
 if(phase!=='player')return;
 const item=hands[active];
 if(item.cards.length!==2||credits<item.bet)return;
 phase='drawing';pendingDraw='double';
 credits-=item.bet;addWagerChips(item.bet);sound.effect('chipPlace');item.bet*=2;
 await deliver(item.cards);await finishDraw();
}
async function split(){
 if(phase!=='player'||hands.length!==1)return;
 const item=hands[0], [first,second]=item.cards;
 if(item.cards.length!==2||value(first)!==value(second)||credits<item.bet)return;
 phase='drawing';pendingDraw='split';
 credits-=item.bet;addWagerChips(item.bet);sound.effect('chipPlace');
 hands=[hand([first],item.bet,true),hand([second],item.bet,true)];
 await finishDraw();
}
async function finishDraw(){
 const action=pendingDraw;
 if(action==='split'){
  for(const item of hands)if(item.cards.length===1)await deliver(item.cards);
 }
 pendingDraw=null;
 if(action==='split'&&hands.every(item=>item.cards[0].rank==='A'))await dealerTurn();
 else if(action==='double'||total(hands[active].cards)>=21)await advance();
 else{phase='player';render();}
}
function nextRound(){
 phase='bet';dealer=[];hands=[];wagerChips=[];dealerRevealed=false;render();
}

const outcomes={
 bust:['Bust','سوخت'],blackjack:['Blackjack','بلک‌جک'],push:['Push','مساوی'],win:['Win','برد'],lose:['Loss','باخت']
};
const messages={
 bet:['Place your bet','مبلغ شرط را انتخاب کن'],
 dealing:['Dealing cards…','در حال پخش ورق…'],
 drawing:['Drawing a card…','در حال کشیدن ورق…'],
 player:['Your turn','نوبت شما'],
 reveal:['Your turn is complete','نوبت شما تمام شد'],
 dealer:['Dealer’s turn','نوبت دیلر'],
 result:['Round complete','دست تمام شد']
};
function cardRow(cards,hideHole=false){
 return row('bj-cards',...cards.map((card,index)=>{
  const hidden=hideHole&&index===1;
  const holder=row('bj-card'+(card===latest?' bj-arrival':''));
  if(hidden){
   holder.classList.add('back');
   holder.setAttribute('aria-label',l('Face-down card','ورق رو به پایین'));
   holder.textContent='✦';
  }else{
   const tile=face(card);tile.tabIndex=-1;tile.disabled=true;holder.append(tile);
  }
  return holder;
 }));
}
function chipFace(amount){
 const chip=element('span',String(amount),'bj-chip-face');
 chip.dataset.amount=amount;
 return chip;
}
function playerProfile(index,caption){
 return row('bj-profile',portrait(index),element('strong',caption));
}
const savedProgress=readProgress();
if(savedProgress){
 ({bet,credits,shoe,dealer,hands,active,phase,latest,dealerRevealed,wagerChips,pendingDraw}=savedProgress);
}
function render(){
 saveProgress({bet,credits,shoe,dealer,hands,active,phase,latest,dealerRevealed,wagerChips,pendingDraw});
 const visibleDealer=dealerRevealed?dealer:dealer.slice(0,1);
 const dealerScore=dealer.length?' · '+total(visibleDealer):'';
 const dealerArea=row('bj-seat bj-dealer'+(phase==='dealer'?' bj-active':''),
  playerProfile(0,l('Dealer','دیلر')+dealerScore),cardRow(dealer,!dealerRevealed));
 const playerArea=row('bj-player',...hands.map((item,i)=>{
  const name=l('Hand','دست')+(hands.length>1?' '+(i+1):'');
  const result=item.result?l(...outcomes[item.result])+' · '+l('Returned','بازگشت')+' '+item.returned:'';
  return row('bj-seat'+(phase==='player'&&i===active?' bj-active':''),
   element('h2',name+' · '+total(item.cards)),cardRow(item.cards),
   element('p',l('Bet','شرط')+' · '+item.bet,'bj-wager'),
   element('p',result,'bj-result'));
 }));
 const controls=row('practice-actions bj-controls');
 const picker=row('bj-chip-picker');
 if(phase==='bet'){
  for(const amount of chips){
   const chip=action('',()=>{bet+=amount;wagerChips.push(amount);sound.effect('chipPlace');render();},bet+amount>credits);
   chip.className='bj-chip-picker-button';
   chip.setAttribute('aria-label',l('Add ','اضافه کردن ')+amount);
   chip.append(chipFace(amount));
   picker.append(chip);
  }
  controls.append(action(l('Clear Bet','پاک کردن شرط'),()=>{bet=0;wagerChips=[];render();},!bet),
   action(l('Confirm Bet','تأیید شرط'),confirmBet,!bet));
  if(credits<chips[0])controls.append(action(l('Reset practice credits','بازنشانی اعتبار تمرینی'),()=>{
   credits=STARTING_CREDITS;bet=0;wagerChips=[];render();
  }));
 }else if(phase==='player'){
  const item=hands[active],cards=item.cards;
  controls.append(action(l('Hit','ورق بگیر'),hit),action(l('Stand','بایست'),advance),
   action(l('Double','دو برابر'),double,cards.length!==2||credits<item.bet),
   action(l('Split','تقسیم'),split,hands.length!==1||cards.length!==2||value(cards[0])!==value(cards[1])||credits<item.bet));
 }else if(phase==='result')controls.append(action(l('Next Round','دست بعد'),nextRound));
 const allBust=phase==='result'&&hands.every(item=>item.result==='bust');
 const status=element('p',allBust?l('Bust · Round over','سوخت · دست تمام شد'):l(...messages[phase]),'bj-status');
 status.setAttribute('role','status');
 const wager=row('bj-betting-spot',element('strong',l('Bet','شرط')+' · '+(phase==='bet'?bet:hands.reduce((sum,item)=>sum+item.bet,0))));
 const stacks=row('bj-visible-chips');
 for(const amount of chips){
  const count=wagerChips.filter(chip=>chip===amount).length;
  if(count)stacks.append(row('bj-chip-stack',chipFace(amount),element('small','×'+count)));
 }
 if(stacks.childElementCount)wager.append(stacks);
 board.replaceChildren(dealerArea,
  element('p',l('Dealer stands on all 17s · Blackjack pays 3:2','دیلر روی هر ۱۷ می‌ایستد · پرداخت بلک‌جک ۳ به ۲ است'),'bj-rule'),
  status,wager,playerArea,playerProfile(2,l('You','شما')),
  element('p',l('Practice balance','موجودی تمرینی')+' · '+(credits-bet),'bj-balance'),picker,controls);
}
document.addEventListener('languagechange',render);
render();
if(phase==='dealing')finishDeal();
else if(phase==='drawing')finishDraw();
else if(phase==='reveal'||phase==='dealer')dealerTurn(true);
