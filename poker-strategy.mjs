import {shuffle} from './rules.mjs';
import {bestHand,compareHands,BIG_BLIND} from './poker-engine.mjs';

function estimateEquity(cards,board,opponents,samples=48){
 const known=new Set([...cards,...board].map(card=>card.id));
 let total=0;
 for(let trial=0;trial<samples;trial++){
  const deck=shuffle().filter(card=>!known.has(card.id));
  const community=board.concat(deck.splice(0,5-board.length));
  const rank=bestHand(cards.concat(community));
  let ties=1;
  for(let opponent=0;opponent<opponents;opponent++){
   const other=bestHand(community.concat(deck.splice(0,2)));
   const order=compareHands(rank,other);
   if(order<0){ties=0;break;}
   if(order===0)ties++;
  }
  if(ties)total+=1/ties;
 }
 return total/samples;
}

export function pokerDecision(table){
 const seat=table.turn, player=table.players[seat], {call,canRaise,min,max}=table.options(seat);
 const opponents=table.live.length-1;
 const equity=estimateEquity(player.cards,table.board,opponents);
 const edge=equity-1/(opponents+1);
 const pressure=call/(table.pot+call);
 // Range uncertainty is greater before the board is known. Discourage overcalling there.
 const discount=table.street<2?.05:.025;
 if(canRaise&&edge>(table.street===0?.16:.12)&&Math.random()<.74){
  const sizing=Math.round(Math.max(BIG_BLIND,table.pot*(edge>.27?.66:.4))/BIG_BLIND)*BIG_BLIND;
  return ['raise',Math.min(max,Math.ceil(Math.max(min,table.target+sizing)/BIG_BLIND)*BIG_BLIND)];
 }
 if(!call)return ['check'];
 if(equity-discount<pressure&&call>BIG_BLIND/2)return ['fold'];
 return ['call'];
}
