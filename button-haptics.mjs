// Small physical feedback for intentional button presses, when the platform exposes it.
if(typeof navigator.vibrate==='function'&&!document.documentElement.hasAttribute('data-nardino-button-haptics')){
 document.documentElement.setAttribute('data-nardino-button-haptics','');
 const selector='button,input[type="button"],input[type="submit"],input[type="checkbox"],input[type="radio"],[role="button"],a.bg-choice,a.lab-entry-mode,a.choice-open';
 let last=-Infinity;
 document.addEventListener('click',event=>{
  if(!event.isTrusted||event.detail===0||event.pointerType==='mouse'||document.hidden)return;
  const action=event.composedPath().find(node=>node.matches?.(selector));
  if(!action||action.matches(':disabled,[aria-disabled="true"]')||action.closest('[inert]'))return;
  const now=performance.now();if(now-last<70)return;
  last=now;try{navigator.vibrate(10);}catch{}
 },true);
}
