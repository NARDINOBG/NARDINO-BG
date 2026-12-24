import {formatMatchCountdown} from './match-waiting.mjs?v=1';

export const PRIVATE_START_DELAY=5*60*1000;
const two=n=>String(n).padStart(2,'0');
export function localStartInput(date){
 return date.getFullYear()+'-'+two(date.getMonth()+1)+'-'+two(date.getDate())+'T'+two(date.getHours())+':'+two(date.getMinutes());
}

// The minute picker is local for humans. An untouched suggestion is anchored to
// the instant of submission and keeps second-level accuracy in the server booking.
export function trackPrivateStart(input,now=Date.now){
 let suggestion=null,edited=false;
 const setEdited=()=>{edited=true;};
 input.addEventListener('input',setEdited);
 input.addEventListener('change',setEdited);
 function suggest(force=false){
  if(force){edited=false;suggestion=null;input.value='';}
  if(!edited&&!input.value){
   suggestion=localStartInput(new Date(now()+PRIVATE_START_DELAY));
   input.value=suggestion;
  }
 }
 function submitted(){
  if(!edited&&input.value===suggestion){
   const date=new Date(now()+PRIVATE_START_DELAY);
   suggestion=localStartInput(date);input.value=suggestion;return date;
  }
  return new Date(input.value);
 }
 return {suggest,submitted};
}

export function matchServerOffset(serverTime,t0,t1,fallback=0){
 const time=Date.parse(serverTime);
 return Number.isFinite(time)?time-(t0+t1)/2:fallback;
}
export function makePrivateCountdown(startsAt){
 const output=document.createElement('output');
 output.dataset.privateStartsAt=startsAt||'';
 output.className='room-meta';
 output.setAttribute('role','timer');output.setAttribute('aria-live','off');output.hidden=true;
 return output;
}
export function tickPrivateCountdowns(root,lang,offset=0){
 if(!root)return;
 const time=Date.now()+offset,fa=lang.startsWith('fa');
 for(const output of root.querySelectorAll('[data-private-starts-at]')){
  const remaining=Date.parse(output.dataset.privateStartsAt)-time;
  output.hidden=!Number.isFinite(remaining)||remaining<=0;
  if(!output.hidden){
   const label=(fa?'زمان تا شروع: ':'Starts in: ')+formatMatchCountdown(remaining,lang);
   if(output.textContent!==label)output.textContent=label;
  }
 }
}
