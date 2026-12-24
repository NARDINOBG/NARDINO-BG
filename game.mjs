import {readProgress,saveProgress} from './practice-progress.mjs';
import {collectTrick,presentHandScore} from './trick-presentation.mjs?v=recorded-foley';
import {face} from './card-face.mjs';
import {t} from './language.mjs?v=academy-locale';
import {tableSound} from './sound.mjs?v=recorded-foley';
import {suits,modes,drawHakem,newHand,declareTrump,legalCards,playCard} from './rules.mjs';
import {sortedHand,chooseCard} from './strategy.mjs';
import {TURN_MS,BANK_MS,BREAK_MS,connectionBudget,remaining} from './clocks.mjs';
const el=id=>document.getElementById(id);
const playerNames=['مهرداد','جلال','فرهاد','رضا'];
const names=playerNames.map(t);
const requestedSeat=new URLSearchParams(location.search).get('seat');
const englishNames=['Mehrdad','Jalal','Farhad','Reza'];
const viewer=Math.max(0,[...playerNames,...englishNames].findIndex(name=>name===requestedSeat)%4);
const position=seat=>(seat-viewer+4)%4;
const gameSound=tableSound(el('tableSound'));
const sound=Object.fromEntries(Object.entries(gameSound).map(([key,play])=>[key,(...args)=>{if(!el('table').closest('.table-workspace').hidden)play(...args);} ]));
document.addEventListener('trick-room-card-played',()=>gameSound.effect('cardPlay'));
document.addEventListener('trick-room-card-collected',()=>gameSound.effect('cardCollect'));
document.addEventListener('trick-room-hand-points',()=>gameSound.handPoint());
const spots=['you','right','top','left'];
const suitNames=[t("پیک"),t("دل"),t("خاج"),t("خشت")];
let game,draw,review,deadline,job,ticker,drag,history=[],mode='classic';
let autoPlay=true, banks, usedBreak, connection, breakUntil=0, breakSeat=null, pausedTime=null;
let stage='turn', lastTone=null, heartbeat;
const NEXT_HAND_DELAY_MS=850;
const SHUFFLE_MS=3000;
let shuffleEndsAt=0;
const held=()=>breakUntil>0||connection.disconnected.size>0;
const format=ms=>{
 const seconds=Math.ceil(ms/1000);
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
};
function resetClocks(){
 banks=Array(4).fill(BANK_MS);usedBreak=new Set();connection=connectionBudget();
 breakUntil=0;breakSeat=null;pausedTime=null;stage='turn';lastTone=null;
 if(!navigator.onLine)connection.leave(viewer);
}
function forfeit(seat,reason){
 clearShuffle();
 const winner=1-seat%2,scores=game.scores.slice();
 scores[winner]=7;
 game={...game,scores,winner,phase:'match-over',points:null,reason};
 review=false;breakUntil=0;breakSeat=null;pausedTime=null;connection.disconnected.clear();
 schedule();
}
function holdChanged(wasHeld){
 if(held()){
  if(!wasHeld){
   pausedTime=deadline==null?null:remaining(deadline);
   clearClock();cancelDrag();
   if(review){review=false;stage='turn';pausedTime=null;}
   render();
  }
 }else if(wasHeld){
  const time=pausedTime;pausedTime=null;
  schedule(time,true);
 }
 paintClocks();
}
function updateConnection(seat,online){
 if(!connection||game?.phase==='match-over'||el('table').hidden)return;
 const wasHeld=held(),expired=connection.expired();
 if(game&&expired!==undefined){forfeit(expired,"زمان اتصال تمام شد");return;}
 if(online)connection.return(seat);else connection.leave(seat);
 holdChanged(wasHeld);
}
window.addEventListener('offline',()=>updateConnection(viewer,false));
window.addEventListener('online',()=>updateConnection(viewer,true));
function canPause(){
 return game&&game.phase!=='match-over'&&!usedBreak.has(viewer)&&!connection.disconnected.size;
}
function togglePause(){
 const wasHeld=held();
 if(breakUntil){
  breakUntil=0;breakSeat=null;
 }else{
  if(!canPause())return;
  usedBreak.add(viewer);breakSeat=viewer;breakUntil=Date.now()+BREAK_MS;
 }
 holdChanged(wasHeld);
}
function paintClocks(){
 if(!connection||el('table').hidden)return;
 const now=Date.now();
 if(game&&game.phase!=='match-over'){
  const expired=connection.expired(now);
  if(game&&expired!==undefined){forfeit(expired,"زمان اتصال تمام شد");return;}
 }
 if(breakUntil&&now>=breakUntil){
  breakUntil=0;breakSeat=null;holdChanged(true);return;
 }
 const table=el('table'),blocked=held();
 table.classList.toggle('on-hold',blocked);
 el('holdNotice').hidden=!blocked;
 const disconnected=[...connection.disconnected.keys()];
 el('holdNotice').textContent=disconnected.length?
  t("در حال اتصال دوباره · ")+disconnected.map(seat=>names[seat]).join('، '):breakUntil?t("توقف موقت · ")+names[breakSeat]+' · '+format(remaining(breakUntil,now)):'';
 const pause=el('pauseMatch');
 const pauseLabel=breakUntil?t("ادامه"):t("توقف");
 if(pause.textContent!==pauseLabel)pause.textContent=pauseLabel;
 pause.disabled=!breakUntil&&!canPause();
 for(let seat=0;seat<4;seat++){
  const node=el('seatClock'+seat);
  if(!node)continue;
  const times=[];
  if(connection.disconnected.has(seat))times.push(t("اتصال ")+format(remaining(connection.disconnected.get(seat),now)));
  if(seat===breakSeat)times.push(t("توقف ")+format(remaining(breakUntil,now)));
  if(!autoPlay&&game?.turn===seat&&stage==='bank'&&game.phase!=='match-over')
   times.push(t("بانک زمان ")+format(blocked?pausedTime??banks[seat]:remaining(deadline,now)));
  node.textContent=times.join(' · ');
 }
}
el('pauseMatch').onclick=togglePause;

