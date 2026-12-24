// Navigation over an already-recorded match. No engine, clock, or game mutations.
function sameCheckers(a,b){
 return a.barW===b.barW && a.barB===b.barB && a.offW===b.offW && a.offB===b.offB &&
  a.points.every((n,i)=>n===b.points[i]);
}
export function reviewTimeline(frames){
 const steps=[];
 for(let i=0;i<frames.length;i++){
  const frame=frames[i],last=steps.at(-1)?.frame,prior=frames[i-1];
  if(!last||frame.handNumber!==last.handNumber||!sameCheckers(frame,last)||frame.move||
     (frame.blocked&&(!prior?.blocked||frame.turn!==prior.turn))){
   steps.push({index:i,frame});
  }
 }
 return steps;
}
export function hasReviewHistory(frames){
 for(let i=frames.length-1;i>0;i--){
  const a=frames[i],b=frames[i-1];
  if(a.move||a.blocked||a.handNumber!==b.handNumber||!sameCheckers(a,b))return true;
 }
 return false;
}
export function seekReview(steps,cursor,direction){
 if(!steps.length)return null;
 if(cursor===null){
  // Live usually already shows the last move's board. A blocked roll may have
  // auto-passed without the player seeing it, so show that event first.
  if(direction>0)return null;
  const last=steps.at(-1);
  return last.frame.blocked?last.index:steps.at(-2)?.index??null;
 }
 if(direction<0){for(let i=steps.length-1;i>=0;i--)if(steps[i].index<cursor)return steps[i].index;return cursor;}
 return steps.find(step=>step.index>cursor)?.index??null;
}
