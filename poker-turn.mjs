import {l,element,row,action} from './practice-ui.mjs';
import {BIG_BLIND} from './poker-engine.mjs';

function adjust(text,label,change){
 const button=action(text,()=>{});
 button.setAttribute('aria-label',label);
 let delay,repeat;
 const stop=()=>{clearTimeout(delay);clearInterval(repeat);};
 button.onpointerdown=event=>{
  if(event.button!==0)return;
  button.setPointerCapture(event.pointerId);
  change();
  delay=setTimeout(()=>{if(button.isConnected)change();repeat=setInterval(()=>button.isConnected?change():stop(),85);},320);
 };
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=stop;
 button.onclick=event=>{if(event.detail===0)change();};
 return button;
}
export function pokerTurn(options,choose,isBet=false,stepSize=BIG_BLIND,deadline=null){
 if(!options)return null;
 const {call,min,max,canRaise}=options;
 const bar=row('poker-turn',action(l('Fold','فولد'),()=>choose('fold')),
  action(call?l('Call ','کال ')+call:l('Check','چک'),()=>choose(call?'call':'check')));
 bar.setAttribute('aria-label',l('Your turn','نوبت شما'));
 if(deadline){
  const clock=element('output','','poker-control-clock');bar.prepend(clock);
  const update=()=>{clock.textContent=Math.max(0,Math.ceil((deadline-Date.now())/1000))+'s';};
  update();
  const id=setInterval(()=>{if(bar.isConnected)update();else clearInterval(id);},200);
 }
 if(!canRaise)return bar;
 const verb=isBet?l('Bet','شرط'):l('Raise','ریز');
 const open=action(verb,()=>{panel.hidden=!panel.hidden;open.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)dial.focus({preventScroll:Boolean(bar.closest('.poker-heads'))});});
 open.setAttribute('aria-expanded','false');open.className='turn-raise';
 const amounts=[min];
 for(let amount=Math.ceil((min+1)/stepSize)*stepSize;amount<max;amount+=stepSize)amounts.push(amount);
 if(max>min)amounts.push(max);
 const dial=element('input');dial.type='range';dial.min=0;dial.max=amounts.length-1;dial.value=0;
 dial.setAttribute('aria-label',l('Bet amount','مبلغ شرط'));
 const total=element('output');
 const confirm=action('',()=>choose('raise',amounts[Number(dial.value)]));
 function sync(){
  const value=amounts[Number(dial.value)], allIn=value===max;
  total.textContent=value+' / '+max;
  dial.setAttribute('aria-valuetext',allIn?l('All-in ','آل‌این ')+value:String(value));
  dial.style.setProperty('--filled',(amounts.length===1?100:Number(dial.value)/(amounts.length-1)*100)+'%');
  confirm.textContent=(allIn?l('All-in','آل‌این'):verb)+' '+value;
  confirm.classList.toggle('turn-all-in',allIn);
 }
 function step(by){dial.value=Math.min(amounts.length-1,Math.max(0,Number(dial.value)+by));sync();}
 dial.oninput=sync;
 const panel=row('turn-dial',total,row('turn-dial-track',
  adjust('−',l('Decrease bet','کاهش مبلغ'),()=>step(-1)),dial,
  adjust('+',l('Increase bet','افزایش مبلغ'),()=>step(1))),confirm);
 panel.hidden=true;bar.append(open,panel);sync();return bar;
}
export function flyFold(felt,cards,seat){
 if(!cards?.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const player=seat.getBoundingClientRect(), table=felt.getBoundingClientRect();
 const dealer=(felt.querySelector('.poker-dealer,.poker-seat[data-seat="1"]')??felt).getBoundingClientRect();
 for(const [index] of cards.entries()){
  const card=element('span','✦','poker-muck back');
  card.setAttribute('aria-hidden','true');
  felt.append(card);
  const x=player.left+player.width/2-table.left,y=player.top+player.height/2-table.top;
  const dx=dealer.left+dealer.width/2-table.left,dy=dealer.top+dealer.height/2-table.top;
  const animation=card.animate([
   {transform:'translate('+x+'px,'+y+'px) rotate(0deg)',opacity:1},
   {transform:'translate('+table.width/2+'px,'+table.height*.52+'px) rotate('+(index?20:-20)+'deg)',opacity:1,offset:.42},
   {transform:'translate('+dx+'px,'+dy+'px) scale(.65)',opacity:0}
  ],{duration:700,delay:index*60,easing:'ease-in-out',fill:'both'});
  animation.finished.then(()=>card.remove(),()=>card.remove());
 }
}
