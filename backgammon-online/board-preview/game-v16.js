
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
// Traditional home-board hits stay exposed until every other legal checker move is exhausted.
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
 const forced=lastHomeHighMove(s,side,dice,choices);
 if(forced.length)return forced;
 const markers=hitMarkers(s),sign=side==='w'?1:-1;
 const other=choices.filter(([from])=>from===0||s.points[from-1]*sign>markers.filter(p=>p===from).length);
 return other.length?other:choices;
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
 return choices.filter(([from,to,die])=>{
  // International rules retain the higher-die tie-break when only one die can be used.
  if(!traditional&&max===1&&dice.length>1&&die<higherLegal)return false;
  const rest=dice.slice();rest.splice(rest.indexOf(die),1);
  return 1+localMaxMoves(localSimulate(game,role,from,to),role,rest,memo,traditional)>=max;
 });
}

const el=id=>document.getElementById(id);
const xs=[285.0, 391.5, 498.0, 604.0, 710.5, 817.0, 967.0, 1073.5, 1180.0, 1286.0, 1392.5, 1499.0];
const rows=[[13,14,15,16,17,18,19,20,21,22,23,24],[12,11,10,9,8,7,6,5,4,3,2,1]];
let game,diceOrder,undoStack,deadline,flagStage;
const view='w';
let banks;
let chatTimeout,resultTimeout,audio,chatMuted=false;
const opposite=side=>side==='w'?'b':'w';
const name=side=>side==='w'?'Player 1':'Player 2';
function startClock(){deadline=performance.now()+12000}
function bankLeft(now=performance.now()){
 return Math.max(0,banks[game.turn]-Math.max(0,now-deadline));
}
function updateClock(){
 const now=performance.now(),finished=game.phase==='finished';
 const fraction=finished?0:Math.max(0,Math.min(1,(deadline-now)/12000));
 const bank=el('bank'),showBank=!finished&&fraction===0;
 el('go').style.setProperty('--clock',fraction*360+'deg');
 const secondsText=String(Math.ceil(fraction*12));
 if(el('go-time').textContent!==secondsText)el('go-time').textContent=secondsText;
 el('go-time').hidden=finished||showBank;
 bank.hidden=!showBank;
 el('go').classList.toggle('banking',showBank);
 if(!showBank)return;
 const seconds=Math.ceil(bankLeft(now)/1000);
 el('bank-time').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 bank.classList.toggle('warning',seconds<=30);
 bank.classList.toggle('critical',seconds<=10);
 if(seconds===0)finish(opposite(game.turn));
}
function finish(winner,multiplier=1){
 game.winner=winner;
 game.pointsWon=multiplier*(game.cubeValue||1);
 game.phase='finished';
 flagStage=null;el('flag-panel').hidden=true;
 render();
 showResult();
}
function reset(){game={points:[-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2],turn:'w',phase:'roll',remaining:[],barW:0,barB:0,offW:0,offB:0,cubeValue:0,cubeOwner:null,cubeOffer:null};diceOrder=[];undoStack=[];flagStage=null;
 let id=0;
 game.surfaces={points:game.points.map(count=>Array.from({length:Math.abs(count)},()=>++id)),w:[],b:[]};
 el('flag-panel').hidden=true;el('quick-chat').hidden=true;
 el('chat-white').textContent='';el('chat-black').textContent='';
 clearTimeout(resultTimeout);el('result').hidden=true;
 banks={w:120000,b:120000};
 startClock();render()}
