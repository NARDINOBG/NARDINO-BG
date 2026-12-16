// Select an obligatory checker move without making a strategic choice.
export function forcedCheckerMove(position,choices,{equivalentBearOff=false}={}){
 if(choices.length<2)return choices[0]||null;
 const bar=position.turn==='w'?position.barW:position.barB;
 // If multiple checkers are on the bar and both distinct dice can legally
 // enter, the entries commute: the dice land on different points, and no
 // checker can move elsewhere until both entries have been played.
 if(bar>=2&&choices.length===2&&choices.every(([from])=>from===0)&&
    choices[0][1]!==choices[1][1]&&choices[0][2]!==choices[1][2]){
  return choices[0][2]>choices[1][2]?choices[0]:choices[1];
 }
 // Two dice removing two checkers from the same point differ only in order.
 // If any other legal move exists, leave the decision with the player.
 if(equivalentBearOff&&choices.length===2){
  const [[from,to,die],[otherFrom,otherTo,otherDie]]=choices;
  const count=position.points[from-1]*(position.turn==='w'?1:-1);
  if(from>0&&from===otherFrom&&to===25&&otherTo===25&&die!==otherDie&&count>=2){
   return die>otherDie?choices[0]:choices[1];
  }
 }
 // Different legal moves are the player's choice, even if their end positions match.
 return null;
}
