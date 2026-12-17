import {suits,ranks,legalCards,playCard,rankValue,cardStrength} from './rules.mjs';
const red=suit=>suit==='♥'||suit==='♦';
export function sortedHand(hand,trump,mode){
 const order=[trump??'♠'];
 while(order.length<suits.length)order.push(suits.find(suit=>!order.includes(suit)&&red(suit)!==red(order.at(-1))));
 return hand.slice().sort((a,b)=>order.indexOf(a.suit)-order.indexOf(b.suit)||rankValue(b,mode)-rankValue(a,mode));
}

const deck=suits.flatMap(suit=>ranks.map((rank,value)=>({id:rank+suit,rank,suit,value})));
const side=seat=>seat%2;
const bestOf=(trick,trump,mode)=>trick.reduce((best,entry)=>
 cardStrength(entry.card,trick[0].card.suit,trump,mode)>cardStrength(best.card,trick[0].card.suit,trump,mode)?entry:best);
const sample=array=>array[Math.floor(Math.random()*array.length)];

function knowledge(game,history){
 const seen=new Set(),voids=Array.from({length:4},()=>new Set());
 for(const trick of [...history,game.trick]){
  for(const {seat,card} of trick){
   seen.add(card.id);
   if(card.suit!==trick[0].card.suit)voids[seat].add(trick[0].card.suit);
  }
 }
 return {seen,voids};
}

function sampleHands(game,known){
 const me=game.turn,own=game.hands[me],held=new Set(own.map(c=>c.id));
 const remaining=deck.filter(c=>!known.seen.has(c.id)&&!held.has(c.id));
 const hands=game.hands.map((_,seat)=>seat===me?own:[]);
 const slots=game.hands.map((hand,seat)=>seat===me?0:hand.length);
 if(remaining.length!==slots.reduce((a,b)=>a+b,0))return null;
 const eligible=card=>slots.flatMap((count,seat)=>count&&!known.voids[seat].has(card.suit)?[seat]:[]);
 function assign(pool){
  if(!pool.length)return true;
  const choices=pool.map(card=>({card,seats:eligible(card)}));
  const fewest=Math.min(...choices.map(choice=>choice.seats.length));
  if(!fewest)return false;
  const {card,seats}=sample(choices.filter(choice=>choice.seats.length===fewest));
  const rest=pool.filter(candidate=>candidate!==card);
  while(seats.length){
   const [seat]=seats.splice(Math.floor(Math.random()*seats.length),1);
   hands[seat].push(card);slots[seat]--;
   if(assign(rest))return true;
   slots[seat]++;hands[seat].pop();
  }
  return false;
 }
 return assign(remaining)?hands:null;
}

function rolloutChoice(state){
 const legal=legalCards(state),trick=state.trick,trump=state.trump,mode=state.mode;
 const turn=state.turn,mySide=side(turn);
 const cost=c=>rankValue(c,mode)+(c.suit===trump?20:0);
 const cheapest=cards=>cards.reduce((a,b)=>cost(a)<=cost(b)?a:b);
 const led=trick[0]?.card.suit;
 const best=trick.length?bestOf(trick,trump,mode):null;
 const opponentAfter=Array.from({length:3-trick.length},(_,i)=>(turn+i+1)%4)
  .filter(seat=>side(seat)!==mySide);

 function canSurvive(card,lead){
  const value=cardStrength(card,lead,trump,mode);
  return opponentAfter.every(seat=>{
   const hand=state.hands[seat],following=hand.filter(c=>c.suit===lead);
   return !(following.length?following:hand).some(c=>cardStrength(c,lead,trump,mode)>value);
  });
 }
 if(!best){
  const cash=legal.filter(c=>c.suit!==trump&&canSurvive(c,c.suit));
  if(cash.length)return cheapest(cash);
  const teamTrump=state.hands[turn].filter(c=>c.suit===trump);
  const otherTrump=state.hands.flatMap((hand,seat)=>side(seat)===mySide?[]:hand.filter(c=>c.suit===trump));
  const top=teamTrump.reduce((a,b)=>!a||b.value>a.value?b:a,null);
  if(top&&otherTrump.length&&teamTrump.length>=otherTrump.length&&canSurvive(top,trump))return top;
  return cheapest(legal);
 }
 const partnerWinning=side(best.seat)===mySide;
 if(partnerWinning&&canSurvive(best.card,led))return cheapest(legal);
 const winners=legal.filter(c=>cardStrength(c,led,trump,mode)>cardStrength(best.card,led,trump,mode));
 const safe=winners.filter(c=>canSurvive(c,led));
 if(safe.length)return cheapest(safe);
 if(winners.length&&!partnerWinning&&trick.length===1)
  return winners.reduce((a,b)=>cardStrength(a,led,trump,mode)>=cardStrength(b,led,trump,mode)?a:b);
 return cheapest(winners.length&&!partnerWinning?winners:legal);
}

export function chooseCard(game,history,iterations=48){
 const legal=legalCards(game);
 if(legal.length===1)return legal[0];
 const known=knowledge(game,history),mySide=side(game.turn);
 const results=legal.map(card=>({card,score:0}));
 let count=0;
 for(let i=0;i<iterations;i++){
  const hands=sampleHands(game,known);
  if(!hands)break;
  count++;
  for(const result of results){
   let next=playCard({...game,hands},result.card.id);
   while(next.phase==='play')next=playCard(next,rolloutChoice(next).id);
   const direction=next.winner===mySide?1:-1;
   result.score+=direction*(8+next.points*2)+0.25*(next.tricks[mySide]-next.tricks[1-mySide]);
  }
 }
 if(!count){
  const best=game.trick.length?bestOf(game.trick,game.trump,game.mode):null;
  const winners=best&&side(best.seat)!==mySide?legal.filter(c=>cardStrength(c,game.trick[0].card.suit,game.trump,game.mode)>cardStrength(best.card,game.trick[0].card.suit,game.trump,game.mode)):[];
  return (winners.length?winners:legal).slice().sort((a,b)=>(a.suit===game.trump)-(b.suit===game.trump)||rankValue(a,game.mode)-rankValue(b,game.mode))[0];
 }
 const cost=card=>rankValue(card,game.mode)+(card.suit===game.trump?13:0);
 return results.sort((a,b)=>b.score-a.score||cost(a.card)-cost(b.card))[0].card;
}
