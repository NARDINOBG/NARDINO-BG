const board=document.getElementById('board');
const badge=document.createElement('span');
badge.id='turn-cue';
badge.setAttribute('role','status');
badge.setAttribute('aria-atomic','true');
badge.hidden=true;
board.append(badge);

// Keep the cue stable across renders of the same turn (including auto-roll).
export function showTurn(side,viewer,fa,spectator=false){
 const cue=side==='w'||side==='b'?(side===viewer?'local':'opponent'):'';
 if(board.dataset.turnCue!==cue)board.dataset.turnCue=cue;
 badge.hidden=!cue;
 const message=cue?(spectator?(fa?'نوبت بازی':'To play'):cue==='local'?(fa?'نوبت شما':'Your turn'):(fa?'نوبت حریف':'Opponent’s turn')):'';
 if(badge.textContent!==message)badge.textContent=message;
 badge.dir=fa?'rtl':'ltr';
}

// A double is four independent uses. Consume counts, not just face values.
export function diceSlots(values,remaining,preview=false){
 const doubles=!preview&&values.length===2&&values[0]===values[1];
 const available=[...remaining];
 const faces=doubles?Array(4).fill(values[0]):values;
 return faces.map(face=>{
  const i=available.indexOf(face);
  if(i!==-1)available.splice(i,1);
  return {face,spent:!preview&&i===-1};
 });
}

export function dieLabel(face,spent,fa){
 return (fa?'تاس ':'Die ')+face+(spent?(fa?' · مصرف شده':' · Used'):'');
}
