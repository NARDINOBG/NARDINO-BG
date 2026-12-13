// Select an obligatory checker move without making a strategic choice.
export function forcedCheckerMove(position,choices){
 if(choices.length<2)return choices[0]||null;
 const bar=position.turn==='w'?position.barW:position.barB;
 // If multiple checkers are on the bar and both distinct dice can legally
 // enter, the entries commute: the dice land on different points, and no
 // checker can move elsewhere until both entries have been played.
 if(bar>=2&&choices.length===2&&choices.every(([from])=>from===0)&&
    choices[0][1]!==choices[1][1]&&choices[0][2]!==choices[1][2]){
  return choices[0][2]>choices[1][2]?choices[0]:choices[1];
 }
 // Different legal moves are the player's choice, even if their end positions match.
 return null;
}