function button(label,action){
 const node=document.createElement('button');
 node.type='button';node.textContent=label;node.onclick=action;
 return node;
}
function clearClock(){
 clearTimeout(job);clearInterval(ticker);deadline=null;
 el('clock').textContent='';el('clock').classList.remove('urgent');
}
function schedule(time=null,resuming=false){
 clearClock();
 if(!resuming){stage='turn';lastTone=null;}
 render();paintClocks();
 if(held()||review)return;
 const current=game;
 if(shuffleEndsAt){
  job=setTimeout(()=>{
   if(game===current&&!held()&&!el('table').hidden)startHand();
  },remaining(shuffleEndsAt));
  return;
 }
 if(!current||current.phase==='hand-over'){
  job=setTimeout(()=>{
   if(game===current&&!held()&&!el('table').hidden)shuffleHand();
  },NEXT_HAND_DELAY_MS);
  return;
 }
 if(!['trump','play'].includes(current.phase))return;
 const human=current.turn===viewer;
 deadline=Date.now()+(time??(stage==='bank'?banks[game.turn]:human?TURN_MS:680));
 function tick(){
  const seconds=Math.ceil(remaining(deadline)/1000);
  el('clock').textContent=human&&stage==='turn'?seconds+'s':'';
  el('clock').classList.toggle('urgent',human&&stage==='turn'&&seconds>0&&seconds<=3);
  if(human&&stage==='turn'&&seconds>0&&seconds<=3&&lastTone!==seconds){lastTone=seconds;sound.clock(seconds);}
 }
 renderProgress();
 tick();ticker=setInterval(tick,100);
 job=setTimeout(()=>{
  if(game!==current||held())return;
  if(human&&!autoPlay){
   if(stage==='bank'){forfeit(game.turn,"بانک زمان تمام شد");return;}
   stage='bank';schedule(banks[game.turn],true);return;
  }
  if(game.phase==='trump'){chooseTrump(game.hands[game.hakem].at(-1).suit);return;}
  const cards=legalCards(game);
  play((human?cards[Math.floor(Math.random()*cards.length)]:chooseCard(game,history,72)).id);
 },remaining(deadline));
}
function spendBank(){
 if(stage==='bank')banks[game.turn]=remaining(deadline);
}
function canMove(){
 if(held())return false;
 if(stage==='bank'&&remaining(deadline)===0){forfeit(game.turn,"بانک زمان تمام شد");return false;}
 return true;
}
function chooseTrump(suit){
 if(!canMove())return;
 spendBank();game=declareTrump(game,suit);schedule();
}
function play(id,{releaseBox}={}){
 if(!canMove())return;
 const next=playCard(game,id);
 if(next===game)return;
 const seat=position(game.turn);
 spendBank();cancelDrag();game=next;
 if(releaseBox)setTimeout(()=>sound.effect('cardPlay'),140);
 else sound.effect('cardPlay');
 review=!game.trick.length&&game.last.length===4;
 if(review)history.push(game.last);
 schedule();
 if(releaseBox&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const card=el('drop').querySelector('.played'+seat);
  const target=card.getBoundingClientRect();
  const x=releaseBox.left+releaseBox.width/2-target.left-target.width/2;
  const y=releaseBox.top+releaseBox.height/2-target.top-target.height/2;
  card.animate([{transform:`translate(${x}px,${y}px)`},{transform:'none'}],
   {duration:170,easing:'ease-out'});
 }
 if(review){
  const current=game;
  job=setTimeout(()=>{
   if(game!==current||el('table').hidden)return;
   const collector=(game.lastWinner%2===viewer%2)?'near':'right';
   const cards=[...el('drop').children];
   const index=game.tricks[game.lastWinner%2]-1;
   const target=el(collector+'Capture').querySelector('[data-slot="'+index+'"]');
   sound.effect('cardCollect');
   const collectionDuration=collectTrick(cards,target);
   job=setTimeout(()=>{
    if(game!==current)return;
    if(current.phase==='hand-over'||current.phase==='match-over'){
     target?.classList.remove('empty');
     const stacks=['near','right'].map(name=>el(name+'Capture').querySelectorAll('.back:not(.empty)'));
     const teams=[viewer%2,1-viewer%2];
     const targets=teams.map(side=>el('score').querySelector(side===0?'.redTeam span':'.blue span'));
     sound.handPoint();
     const travel=presentHandScore(stacks,targets,[teams.indexOf(current.winner)]);
     if(travel){
      job=setTimeout(()=>{if(game===current){review=false;schedule();}},travel);
      return;
     }
    }
    review=false;
    schedule();
   },collectionDuration);
  },470);
 }
}
function startDraw(){
 clearClock();clearShuffle();cancelDrag();game=null;review=false;draw=drawHakem();resetClocks();
 schedule();
}
function clearShuffle(){
 shuffleEndsAt=0;
 el('shuffle').hidden=true;
 el('shuffleCards').replaceChildren();
}
function shuffleHand(){
 const layer=el('shuffle'), pile=el('shuffleCards');
 el('shuffleTitle').textContent=game?t("دست بعد"):t("شروع دست");
 layer.hidden=false;
 const spread=layer.clientWidth*.38, lift=layer.clientHeight*.51;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const cards=Array.from({length:52},()=>{
  const card=document.createElement('i');
  card.className='back';card.textContent='✦';
  return card;
 });
 pile.replaceChildren(...cards);
 shuffleEndsAt=Date.now()+SHUFFLE_MS;
 cards.forEach((card,index)=>{
  const side=index%2?1:-1, offset=index%5-2;
  const rest=`translate3d(${offset}px,${-index*.12}px,0) rotateZ(${offset*1.2}deg)`;
  card.style.transform=rest;
  card.animate(reduced?[{opacity:0},{opacity:1}]:[
   {opacity:0,transform:`translate3d(${side*spread}px,${-lift}px,110px) rotateX(52deg) rotateY(${side*63}deg) rotateZ(${side*32}deg)`},
   {offset:.26,opacity:1},
   {opacity:1,transform:rest}
  ],{delay:440+index*40,duration:460,fill:'both',easing:'ease-out'});
 });
 schedule();
}
function startHand(){
 clearShuffle();history=[];game=newHand(game,draw.hakem,mode);review=false;schedule();
}
function renderProgress(){
 if(connection&&(game||draw))saveProgress({game,draw,history,mode,autoPlay,banks,
  stage,usedBreak:[...usedBreak],breakUntil,breakSeat,pausedTime,time:deadline==null?null:remaining(deadline),
  appearance:{...el('table').dataset}});
}
function render(){
 renderProgress();
 const tricks=game?.tricks.slice()??[0,0];
 if(game&&!review&&['hand-over','match-over'].includes(game.phase))tricks.fill(0);
 if(review)tricks[game.lastWinner%2]--;
 const scores=game?.scores.slice()??[0,0];
 if(review&&game.phase!=='play')scores[game.winner]--;
 el('score').innerHTML=[[t("جلال و رضا"),'blue',scores[1]],[t("مهرداد و فرهاد"),'redTeam',scores[0]]]
  .map(([label,color,score])=>'<div class="team '+color+'"><div class="arc">'+
  Array.from({length:7},(_,i)=>{
   const angle=(i*30)*Math.PI/180;
   return '<i class="lamp '+(i<score?'lit':'')+'" style="transform:translate('+
    (36*Math.cos(angle)-4.5)+'px,'+(-36*Math.sin(angle))+'px)"></i>';
  }).join('')+'</div><span dir="rtl">'+label+' · '+score+'</span></div>').join('');
 const ruler=game?.hakem??draw.hakem;
 el('seats').innerHTML=names.map((name,seat)=>{
  const count=position(seat)!==0?(game?.hands[seat].length??0):0;
  return '<div class="seat '+spots[position(seat)]+(game?.turn===seat&&!review?' active':'')+'">'+
   '<span class="name">'+name+'</span><span class="avatar">'+['M','J','F','R'][seat]+'</span>'+
   '<span class="seatClock" id="seatClock'+seat+'"></span>'+
   (ruler===seat?'<span class="badge">' +t("حاکم")+'</span>':'')+
   (count?'<div class="fan" aria-label="'+count+t(" ورق")+'">'+Array.from({length:count},(_,i)=>{
    const offset=i-(count-1)/2;
    return '<i class="back" style="transform:translateX('+offset*3.5+'px) rotate('+offset*4+'deg)"></i>';
   }).join('')+'</div>':'')+'</div>';
 }).join('');
 el('captures').innerHTML=[['near',tricks[viewer%2]],['right',tricks[1-viewer%2]]].map(([name,count])=>
  '<div class="capture '+name+'" id="'+name+'Capture">'+Array.from({length:7},(_,i)=>
   '<i class="back'+(i<count?'':' empty')+'" data-slot="'+i+'" style="--slot:'+(i<4?i:i-3.5)+';--row:'+Number(i>=4)+'">✦</i>').join('')+'</div>').join('');
 const played=shuffleEndsAt?[]:game?(review?game.last:game.trick):draw.rounds.at(-1);
 el('drop').replaceChildren(...played.map(({card,seat})=>{const node=face(card);node.classList.add('played'+position(seat));node.tabIndex=-1;node.disabled=true;return node;}));
 el('trumpMark').textContent=game?.trump??'';
 el('trumpMark').classList.toggle('warm','♥♦'.includes(game?.trump??'♠'));
 const badge=(id,label,suit)=>{
  const element=el(id);
  element.replaceChildren();
  if(!label)return;
  const title=document.createElement('span');title.textContent=label;element.append(title);
  if(suit){
   const mark=document.createElement('span');mark.className='suit-icon'+('♥♦'.includes(suit)?' warm':'');
   mark.textContent=suit;mark.setAttribute('aria-label',suitNames[suits.indexOf(suit)]);element.append(mark);
  }
 };
 badge('trump',game?.trump?t("حکم"):game?.mode&&game.mode!=='classic'?t(modes[game.mode]):'',game?.trump);
 const led=game?(review?game.last:game.trick)[0]?.card.suit:null;
 badge('ledSuit',led?t("خالِ بازی"):'',led);
 const actions=el('actions');actions.replaceChildren();
 let text;
 if(shuffleEndsAt)text=t("در حال بر زدن ورق‌ها");
 else if(!game)text=t("قرعهٔ حاکم · ")+names[ruler];
 else if(game.phase==='trump'){
  text=game.turn===viewer?t("از روی پنج ورق، حکم را انتخاب کن"):t("حاکم در حال انتخاب حکم است");
  if(game.turn===viewer)actions.append(...suits.map((suit,i)=>button(suit+' '+suitNames[i],()=>chooseTrump(suit))));
 }else if(game.phase==='hand-over'||game.phase==='match-over'){
  text=(game.winner===0?t("تیم قرمز"):t("تیم آبی"))+(game.reason?' · '+t(game.reason):' · '+game.points+t(" امتیاز"));
  if(review)text=t("برندهٔ دور · ")+names[game.lastWinner];
  else if(game.phase==='match-over'){
   text+=(game.winner===viewer%2?t(" · ست را بردی"):t(" · برندهٔ ست"));
   actions.append(button(t("مسابقهٔ تازه"),startDraw));
  }
 }else if(review)text=t("برندهٔ دور · ")+names[game.lastWinner];
 else text=game.turn===viewer?t("ورق مجاز را بکش و روی میز رها کن"):t("نوبت ")+names[game.turn];
 el('status').textContent=text;
 renderHand();
}
const mobileHand = window.matchMedia('(max-width: 650px) and (orientation: portrait)');
function renderHand(){
 const hand=el('hand'),width=hand.clientWidth,cards=game&&!shuffleEndsAt?sortedHand(game.hands[viewer],game.trump,game.mode):[];
 const cardWidth=Math.max(30,Math.min(112,width*.15));
 const step=Math.min(cardWidth*.63,Math.max(0,width-cardWidth-Math.min(76,cardWidth*.65))/Math.max(1,cards.length-1));
 const allowed=game?.phase==='play'&&game.turn===viewer&&!review&&!held()?legalCards(game):[];
 hand.classList.toggle('highlight-legal',allowed.length>0);
 hand.replaceChildren(...cards.map((card,i)=>{
  const node=face(card),offset=i-(cards.length-1)/2;
  const curve=mobileHand.matches?0:offset*offset*.45;
  if(mobileHand.matches){
   const rowStart=i<7?0:7;
   const rowSize=Math.min(7,cards.length-rowStart);
   const column=8-rowSize+2*(i-rowStart);
   node.style.gridArea=(rowStart===0?1:2)+' / '+column+' / span 1 / span 2';
  }else{
   node.style.cssText='--cw:'+cardWidth+'px;--y:'+curve+'px;--tilt:'+offset*2.7+'deg;left:'+(width/2+offset*step-cardWidth/2)+'px';
  }
  node.disabled=!allowed.includes(card)&&game.phase!=='trump';
  if(allowed.includes(card)){
   node.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();play(card.id);}};
   node.onpointerdown=event=>{
    if(drag||event.button>0)return;
    drag={node,card,pointer:event.pointerId,x:event.clientX,y:event.clientY,curve,moved:false};
    node.setPointerCapture(event.pointerId);
   };
  }
  return node;
 }));
}
function nearDrop(event){
 const box=el('drop').getBoundingClientRect();
 const felt=el('felt').getBoundingClientRect();
 const {clientX:x,clientY:y}=event;
 const margin=Math.min(64,box.width*.33);
 return x>=Math.max(felt.left,box.left-margin)&&x<=Math.min(felt.right,box.right+margin)&&
  y>=Math.max(felt.top,box.top-margin)&&y<=Math.min(felt.bottom,box.bottom+margin*1.5);
}
function cancelDrag(){
 if(!drag)return;
 drag.node.classList.remove('dragging');drag.node.style.removeProperty('transform');
 el('drop').classList.remove('ready');drag=null;
}
document.addEventListener('pointermove',event=>{
 if(!drag||event.pointerId!==drag.pointer)return;
 const x=event.clientX-drag.x,y=event.clientY-drag.y;
 if(!drag.moved&&Math.hypot(x,y)<11)return;
 if(!drag.moved){
  drag.moved=true;drag.node.classList.add('dragging');
 }
 drag.node.style.transform='translate('+x+'px,'+(y+drag.curve)+'px) rotate(0deg)';
 el('drop').classList.toggle('ready',nearDrop(event));
});
document.addEventListener('pointerup',event=>{
 if(!drag||event.pointerId!==drag.pointer)return;
 const {card,node,moved}=drag;
 if(moved&&nearDrop(event)&&game?.turn===viewer&&!review){
  const releaseBox=node.getBoundingClientRect();
  cancelDrag();
  play(card.id,{releaseBox});
 }else cancelDrag();
});
document.addEventListener('pointercancel',cancelDrag);
function resizeHand(){
 if(!el('table').dataset.idle){cancelDrag();renderHand();}
}
window.addEventListener('resize',resizeHand);
mobileHand.addEventListener('change',resizeHand);
el('enter').onclick=()=>{
 mode=el('gameMode').value;
 autoPlay=el('autoPlay').checked;
 el('table').dataset.theme=document.querySelector('[name=theme]:checked').value;
 el('table').dataset.back=document.querySelector('[name=back]:checked').value;
 el('table').dataset.face=document.querySelector('[name=face]:checked').value;
 delete el('table').dataset.idle;startDraw();
 el('table').scrollIntoView({block:'nearest',behavior:'smooth'});
 clearInterval(heartbeat);heartbeat=setInterval(paintClocks,100);
};
el('quickStart').onclick=()=>el('enter').click();
function applyAppearance(){
 for(const name of ['theme','back','face'])el('table').dataset[name]=document.querySelector('[name='+name+']:checked').value;
}
document.querySelectorAll('[name=theme],[name=back],[name=face]').forEach(input=>input.addEventListener('change',applyAppearance));

