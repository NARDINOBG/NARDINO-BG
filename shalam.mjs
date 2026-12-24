import {readProgress,saveProgress} from './practice-progress.mjs';
import {collectTrick,presentHandScore} from './trick-presentation.mjs?v=recorded-foley';
import {face} from './card-face.mjs';
import {tableSound} from './sound.mjs?v=recorded-foley';
import {TURN_MS,BANK_MS,remaining} from './clocks.mjs';
import {shuffle,suits,cardStrength,legalCards} from './rules.mjs';
import {l,board,element,action,row} from './practice-ui.mjs';

const point=card=>card.rank==='A'||card.rank==='10'?10:card.rank==='5'?5:0;
const bidOptions=Array.from({length:14},(_,i)=>100+i*5);
const teamName=side=>side===0?l('Your team','تیم شما'):l('Opponents','حریفان');
const seatName=seat=>[l('You','شما'),l('East','شرق'),l('Partner','یار شما'),l('West','غرب')][seat];
const el=id=>document.getElementById(id);
const table=el('table'), gameSound=tableSound(el('tableSound'));
const sound=Object.fromEntries(Object.entries(gameSound).map(([key,play])=>[key,(...args)=>{if(!table.closest('.table-workspace').hidden)play(...args);} ]));
document.addEventListener('trick-room-card-played',()=>gameSound.effect('cardPlay'));
document.addEventListener('trick-room-card-collected',()=>gameSound.effect('cardCollect'));
document.addEventListener('trick-room-hand-points',()=>gameSound.handPoint());
const spots=['you','right','top','left'];
let scores=[0,0], opener=-1, game, timer, deadline, lastTone, paused=false, bankStage=false;
let banks=Array(4).fill(BANK_MS), drag;
const auto=()=>el('autoPlay').checked;
function deal(){
 clearTimeout(timer);
 opener=(opener+1)%4;
 const deck=shuffle();
 const knownDeck=deck.slice();
 const hands=Array.from({length:4},()=>deck.splice(0,12));
 game={phase:'bid',mode:'classic',turn:opener,hands,talon:deck,passed:new Set(),bid:95,bidder:null,
  trump:null,trick:[],last:[],seen:[],knownDeck,discard:new Set(),collect:[0,0],capture:[0,0],rounds:0,outcome:''};
 update();
}
function nextBid(){
 for(let i=1;i<=4;i++){
  const seat=(game.turn+i)%4;
  if(!game.passed.has(seat))return seat;
 }
 return null;
}
function bid(amount){
 if(paused)return;
 debitBank();
 if(amount) {game.bid=amount;game.bidder=game.turn;}
 else game.passed.add(game.turn);
 if(game.passed.size===4){game.outcome='all-pass';game.phase='done';update();return;}
 if(game.bidder!==null&&(game.passed.size===3||amount===165)){
  game.turn=game.bidder;
  game.hands[game.bidder].push(...game.talon);
  game.phase='exchange';
 }else game.turn=nextBid();
 update();
}
function exchange(){
 if(paused)return;
 debitBank();
 const cards=game.hands[game.bidder];
 const discarded=cards.filter(card=>game.discard.has(card.id));
 game.hands[game.bidder]=cards.filter(card=>!game.discard.has(card.id));
 game.capture[game.bidder%2]=5+discarded.reduce((sum,card)=>sum+point(card),0);
 game.phase='play';update();
}
function play(card){
 if(paused||!legalCards(game).includes(card))return;
 debitBank();sound.effect('cardPlay');
 const seat=game.turn;
 game.hands[seat]=game.hands[seat].filter(candidate=>candidate!==card);
 game.trick.push({seat,card});
 game.turn=(seat+1)%4;
 if(game.trick.length===4){
  const led=game.trick[0].card.suit;
  const winner=game.trick.reduce((best,current)=>cardStrength(current.card,led,game.trump,'classic')>
   cardStrength(best.card,led,game.trump,'classic')?current:best).seat;
  game.capture[winner%2]+=5+game.trick.reduce((sum,entry)=>sum+point(entry.card),0);
  game.turn=winner;game.rounds++;game.phase='review';
 }
 update();
}
function score(){
 const side=game.bidder%2, other=1-side, captured=game.capture[side], defended=game.capture[other];
 if(game.bid===165){
  scores[side]+=captured===165?330:-165;
  scores[other]+=captured===165?-330:165;
 }else{
  scores[side]+=captured>=game.bid?game.bid:-(defended>=85?2:1)*game.bid;
  scores[other]+=defended;
 }
 game.outcome=captured>=game.bid?'made':'failed';
 game.phase='done';
}

