// Select an obligatory checker move without making a strategic choice.
export function forcedCheckerMove(position,choices,{moves,apply,key}){
 if(choices.length<2)return choices[0]||null;
 const bar=position.turn==='w'?position.barW:position.barB;
 // If multiple checkers are on the bar and both distinct dice can legally
 // enter, the entries commute: the dice land on different points, and no
 // checker can move elsewhere until both entries have been played.
 if(bar>=2&&choices.length===2&&choices.every(([from])=>from===0)&&
    choices[0][1]!==choices[1][1]&&choices[0][2]!==choices[1][2]){
  return choices[0][2]>choices[1][2]?choices[0]:choices[1];
 }
 // Otherwise different orders are automatic only if all legal continuations
 // finish with the identical position, remaining dice, and hit restrictions.
 const seen=new Set();
 let endKey;
 function sameOutcome(state){
  const id=key(state);
  if(seen.has(id))return true;
  if(seen.size>=256)return false; // When in doubt, leave the decision to the player.
  seen.add(id);
  const next=state.offW===15||state.offB===15?[]:moves(state);
  if(!next.length){
   if(endKey===undefined)endKey=id;
   return endKey===id;
  }
  return next.every(move=>sameOutcome(apply(state,move)));
 }
 return choices.every(move=>sameOutcome(apply(position,move)))?choices[0]:null;
}
