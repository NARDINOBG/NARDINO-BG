import {legalMoves,simulateDie} from './solo-rules.mjs?v=313-player-choice';

const pip=n=>Number.isInteger(n)&&n>=1&&n<=6;
const fields=['barW','barB','offW','offB'];
const counts=f=>fields.map(k=>f[k]);
const sorted=a=>a.slice().sort((x,y)=>x-y).join(',');
const sameBoard=(a,b)=>fields.every(k=>a[k]===b[k])&&a.points.every((n,i)=>n===b.points[i]);
const sameRemaining=(a,b)=>sorted(a.remaining)===sorted(b.remaining);
const sameRoll=(a,b)=>a.handNumber===b.handNumber&&a.turn===b.turn&&sorted(a.dice)===sorted(b.dice);
function frame(raw){
 if(!raw||!Array.isArray(raw.points)||raw.points.length!==24||!raw.points.every(n=>Number.isInteger(n)&&Math.abs(n)<=15))return null;
 const aux=fields.map(k=>raw[k]??0);
 const [w,b,ow,ob]=aux;
 if(aux.some(n=>!Number.isInteger(n)||n<0||n>15))return null;
 if(w+ow+raw.points.reduce((sum,n)=>sum+Math.max(0,n),0)!==15||b+ob+raw.points.reduce((sum,n)=>sum+Math.max(0,-n),0)!==15)return null;
 const number=raw.gameNumber;
 if(!Number.isInteger(number)||number<1||number>1000)return null;
 const turn=raw.turn;if(turn!=='w'&&turn!=='b')return null;
 const phase=raw.phase;if(!['opening','roll','move','ready_end','finished'].includes(phase))return null;
 const dice=raw.dice??[],remaining=raw.remaining??[];
 if(!Array.isArray(dice)||dice.length>2||!dice.every(pip)||!Array.isArray(remaining)||remaining.length>4||!remaining.every(pip))return null;
 return {points:raw.points.slice(),barW:w,barB:b,offW:ow,offB:ob,turn,phase,dice:dice.slice(),remaining:remaining.slice(),handNumber:number};
}
const rollStart=f=>f.phase==='move'&&f.dice.length===2&&sorted(f.remaining)===sorted(f.dice[0]===f.dice[1]?Array(4).fill(f.dice[0]):f.dice);
const guidance=f=>legalMoves({...f,phase:'move'},f.turn,false);

/** Turn reconstruction uses archived server snapshots, not inferred roll outcomes. */
export function archivedAnalysisTurns(input){
 const turns=[],hands=new Set();
 let stack=null, invalid=!Array.isArray(input), skipped=0;
 const finish=(boundary=false)=>{
  if(!stack)return;
  const first=stack[0],last=stack.at(-1),moves=stack.slice(1).map(row=>row.move);
  if(moves.length){
   if(last.state[last.state.turn==='w'?'offW':'offB']===15||
      boundary&&(!last.state.remaining.length||guidance(last.state).length===0)){
    turns.push({before:first.state,played:last.state,moves});
   }else skipped++;
  }
  stack=null;
 };
 for(const raw of Array.isArray(input)?input.slice(-8000):[]){
  let f=frame(raw);
  if(!f){invalid=true;if(stack)skipped++;stack=null;continue;}
  hands.add(f.handNumber);
  if(!stack){if(rollStart(f))stack=[{state:f}];continue;}
  const before=stack[0].state,prev=stack.at(-1).state;
  // A wire snapshot can switch the turn before the archived ready_end frame.
  // Recover only when the old roll is still present and one legal die proves the position.
  if(f.phase==='roll'&&f.turn!==before.turn&&f.handNumber===before.handNumber&&
     f.dice.length===2&&sorted(f.dice)===sorted(before.dice)&&!f.remaining.length&&!sameBoard(prev,f)){
   const candidates=guidance(prev).map(move=>simulateDie({...prev,phase:'move'},move))
     .filter(applied=>sameBoard(applied,f)&&(!applied.remaining.length||!guidance(applied).length));
   if(candidates.length===1)f={...f,turn:before.turn,phase:'ready_end',remaining:candidates[0].remaining};
  }
  // Changed hand numbers or a roll-phase snapshot delimit the prior turn.
  const terminal=f.handNumber===before.handNumber&&f.phase==='finished'&&f[f.turn==='w'?'offW':'offB']===15&&f.turn===before.turn;
  if(!terminal&&(!sameRoll(before,f)||!['move','ready_end'].includes(f.phase))){
   finish(true);if(rollStart(f))stack=[{state:f}];continue;
  }
  if(sameBoard(prev,f)&&sameRemaining(prev,f))continue;
  const undoIndex=stack.findLastIndex(row=>sameBoard(row.state,f)&&sameRemaining(row.state,f));
  if(undoIndex>=0){stack=stack.slice(0,undoIndex+1);continue;}
  const moves=guidance(prev).filter(move=>{
   const applied=simulateDie({...prev,phase:'move'},move);
   return sameBoard(applied,f)&&(sameRemaining(applied,f)||terminal&&f.remaining.length===0);
  });
  if(moves.length!==1){skipped++;stack=null;if(rollStart(f))stack=[{state:f}];continue;}
  const move=moves[0];
  // Keep the real consumed die even if the server clears the last roll on the winning snapshot.
  const played=terminal&&!f.remaining.length?{...f,remaining:simulateDie({...prev,phase:'move'},move).remaining}:f;
  stack.push({state:played,move});if(terminal)finish(true);
 }
 finish(false);
 return {turns,handIds:[...hands].sort((a,b)=>a-b),skipped,invalid};
}