function update(){
 clearTimeout(timer);

 bankStage=false;deadline=0;lastTone=null;
 schedule();render();
}
function debitBank(){if(bankStage&&game.turn===0&&deadline)banks[0]=remaining(deadline);}
function schedule(heldTime){
 clearTimeout(timer);
 if(paused||!game||['done','scoring'].includes(game.phase))return;
 const acting=game.phase!=='review';
 const delay=heldTime??(acting?(game.turn===0?(bankStage?banks[0]:TURN_MS):620):470);
 deadline=Date.now()+delay;
 timer=setTimeout(()=>{
  if(!acting){
   const current=game;
   const side=game.turn%2;
   const stack=el(side===0?'nearCapture':'rightCapture');
   sound.effect('cardCollect');
   const duration=collectTrick([...el('drop').children],stack.querySelector('[data-next]'));
   timer=setTimeout(()=>{
    if(game!==current)return;
    game.last=game.trick;game.seen.push(...game.trick.map(entry=>entry.card));game.trick=[];
    game.collect[side]++;
    if(game.rounds===12){
     const bidder=game.bidder%2;
     const winningSide=game.capture[bidder]>=game.bid?bidder:1-bidder;
     stack.querySelector('[data-next]')?.classList.remove('empty');
     const stacks=['near','right'].map(name=>el(name+'Capture').querySelectorAll('.back:not(.empty)'));
     const targets=el('score').querySelectorAll('.practice-score span');
     sound.handPoint();
     const travel=presentHandScore(stacks,targets,[winningSide]);
     game.phase='scoring';deadline=0;
     const finish=()=>{if(game===current){score();update();}};
     if(travel)timer=setTimeout(finish,travel);else finish();
     return;
    }
    game.phase='play';update();
   },duration);
  }else if(game.turn!==0||auto())bot();
  else if(!bankStage){bankStage=true;schedule();}
  else{
   banks[0]=0;scores[1]=Math.max(1165,scores[0]+1,scores[1]);game.outcome='timeout';game.phase='done';update();
  }
 },delay);
}
function trickChoice(){
 const led=game.trick[0]?.card.suit;
 const seats=Array.from({length:3-game.trick.length},(_,index)=>(game.turn+index+1)%4);
 const strength=(card,suit)=>cardStrength(card,suit,game.trump,'classic');
 const cost=card=>card.value+point(card)*.42+(card.suit===game.trump?11:0);
 const available=legalCards(game);
 const highest=game.trick.reduce((best,entry)=>!best||strength(entry.card,led)>strength(best.card,led)?entry:best,null);
 return available.slice().sort((a,b)=>evaluate(b)-evaluate(a))[0];
 function evaluate(card){
  const suit=led??card.suit, takes=!highest||strength(card,suit)>strength(highest.card,suit);
  const partnerWinning=highest&&highest.seat%2===game.turn%2;
  const played=new Set([...game.seen,...game.hands[game.turn],...game.trick.map(entry=>entry.card)].map(item=>item.id));
  const unseen=game.knownDeck.filter(item=>!played.has(item.id));
  const best=takes?card:highest.card;
  const defeating=unseen.filter(item=>strength(item,suit)>strength(best,suit)&&
   (item.suit===suit||item.suit===game.trump)).length;
  const risk=Math.min(1,defeating*seats.filter(seat=>seat%2!==game.turn%2).length*.18);
  const onTable=game.trick.reduce((sum,entry)=>sum+point(entry.card),5);
  const payoff=takes||partnerWinning?(onTable+point(card))*(1-risk):-point(card)*.85;
  return payoff-cost(card)*.22;
 }
}
function bot(){
 const hand=game.hands[game.turn];
 if(game.phase==='bid'){
  const power=hand.reduce((sum,card)=>sum+Math.max(0,card.value-7),0);
  const aiming=power>=28?115:power>=19?105:power>=14?100:0;
  bid(game.bid<aiming?game.bid+5:0);
 }else if(game.phase==='exchange'){
  const strength=suit=>hand.filter(card=>card.suit===suit).reduce((sum,card)=>sum+4+card.value/4,0);
  game.trump=suits.reduce((best,suit)=>strength(suit)>strength(best)?suit:best);
  const ordered=hand.slice().sort((a,b)=>(a.value+20*(a.suit===game.trump))-(b.value+20*(b.suit===game.trump)));
  game.discard=new Set(ordered.slice(0,4).map(card=>card.id));exchange();
 }else{
  play(trickChoice());
 }
}
function bidControls(){
 const select=element('select');select.setAttribute('aria-label',l('Bid amount','مبلغ پیشنهاد'));
 for(const amount of bidOptions.filter(value=>value>game.bid)){
  const option=element('option',amount===165?l('Shelem · 165','شلم · ۱۶۵'):String(amount));
  option.value=amount;select.append(option);
 }
 return [select,action(l('Bid','پیشنهاد'),()=>bid(Number(select.value))),action(l('Pass','پاس'),()=>bid(0))];
}
function saveMatch(){
 if(game&&game.phase!=='scoring')saveProgress({game:{...game,passed:[...game.passed],discard:[...game.discard]},scores,opener,banks,bankStage,paused,
  time:paused?heldTime:remaining(deadline),autoPlay:auto(),appearance:{...table.dataset}});
}
function render(){
 saveMatch();
 el('pauseMatch').disabled=!game||['done','scoring'].includes(game.phase);
 el('pauseMatch').firstElementChild.textContent=paused?l('Resume','ادامه'):l('Pause','توقف');
 const scoreboard=row('practice-score',...scores.map((score,side)=>element('span',teamName(side)+' · '+score)));
 if(!game){
  el('score').replaceChildren(scoreboard);
  el('seats').replaceChildren(...spots.map((spot,seat)=>row('seat '+spot,
   element('span',seatName(seat),'name'),element('span',String(seat+1),'avatar'))));
  board.replaceChildren(element('p',l('Choose your table settings','تنظیمات میز را انتخاب کن'),'practice-status'));
  return;
 }
 const matchOver=scores.some(value=>Math.abs(value)>=1165)&&scores[0]!==scores[1];
 const status=element('p','', 'practice-status');status.setAttribute('role','status');
 const controls=row('practice-actions');
 const human=game.turn===0;
 if(game.phase==='bid'){
  status.textContent=(human?l('Bid or pass','پیشنهاد بده یا پاس کن'):l('Bidding','مزایده')+' · '+seatName(game.turn))+
   (game.bidder===null?'':' · '+game.bid+' ('+seatName(game.bidder)+')');
  if(human)controls.append(...bidControls());
 }else if(game.phase==='exchange'){
  status.textContent=human?l('Choose trump and discard four cards','خال حکم و چهار ورق برای کنار گذاشتن انتخاب کن'):
   l('The Hakem is exchanging cards','حاکم در حال تعویض ورق است');
  if(human){
   controls.append(...suits.map(suit=>action((game.trump===suit?'✓ ':'')+suit,()=>{game.trump=suit;render();})),
    action(l('Confirm discards','تأیید ورق‌ها')+' · '+game.discard.size+'/4',exchange,!game.trump||game.discard.size!==4));
  }
 }else if(game.phase==='done'){
  if(game.outcome==='timeout')status.textContent=l('Time bank expired','بانک زمان تمام شد');
  else if(game.outcome==='all-pass')status.textContent=l('Everyone passed. Redeal.','همه پاس دادند. دوباره ورق پخش کن.');
  else status.textContent=(game.outcome==='made'?l('Bid made','پیشنهاد موفق'):l('Bid missed','پیشنهاد ناموفق'))+
   ' · '+game.capture.join(' / ')+' · '+l('Captured points','امتیاز گرفته‌شده');
  if(matchOver){
   const winningSide=scores[0]>scores[1]?0:1;
   status.textContent+=' · '+teamName(winningSide)+' '+l('win','برنده شد');
  }
  controls.append(action(matchOver?l('New match','مسابقهٔ تازه'):l('Next deal','دست بعد'),()=>{
   if(matchOver){scores=[0,0];opener=-1;banks=Array(4).fill(BANK_MS);}deal();
  }));
 }else{
  status.textContent=(game.phase==='review'?l('Trick winner','برندهٔ دور')+' · '+seatName(game.turn):
   human?l('Your turn','نوبت شما'):l('Turn','نوبت')+' · '+seatName(game.turn))+
   ' · '+l('Trump','حکم')+' '+game.trump+' · '+l('Tricks','دورها')+' '+game.rounds+'/12';
 }
 const seats=[0,1,2,3].map(seat=>{
  const fan=row('fan');
  if(seat!==0)for(let i=0;i<game.hands[seat].length;i++){
   const back=element('i','','back'), offset=i-(game.hands[seat].length-1)/2;
   back.style.transform='translateX('+offset*3.5+'px) rotate('+offset*4+'deg)';
   fan.append(back);
  }
  const node=row('seat '+spots[seat]+(game.turn===seat?' active':''),element('span',seatName(seat),'name'),
   element('span',['Y','E','P','W'][seat],'avatar'),fan);
  if(game.bidder===seat)node.append(element('span',l('Hakem','حاکم'),'badge'));
  return node;
 });
 el('score').replaceChildren(scoreboard);
 el('seats').replaceChildren(...seats);
 el('trumpMark').textContent=game.trump??'';
 const entries=game.trick;
 const previous=new Set([...el('drop').children].map(card=>card.dataset.card));
 el('captures').replaceChildren(...['near','right'].map((spot,side)=>{
  const stack=row('capture '+spot);stack.id=spot+'Capture';
  const visible=game.phase==='done'?0:Math.min(7,game.collect[side]);
  for(let index=0;index<=visible;index++){
   const next=index===visible;
   const back=element('i','✦','back'+(next?' empty':''));
   if(next)back.dataset.next='';
   back.style.setProperty('--slot',index%4);back.style.setProperty('--row',Math.floor(index/4));
   stack.append(back);
  }
  return stack;
 }));
 el('drop').replaceChildren(...entries.map(({seat,card})=>{
  const node=face(card);node.classList.add('played'+seat);node.dataset.card=card.id;node.disabled=true;
  if(!previous.has(card.id)&&game.phase!=='done')node.classList.add('shalam-arrival');
  return node;
 }));
 const valid=game.phase==='play'&&human&&!paused?legalCards(game):[];
 const hand=game.hands[0].slice().sort((a,b)=>suits.indexOf(a.suit)-suits.indexOf(b.suit)||b.value-a.value);
 const node=el('hand');
 node.classList.toggle('highlight-legal',valid.length>0);
 node.style.setProperty('--rows',Math.max(1,Math.ceil(hand.length/8)));
 node.replaceChildren(...hand.map((card,index)=>{
  const tile=face(card);
  const rowLength=Math.min(8,hand.length-Math.floor(index/8)*8);
  tile.style.setProperty('--slot',index%8-(rowLength-1)/2);
  tile.style.setProperty('--row',Math.floor(index/8));
  if(human&&game.phase==='exchange'&&!paused){
   const selected=game.discard.has(card.id);
   tile.setAttribute('aria-pressed',String(selected));
   tile.disabled=!selected&&game.discard.size===4;
   tile.onclick=()=>{if(selected)game.discard.delete(card.id);else game.discard.add(card.id);render();};
  }else{
   tile.disabled=!valid.includes(card);
   if(!tile.disabled){
    tile.onclick=()=>{if(!drag)play(card);};
    tile.onpointerdown=event=>{
     if(event.button!==0)return;
     tile.setPointerCapture(event.pointerId);
     drag={tile,card,x:event.clientX,y:event.clientY,id:event.pointerId,moved:false};
    };
   }
  }
  return tile;
 }));
 if(paused)status.textContent=l('Paused','توقف موقت');
 controls.querySelectorAll('button,select').forEach(control=>{if(paused)control.disabled=true;});
 board.replaceChildren(status,controls);
}
function overDrop(event){
 const box=el('drop').getBoundingClientRect();
 return event.clientX>=box.left-20&&event.clientX<=box.right+20&&event.clientY>=box.top-20&&event.clientY<=box.bottom+30;
}
function cancelDrag(){
 if(!drag)return;
 drag.tile.classList.remove('dragging');drag.tile.style.removeProperty('translate');
 el('drop').classList.remove('ready');drag=null;
}
document.addEventListener('pointermove',event=>{
 if(!drag||drag.id!==event.pointerId)return;
 const x=event.clientX-drag.x,y=event.clientY-drag.y;
 if(!drag.moved&&Math.hypot(x,y)<10)return;
 drag.moved=true;drag.tile.classList.add('dragging');drag.tile.style.translate=x+'px '+y+'px';
 el('drop').classList.toggle('ready',overDrop(event));
});
document.addEventListener('pointerup',event=>{
 if(!drag||drag.id!==event.pointerId)return;
 const {card,moved,tile}=drag;
 const dropped=moved&&overDrop(event);
 if(moved)tile.onclick=null;
 cancelDrag();
 if(dropped)play(card);
 else if(moved)render();
});
document.addEventListener('pointercancel',cancelDrag);
const dialog=el('faceDialog');
let preview;
const examples=[{rank:'A',suit:'♠'},{rank:'K',suit:'♣'},{rank:'Q',suit:'♥'},{rank:'J',suit:'♦'},{rank:'10',suit:'♦'}];
function gallery(container,cards){container.replaceChildren(...cards.map(card=>{const node=face(card);node.disabled=true;return node;}));}
document.querySelectorAll('.face-option').forEach(option=>{
 gallery(option.querySelector('.face-row'),examples.slice(0,3));
 const view=action(l('View cards','نمایش ورق‌ها'),()=>{
  preview=option.dataset.face;dialog.dataset.face=preview;
  el('faceTitle').textContent=option.querySelector('label').textContent.trim();
  gallery(el('faceGallery'),examples);dialog.showModal();
 });
 view.className='show-faces';option.append(view);
});
el('closeFaces').onclick=()=>dialog.close();
el('selectFace').onclick=()=>{document.querySelector('[name=face][value='+preview+']').checked=true;dialog.close();};
function syncBack(){
 const blue=document.querySelector('[name=theme]:checked').value==='classic';
 const turquoise=document.querySelector('[name=back][value=sky]');
 turquoise.disabled=blue;
 if(blue&&turquoise.checked)document.querySelector('[name=back][value=ruby]').checked=true;
 el('backNote').hidden=!blue;
}
document.querySelectorAll('[name=theme]').forEach(node=>node.onchange=syncBack);
syncBack();
el('autoPlay').onchange=()=>{el('bankNote').hidden=auto();};
let heldTime;
el('pauseMatch').onclick=()=>{
 if(!game||['done','scoring'].includes(game.phase))return;
 paused=!paused;
 if(paused){heldTime=remaining(deadline);clearTimeout(timer);cancelDrag();}
 else schedule(heldTime);
 render();
};
function applySettings(){
 for(const key of ['theme','back','face'])table.dataset[key]=document.querySelector('[name='+key+']:checked').value;
}
document.querySelectorAll('[name=theme],[name=back],[name=face]').forEach(input=>input.addEventListener('change',applySettings));
el('selectFace').addEventListener('click',applySettings);
el('enter').onclick=()=>{
 applySettings();delete table.dataset.idle;
 if(!game||game.phase==='done')deal();
 else if(paused)el('pauseMatch').click();
 table.scrollIntoView({block:'nearest',behavior:'smooth'});
};
el('quickStart').onclick=()=>el('enter').click();
applySettings();
const savedProgress=readProgress();
if(savedProgress?.game){
 ({game,scores,opener,banks,bankStage,paused}=savedProgress);
 game.passed=new Set(game.passed);
 game.discard=new Set(game.discard);
 heldTime=savedProgress.time;
 el('autoPlay').checked=savedProgress.autoPlay;
 el('autoPlay').onchange();
 Object.assign(table.dataset,savedProgress.appearance);
 delete table.dataset.idle;
 schedule(heldTime);
}
render();
setInterval(()=>{
 if(table.hidden||!game)return;
 const clock=el('clock');
 if(['done','review','scoring'].includes(game.phase)){clock.textContent='';return;}
 const seconds=Math.ceil((paused?heldTime:remaining(deadline))/1000);
 clock.textContent=(bankStage?l('Bank ','بانک '):'')+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 clock.classList.toggle('urgent',seconds<=3);
 if(!paused&&game.turn===0&&seconds<=3&&seconds>0&&lastTone!==seconds){lastTone=seconds;sound.clock(seconds);}
},100);
document.addEventListener('languagechange',()=>{
 document.querySelectorAll('.show-faces').forEach(node=>node.textContent=l('View cards','نمایش ورق‌ها'));
 render();
});

window.addEventListener('pagehide',saveMatch);