function coords(x,y){return 'left:'+x/1846*100+'%;top:'+y/852*100+'%'}
const checkerDiameter=68;
function checker(color,x,y,n='',size=checkerDiameter,id=1){
 const fold=';--fold-angle:'+((id*137.5)%360)+'deg;--fold-x:'+((id*37)%101)+'%;--fold-y:'+((id*53)%101)+'%';
 return '<span class="checker '+color+'" data-surface="'+id+'" style="'+coords(x,y)+';width:'+size/1846*100+'%'+fold+'">'+n+'</span>';
}
function moveSurface(before,side,from,to){
 const prior=before.surfaces;
 const next={points:prior.points.map(point=>point.slice()),w:prior.w.slice(),b:prior.b.slice()};
 const id=(from===0?next[side]:next.points[from-1]).pop();
 if(to===25)return next;
 const destination=next.points[to-1];
 if(before.points[to-1]===(side==='w'?-1:1))next[opposite(side)].push(destination.pop());
 destination.push(id);
 return next;
}
function move(from){
 const options=legalMoves(game,game.turn,false).filter(m=>m[0]===from);
 if(!options.length||flagStage)return;
 const [a,b,d]=options.find(m=>m[2]===diceOrder.at(-1))||options.sort((x,y)=>y[2]-x[2])[0];
 playCheckerSound();
 undoStack.push({game,diceOrder:diceOrder.slice()});
 const next=localSimulate(game,game.turn,a,b);
 next.surfaces=moveSurface(game,game.turn,a,b);
 next.remaining=game.remaining.slice();next.remaining.splice(next.remaining.indexOf(d),1);
 if((game.turn==='w'?next.offW:next.offB)===15){next.phase='finished';next.winner=game.turn;next.pointsWon=game.cubeValue||1;}
 game=next;render();
 if(game.phase==='finished')showResult();
}
function render(){
 let pieces='',targets='';
 const moves=legalMoves(game,game.turn,false),starts=new Set(moves.map(m=>m[0]));
 rows.forEach((row,half)=>row.forEach((position,i)=>{
  const point=position;
  const n=game.points[point-1],x=xs[i];
  for(let j=0;j<Math.min(5,Math.abs(n));j++)pieces+=checker(n>0?'w':'b',x,half?765-j*65:125+j*65,j===4&&Math.abs(n)>5?Math.abs(n):'',checkerDiameter,game.surfaces.points[point-1][j]);
  if(starts.has(point))targets+='<button class="spot" data-point="'+point+'" aria-label="Move checker from point '+point+'" style="'+coords(x-53,half?446:105)+';width:5.74%;height:40%"></button>';
 }));
 for(const color of ['w','b']){
  const near=color===view,bar=color==='w'?game.barW:game.barB,off=color==='w'?game.offW:game.offB;
  const y=near?505:376,step=near?1:-1;
  const spacing=bar>1?Math.min(checkerDiameter,250/(bar-1)):checkerDiameter;
  for(let j=0;j<bar;j++)pieces+=checker(color,892,y+step*j*spacing,'',checkerDiameter,game.surfaces[color][j]);
  for(let j=0;j<off;j++)pieces+='<span class="tray-checker '+color+'" style="top:'+(near?88.15-j*2.05:15.05+j*2.05)+'%"></span>';
  if(bar&&color===game.turn&&starts.has(0))targets+='<button class="spot" data-point="0" aria-label="Enter checker from the bar" style="'+coords(892-checkerDiameter/2,near?471:91)+';width:'+(checkerDiameter/1846*100)+'%;height:38.5%"></button>';
 }
 el('pieces').innerHTML=pieces;el('targets').innerHTML=targets;
 const pips=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
 el('dice').innerHTML=diceOrder.map((d,index)=>'<button data-die="'+index+'" aria-label="Die '+d+(index===diceOrder.length-1?', priority':'')+'" class="'+(game.remaining.includes(d)?'':'spent')+'">'+pips[d].map(cell=>'<i style="grid-area:'+Math.ceil(cell/3)+'/'+((cell-1)%3+1)+'"></i>').join('')+'</button>').join('');
 el('name-left').textContent=name(view);
 el('name-right').textContent=name(opposite(view));
 el('off-white').textContent=view==='w'?game.offW:game.offB;
 el('off-black').textContent=view==='w'?game.offB:game.offW;
 el('chat').disabled=game.phase==='finished'||!!game.cubeOffer||!!flagStage;
 if(el('chat').disabled||chatMuted)el('quick-chat').hidden=true;
 el('undo').disabled=!undoStack.length||game.phase!=='move'||!!flagStage;
 el('flag').disabled=!!flagStage||game.phase==='finished'||!!game.cubeOffer;
 el('go-label').textContent=game.phase==='roll'?'ROLL':game.phase==='finished'?'PLAY AGAIN':'DONE';
 el('go').classList.toggle('done',game.phase==='move');
 const cube=el('cube');
 const nextCube=game.cubeValue?Math.min(64,game.cubeValue*2):2;
 cube.textContent=game.cubeValue||2;
 cube.dataset.owner=game.cubeOwner?(game.cubeOwner===view?'w':'b'):'center';
 cube.disabled=!!flagStage||game.phase!=='roll'||!!game.cubeOffer||game.cubeValue>=64||(game.cubeOwner!==null&&game.cubeOwner!==game.turn);
 cube.setAttribute('aria-label',cube.disabled?'Doubling cube '+cube.textContent:'Offer a double to '+nextCube);
 el('cube-offer').hidden=!game.cubeOffer;
 el('cube-message').textContent=game.cubeOffer?((game.turn==='w'?'Player 2':'Player 1')+' · Double to '+game.cubeOffer):'';
 el('go').disabled=moves.length>0||!!game.cubeOffer||!!flagStage;
 const player=name(game.winner||game.turn);
 const blocked=game.phase==='move'&&game.remaining.length>0&&!moves.length;
 el('status').hidden=!blocked;
 el('status').textContent=game.phase==='finished'?'':blocked?'No legal moves · Tap DONE to pass':'';
 const countPips=side=>game.points.reduce((sum,count,i)=>
  sum+(side==='w'?Math.max(0,count)*(i+1):Math.max(0,-count)*(24-i)),0)+25*(side==='w'?game.barW:game.barB);
 el('pips-white').textContent=countPips(view);
 el('pips-black').textContent=countPips(opposite(view));
 el('score').textContent=game.phase==='finished'?(game.winner===view?game.pointsWon+' - 0':'0 - '+game.pointsWon):'0 - 0';
 updateClock();
}
el('cube').onclick=()=>{
 if(el('cube').disabled)return;
 game.cubeOffer=game.cubeValue?game.cubeValue*2:2;
 render();
};
el('cube-accept').onclick=()=>{
 if(!game.cubeOffer)return;
 game.cubeValue=game.cubeOffer;
 game.cubeOwner=game.turn==='w'?'b':'w';
 game.cubeOffer=null;
 render();
};
el('cube-pass').onclick=()=>{
 if(!game.cubeOffer)return;
 game.cubeOffer=null;
 finish(game.turn);
};
function activateGo(){
 if(el('go').disabled||!el('result').hidden)return;
 if(game.phase==='finished'){reset();return}
 if(game.phase==='roll'){const d=()=>1+Math.floor(Math.random()*6),a=d(),b=d();diceOrder=[Math.min(a,b),Math.max(a,b)];game.remaining=a===b?[a,a,a,a]:diceOrder.slice();game.phase='move'}
 else{banks[game.turn]=bankLeft();game.turn=opposite(game.turn);game.phase='roll';game.remaining=[];diceOrder=[];undoStack=[];game.traditionalHitPoint=0;game.traditionalHitPoints=[];startClock();el('quick-chat').hidden=true;el('flag-panel').hidden=true;flagStage=null}
 render();
};
// Touch starts the action immediately. Keep a native click for mouse and keyboard.
let lastTouch=-Infinity;
const goButton=el('go');
goButton.addEventListener('pointerdown',event=>{
 if(event.pointerType!=='touch'||!event.isPrimary||goButton.disabled)return;
 lastTouch=performance.now();
 event.preventDefault();
 activateGo();
});
goButton.addEventListener('click',event=>{
 if(event.detail!==0&&performance.now()-lastTouch<850)return;
 activateGo();
});
el('targets').onclick=e=>{if(e.target.dataset.point!==undefined)move(Number(e.target.dataset.point))};
el('dice').onclick=e=>{if(e.target.closest('[data-die]')&&diceOrder.length>1){diceOrder.reverse();render()}};
el('undo').onclick=()=>{
 if(el('undo').disabled)return;
 ({game,diceOrder}=undoStack.pop());render();
};
const resignationTypes={1:'Single',2:'Gammon',3:'Backgammon'};
el('flag').onclick=()=>{
 if(el('flag').disabled||flagStage)return;
 flagStage={multiplier:null};
 el('quick-chat').hidden=true;
 el('flag-message').textContent=name(game.turn)+' · Choose resignation';
 el('flag-choices').hidden=false;
 el('flag-confirm').hidden=true;
 el('flag-cancel').textContent='Cancel';
 el('flag-panel').hidden=false;
 render();
};
el('flag-choices').onclick=event=>{
 const button=event.target.closest('[data-resign]');
 if(!button||!flagStage||flagStage.multiplier!==null)return;
 const multiplier=Number(button.dataset.resign),type=resignationTypes[multiplier];
 if(!type)return;
 const cube=game.cubeValue||1;
 flagStage={multiplier,winner:opposite(game.turn)};
 el('flag-message').textContent=name(flagStage.winner)+' · '+type+' · '+multiplier+' × '+cube+' = '+multiplier*cube+' points';
 el('flag-choices').hidden=true;
 el('flag-confirm').hidden=false;
 el('flag-cancel').textContent='Decline';
};
el('flag-confirm').onclick=()=>{
 if(!flagStage?.multiplier)return;
 const {winner,multiplier}=flagStage;
 finish(winner,multiplier);
};
el('flag-cancel').onclick=()=>{
 flagStage=null;el('flag-panel').hidden=true;render();
};
const phrases=['Good luck','Thanks','Well played','So lucky','Go...','😂','😭','😠','😬','👏','😴','😲','🤑'];
el('chat-options').innerHTML=phrases.map((phrase,i)=>'<button class="'+(i<5?'word':'emoji')+'" data-phrase="'+i+'">'+phrase+'</button>').join('');
function closeChat(){el('quick-chat').hidden=true}
function clearChat(){
 el('chat-white').textContent='';el('chat-black').textContent='';
}
el('chat').onclick=()=>{
 if(el('chat').disabled)return;
 if(chatMuted){
  chatMuted=false;
  el('chat').setAttribute('aria-pressed','false');
  el('chat').setAttribute('aria-label','Quick chat');
  return;
 }
 el('quick-chat').hidden=!el('quick-chat').hidden;
};
el('chat-close').onclick=()=>{
 chatMuted=true;
 el('chat').setAttribute('aria-pressed','true');
 el('chat').setAttribute('aria-label','Unmute quick chat');
 clearChat();closeChat();
};
el('chat-options').onclick=event=>{
 const choice=event.target.closest('[data-phrase]');
 if(!choice||el('chat').disabled||chatMuted||el('quick-chat').hidden)return;
 const target=el(opposite(game.turn)===view?'chat-white':'chat-black');
 clearChat();
 target.textContent=phrases[Number(choice.dataset.phrase)];
 closeChat();
 clearTimeout(chatTimeout);
 chatTimeout=setTimeout(()=>{target.textContent=''},2800);
};
let checkerBuffer;
function playCheckerSound(){
 if(!audio||audio.state!=='running')return;
 if(!checkerBuffer){
  const rate=audio.sampleRate,length=Math.round(rate*.12);
  checkerBuffer=audio.createBuffer(1,length,rate);
  const data=checkerBuffer.getChannelData(0);
  let softNoise=0;
  for(let i=0;i<length;i++){
   const t=i/rate;
   softNoise=softNoise*.84+(Math.random()*2-1)*.16;
   const attack=Math.min(1,t/.004);
   data[i]=attack*(.29*Math.sin(2*Math.PI*164*t)*Math.exp(-65*t)+.15*softNoise*Math.exp(-43*t));
  }
 }
 const source=audio.createBufferSource();
 source.buffer=checkerBuffer;
 source.connect(audio.destination);source.start();
}
function sound(won){
 if(!audio||audio.state!=='running')return;
 const notes=won?[392,494,587,784,659,784]:[392,349,294];
 const interval=won?.32:.5;
 notes.forEach((frequency,i)=>{
  const osc=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime+i*interval;
  osc.type=won?'triangle':'sine';osc.frequency.value=frequency;
  gain.gain.setValueAtTime(.001,at);gain.gain.exponentialRampToValueAtTime(.12,at+.04);
  gain.gain.exponentialRampToValueAtTime(.001,at+interval*.98);
  osc.connect(gain);gain.connect(audio.destination);osc.start(at);osc.stop(at+interval);
 });
}
const statsKey='nardino-local-player-stats-v1';
const statRow=()=>({games:0,wins:0,streak:0,best:0});
let playerStats={w:statRow(),b:statRow()};
try{
 const saved=JSON.parse(globalThis.localStorage?.getItem(statsKey)||'null');
 for(const side of ['w','b']){
  if(saved?.[side]&&Object.keys(statRow()).every(key=>Number.isSafeInteger(saved[side][key])&&saved[side][key]>=0))playerStats[side]=saved[side];
 }
}catch{}
let profileTimeout;
function closeProfile(){
 clearTimeout(profileTimeout);
 el('profile-overlay').hidden=true;
 for(const id of ['profile-left','profile-right'])el(id).setAttribute('aria-expanded','false');
}
function openProfile(side){
 closeProfile();
 const stats=playerStats[side],overlay=el('profile-overlay');
 overlay.dataset.side=side;
 el('profile-name').textContent=name(side);
 el('profile-level').textContent='—';
 el('profile-games').textContent=stats.games;
 el('profile-rate').textContent=stats.games?Math.round(100*stats.wins/stats.games)+'%':'—';
 el('profile-streak').textContent=stats.best;
 el(side==='w'?'profile-left':'profile-right').setAttribute('aria-expanded','true');
 overlay.hidden=false;
 profileTimeout=setTimeout(closeProfile,5000);
}
el('profile-left').onclick=()=>openProfile('w');
el('profile-right').onclick=()=>openProfile('b');
el('profile-dismiss').onclick=closeProfile;
document.addEventListener?.('keydown',event=>{if(event.key==='Escape')closeProfile()});
function recordGame(){
 if(game.statsRecorded)return;
 game.statsRecorded=true;
 for(const side of ['w','b']){
  const record=playerStats[side];
  record.games++;
  if(game.winner===side){record.wins++;record.streak++;record.best=Math.max(record.best,record.streak)}
  else record.streak=0;
 }
 try{globalThis.localStorage?.setItem(statsKey,JSON.stringify(playerStats))}catch{}
}
function showResult(){
 closeProfile();recordGame();
 const won=game.winner===view;
 const result=el('result');
 result.hidden=false;result.classList.toggle('is-win',won);
 el('winner-mark').hidden=!won;
 el('result-title').textContent=won?'WIN':'WELL PLAYED';
 const palettes=[['#ffe292','#a66b13'],['#fff','#85a1b4'],['#f5a969','#74422f'],['#ffaafb','#db259c'],['#95ffdb','#08a58c']];
 el('confetti').innerHTML=won?Array.from({length:68},(_,i)=>{
  const [front,back]=palettes[i%palettes.length];
  return '<i style="--x:'+(i*37%101)+'%;--size:'+(3+i%7)+'px;--front:'+front+';--back:'+back+';--speed:'+(2.1+i%9*.16)+'s;--delay:'+(i%13*.11)+'s;--drift:'+(i*13%85-42)+'px"></i>';
 }).join(''):'';
 sound(won);
 clearTimeout(resultTimeout);
 resultTimeout=setTimeout(()=>{result.hidden=true;el('confetti').innerHTML=''},5000);
}
document.addEventListener?.('click',()=>{
 const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(!Audio)return;
 try{audio??=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
},{capture:true});
reset();
setInterval(updateClock,80);
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