const faceTitles={nard:"ناردینو",original:'Original',clean:"ساده"};
const examples=[{rank:'A',suit:'♠'},{rank:'K',suit:'♣'},{rank:'Q',suit:'♥'},{rank:'J',suit:'♦'},{rank:'10',suit:'♦'}];
const dialog=el('faceDialog');
let previewFace;
function galleryCard(card){
 const node=face(card);node.disabled=true;return node;
}
document.querySelectorAll('.face-option').forEach(option=>{
 const key=option.dataset.face;
 option.querySelector('.face-row').append(...[examples[0],examples[1],examples[4]].map(galleryCard));
 const open=button(t("نمایش ورق‌ها"),()=>{
  previewFace=key;dialog.dataset.face=key;el('faceTitle').textContent=t(faceTitles[key]);
  el('faceGallery').replaceChildren(...examples.map(galleryCard));
  dialog.showModal();
 });
 open.className='show-faces';option.append(open);
});
el('closeFaces').onclick=()=>dialog.close();
el('selectFace').onclick=()=>{
 document.querySelector('[name=face][value='+previewFace+']').checked=true;
 applyAppearance();dialog.close();
};
function syncBack(){
 const blue=document.querySelector('[name=theme]:checked').value==='classic';
 const turquoise=document.querySelector('[name=back][value=sky]');
 turquoise.disabled=blue;
 if(blue&&turquoise.checked)document.querySelector('[name=back][value=ruby]').checked=true;
 el('backNote').hidden=!blue;
}
document.querySelectorAll('[name=theme]').forEach(node=>node.addEventListener('change',syncBack));
syncBack();applyAppearance();
el('seats').innerHTML=names.map((name,seat)=>'<div class="seat '+spots[position(seat)]+'"><span class="name">'+name+'</span><span class="avatar">'+name[0]+'</span></div>').join('');

