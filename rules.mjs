export const suits=['♠','♥','♣','♦'];
export const ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
export const modes={classic:'حکم معمولی',sars:'سرس (سراس)',nars:'نرس',aceNars:'آس‌نرس'};
export function rankValue(card,mode){
 if(mode==='nars')return 12-card.value;
 if(mode==='aceNars')return card.value===12?12:11-card.value;
 return card.value;
}
export function cardStrength(card,led,trump,mode){
 return rankValue(card,mode)+(card.suit===trump?26:card.suit===led?13:0);
}
export const team=seat=>seat%2;
const right=seat=>(seat+1)%4;

export function shuffle(){
 const deck=suits.flatMap(suit=>ranks.map((rank,value)=>({id:rank+suit,rank,suit,value})));
 for(let i=deck.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [deck[i],deck[j]]=[deck[j],deck[i]];
 }
 return deck;
}

export function drawHakem(){
 const deck=shuffle();
 const seats=[0,1,2,3];
 let tied=seats, round;
 const rounds=[];
 do{
  round=tied.map(seat=>({seat,card:deck.pop()}));
  rounds.push(round);
  const high=Math.max(...round.map(entry=>entry.card.value));
  tied=round.filter(entry=>entry.card.value===high).map(entry=>entry.seat);
 }while(tied.length>1);
 return {hakem:tied[0],rounds};
}

export function newHand(previous,firstHakem,mode=previous?.mode??'classic'){
 const hakem=previous?.nextHakem??firstHakem??drawHakem().hakem;
 const deck=shuffle();
 const hands=[[],[],[],[]];
 hands[hakem]=deck.splice(0,5);
 const game={hakem,hands,deck,turn:hakem,trump:null,trick:[],last:[],tricks:[0,0],
  scores:previous?.scores??[0,0],phase:'trump',mode};
 return mode==='classic'?game:declareTrump(game,null);
}

export function declareTrump(game,trump){
 if(game.phase!=='trump'||((game.mode??'classic')==='classic'?!suits.includes(trump):trump!==null))return game;
 const deck=game.deck.slice(),hands=game.hands.map(hand=>hand.slice());
 for(let offset=1;offset<4;offset++)hands[(game.hakem+offset)%4].push(...deck.splice(0,5));
 for(let round=0;round<2;round++){
  for(let offset=0;offset<4;offset++)hands[(game.hakem+offset)%4].push(...deck.splice(0,4));
 }
 return {...game,hands,deck,trump,phase:'play'};
}

export function legalCards(game){
 if(game.phase!=='play')return [];
 const hand=game.hands[game.turn],led=game.trick[0]?.card.suit;
 const same=hand.filter(card=>card.suit===led);
 return same.length?same:hand;
}

export function playCard(game,id){
 const card=legalCards(game).find(candidate=>candidate.id===id);
 if(!card)return game;
 const hands=game.hands.map((hand,seat)=>seat===game.turn?hand.filter(c=>c.id!==id):hand);
 const trick=[...game.trick,{seat:game.turn,card}];
 if(trick.length<4)return {...game,hands,trick,turn:right(game.turn)};
 const led=trick[0].card.suit;
 const strength=c=>cardStrength(c,led,game.trump,game.mode);
 const winner=trick.reduce((best,entry)=>strength(entry.card)>strength(best.card)?entry:best).seat;
 const side=team(winner),tricks=game.tricks.slice();
 tricks[side]++;
 const next={...game,hands,trick:[],last:trick,lastWinner:winner,tricks,turn:winner};
 if(tricks[side]<7)return next;
 const hakemWon=team(game.hakem)===side;
 const points=1,scores=game.scores.slice();
 scores[side]+=points;
 return {...next,scores,points,winner:side,nextHakem:hakemWon?game.hakem:right(game.hakem),
  phase:scores[side]>=7?'match-over':'hand-over'};
}
