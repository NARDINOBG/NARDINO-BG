// Client-side move guidance. The server validates and applies every move.
function possibleForDie(s,side,die){
 const p=s.points,bar=(side==='w'?s.barW:s.barB)||0,home=side==='w'?[1,6]:[19,24];
 const can=n=>side==='w'?p[n-1]>-2:p[n-1]<2;
 if(bar){let n=side==='w'?25-die:die;return can(n)?[[0,n,die]]:[]}
 const owned=n=>side==='w'?p[n-1]>0:p[n-1]<0;
 const allHome=p.every((n,i)=>!owned(i+1)||((i+1)>=home[0]&&(i+1)<=home[1]));
 const furthest=side==='w'?Math.max(0,...p.map((v,i)=>owned(i+1)?i+1:0)):Math.min(25,...p.map((v,i)=>owned(i+1)?i+1:25));
 const out=[];
 for(let n=1;n<=24;n++){
   if(!owned(n))continue;
   const target=n+(side==='w'?-die:die);
   if(target>=1&&target<=24){if(can(target))out.push([n,target,die])}
   else if(allHome&&n>=home[0]&&n<=home[1]&&(side==='w'?(target===0||n===furthest):(target===25||n===furthest)))out.push([n,25,die]);
 }
 return out;
}
// A single tap on a checker plays its preferred legal die. The server remains authoritative.
// Track checkers that hit in their own home board until the turn ends.
function hitMarkers(s){
 return Array.isArray(s.traditionalHitPoints)?s.traditionalHitPoints.map(Number):Number(s.traditionalHitPoint)>0?[Number(s.traditionalHitPoint)]:[];
}
function inHome(side,point){return side==='w'?point>=1&&point<=6:point>=19&&point<=24}
function localSimulate(s,side,from,to){
 const n={...s,points:s.points.slice()},step=side==='w'?1:-1;
 const markers=hitMarkers(s).slice(),marked=markers.filter(p=>p===from).length;
 const movingMarked=from>0&&marked>0&&marked>=s.points[from-1]*step;
 if(movingMarked)markers.splice(markers.indexOf(from),1);
 if(to!==25&&(movingMarked||(s.points[to-1]===-step&&inHome(side,to))))markers.push(to);
 n.traditionalHitPoints=markers;n.traditionalHitPoint=markers.at(-1)||0;
 if(from===0){if(side==='w')n.barW=(n.barW||0)-1;else n.barB=(n.barB||0)-1}
 else n.points[from-1]-=step;
 if(to===25){if(side==='w')n.offW=(n.offW||0)+1;else n.offB=(n.offB||0)+1}
 else if(n.points[to-1]===-step){n.points[to-1]=step;if(side==='w')n.barB=(n.barB||0)+1;else n.barW=(n.barW||0)+1}
 else n.points[to-1]+=step;
 return n;
}
function lastHomeHighMove(s,side,dice,choices){
 if(dice.length!==2||dice[0]===dice[1]||(side==='w'?s.barW:s.barB)>0)return [];
 const sign=side==='w'?1:-1;
 const outside=s.points.map((v,i)=>({p:i+1,n:v*sign})).filter(x=>x.n>0&&!inHome(side,x.p));
 if(outside.reduce((sum,x)=>sum+x.n,0)!==1)return [];
 const higher=Math.max(...dice);
 return choices.filter(([from,to,die])=>from===outside[0].p&&inHome(side,to)&&die===higher);
}
function candidateMoves(s,side,dice,traditional){
 const choices=[...new Set(dice)].flatMap(die=>possibleForDie(s,side,die));
 if(!traditional)return choices;
 const markers=hitMarkers(s),sign=side==='w'?1:-1;
 // The hitter can hit again or land on an empty point, but cannot move
 // onto its own checker this turn. A different checker may cover the hitter.
 const allowed=markers.length?choices.filter(([from,to])=>{
  if(to===25||s.points[to-1]*sign<=0)return true;
  if(from===0)return true;
  const marked=markers.filter(point=>point===from).length;
  return !marked||s.points[from-1]*sign>marked;
 }):choices;
 const forced=lastHomeHighMove(s,side,dice,allowed);
 return forced.length?forced:allowed;
}
function localMaxMoves(s,side,dice,memo,traditional){
 if(!dice.length)return 0;
 const key=dice.slice().sort((a,b)=>a-b).join(',')+'|'+hitMarkers(s).sort((a,b)=>a-b).join(',')+'|'+s.points.join(',')+'|'+(s.barW||0)+'|'+(s.barB||0)+'|'+(s.offW||0)+'|'+(s.offB||0);
 if(memo.has(key))return memo.get(key);
 let best=0;
 for(const [from,to,die] of candidateMoves(s,side,dice,traditional)){
  const rest=dice.slice();rest.splice(rest.indexOf(die),1);
  best=Math.max(best,1+localMaxMoves(localSimulate(s,side,from,to),side,rest,memo,traditional));
  if(best===dice.length)break;
 }
 memo.set(key,best);return best;
}
function legalMoves(game,role,traditional){
 if(!game||game.phase!=='move'||game.turn!==role)return [];
 const dice=(game.remaining||[]).map(Number),memo=new Map();
 if(!dice.length)return [];
 const max=localMaxMoves(game,role,dice,memo,traditional);
 const choices=candidateMoves(game,role,dice,traditional);
 const higherLegal=Math.max(0,...choices.map(m=>m[2]));
 const legal=choices.filter(([from,to,die])=>{
  // International rules retain the higher-die tie-break when only one die can be used.
  if(!traditional&&max===1&&dice.length>1&&die<higherLegal)return false;
  const rest=dice.slice();rest.splice(rest.indexOf(die),1);
  return 1+localMaxMoves(localSimulate(game,role,from,to),role,rest,memo,traditional)>=max;
 });
 if(traditional&&dice.length===2&&dice[0]!==dice[1]){
  // In Iranian bear-off, take the higher legal removal before spending
  // the lower die. Do not sacrifice a playable second die to force it.
  const high=Math.max(...dice);
  const highBearOff=legal.filter(([,to,die])=>to===25&&die===high);
  if(highBearOff.length)return highBearOff;
 }
 return legal;
}

function simulateDie(position,[from,to,die]){
 const next=localSimulate(position,position.turn,from,to);
 next.remaining=position.remaining.slice();
 next.remaining.splice(next.remaining.indexOf(die),1);
 return next;
}
function computerPositionKey(position){
 const {points,barW,barB,offW,offB,traditionalHitPoint,remaining}=position;
 return [points.join(','),barW,barB,offW,offB,hitMarkers(position).sort((a,b)=>a-b).join(','),remaining.slice().sort().join(',')].join('|');
}
export {inHome,hitMarkers,localSimulate,legalMoves,simulateDie,computerPositionKey};