const modeNotes={
 classic:"حاکم یک خال انتخاب می‌کند. آس بالاترین ورق است.",
 sars:"بدون خال حکم. آس بالاترین و ۲ پایین‌ترین است.",
 nars:"بدون خال حکم. ۲ بالاترین و آس پایین‌ترین است.",
 aceNars:"بدون خال حکم. آس بالاترین است، بعد ۲، ۳ تا شاه.",
};
const showModeNote=()=>{el('modeNote').textContent=t(modeNotes[el('gameMode').value]);};
el('gameMode').onchange=showModeNote;
showModeNote();

el('autoPlay').onchange=()=>{el('bankNote').hidden=el('autoPlay').checked;};
if(new URLSearchParams(location.search).has('testClocks')){
 el('connectionTest').hidden=false;
 el('connectionButtons').replaceChildren(...names.map((name,seat)=>{
  const control=button(t("قطع ")+name,()=>{
   if(!game||!['play','trump'].includes(game.phase)||el('table').hidden)return;
   updateConnection(seat,connection.disconnected.has(seat));
   control.textContent=(connection.disconnected.has(seat)?t("وصل "):t("قطع "))+name;
  });
  return control;
 }));
}

document.addEventListener('languagechange',()=>{
 names.splice(0,4,...playerNames.map(t));
 suitNames.splice(0,4,...['پیک','دل','خاج','خشت'].map(t));
 showModeNote();
 if(previewFace)el('faceTitle').textContent=t(faceTitles[previewFace]);
 if(shuffleEndsAt)el('shuffleTitle').textContent=game?t('دست بعد'):t('شروع دست');
 document.querySelectorAll('.show-faces').forEach(node=>node.textContent=t('نمایش ورق‌ها'));
 if(!el('table').dataset.idle){cancelDrag();render();paintClocks();}
});

const savedProgress=readProgress();
if(savedProgress?.game||savedProgress?.draw){
 resetClocks();
 ({game,draw,history,mode,autoPlay,banks,stage,breakUntil,breakSeat,pausedTime}=savedProgress);
 usedBreak=new Set(savedProgress.usedBreak);
 el('gameMode').value=mode;
 showModeNote();
 el('autoPlay').checked=autoPlay;
 el('autoPlay').onchange();
 Object.assign(el('table').dataset,savedProgress.appearance);
 delete el('table').dataset.idle;
 schedule(savedProgress.time,true);
 heartbeat=setInterval(paintClocks,100);
}
window.addEventListener('pagehide',renderProgress);


