import {checkerDropZones,checkerDropHit} from '../../backgammon-play/checker-drop-target.mjs?v=745';
import {installGameAudio,gameSoundInSync as gameSound,warmGameSounds} from '../../audio-settings.mjs?v=518';
import {checkerSoundKeys} from '../../checker-audio.mjs?v=hit-tray1';
installGameAudio();
warmGameSounds(['dice','checker','checkerHit','checkerBearOff']);
import {showTurn,diceSlots,dieLabel} from '../../backgammon-play/turn-cue.mjs?v=313-turn-dice';

(() => {
'use strict';
const el=id=>document.getElementById(id);
const api=()=>{try{return window.parent!==window&&window.parent.nardinoOnlineBoard}catch{return null}};
const opposite=s=>s==='w'?'b':'w';
const surface=el('board'), geometry=surface.previewGeometry, boardWidth=geometry?.width??1846;
const xs=geometry?.centers??[285,391.5,498,604,710.5,817,967,1073.5,1180,1286,1392.5,1499];
const rows=[[13,14,15,16,17,18,19,20,21,22,23,24],[12,11,10,9,8,7,6,5,4,3,2,1]];
const dots=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
const position=(x,y)=>'left:'+(100*x/boardWidth)+'%;top:'+(typeof y==='string'?y:y/8.52+'%');
const pointKey=(number,index)=>number*5+index;
const checker=(side,x,y,id,label='',barEnd=false,point=null)=>'<span '+(barEnd?'data-bar-end ':'')+(point!==null?'data-drop-point="'+point+'" ':'')+'class="checker '+side+'" style="'+position(x,y)+';width:'+(geometry?100*geometry.diameter*geometry.checkerVisualScale/boardWidth:68/18.46)+'%;--fold-angle:'+(id*137.5%360)+'deg;--fold-x:'+(id*37%101)+'%;--fold-y:'+(id*53%101)+'%">'+label+'</span>';
let snapshot=null, previous=null, diceKey='', dice=[], chatOpen=false, mute=false,peerMute=false;
const text=(id,value)=>{const node=el(id);if(node.textContent!==String(value))node.textContent=value};
const forcedAuto=el('forced-auto');
forcedAuto.hidden=!api()?.setAutoForcedMove;
function syncForcedAuto(bridge,data){
 forcedAuto.hidden=!bridge?.setAutoForcedMove||data.game.matchFinished===true;
 if(forcedAuto.hidden)return;
 const label=data.fa?'حرکت خودکارِ اجباری':'Auto-play forced move';
 forcedAuto.title=label;
 forcedAuto.setAttribute('aria-label',label);
 forcedAuto.setAttribute('aria-pressed',String(bridge.autoForcedMove));
}
forcedAuto.addEventListener('click',()=>{
 const bridge=api();
 if(!bridge?.setAutoForcedMove||!snapshot)return;
 bridge.setAutoForcedMove(!bridge.autoForcedMove);
 syncForcedAuto(bridge,snapshot);
});
function canRoll(data){const {game:g,role}=data;return g.phase==='opening'?g[role==='w'?'openingWhite':'openingBlack']==null:g.phase==='roll'&&g.turn===role}
function active(data){return !data.readOnly&&!data.openingDisplay&&!data.busy&&!data.connectionLost&&!data.game.pendingOffer&&data.game.phase!=='finished'}
// The remote bank is a read-only overlay on the opponent's portrait. Both
// players derive it from the same authoritative server clock; never run a
// second independent timer or cover the photo during a disconnect.
function updateOpponentBank(data,now){
 const photo=el('profile-right');if(!photo)return;
 let badge=photo.querySelector('.nd-opponent-bank');
 const g=data.game,show=!!now&&!data.readOnly&&!data.connectionLost&&!data.openingDisplay&&!g.pendingOffer&&!g.webDisconnectAt&&!g.matchFinished&&['opening','roll','move','ready_end'].includes(g.phase)&&now.owner!==data.role&&['w','b'].includes(now.owner)&&now.seconds<=0;
 if(!show){if(badge)badge.hidden=true;return;}
 if(!badge){
  badge=document.createElement('span');badge.className='nd-opponent-bank';badge.setAttribute('aria-live','off');
  const header=document.createElement('small');header.className='nd-opponent-bank-label';
  const value=document.createElement('strong');value.className='nd-opponent-bank-value';
  badge.append(header,value);photo.append(badge);
 }
 badge.hidden=false;
 const label=data.fa?'بانک':'BANK';
 const value=String(now.bankLabel);
 if(badge.firstChild.textContent!==label)badge.firstChild.textContent=label;
 if(badge.lastChild.textContent!==value)badge.lastChild.textContent=value;
 badge.setAttribute('aria-label',(data.fa?'بانک زمان حریف ':'Opponent time bank ')+value);
 badge.classList.toggle('critical',now.bank<=10);
}
function time(data){
 if(data.readOnly){updateOpponentBank(data,null);return;}
 const now=data.clock(),running=now.owner===data.role&&data.game.phase!=='finished';
 updateOpponentBank(data,now);
 const secs=running?now.seconds:12,bank=el('bank'),show=running&&secs<=0;
 el('go').style.setProperty('--clock',Math.max(0,Math.min(12,secs))*30+'deg');
 el('go').classList.toggle('banking',show);
 el('go-time').hidden=show||!running;
 text('go-time',Math.ceil(secs));bank.hidden=!show;
 if(show){text('bank-time',now.bankLabel);bank.classList.toggle('warning',now.bank<=30);bank.classList.toggle('critical',now.bank<=10)}
}
function render(data){
 const {game:g,role,moves}=data,other=opposite(role),enabled=active(data);
 // Highlight the authoritative turn only; both clients see the same colour.
 // Do not recolour historical/review positions or a paused/finished match.
 const lightSide=!data.readOnly&&!data.openingDisplay&&!data.connectionLost&&!g.pendingOffer&&!g.webDisconnectAt&&!g.matchFinished&&['roll','move','ready_end'].includes(g.phase)&&['w','b'].includes(g.turn)?g.turn:null;
 if(lightSide)surface.dataset.onlineCheckerTurn=lightSide;
 else delete surface.dataset.onlineCheckerTurn;
 if(geometry){
  const reviewing=Boolean(data.readOnly||api()?.analysis);
  surface.previewSetReplayAppearance?.(reviewing);
  if(!reviewing)surface.previewBoardForStyle?.(data.traditional);
 }
 const turn=g.turn===role,rolled=['move','ready_end'].includes(g.phase),targets=new Set(enabled?moves.map(m=>m[0]):[]);
 // A blocked roll can pass the turn in the same server update as the actual roll.
 const passedRoll=!data.readOnly&&g.phase==='roll'&&/^No legal moves\. Turn passed\.$/i.test(g.last||'')&&
  ['w','b'].includes(g.turn)&&Array.isArray(g.dice)&&g.dice.length===2&&g.dice.every(d=>Number.isInteger(d)&&d>=1&&d<=6);
 const diceSide=passedRoll?opposite(g.turn):g.turn;
 const diceLocal=diceSide===role;
 const legalDice=Array.isArray(data.legalDice)?new Set(data.legalDice):null;
 const noMoves=rolled&&g.remaining?.length>0&&legalDice?.size===0;
 const key=[g.gameNumber,g.turn,g.turnStartedAt,g.phase,(g.dice||[]).join()].join('|');
 if(key!==diceKey){
  diceKey=key;
  const values=(g.dice?.length?g.dice:g.remaining||[]).map(Number);
  dice=[...new Set(values)].sort((a,b)=>a-b);
  if(dice.length===1&&values.length>=2)dice.push(dice[0]);
 }
 const pieces=[],buttons=[];
 const openingPanel=el('opening-dice');
 const showOpening=g.phase==='opening'||data.openingDisplay;
 openingPanel.hidden=!showOpening;
 const openingValues=data.openingDisplay?g.openingDisplayDice:[g.openingWhite,g.openingBlack];
 for(const [slot,side] of [['left',role],['right',other]]){
  const face=el('opening-'+slot),value=openingValues?.[side==='w'?0:1];
  face.hidden=!value;
  face.innerHTML=(dots[value]||[]).map(cell=>'<i style="grid-area:'+Math.ceil(cell/3)+'/'+((cell-1)%3+1)+'"></i>').join('');
  face.setAttribute('aria-label',value?'Opening die '+value:'');
 }
 const startNote=el('opening-start-note');
 startNote.hidden=!data.openingDisplay;
 const tied=openingValues?.[0]===openingValues?.[1];
 startNote.dir=data.fa?'rtl':'ltr';
 startNote.textContent=tied?(data.fa?'مساوی شد. دوباره تاس بریزید.':'Tie. Roll again.'):g.turn===role?
  (data.fa?'شروع بازی با شماست':'You start the game'):(data.fa?'شروع بازی با حریف است':'Your opponent starts the game');
 el('dice').hidden=showOpening||(!rolled&&!passedRoll);
 const waitingForOpener=g.openingWhite==null||g.openingBlack==null;
 // In opening each seat may roll independently; acknowledge the local roll first.
 const opener=canRoll(data)?role:waitingForOpener?other:null;
 showTurn(data.connectionLost||data.openingDisplay||g.pendingOffer||g.phase==='finished'?null:g.phase==='opening'?(data.readOnly?null:opener):g.turn,role,data.fa,data.readOnly);
 for(let half=0;half<2;half++)rows[half].forEach((visual,i)=>{
  const point=role==='w'?visual:25-visual,n=g.points[point-1],x=xs[i];
  for(let j=0;j<Math.min(5,Math.abs(n));j++)pieces.push(checker(n>0?'w':'b',x,geometry?geometry.pointY(half,j):half?'calc(89.7887% - '+j+' * var(--checker-size))':'calc(14.67136% + '+j+' * var(--checker-size))',pointKey(point,j),j===4&&Math.abs(n)>5?Math.abs(n):'',false,point));
  const lane=geometry?.laneWidth??106;
  if(targets.has(point))buttons.push('<button class="spot" aria-label="Move checker from point '+point+'" data-point="'+point+'" style="'+position(x-lane/2,geometry?(half?geometry.bottom-geometry.pointLength-55:geometry.top):half?446:105)+';width:'+100*lane/boardWidth+'%;height:40%"></button>');
 });
 for(const side of ['w','b']){
  const near=side===role,bar=Number(g[side==='w'?'barW':'barB'])||0,off=Number(g[side==='w'?'offW':'offB'])||0;
  const step='min(var(--checker-size), '+(250/Math.max(1,bar-1)/852*100)+'cqh)';
  for(let i=0;i<bar;i++)pieces.push(checker(side,geometry?.barX??892,'calc('+(near?59.2723:44.1315)+'% + '+(near?i:-i)+' * '+step+')',125+i+(side==='w'?0:15), '', i===bar-1));
  if(off)pieces.push('<div class="tray-stack tray-'+(near?'bottom':'top')+'" aria-hidden="true">'+
   ('<span class="tray-checker '+side+'"></span>').repeat(off)+'</div>');
  text(near?'off-white':'off-black',off);
  if(bar&&near&&targets.has(0))buttons.push('<button class="spot" data-point="0" aria-label="Enter checker from the bar" style="'+position(geometry?geometry.barX-geometry.diameter/2:858,471)+';width:'+(geometry?100*geometry.diameter/boardWidth:3.69)+'%;height:38.5%"></button>');
 }
 for(const [id,content] of [['pieces',pieces.join('')],['targets',buttons.join('')]]){
  const node=el(id);if(node.previewMarkup!==content){node.innerHTML=content;node.previewMarkup=content;}
 }
 el('dice').classList.toggle('opponent-dice',!diceLocal&&legalDice===null&&!passedRoll);
 const diceSlotsNow=diceSlots(dice,(g.remaining||[]).map(Number),passedRoll);
 el('dice').dataset.zone=diceLocal?'right':'left';
 el('dice').dataset.double=String(diceSlotsNow.length===4);
 el('dice').dataset.rollMotion=flight?'drop':'';
 el('dice').dataset.rollingSide=diceLocal?'w':'b';
 const markup=diceSlotsNow.map(({face,spent},index)=>{
  const unavailable=passedRoll||(!spent&&legalDice!==null&&!legalDice.has(face));
  const label=dieLabel(face,spent,data.fa)+(unavailable?(data.fa?' · بدون حرکت مجاز':' · No legal move'):'');
  const falling=flight&&!(diceSlotsNow.length===4&&(index===0||index===3));
  const extra=flight&&diceSlotsNow.length===4&&(index===0||index===3);
  return '<button '+(flight||passedRoll||!turn||data.readOnly?'disabled ':'')+'data-die="'+face+'" aria-label="'+label+'" class="'+(spent?'spent':unavailable?'lab-die-blocked':'')+(falling?' lab-die-fall':extra?' lab-die-extra':'')+'">'+pipMarkup(face)+'</button>';
 }).join('');
 if(markup!==el('dice').previewMarkup){el('dice').innerHTML=markup;el('dice').previewMarkup=markup;}
 text('name-left',data.names[role]);text('name-right',data.names[other]);
 text('pips-white',data.pips[role]);text('pips-black',data.pips[other]);
 text('score',(g[role==='w'?'scoreWhite':'scoreBlack']||0)+' - '+(g[role==='w'?'scoreBlack':'scoreWhite']||0));
 const matchInfo=el('lab-match-info');if(matchInfo)matchInfo.textContent=(data.matchLength||'')+(g.gameNumber?(data.fa?' · دست ':' · GAME ')+g.gameNumber:'');
 const go=el('go'),isPlaying=turn&&rolled&&moves.length>0;
 if(geometry){go.dataset.labAction=flight?'playing':canRoll(data)?'roll':isPlaying?'playing':turn&&rolled?'done':'wait';el('go-label').hidden=isPlaying||!!flight;}
 text('go-label',g.phase==='finished'?'END':canRoll(data)?'ROLL':turn&&rolled?'DONE':'WAIT');
 el('go').classList.toggle('done',turn&&rolled);
 el('go').disabled=!enabled||!(canRoll(data)||(turn&&rolled&&!moves.length))||(data.autoRoll&&canRoll(data))||(data.traditional&&rolled);
 text('cube',g.cubeValue>1?g.cubeValue:2);
 if(geometry)el('cube').hidden=!!data.traditional;
 el('cube').dataset.owner=g.cubeOwner?(g.cubeOwner===role?'w':'b'):'center';
 setRuleControl('cube',data.traditional,!enabled||!turn||g.phase!=='roll'||!!data.cubeLocked);
 setRuleControl('undo',data.traditional&&!data.temporaryTraditionalUndo,!enabled||!turn||!rolled||!g.undoStack?.length);
 // Quick chat is available for either active player, regardless of whose turn it is.
 const chatAvailable=!data.readOnly&&!data.connectionLost&&data.chatSupported&&g.matchFinished!==true;
 el('chat').disabled=!chatAvailable;
 if(!chatAvailable)chatOpen=false;
 el('quick-chat').hidden=!chatOpen;
 el('flag').disabled=!enabled||!data.canResign;
 const message=data.readOnly?'':data.connectionLost?'Reconnecting…':passedRoll||noMoves?
  (diceLocal?(data.fa?'شما حرکت مجاز ندارید.':'You have no legal moves.'):(data.fa?'حریف حرکت مجاز ندارد.':'Opponent has no legal moves.')):g.phase==='opening'&&!canRoll(data)?'Waiting for opening roll':enabled&&turn&&rolled&&!moves.length&&g.remaining?.length?'No legal moves · Tap DONE':'';
 el('status').dir=data.fa?'rtl':'ltr';
 el('status').classList.toggle('bar-pass-note',passedRoll||noMoves);
 text('status',message);el('status').hidden=!message;
}
let soundState,soundVersion,flight;
const pipMarkup=face=>(dots[face]||[]).map(cell=>'<i style="grid-area:'+Math.ceil(cell/3)+'/'+((cell-1)%3+1)+'"></i>').join('');
function settleFlightOnMove(){
 const token=flight;if(!token)return;
 flight=null;
 if(!token.sounded&&!document.hidden)gameSound('dice');
 previous=null;render(snapshot);
}
function startFlight(){
 if(!geometry||document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.labAnimations==='off'){gameSound('dice');return;}
 const token={start:performance.now(),sounded:false};flight=token;
 setTimeout(()=>{if(flight===token&&!document.hidden){token.sounded=true;gameSound('dice');}},260);
 const frame=now=>{if(flight!==token)return;const elapsed=now-token.start;for(const [index,die] of [...el('dice').querySelectorAll('.lab-die-fall')].entries()){
 const face=Number(die.dataset.die);if(elapsed<746&&surface.previewPaintRollingDie?.(die,face,elapsed/746,index))continue;
 die.classList.remove('lab-has-spin');if(die.dataset.settled!=='1'){die.dataset.settled='1';die.innerHTML=pipMarkup(face);}
 }if(elapsed<870)requestAnimationFrame(frame);else{flight=null;previous=null;update();}};
 requestAnimationFrame(frame);
}
function playBoardAudio(data){
 if(data.readOnly){soundState=null;soundVersion=null;return;}
 if(soundVersion===data.version)return;
 soundVersion=data.version;
 const g=data.game,cur={id:g.gameNumber,phase:g.phase,openW:g.openingWhite,openB:g.openingBlack,barW:g.barW,barB:g.barB,offW:g.offW,offB:g.offB,remaining:(g.remaining||[]).length,turn:g.turn,board:[...g.points,g.barW,g.barB,g.offW,g.offB].join('|')};
 const old=soundState;soundState=cur;
 if(!old||old.id!==cur.id||data.connectionLost)return;
 if(old.phase==='opening'&&cur.phase==='opening'&&(cur.openW!=null&&old.openW!==cur.openW||cur.openB!=null&&old.openB!==cur.openB))gameSound('dice');
 else if(old.phase==='roll'&&(cur.phase==='move'||cur.phase==='ready_end'||cur.phase==='roll'&&old.turn!==g.turn&&/^No legal moves/i.test(g.last||'')))startFlight();
 else if(old.board!==cur.board&&(old.phase==='move'||old.phase==='ready_end')&&cur.remaining<=old.remaining){
  for(const key of checkerSoundKeys(old,cur))gameSound(key);
 }
}
function update(){
 const data=api()?.read();
 if(!data)return;
 playBoardAudio(data);
 document.documentElement.classList.toggle('spectator',!!data.readOnly);
 syncForcedAuto(data.readOnly?null:api(),data);
 const key=[data.version,data.busy,data.connectionLost,data.chatSupported,data.openingDisplay,!!flight].join('|');
 snapshot=data;
 if(typeof data.chatMuted==='boolean'&&mute!==data.chatMuted){mute=data.chatMuted;if(mute){chatOpen=false;el('quick-chat').hidden=true;}paintChatMute();}
 if(typeof data.peerChatMuted==='boolean'&&!data.readOnly&&!data.game.matchFinished&&peerMute!==data.peerChatMuted){peerMute=data.peerChatMuted;paintChatMute();showPeerChatState(peerMute,data.fa);}
 syncProfiles(data);
 if(key!==previous){previous=key;render(data)}
 time(data);paintChatCooldown();
 for(const [id,value] of [['chat-white',mute?'':data.messages[data.role]],['chat-black',mute?'':data.messages[opposite(data.role)]]])text(id,value);
}
function act(kind,params){
 if(!snapshot||!active(snapshot)||surface.hasAttribute('data-online-pending'))return;
 if(flight&&(kind==='move'||kind==='move_path'))settleFlightOnMove();
 const bridge=api();if(!bridge?.action)return;
 surface.dataset.onlinePending=kind;
 void Promise.resolve(bridge.action(kind,params)).finally(()=>{
  delete surface.dataset.onlinePending;
 });
}
let lastTouch=-Infinity;
function go(){
 if(el('go').disabled||!snapshot)return;
 const g=snapshot.game;
 act(g.phase==='opening'?'opening_roll':g.phase==='roll'?'roll':'end_turn');
}
el('go').addEventListener('pointerdown',event=>{
 if(event.pointerType==='touch'&&event.isPrimary&&!el('go').disabled){event.preventDefault();lastTouch=performance.now();go()}
});
el('go').onclick=event=>{if(event.detail===0||performance.now()-lastTouch>850)go()};
// Dragging a checker previews the server-approved destinations for that checker.
const board=el('board');
let checkerDrag=null,suppressDragClick=false;
function clearCheckerDrag(){
 if(!checkerDrag)return;
 checkerDrag.ghost?.remove();
 checkerDrag.barChecker?.classList.remove('checker-lifted');
 checkerDrag.markers.forEach(marker=>marker.remove());
 checkerDrag=null;
 board.classList.remove('dragging-checker');
}
function onlineDropAt(x,y,drag){
 const hit=checkerDropHit(drag.stackZones,x,y);
 if(hit.hit)return hit.marker;
 const marker=document.elementFromPoint(x,y)?.closest('[data-destination]');
 return drag.markers.includes(marker)?marker:null;
}
function pointRect(point){
 if(point===25){
  const center=parseFloat(surface.style.getPropertyValue('--lab-tray-center'));
  return {left:Number.isFinite(center)?center-2.6:88.1,top:34,width:5.2,height:31,shape:'tray'};
 }
 const bottom=point<=12,column=bottom?12-point:point-13;
 const center=xs[column],lane=geometry?.laneWidth??106.5;
 const top=geometry?(bottom?geometry.bottom-geometry.pointLength:geometry.top)/8.52:bottom?55.4:11.03;
 const height=geometry?geometry.pointLength/8.52:(bottom?331:316)/8.52;
 return {left:100*(center-lane/2)/boardWidth,top,width:100*lane/boardWidth,height,shape:bottom?'bottom':'top'};
}
board.addEventListener('pointerdown',event=>{
 if(event.button!==0||!event.isPrimary||!snapshot||!active(snapshot))return;
 suppressDragClick=false;
 const source=event.target.closest('.spot[data-point]');
 if(!source)return;
 const from=Number(source.dataset.point),moves=snapshot.moves.filter(move=>move[0]===from);
 if(!moves.length)return;
 const barChecker=from===0?el('pieces').querySelector('.checker.'+snapshot.role+'[data-bar-end]'):null;
 const paths=api()?.checkerDragPaths?.(from)||[];
 checkerDrag={id:event.pointerId,x:event.clientX,y:event.clientY,from,moves,paths,version:snapshot.version,markers:[],ghost:null,barChecker};
 if(from===0)source.setPointerCapture(event.pointerId);
});
board.addEventListener('pointermove',event=>{
 const drag=checkerDrag;
 if(!drag||drag.id!==event.pointerId)return;
 if(!drag.ghost){
  if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7)return;
  suppressDragClick=true;
  if(!event.target.hasPointerCapture(event.pointerId))board.setPointerCapture(event.pointerId);
  board.classList.add('dragging-checker');
  const origin=board.getBoundingClientRect();
  const ghost=drag.barChecker?.cloneNode()??document.createElement('span');
  ghost.removeAttribute('data-bar-end');
  ghost.classList.add('checker',snapshot.role,'checker-drag-ghost');
  drag.barChecker?.classList.add('checker-lifted');
  ghost.style.cssText='position:absolute;z-index:12;pointer-events:none;width:'+(geometry?100*geometry.diameter*geometry.checkerVisualScale/boardWidth:3.68)+'%;left:'+((drag.x-origin.left)/origin.width*100)+'%;top:'+((drag.y-origin.top)/origin.height*100)+'%;transform:translate(-50%,-50%);opacity:.88';
  board.append(ghost);drag.ghost=ghost;
  for(const target of new Set([...drag.moves.map(move=>move[1]),...drag.paths.map(path=>path.to)])){
   const visualPoint=target===25||snapshot.role==='w'?target:25-target;
   const rect=pointRect(visualPoint),marker=document.createElement('button');
   marker.type='button';marker.setAttribute('aria-label','Drop checker on point '+target);
   marker.dataset.destination=String(target);
   marker.style.cssText='position:absolute;z-index:11;padding:0;border:2px solid #ffd36b;background:#ffd36b35;box-shadow:0 0 16px #ffd36b99;pointer-events:auto;left:'+rect.left+'%;top:'+rect.top+'%;width:'+rect.width+'%;height:'+rect.height+'%;clip-path:'+(rect.shape==='top'?'polygon(0 0,100% 0,50% 100%)':rect.shape==='bottom'?'polygon(50% 0,100% 100%,0 100%)':'none');
   board.append(marker);drag.markers.push(marker);
  }
  drag.stackZones=checkerDropZones(el('pieces'),drag.markers,'destination');
 }
 const bounds=board.getBoundingClientRect();
 drag.ghost.style.left=((event.clientX-bounds.left)/bounds.width*100)+'%';
 drag.ghost.style.top=((event.clientY-bounds.top)/bounds.height*100)+'%';
 const hovered=onlineDropAt(event.clientX,event.clientY,drag);
 for(const marker of drag.markers)marker.style.background=marker===hovered?'#ffd36b88':'#ffd36b35';
});
function tapOnlineChecker(from){
 if(!snapshot||!active(snapshot))return;
 const options=snapshot.moves.filter(m=>m[0]===from);
 const preferred=dice.at(-1);
 const selected=options.find(m=>m[2]===preferred)||options.sort((a,b)=>b[2]-a[2])[0];
 if(selected)act('move',{from:selected[0],to:selected[1],die:selected[2]});
}
function releaseChecker(event){
 const drag=checkerDrag;
 if(!drag||drag.id!==event.pointerId)return;
 // Pointer capture on the bar can swallow Safari's synthesized click. Resolve
 // an actual stationary tap here; the capture-phase handler consumes any later click.
 if(event.type==='pointerup'&&!drag.ghost&&drag.from===0&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7){
  clearCheckerDrag();suppressDragClick=true;
  if(snapshot&&snapshot.version===drag.version&&active(snapshot))tapOnlineChecker(0);
  return;
 }
 const marker=event.type==='pointerup'&&drag.ghost&&onlineDropAt(event.clientX,event.clientY,drag);
 const target=marker&&Number(marker.dataset.destination);
 clearCheckerDrag();
 if(target===false||target==null||!snapshot||snapshot.version!==drag.version||!active(snapshot))return;
 const combined=drag.paths.filter(p=>p.to===target&&p.moves.length>1),preferred=dice.at(-1);
 const path=combined.find(p=>p.moves[0][2]===preferred)||combined[0];
 if(path){act('move_path',{moves:path.moves});return;}
 const choices=drag.moves.filter(move=>move[1]===target);
 const preferredPlayable=choices.some(move=>move[2]===preferred);
 const selected=preferredPlayable?choices.find(move=>move[2]===preferred):choices.sort((a,b)=>b[2]-a[2])[0];
 if(selected)act('move',{from:selected[0],to:selected[1],die:selected[2]});
}
window.addEventListener('pointerup',releaseChecker);
window.addEventListener('pointercancel',releaseChecker);
board.addEventListener('lostpointercapture',releaseChecker);
board.addEventListener('click',event=>{
 if(!suppressDragClick)return;
 suppressDragClick=false;
 // Never consume a tap on a rail control after releasing a checker.
 if(!event.target.closest('.spot[data-point],[data-destination]'))return;
 event.preventDefault();event.stopImmediatePropagation();
},true);
el('targets').onclick=event=>{
 const point=event.target.closest('[data-point]');if(point)tapOnlineChecker(Number(point.dataset.point));
};
el('dice').onclick=event=>{if(snapshot&&active(snapshot)&&snapshot.game.turn===snapshot.role&&event.target.closest('[data-die]:not(:disabled)')){dice.reverse();render(snapshot)}};
function setRuleControl(id,traditional,disabled){
 const control=el(id);
 control.classList.toggle('traditional-locked',traditional);
 control.disabled=!traditional&&disabled;
 control.setAttribute('aria-disabled',String(traditional||disabled));
}
let noticeTimer,ruleAudio;
const ruleNotice=document.createElement('div');
ruleNotice.className='traditional-notice';
ruleNotice.setAttribute('role','status');
ruleNotice.hidden=true;
el('board').append(ruleNotice);
function explainRule(id){
 const lang=document.documentElement.lang||'en';
 let parentLang=lang;
 try{parentLang=window.parent.document.documentElement.lang||lang}catch{}
 const fa=parentLang.toLowerCase().startsWith('fa');
 const messages=fa
  ?{cube:'در تخته‌نرد سنتی ایرانی از کیوب یا داو استفاده نمی‌شود.',undo:'در تخته‌نرد سنتی ایرانی برگشت مهره مجاز نیست.'}
  :{cube:'The doubling cube is not used in Traditional Iranian backgammon.',undo:'Undo is not allowed in Traditional Iranian backgammon.'};
 ruleNotice.dir=fa?'rtl':'ltr';
 ruleNotice.textContent=messages[id];ruleNotice.hidden=false;
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{ruleNotice.hidden=true},3200);
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)return;
 try{
  ruleAudio??=new Audio();
  const play=()=>{
   for(const offset of [0,.15]){
    const t=ruleAudio.currentTime+offset,osc=ruleAudio.createOscillator(),gain=ruleAudio.createGain();
    osc.frequency.value=320;
    gain.gain.setValueAtTime(.001,t);
    gain.gain.exponentialRampToValueAtTime(.1,t+.02);
    gain.gain.exponentialRampToValueAtTime(.001,t+.105);
    osc.connect(gain);gain.connect(ruleAudio.destination);
    osc.start(t);osc.stop(t+.11);
   }
  };
  if(ruleAudio.state==='running')play();
  else ruleAudio.resume().then(play).catch(()=>{});
 }catch{}
}
el('undo').onclick=()=>{if(snapshot?.readOnly)return;if(snapshot?.traditional&&!snapshot.temporaryTraditionalUndo){explainRule('undo');return}if(!el('undo').disabled)act('undo')};
el('cube').onclick=()=>{if(snapshot?.readOnly)return;if(snapshot?.traditional){explainRule('cube');return}if(!el('cube').disabled)act('offer_double')};
el('flag').onclick=()=>{if(!el('flag').disabled)api()?.resign()};
const chatOptions=el('chat-options'),chatButton=el('chat'),chatClose=el('chat-close');
let chatTouch=null,closeTouch=null,lastChatTap=-Infinity,lastCloseTap=-Infinity;
let peerChatNotice,peerChatNoticeTimer;
const chatCountdown=document.createElement('span');chatCountdown.className='lab-chat-cooldown-count';chatCountdown.hidden=true;chatCountdown.setAttribute('aria-hidden','true');chatButton.append(chatCountdown);
let displayedCooldown=-1;
function currentChatCooldown(){return Math.max(0,Number(snapshot?.chatCooldownSeconds)||0);}
function paintChatCooldown(force=false){
 const wait=currentChatCooldown();const shown=(!mute&&!peerMute&&!chatButton.disabled)?wait:0;
 if(!force&&displayedCooldown===shown)return;
 displayedCooldown=shown;chatCountdown.hidden=!shown;chatCountdown.textContent=shown?String(shown):'';
 if(shown)chatButton.dataset.cooldown=String(shown);else delete chatButton.dataset.cooldown;
 const base=chatButton.dataset.baseLabel||'Quick chat',fa=snapshot?.fa;
 chatButton.setAttribute('aria-label',shown?base+' · '+(fa?`${shown} ثانیه تا پیام بعدی`:`${shown}s until next message`):base);
 chatButton.title=shown?(fa?`${shown} ثانیه تا پیام بعدی`:`${shown}s until next message`):(chatButton.dataset.baseTitle||base);
 for(const option of chatOptions.children)option.disabled=mute||peerMute||wait>0;
}
function showPeerChatState(blocked,fa){
 if(!peerChatNotice){peerChatNotice=document.createElement('span');peerChatNotice.className='lab-peer-chat-status';peerChatNotice.setAttribute('role','status');peerChatNotice.setAttribute('aria-live','polite');surface.append(peerChatNotice);}
 clearTimeout(peerChatNoticeTimer);
 peerChatNotice.dataset.blocked=String(blocked);peerChatNotice.dir=fa?'rtl':'ltr';
 peerChatNotice.textContent=blocked?(fa?'حریف چت را بست':'Message blocked'):(fa?'چت حریف باز شد':'Chat enabled');
 peerChatNotice.hidden=false;peerChatNoticeTimer=setTimeout(()=>{peerChatNotice.hidden=true},3200);
}
function paintChatMute(){
 const fa=snapshot?.fa;chatButton.setAttribute('aria-pressed',String(mute));chatButton.dataset.peerMuted=String(peerMute);
 const label=mute?(fa?'چت؛ برای باز کردن دکمه سبز را بزنید':'Quick chat; use the green button to unmute'):(fa?'چت':'Quick chat');
 const peer=peerMute?(fa?'حریف چت را بسته':'Opponent has muted chat'):'';
 chatButton.dataset.baseLabel=peer?label+' · '+peer:label;chatButton.dataset.baseTitle=peer||label;paintChatCooldown(true);
 chatClose.setAttribute('aria-pressed',String(mute));chatClose.setAttribute('aria-label',mute?(fa?'باز کردن چت':'Unblock chat'):(fa?'بستن چت':'Block chat'));chatClose.title=chatClose.getAttribute('aria-label');
 for(const option of chatOptions.children)option.disabled=mute||peerMute||currentChatCooldown()>0;
 const action=mute?'enable':'block';
 if(chatClose.dataset.action!==action){
  chatClose.dataset.action=action;
  const mark=mute?'<path d="m8.5 11.5 2.2 2.2 4.5-4.5" stroke-width="2.2"/>':'<path d="m9 8.5 6 6m0-6-6 6" stroke-width="2.2"/>';
  chatClose.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.2c0 4-3.8 7-8.4 7-1 0-1.9-.1-2.8-.4L5 20l1-3.9a6.1 6.1 0 0 1-2.5-4.9c0-4 3.8-7 8.5-7s8.5 3 8.5 7Z"/>'+mark+'</svg><span class="lab-chat-action-label">'+(mute?(fa?'باز کردن چت':'Unblock chat'):(fa?'بستن چت':'Block chat'))+'</span>';
 }
}
function toggleQuickChat(){
 if(chatButton.disabled)return;
 const opening=el('quick-chat').hidden;
 if(!chatOptions.childElementCount)for(const phrase of api().phrases){
  const option=document.createElement('button');
  option.type='button';option.textContent=phrase==='😠'?'😡':phrase;option.disabled=mute||peerMute||currentChatCooldown()>0;
  option.className=phrase.length&&/^[A-Za-z]/.test(phrase)?'word':'emoji';
  const send=()=>{
   if(!chatOpen||mute||peerMute||currentChatCooldown()>0||el('chat').disabled)return;
   chatOpen=false;el('quick-chat').hidden=true;
   api()?.chat(phrase);
  };
  option.addEventListener('click',send);
  option.addEventListener('touchend',event=>{
   if(event.changedTouches.length!==1)return;
   const touch=event.changedTouches[0];
   if(!option.contains(document.elementFromPoint(touch.clientX,touch.clientY)))return;
   event.preventDefault();
   send();
  },{passive:false});
  chatOptions.append(option);
 }
 chatOpen=opening;el('quick-chat').hidden=!chatOpen;
}
chatButton.addEventListener('pointerdown',event=>{
 if(event.pointerType!=='touch'||!event.isPrimary||chatButton.disabled)return;
 event.preventDefault();chatTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
 try{chatButton.setPointerCapture(event.pointerId)}catch{}
});
chatButton.addEventListener('pointerup',event=>{
 const tap=chatTouch;if(!tap||tap.id!==event.pointerId)return;chatTouch=null;
 if(Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>10)return;
 event.preventDefault();lastChatTap=performance.now();toggleQuickChat();
});
chatButton.addEventListener('pointercancel',()=>{chatTouch=null});
chatButton.onclick=event=>{if(event.detail===0||performance.now()-lastChatTap>800)toggleQuickChat()};
function toggleChatMute(){
 mute=!mute;api()?.setChatMuted?.(mute);
 chatOpen=false;el('quick-chat').hidden=true;
 if(mute){text('chat-black','');text('chat-white','');}
 paintChatMute();
}
chatClose.addEventListener('pointerdown',event=>{
 if(event.pointerType!=='touch'||!event.isPrimary||!chatOpen)return;
 event.preventDefault();event.stopPropagation();closeTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
 try{chatClose.setPointerCapture(event.pointerId)}catch{}
});
chatClose.addEventListener('pointerup',event=>{
 const tap=closeTouch;if(!tap||tap.id!==event.pointerId)return;closeTouch=null;
 if(Math.hypot(event.clientX-tap.x,event.clientY-tap.y)>10)return;
 event.preventDefault();event.stopPropagation();lastChatTap=lastCloseTap=performance.now();toggleChatMute();
});
chatClose.addEventListener('pointercancel',()=>{closeTouch=null});
chatClose.onclick=event=>{event.stopPropagation();if(event.detail===0||performance.now()-lastCloseTap>800)toggleChatMute()};
paintChatMute();
const playerProfiles=import('../../backgammon-play/progress.mjs?v=135');
let profiles,portraits,portraitRole;
function renderPortraits(data,bridge){
 const photoMap=bridge?.portraits;
 if(portraits===photoMap&&portraitRole===data.role)return;
 portraits=photoMap;portraitRole=data.role;
 for(const [slot,side] of [['left',data.role],['right',opposite(data.role)]]){
  const button=el('profile-'+slot),name=String(data.names?.[side]||'');
  const src=photoMap?.[side==='w'?'white':'black'];
  const initial=document.createElement('span');initial.className='online-player-initial';initial.setAttribute('aria-hidden','true');initial.textContent=Array.from(name.trim())[0]?.toUpperCase()||'•';
  button.replaceChildren(initial);
  if(typeof src!=='string'||!src.startsWith('https://'))continue;
  const img=document.createElement('img');img.className='online-player-photo';img.alt='';img.referrerPolicy='no-referrer';
  img.onload=()=>{if(button.firstChild===initial)button.replaceChildren(img);};img.src=src;
 }
}
function syncProfiles(data){
 const bridge=api();renderPortraits(data,bridge);
 const current=bridge?.profiles;
 if(!current||profiles===current)return;
 profiles=current;
 void playerProfiles.then(({levelFor,progressSummary})=>{
  for(const [slot,side] of [['left',data.role],['right',opposite(data.role)]]){
   const button=el('profile-'+slot),profile=current[side];
   if(!profile)continue;
   button.disabled=false;
   button.dataset.level=Number.isFinite(profile.xp)&&profile.xp>=0?levelFor(profile.xp):'';
   button.setAttribute('aria-label',(data.fa?'پروفایل ':'Profile ') + data.names[side]);
   button.onclick=()=>{
    el('profile-overlay').dataset.side=slot==='left'?'w':'b';
    el('profile-overlay').hidden=false;
    el('profile-name').textContent=data.names[side];
    progressSummary(el('online-profile-progress'),profile,data.fa);
   };
  }
 });
}
el('profile-dismiss').onclick=()=>{el('profile-overlay').hidden=true;};
for(const id of ['profile-left','profile-right'])el(id).disabled=true;
for(const id of ['go','chat','flag','undo','cube'])el(id).disabled=true;
window.addEventListener('nardino-online-board-update',update);
update();api()?.ready?.();setInterval(update,85);
})();
