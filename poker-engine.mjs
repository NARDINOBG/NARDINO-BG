import {shuffle} from './rules.mjs';

export const SMALL_BLIND=5, BIG_BLIND=10, STARTING_STACK=500;
export const STREETS=['preflop','flop','turn','river'];

function scoreFive(cards){
 const ranks=cards.map(card=>card.value+2).sort((a,b)=>b-a);
 const groups=[...new Set(ranks)]
  .map(rank=>[ranks.filter(value=>value===rank).length,rank])
  .sort(([count,rank],[otherCount,otherRank])=>otherCount-count||otherRank-rank);
 const flush=cards.every(card=>card.suit===cards[0].suit);
 const straight=groups.length===5
  ?ranks[0]-ranks[4]===4?ranks[0]:ranks.join(',')==='14,5,4,3,2'?5:0
  :0;
 const [[firstCount,firstRank],[secondCount,secondRank]]=groups;
 if(flush&&straight)return [8,straight];
 if(firstCount===4)return [7,firstRank,secondRank];
 if(firstCount===3&&secondCount===2)return [6,firstRank,secondRank];
 if(flush)return [5,...ranks];
 if(straight)return [4,straight];
 const category=firstCount===3?3:secondCount===2?2:firstCount===2?1:0;
 return [category,...groups.map(([,rank])=>rank)];
}
export function compareHands(a,b){
 for(let index=0;index<a.length;index++){
  if(a[index]!==b[index])return a[index]-b[index];
 }
 return 0;
}
export function bestHand(cards){
 return evaluateHand(cards).rank;
}
export function evaluateHand(cards){
 let rank=null,bestCards=null;
 for(let a=0;a<3;a++)for(let b=a+1;b<4;b++)for(let c=b+1;c<5;c++)
  for(let d=c+1;d<6;d++)for(let e=d+1;e<7;e++){
   const five=[cards[a],cards[b],cards[c],cards[d],cards[e]];
   const score=scoreFive(five);
   if(!rank||compareHands(score,rank)>0){rank=score;bestCards=five;}
  }
 return {rank,cards:bestCards};
}
export function definingCards(rank,cards){
 switch(rank[0]){
  case 0:
  case 1:
  case 3:
  case 7:
   return cards.filter(card=>card.value+2===rank[1]);
  case 2:
   return cards.filter(card=>card.value+2===rank[1]||card.value+2===rank[2]);
  default:
   return cards;
 }
}
export class Holdem {
 constructor(count){
  this.players=Array.from({length:count},()=>({stack:STARTING_STACK}));
  this.button=-1;
  this.phase='ready';
  this.board=[];
 }
 next(seat,predicate){
  for(let offset=1;offset<=this.players.length;offset++){
   const index=(seat+offset)%this.players.length;
   if(predicate(this.players[index],index))return index;
  }
  return null;
 }
 get pot(){return this.players.reduce((sum,player)=>sum+(player.committed??0),0);}
 get live(){return this.players.filter(player=>player.inHand&&!player.folded);}
 get canDeal(){return (this.allowHostSitOut||this.players[0].stack>0)&&this.players.filter(player=>player.stack>0).length>1;}
 get blind(){return this.rules?.bet??BIG_BLIND;}
 deal(eligible=null,entry=0){
  if(!['ready','result'].includes(this.phase))return false;
  const fees=this.players.map((player,index)=>{
   const fee=typeof entry==='function'?entry(index):entry;
   return player.stack>0&&player.stack>=fee&&(!eligible||eligible.includes(index))?fee:null;
  });
  if(fees.filter(fee=>fee!==null).length<2)return false;
  const previousCount=this.playerCount, previousBig=this.big;
  this.phase='play';this.street=0;this.board=[];this.deck=shuffle();this.awards=[];this.showdown=false;
  this.target=this.blind;this.minRaise=this.blind;
  for(const [index,player] of this.players.entries()){
   const fee=fees[index];
   const inHand=fee!==null;
   Object.assign(player,{inHand,folded:false,cards:[],committed:0,bet:0,actedAt:null,last:null,rank:null,bestCards:null,won:0,refund:0});
   if(fee){player.stack-=fee;player.committed=fee;}
  }
  this.playerCount=this.live.length;
  this.button=this.next(this.button,player=>player.inHand);
  if(this.playerCount===2&&previousCount>2){
   const nextBig=this.next(previousBig,player=>player.inHand);
   this.button=this.next(nextBig,player=>player.inHand);
  }
  this.small=this.playerCount===2?this.button:this.next(this.button,player=>player.inHand);
  this.big=this.next(this.small,player=>player.inHand);
  this.pay(this.players[this.small],Math.max(1,Math.floor(this.blind/2)));
  this.pay(this.players[this.big],this.blind);
  this.players[this.small].last='sb';this.players[this.big].last='bb';
  for(let round=0;round<2;round++){
   let seat=this.button;
   for(let index=0;index<this.live.length;index++){
    seat=this.next(seat,player=>player.inHand);
    this.players[seat].cards.push(this.deck.pop());
   }
  }
  this.advance(this.big);
  return true;
 }
 pay(player,amount){
  const paid=Math.min(amount,player.stack);
  player.stack-=paid;player.bet+=paid;player.committed+=paid;
 }
 options(seat){
  if(this.phase!=='play'||seat!==this.turn)return null;
  const player=this.players[seat];
  const call=Math.max(0,this.target-player.bet);
  const max=player.bet+player.stack;
  const canRaise=max>this.target&&(player.actedAt===null||this.target-player.actedAt>=this.minRaise)
   &&this.live.some(other=>other!==player&&other.stack>0);
  const fullMinimum=this.target>=this.blind?this.target+this.minRaise:this.blind;
  return {call:Math.min(call,player.stack),min:Math.min(max,fullMinimum),max,canRaise,fullMinimum};
 }
 act(seat,type,amount){
  const legal=this.options(seat);
  if(!legal)return false;
  const player=this.players[seat], oldTarget=this.target;
  if(type==='fold'){
   player.folded=true;
  }else if(type==='check'){
   if(legal.call)return false;
  }else if(type==='call'){
   if(!legal.call)return false;
   this.pay(player,legal.call);
  }else if(type==='raise'){
   if(!legal.canRaise||!Number.isInteger(amount)||amount<legal.min||amount>legal.max)return false;
   this.pay(player,amount-player.bet);
   this.target=amount;
   if(amount>=legal.fullMinimum)this.minRaise=oldTarget<this.blind?amount:amount-oldTarget;
  }else return false;
  player.actedAt=this.target;
  player.last=player.stack===0&&type!=='fold'?'allin':type==='raise'&&!oldTarget?'bet':type;
  this.advance(seat);
  return true;
 }
 advance(after){
  if(this.live.length===1){this.settle(false);return;}
  const actionable=this.live.filter(player=>player.stack>0);
  const required=actionable.length===1
    ?Math.max(...this.live.filter(player=>player!==actionable[0]).map(player=>player.bet))
    :this.target;
  this.target=required;
  const owes=player=>player.inHand&&!player.folded&&player.stack>0
   &&(player.bet<required||(actionable.length>1&&player.actedAt===null));
  this.turn=this.next(after,owes);
  if(this.turn===null)this.phase=this.street===3?'showdown':'street';
 }
 reveal(){
  if(this.phase==='showdown'){this.settle(true);return;}
  if(this.phase!=='street')return;
  this.street++;
  this.deck.pop();
  for(let count=this.street===1?3:1;count>0;count--)this.board.push(this.deck.pop());
  const betting=this.live.filter(player=>player.stack>0).length>1;
  this.phase=betting?'play':this.street===3?'showdown':'street';
  this.target=0;this.minRaise=this.blind;
  for(const player of this.players){player.bet=0;player.actedAt=null;player.last=null;}
  this.turn=betting?this.next(this.button,player=>player.inHand&&!player.folded&&player.stack>0):null;
 }
 settle(showdown){
  this.showdown=showdown;
  if(showdown)for(const player of this.live){
   const {rank,cards}=evaluateHand([...this.board,...player.cards]);
   player.rank=rank;
   player.bestCards=cards;
  }
  const levels=[...new Set(this.players.map(player=>player.committed))].sort((a,b)=>a-b);
  const pots=[];
  let prior=0;
  for(const level of levels){
   const funded=this.players.filter(player=>player.committed>=level);
   const amount=(level-prior)*funded.length;
   prior=level;
   if(amount===0)continue;
   if(funded.length===1){funded[0].stack+=amount;funded[0].refund+=amount;continue;}
   const eligible=funded.filter(player=>!player.folded);
   if(!eligible.length)throw new Error('Pot has no eligible player');
   const previous=pots.at(-1);
   if(previous&&eligible.length===previous.eligible.length&&eligible.every((player,index)=>player===previous.eligible[index])){
    previous.amount+=amount;
   }else pots.push({amount,eligible});
  }
  for(const {amount,eligible} of pots){
   let winners=eligible.slice(0,1);
   for(const player of eligible.slice(1)){
    const order=showdown?compareHands(player.rank,winners[0].rank):0;
    if(order>0)winners=[player];
    if(order===0)winners.push(player);
   }
   const seats=winners.map(player=>this.players.indexOf(player));
   const distance=seat=>(seat-this.button+this.players.length-1)%this.players.length;
   seats.sort((a,b)=>distance(a)-distance(b));
   for(const [index,seat] of seats.entries()){
    const chips=Math.floor(amount/seats.length)+Number(index<amount%seats.length);
    this.players[seat].stack+=chips;this.players[seat].won+=chips;
   }
   this.awards.push({amount,seats});
  }
  this.phase='result';this.turn=null;
 }
}
