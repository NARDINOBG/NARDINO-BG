// Conservative dead-cube policy in match play; estimated equal-skill match chances
// are only a tie-break, not a claim of tournament-calibrated cubeful equity.
export function masterCubeAction(probabilities,roller,score,target,stake,responding){
 const who=roller==='b'?'b':'w',opponent=who==='b'?'w':'b';
 const away=target-score[who],otherAway=target-score[opponent];
 const [w,g,b,l,k]=probabilities;
 const odds=[w-g,g-b,b,1-w-l,l-k,k];
 const memo=new Map();
 function equity(a,b){
  if(a<=0)return 1;if(b<=0)return 0;
  const key=a*128+b;if(!memo.has(key))memo.set(key,(equity(a-1,b)+equity(a,b-1))/2);
  return memo.get(key);
 }
 function play(value){
  return odds.reduce((n,p,i)=>n+p*(i<3?equity(away-(i+1)*value,otherAway):equity(away,otherAway-(i-2)*value)),0);
 }
 const walk=equity(away-stake,otherAway),doubled=play(stake*2),current=play(stake);
 if(responding)return doubled>walk+.006?'pass':'take';
 if(w<.65||stake>=away&&stake>=otherAway)return 'roll';
 return Math.min(walk,doubled)>current+.014?'offer':'roll';
}
