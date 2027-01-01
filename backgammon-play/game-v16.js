import {setAnalyticsGameActive} from '../site-analytics.mjs?v=admin-analytics-test-v2';
import {checkerDropZones,checkerDropHit} from './checker-drop-target.mjs?v=745';
import {reactionPickerArt} from './chat-reactions.mjs?v=512';
let inlinePreviewStart=null;
import {installGameAudio,gameSound,prepareAudio,stopPreviewGameSounds,waitForPreviewMedia,volumePercent,volumeGain} from '../audio-settings.mjs?v=749';
import {checkerSoundKeys} from '../checker-audio.mjs?v=hit-tray1';
installGameAudio();
const previewMediaReady=waitForPreviewMedia();if(previewMediaReady)await previewMediaReady;
if(location.pathname.endsWith('/backgammon-board-lab.html'))document.addEventListener('nardino-preview-sound',()=>{if(document.documentElement.dataset.labGameSound==='off')stopPreviewGameSounds();else void prepareAudio(true);});
import {showPlayerProfile} from '../player-friends.mjs?v=511';
import {celebrate,playVictory,playDefeat,replayPlayer} from './match-result.mjs?v=749';
import {levelFor} from './progress.mjs?v=135';
import {hasReviewHistory,reviewTimeline,seekReview} from './live-review.mjs?v=313';
import {hitMarkers,localSimulate,legalMoves,simulateDie,computerPositionKey} from './solo-rules.mjs?v=313-player-choice';

import {showTurn,diceSlots,dieLabel} from './turn-cue.mjs?v=313-turn-dice';

import {forcedCheckerMove} from './forced-play.mjs?v=313-forced-bear-off';

const el=id=>document.getElementById(id);
// Only the Board Preview supplies alternate coordinates and guest storage.
const preview=location.pathname.endsWith('/backgammon-board-lab.html') ? el('board')?.previewGeometry : null;
const guestPreview=!!preview&&el('board')?.previewGuestMode===true;
const boardWidth=preview?.width ?? 1846;
const reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||!!preview&&document.documentElement.dataset.labAnimations==='off';
const xs=preview?.centers ?? [285.0, 391.5, 498.0, 604.0, 710.5, 817.0, 967.0, 1073.5, 1180.0, 1286.0, 1392.5, 1499.0];
const rows=[[13,14,15,16,17,18,19,20,21,22,23,24],[12,11,10,9,8,7,6,5,4,3,2,1]];
let game,diceOrder,undoStack,deadline,flagStage;
const view='w';
const params=new URLSearchParams(location.search);
const computerNames=['Nardino Training','Nardino Training','Nardino Master'];
const computerIndex=preview?'1':params.get('computer');
const computer=computerIndex!==null?computerNames[Number(computerIndex)]:null;
const singleHandComputer=!!computer;
if(computer){
 el('board')?.setAttribute('data-cpu-no-clock','');
 const turnLight=document.createElement('style');
 turnLight.textContent=`
 #board[data-cpu-checker-turn="w"] #pieces .checker.w,#board[data-cpu-checker-turn="b"] #pieces .checker.b{filter:brightness(1.22)}
 #board[data-cpu-checker-turn="w"] #pieces .checker.b,#board[data-cpu-checker-turn="b"] #pieces .checker.w{filter:brightness(.60)}
 #board[data-cpu-no-clock] #pieces .checker{transition:filter .18s ease}
 @media(prefers-reduced-motion:reduce){#board[data-cpu-no-clock] #pieces .checker{transition:none}}
 `;
 document.head.append(turnLight);
}
const daily=!!computer&&(!!preview||params.get('daily')==='1');
let dailyLevel=null, dailyNewMatchPending=false, draftAutoRoll=false;
let previewMatchStarted=!preview||params.get('entry')!=='1',previewLeaving=false,previewEndPending=false,previewAbandoned=false;
const previewEndDialogOpen=()=>!!(preview&&el('lab-end-confirm')?.open);
const dailySettingsOpen=()=>daily&&!el('daily-level').hidden;
// Normal computer play: the testing shortcut is retired, including old quick=1 links.
const SPEEDS=Object.freeze({
 slow:{rollDelay:420,rollDuration:650,moveDelay:2000,firstMoveDelay:1000,glideDuration:1500,finishDelay:500,blockedDelay:1350,openingDelay:650,openingRead:950},
 medium:{rollDelay:150,rollDuration:0,moveDelay:1000,firstMoveDelay:1000,glideDuration:370,finishDelay:220,blockedDelay:700,openingDelay:350,openingRead:500},
 fast:{rollDelay:15,rollDuration:0,moveDelay:15,firstMoveDelay:15,glideDuration:0,finishDelay:15,blockedDelay:70,openingDelay:30,openingRead:65}
});
let computerSpeed=computer?'medium':'slow',COMPUTER_PACING=SPEEDS[computerSpeed];
function setComputerSpeed(value){computerSpeed=Object.hasOwn(SPEEDS,value)?value:'medium';COMPUTER_PACING=SPEEDS[computerSpeed];}
let rolling=null,rollFrameTimer=null,rollFinishTimer=null;
let dailyEngine='classic';
const dailyHistory=[];
let account, progress, practiceSync=false;
const previewInternationalOnly=!!(preview&&el('board')?.previewInternationalOnly);
let traditional=!previewInternationalOnly&&(params.get('style')==='traditional'||!!(preview&&params.get('entry')==='1'&&el('board')?.previewSelectedIranian)),lockedSource=null;
const cubeEnabled=!computer&&params.get('doubling')!=='0';
let target=singleHandComputer?1:Math.max(1,Math.min(99,Number(params.get('match')?.split(':')[0])||1));
let scores={w:0,b:0},computerTimer,openingTimer,crawfordPlayed=false,crawford=false;
let computerMatch=params.get('computerMatch');
const persistentComputer=!!computer&&/^[0-9a-f-]{36}$/i.test(computerMatch||'');
let practiceMatch=persistentComputer?computerMatch:crypto.randomUUID();
let handNumber=0,reviewFrames=[],reviewIndex=0,inspectMode;
const previewAnalysisSnapshotKey='nardino-cpu-analysis-reload-v1';
let previewAnalysisFromArchive=false;
function rememberPreviewAnalysis(view='analysis'){
 if(!preview||game?.phase!=='finished'||!Array.isArray(reviewFrames))return;
 try{
  sessionStorage.setItem(previewAnalysisSnapshotKey,JSON.stringify({...makeMatchSnapshot(),undoStack:[],previewAbandoned}));
  history.replaceState({...history.state,nardinoCpuAnalysis:practiceMatch,nardinoCpuEndView:view},'',location.href);
 }catch{}
}
function forgetPreviewAnalysis(){
 if(!preview||!history.state?.nardinoCpuAnalysis)return;
 try{
  const {nardinoCpuAnalysis,nardinoCpuEndView,...state}=history.state;
  history.replaceState(state,'',location.href);
  sessionStorage.removeItem(previewAnalysisSnapshotKey);
 }catch{}
}
function readPreviewAnalysis(){
 const wanted=preview&&history.state?.nardinoCpuAnalysis;
 if(!wanted)return null;
 try{
  const saved=JSON.parse(sessionStorage.getItem(previewAnalysisSnapshotKey)||'null');
  return saved?.practiceMatch===wanted&&saved.game?.phase==='finished'&&Array.isArray(saved.reviewFrames)?saved:null;
 }catch{return null;}
}
const computerKey=()=>preview?(guestPreview?'nardino-board-preview-match:guest-intl-v1':previewInternationalOnly?'nardino-board-preview-match:intl-v1':'nardino-board-preview-match:v1'):persistentComputer?'nardino-computer-match:'+computerMatch:
 daily?'nardino-daily-match:'+account?.user.id:'nardino-board:'+location.search;
const matchStorage=()=>preview||persistentComputer||daily?localStorage:sessionStorage;
if(previewInternationalOnly){
 try{
  const flag='nardino-board-preview-match:intl-migrated-v1',to=computerKey();
  if(!localStorage.getItem(flag)){
   const old=localStorage.getItem('nardino-board-preview-match:v1');
   const saved=JSON.parse(old||'null');
   if(saved&&saved.traditional===false&&!localStorage.getItem(to))localStorage.setItem(to,old);
   localStorage.setItem(flag,'1');
  }
 }catch{}
}
function readMatchSnapshot(){
 const key=computerKey();
 let stored=null;
 try{stored=matchStorage().getItem(key);}catch{}
 if(stored===null&&(daily||preview))try{stored=sessionStorage.getItem(key);}catch{}
 try{return JSON.parse(stored);}catch{return null;}
}
function writeMatchSnapshot(data){
 const key=computerKey(),value=JSON.stringify(data);
 try{
  matchStorage().setItem(key,value);
  if(preview)try{sessionStorage.removeItem(key);}catch{}
 }catch{
  if(preview)try{sessionStorage.setItem(key,value);}catch{}
 }
}
function clearPreviewMatchSnapshot(){
 const key=computerKey();
 // Clear the old per-tab slot as well as the durable guest slot.
 try{sessionStorage.removeItem(key);}catch{}
 try{localStorage.removeItem(key);}
 catch{try{if(localStorage.getItem(key)!==null)return false;}catch{}}
 return true;
}
const rollDie=()=>1+Math.floor(Math.random()*6);
const isFinal=()=>previewAbandoned||!computer||(singleHandComputer&&!previewAnalysisFromArchive?game?.phase==='finished':Math.max(scores.w,scores.b)>=target);
const matchScore=()=>scores.w+' – '+scores.b;
const difficulty=()=>dailyLevel||['expert','expert','master'][Number(computerIndex)]||'expert';
const computerLiveModule=persistentComputer&&window.nardinoComputerClient?
 Promise.all([window.nardinoComputerClient,import('./computer-live.mjs?v=final-result')]).then(([,module])=>module):null;
function newComputerPublisher(id){
 if(!computerLiveModule)return;
 let publish,pending;
 computerLiveModule.then(module=>{
  publish=module.computerLive({id,host:(params.get('host')||'Player').slice(0,24),guest:computer,style:traditional?'traditional':'modern',length:String(target)});
  if(pending)publish(...pending);
  pending=null;
 }).catch(()=>{});
 return (...args)=>{
  if(publish)publish(...args);
  else pending=args;
 };
}
let publishComputer=newComputerPublisher(computerMatch);
function broadcastComputer(){
 if(game)publishComputer?.(game,scores,isFinal(),diceOrder);
}

function touchComputerTab(){
 if(!persistentComputer||isFinal())return;
 try{localStorage.setItem('nardino_match_tab:'+computerMatch,String(Date.now()));}catch{}
}
function makeMatchSnapshot(){
 return {...(guestPreview?{guestTrial:true}:{}),game,diceOrder,undoStack,banks,scores,crawfordPlayed,crawford,dailyLevel,dailyEngine,dailyHistory,traditional,autoRoll,computerSpeed,cubeEnabled,target,practiceMatch,handNumber,reviewFrames,clock:Math.max(0,deadline-performance.now()),bank:bankLeft()};
}
function saveComputer(){
 if(!game||!banks||(daily&&!dailyLevel)||previewAnalysisFromArchive||(preview&&(!previewMatchStarted||previewLeaving||previewAbandoned)))return;
 writeMatchSnapshot(makeMatchSnapshot());
 if(persistentComputer&&isFinal())window.nardinoMatchResume?.clear(computerMatch);
}
function restoreComputer(saved=readMatchSnapshot(),archivedAnalysis=false){
 if(!Array.isArray(saved?.game?.points)||saved.game.points.length!==24||!saved.game.surfaces||
    !['w','b'].includes(saved.game.turn)||!['opening','roll','move','finished'].includes(saved.game.phase)||!saved.banks||!saved.scores)return false;
 // A completed preview match has already shown its result. Entry opens setup, not that result again.
 if(previewInternationalOnly&&saved.traditional)return false;
 if(guestPreview&&saved.guestTrial!==true)return false;
 if(preview&&!guestPreview&&!archivedAnalysis&&saved.game.phase==='finished'&&(singleHandComputer||Math.max(saved.scores.w,saved.scores.b)>=Number(saved.target||1)))return false;
 if(daily){
  if(!['club','expert','master'].includes(saved.dailyLevel))return false;
  dailyLevel=saved.dailyLevel;
  dailyEngine=saved.dailyEngine==='ai'?'ai':'classic';
  traditional=Boolean(saved.traditional);autoRoll=Boolean(saved.autoRoll);setComputerSpeed(saved.computerSpeed);
  target=singleHandComputer&&!archivedAnalysis?1:[1,2,3,5,9,11].includes(saved.target)?saved.target:1;
  dailyHistory.push(...(saved.dailyHistory||[]));
 }
 if(archivedAnalysis){previewAnalysisFromArchive=true;previewAbandoned=saved.previewAbandoned===true;}
 practiceMatch=saved.practiceMatch||practiceMatch;
 handNumber=saved.handNumber||1;
 reviewFrames=Array.isArray(saved.reviewFrames)?saved.reviewFrames:[];
 ({game,diceOrder,undoStack,banks,scores,crawfordPlayed,crawford}=saved);
 if(!cubeEnabled){
  const positions=[game,...(undoStack||[]).map(entry=>entry.game)];
  for(const position of positions){position.cubeValue=0;position.cubeOwner=null;position.cubeOffer=null;}
  crawfordPlayed=crawford=false;
 }
 flagStage=null;
 if(preview)previewMatchStarted=true;
 deadline=performance.now()+Math.max(0,saved.clock||0);
 if(!saved.clock)banks[game.turn]=Math.max(0,saved.bank||0);
 render();
 if(game.phase==='finished'&&isFinal()&&!previewAbandoned&&!archivedAnalysis)queuePractice();
 return true;
}
window.addEventListener('pagehide',saveComputer);

const computerTurn=()=>!!computer&&game.turn==='b'&&game.phase!=='finished';
const canResign=()=>['roll','move'].includes(game.phase)&&!game.cubeOffer&&(!computer||game.turn===view);
if(computer){
 const back=document.querySelector('.backgammon-home');
 if(persistentComputer)back.addEventListener('click',()=>{
  touchComputerTab();
  try{sessionStorage.setItem('nardino_match_open_elsewhere',computerMatch)}catch{}
 });
}
const forcedMovePreference=preview?'nardino-board-preview-auto-forced-move':'nardino-backgammon-auto-forced-move';
const forcedAuto=el('forced-auto');
let autoRoll=false,previewAutoPlay=false,autoForced=!preview,forcedTimer=null,forcedUndoPosition=null;
if(!preview)try{autoForced=localStorage.getItem(forcedMovePreference)!=='off';}catch{}
let autoStatusTimer;
function updateForcedButton(){
 if(!forcedAuto)return;
 const fa=document.documentElement.lang==='fa';
 const label=daily?(fa?(autoForced?'حرکت خودکار روشن':'حرکت خودکار خاموش'):(autoForced?'Autoplay on':'Autoplay off')):(fa?'حرکت خودکارِ اجباری':'Auto-play forced move');
 forcedAuto.hidden=false;
 forcedAuto.setAttribute('aria-pressed',String(autoForced));
 forcedAuto.setAttribute('aria-label',label);
 forcedAuto.title=label;
}
forcedAuto?.addEventListener('click',()=>{
 autoForced=!autoForced;forcedUndoPosition=null;
 try{localStorage.setItem(forcedMovePreference,autoForced?'on':'off');}catch{}
 updateForcedButton();
 if(daily){
  const status=el('daily-auto-status');
  status.textContent=forcedAuto.getAttribute('aria-label');
  status.hidden=false;
  clearTimeout(autoStatusTimer);
  autoStatusTimer=setTimeout(()=>{status.hidden=true;},2200);
 }
 scheduleForced();
});
document.addEventListener('languagechange',updateForcedButton);
function scheduleForced(){
 clearTimeout(forcedTimer);forcedTimer=null;
 if(preview){if(previewAutoPlay)schedulePreviewAutoPlay();return;}
 if(!autoForced||document.hidden||rolling||dailySettingsOpen()||computerTurn()||game.phase!=='move'||game.cubeOffer||flagStage||game===forcedUndoPosition)return;
 const choices=legalMoves(game,game.turn,traditional);
 const move=forcedCheckerMove(game,choices,{equivalentBearOff:!!computer});
 if(!move||(lockedSource!==null&&move[0]!==lockedSource))return;
 const position=game;
 forcedTimer=setTimeout(()=>{
  if(game!==position||!autoForced||document.hidden||dailySettingsOpen()||flagStage||checkerDrag||game.cubeOffer)return;
  playMove(move);
 },choices.every(([from])=>from===0)?350:650);
}
function previewSettingsMenuOpen(){
 const panel=preview&&el('lab-settings-panel');
 return !!panel&&!panel.hidden;
}
function canPreviewAutoPlay(){
 return previewAutoPlay&&!previewLeaving&&!previewEndDialogOpen()&&previewMatchStarted&&!document.hidden&&!rolling&&!dailySettingsOpen()&&!previewSettingsMenuOpen()&&
  !computerTurn()&&game.phase==='move'&&!game.cubeOffer&&!flagStage&&el('result').hidden&&el('match-inspect').hidden;
}
function schedulePreviewAutoPlay(){
 if(!canPreviewAutoPlay()||game===forcedUndoPosition)return;
 const position=game;
 const available=()=>legalMoves(position,position.turn,traditional)
  .filter(([from])=>lockedSource===null||from===lockedSource);
 const choices=available();
 if(choices.length!==1)return;
 forcedTimer=setTimeout(()=>{
  if(game!==position||!canPreviewAutoPlay()||position===forcedUndoPosition)return;
  if(checkerDrag){scheduleForced();return;}
  const moves=available();
  if(moves.length===1)playMove(moves[0]);
 },choices[0][0]===0?350:500);
}
function computerPositionValue(position){
 if(position.offB===15)return 10000;
 const points=position.points;
 let lastWhite=23;
 while(lastWhite>=0&&points[lastWhite]<=0)lastWhite--;
 const contact=position.barW+position.barB>0||points.findIndex(n=>n<0)<lastWhite;
 let value=48*(position.offB-position.offW)-26*position.barB,prime=0,home=0;
 for(let i=0;i<24;i++){
  const n=-points[i];
  if(n<=0){prime=0;continue;}
  value-=n*(24-i)*.7;
  if(!contact)continue;
  if(n>=2){
   prime++;
   if(i>=18)home++;
   value+=5+(lastWhite>i||position.barW?prime*2:0)+(i>=18?5:0)+(i<6?3:0);
  }else{
   prime=0;
   const nearby=points.slice(i+1,i+7).some(p=>p>0)||(position.barW&&i>=18);
   value-=nearby?5:2;
  }
  if(n>4)value-=n-4;
 }
 return value+position.barW*(20+4*home);
}
function canReachBlot(position){
 const distances=new Set([0]);
 for(const die of position.remaining){
  for(const distance of [...distances])distances.add(distance+die);
 }
 return position.points.some((count,i)=>count===-1&&[...distances].some(distance=>{
  const source=i+distance;
  return position.points[source]>0||(source===24&&position.barW>0);
 }));
}
function replyHitOdds(position,traditional){
 function canHit(reply){
  if(!reply.remaining.length||!canReachBlot(reply))return false;
  const moves=legalMoves(reply,'w',traditional);
  return moves.some(([,to])=>to<=24&&reply.points[to-1]===-1)||
   moves.some(move=>canHit(simulateDie(reply,move)));
 }
 let hitRolls=0;
 for(let low=1;low<=6;low++){
  for(let high=low;high<=6;high++){
   const remaining=low===high?[low,low,low,low]:[low,high];
   if(canHit({...position,turn:'w',traditionalHitPoint:0,traditionalHitPoints:[],remaining}))hitRolls+=low===high?1:2;
  }
 }
 return hitRolls/36;
}
function masterPositionValue(position){
 if(position.offB===15)return 10000;
 if(position.offW===15)return -10000;
 const mirrored={
  ...position,points:position.points.slice().reverse().map(count=>-count),
  offB:position.offW,offW:position.offB,barB:position.barW,barW:position.barB
 };
 return computerPositionValue(position)-computerPositionValue(mirrored);
}
function masterReplyValue(position,traditional,evaluate=masterPositionValue,beamWidth=6){
 let expected=0;
 const initialValue=evaluate(position);
 for(let low=1;low<=6;low++){
  for(let high=low;high<=6;high++){
   const remaining=low===high?[low,low,low,low]:[low,high];
   let replies=[{position:{...position,turn:'w',traditionalHitPoint:0,traditionalHitPoints:[],remaining},value:initialValue}];
   for(let depth=0;depth<remaining.length;depth++){
    const next=new Map();
    let moved=false;
    for(const reply of replies){
     const moves=reply.position.offW===15?[]:legalMoves(reply.position,'w',traditional);
     if(!moves.length){next.set(computerPositionKey(reply.position),reply);continue;}
     moved=true;
     for(const move of moves){
      const result=simulateDie(reply.position,move),key=computerPositionKey(result);
      if(!next.has(key))next.set(key,{position:result,value:evaluate(result)});
     }
    }
    if(!moved)break;
    replies=[...next.values()].sort((a,b)=>a.value-b.value).slice(0,beamWidth);
   }
   expected+=replies[0].value*(low===high?1:2);
  }
 }
 return expected/36;
}
function masterRiskWeight(){
 const playerTurns=dailyHistory.filter(turn=>turn.side==='w');
 const computerTurns=dailyHistory.filter(turn=>turn.side==='b');
 const hitRate=turns=>turns.filter(turn=>turn.hit).length/(turns.length+2);
 return 28+24*hitRate(playerTurns)+12*hitRate(computerTurns);
}
// Score both sides, with extra weight for checkers trapped behind a prime.
function aiPositionValue(position){
 const base=masterPositionValue(position);
 if(Math.abs(base)===10000)return base;
 let blocking=0;
 for(let start=0;start<=18;start++){
  const window=position.points.slice(start,start+6);
  const black=window.filter(count=>count<=-2).length;
  const white=window.filter(count=>count>=2).length;
  if(black>=4&&position.points.slice(start+6).some(count=>count>0))blocking+=2**black;
  if(white>=4&&position.points.slice(0,start).some(count=>count<0))blocking-=2**white;
 }
 return base+blocking;
}
// Compare complete legal turns, then check the opponent's possible dice replies
// for the strongest candidate positions. Search never reads the next actual roll.
let masterWorker,masterSerial=0,masterJob=null;
const isMaster=()=>computer&&difficulty()==='master';
function masterStatus(status){el('board').dataset.masterEngine=status;}
function warmMaster(){
 if(!isMaster()||masterWorker!==undefined)return;
 try{
  masterWorker=new Worker(new URL('./master-worker.mjs?v=313-exact-race',import.meta.url),{type:'module'});
  masterStatus('loading');
  masterWorker.onmessage=({data})=>{
   if(data.type==='ready'){masterStatus('ready');return;}
   if(data.type==='error'){stopMaster();return;}
   if(data.id===masterJob?.id)masterJob.resolve(data.error?null:data);
  };
  masterWorker.onerror=stopMaster;
 }catch{stopMaster();}
}
function stopMaster(){
 masterWorker?.terminate();masterWorker=null;masterJob?.resolve(null);masterStatus('fallback');
}
function requestMaster(position){
 warmMaster();if(!masterWorker)return null;
 const key=computerPositionKey(position);
 if(masterJob?.position===position&&masterJob.key===key)return masterJob;
 masterJob?.resolve(null);
 const id=++masterSerial;
 const job={id,position,key,result:undefined};
 job.promise=new Promise(done=>{
  let timer;
  job.resolve=value=>{if(job.result!==undefined)return;clearTimeout(timer);job.result=value;done(value);};
  timer=setTimeout(()=>job.resolve(null),2700);
 });
 masterJob=job;
 try{
  masterWorker.postMessage({id,position:{points:position.points,turn:position.turn,phase:position.phase,
   remaining:position.remaining,barW:position.barW,barB:position.barB,offW:position.offW,offB:position.offB,
   traditionalHitPoint:position.traditionalHitPoint,traditionalHitPoints:position.traditionalHitPoints},
   traditional,options:{gammon:{b:target-scores.b>(position.cubeValue||1)?1:0,w:target-scores.w>(position.cubeValue||1)?1:0}}});
 }catch{stopMaster();}
 return job;
}
function plannedMove(choices,step){return !!step&&choices.some(move=>move.every((value,i)=>value===step[i]));}
function planComputerTurn(position,choices,traditional){
 const ai=daily&&dailyEngine==='ai';
 const master=computer&&difficulty()==='master';
 const evaluate=ai?aiPositionValue:master?masterPositionValue:computerPositionValue;
 const visited=new Set(),candidates=[];
 function explore(next,sequence){
  const key=computerPositionKey(next);
  if(visited.has(key))return;
  visited.add(key);
  const moves=next.offB===15?[]:legalMoves(next,'b',traditional);
  if(!moves.length){candidates.push({position:next,sequence,value:evaluate(next)});return;}
  for(const move of moves)explore(simulateDie(next,move),[...sequence,move]);
 }
 for(const move of choices)explore(simulateDie(position,move),[move]);
 candidates.sort((a,b)=>b.value-a.value);
 if(ai){
  const {candidates:limit,beam}={club:{candidates:2,beam:2},expert:{candidates:4,beam:3},master:{candidates:8,beam:6}}[difficulty()];
  let best=candidates[0],bestValue=-Infinity;
  for(const candidate of candidates.slice(0,limit)){
   if(candidate.position.offB===15)return candidate.sequence;
   const reply=masterReplyValue(candidate.position,traditional,evaluate,beam);
   const value=.25*candidate.value+.75*reply;
   if(value>bestValue){best=candidate;bestValue=value;}
  }
  return best.sequence;
 }
 if(computer&&difficulty()==='club')return candidates[0].sequence;
 const risk=computer&&difficulty()==='master'?masterRiskWeight():40;
 let best=candidates[0],bestValue=-Infinity;
 for(const candidate of candidates.slice(0,6)){
  if(candidate.value===10000)return candidate.sequence;
  const positionValue=computer&&difficulty()==='master'?(.35*candidate.value+.65*masterReplyValue(candidate.position,traditional)):candidate.value;
  const value=positionValue-risk*replyHitOdds(candidate.position,traditional);
  if(value>bestValue){best=candidate;bestValue=value;}
 }
 return best.sequence;
}
let computerPlan=[];
async function computerStep(){
 computerTimer=null;
 if(previewLeaving||previewEndDialogOpen()||!computerTurn()||document.hidden||rolling||dailySettingsOpen()||game.phase==='opening'||flagStage)return;
 if(game.phase==='roll'){
  computerPlan=[];
  activateGo(true);return;
 }
 const position=game, choices=legalMoves(position,'b',traditional);
 if(!choices.length){activateGo(true);return;}
 if(isMaster()&&!plannedMove(choices,computerPlan[0])){
  const job=requestMaster(position);
  const data=job&&(job.result!==undefined?job.result:await job.promise);
  if(previewLeaving||previewEndDialogOpen()||game!==position||document.hidden||rolling||dailySettingsOpen()||flagStage||game.cubeOffer)return;
  if(data&&plannedMove(choices,data.seq?.[0])){
   computerPlan=data.seq;
   const board=el('board');board.dataset.masterDecision=data.method||'neural';
   board.dataset.masterSearchMs=data.ms;board.dataset.masterReplyRolls=data.rolls;
  }else el('board').dataset.masterDecision='heuristic';
 }
 const move=nextComputerMove(choices);
 computerPlan.shift();
 if(move)playMove(move);
}
function nextComputerMove(choices){
 if(!plannedMove(choices,computerPlan[0]))computerPlan=planComputerTurn(game,choices,traditional);
 return computerPlan[0]||choices[0];
}
let computerHint=null,computerHintTimer=null;
function clearComputerHint(){
 clearTimeout(computerHintTimer);computerHintTimer=null;
 computerHint?.remove();computerHint=null;
}
function hintComputerMove(move,delay){
 if(!move||computerSpeed!=='slow')return;
 const position=game;
 computerHintTimer=setTimeout(()=>{
  if(game!==position||dailySettingsOpen()||!computerTurn())return;
  const {x,y,width,height,shape}=destinationRect(move[1]);
  const marker=document.createElement('span');
  marker.className='checker-drop computer-training-hint '+shape;
  marker.style.cssText=coords(x,y)+';width:'+width/boardWidth*100+'%;height:'+height/852*100+'%;position:absolute;z-index:17;pointer-events:none;background:#ffce406b;filter:drop-shadow(0 0 8px #ffdf65);outline:2px solid #ffe38a;';
  el('board').append(marker);computerHint=marker;
 },delay);
}
function scheduleComputer(){
 clearTimeout(computerTimer);computerTimer=null;clearComputerHint();
 if((preview&&(!previewMatchStarted||previewLeaving||previewEndDialogOpen()))||(!computer&&!traditional)||document.hidden||rolling||flagStage||game.phase==='opening'||game.phase==='finished'||(daily&&(!dailyLevel||!el('daily-level').hidden)))return;
 if(game.cubeOffer)return; // A human offer waits for the other human.
 const isCPU=computerTurn();
 if(isMaster())warmMaster();
 const moves=legalMoves(game,game.turn,traditional);
 let delay=null;
 if(game.phase==='roll'&&(isCPU||traditional||autoRoll)){
  if(!isCPU&&previewSettingsMenuOpen())return;
  delay=COMPUTER_PACING.rollDelay;
 }
 else if(isCPU){delay=moves.length?(undoStack.length?COMPUTER_PACING.moveDelay:COMPUTER_PACING.firstMoveDelay):undoStack.length?Math.max(COMPUTER_PACING.finishDelay,COMPUTER_PACING.glideDuration+100):COMPUTER_PACING.blockedDelay;
  if(moves.length&&isMaster()&&!plannedMove(moves,computerPlan[0])){
   const position=game,job=requestMaster(position);
   if(job&&!preview&&computerSpeed==='slow')job.promise.then(data=>{
    if(game===position&&!document.hidden&&!dailySettingsOpen()&&plannedMove(moves,data?.seq?.[0]))hintComputerMove(data.seq[0],undoStack.length?600:0);
   });
  }else if(!preview&&moves.length&&computerSpeed==='slow')hintComputerMove(nextComputerMove(moves),undoStack.length?1000:0);
 }
 else if(game.phase==='move'&&!moves.length){
  // A roll with no legal play always passes automatically. After a real move,
  // Modern waits for DONE so the player may undo; Traditional commits immediately.
  if(!undoStack.length)delay=COMPUTER_PACING.blockedDelay;
  else if(traditional)delay=COMPUTER_PACING.finishDelay;
 }
 if(delay===null)return;
 // Leave the settled dice and the no-move message visible before passing.
 if(preview&&game.phase==='move'&&!moves.length&&!undoStack.length)delay=1150;
 const position=game;
 computerTimer=setTimeout(()=>{
  if(game!==position||document.hidden||rolling||flagStage||(daily&&!el('daily-level').hidden))return;
  clearComputerHint();if(isCPU)computerStep();else activateGo();
 },delay);
}
document.addEventListener('visibilitychange',()=>{if(!game)return;scheduleComputer();scheduleOpening();scheduleForced();});
let banks;
let chatTimeout,audio,chatMuted=false;
const opposite=side=>side==='w'?'b':'w';
const name=side=>side==='w'?(computer?(el('board').dataset.profileName||'Player 1'):'Player 1'):(computer?(difficulty()==='master'?'Nardino Master':'Nardino Training'):'Player 2');
const PREVIEW_BANK_MS=120000;
function startClock(){deadline=performance.now()+(computer?0:12000)}
function bankLeft(now=performance.now()){
 if(computer)return banks[game.turn];
 if(preview&&(game.phase==='finished'||(game.phase==='opening'&&game.openingWhite!=null&&game.openingWhite!==game.openingBlack)))return banks[game.turn];
 return Math.max(0,banks[game.turn]-Math.max(0,now-deadline));
}
// Phase controls and the display-only clock on the guest test board.
function previewAction(){
 if(game.phase==='opening'){
  const {openingWhite:w,openingBlack:b}=game;
  return (rolling ? rolling.side==='w' : w==null||w===b)?'roll':'waiting';
 }
 if(game.turn!==view||game.phase==='finished')return 'waiting';
 if(rolling||game.phase==='roll')return 'roll';
 return game.phase==='move'?'done':'waiting';
}
function updatePreviewClock(){
 const go=el('go'),time=el('go-time'),action=previewAction();
 const show=action!=='waiting'&&!dailySettingsOpen()&&!flagStage;
 const now=performance.now();
 const moveMs=show?Math.max(0,Math.min(12000,deadline-now)):0;
 const usingBank=show&&moveMs===0;
 const bankMs=usingBank?bankLeft(now):0;
 const remaining=Math.ceil((usingBank?bankMs:moveMs)/1000);
 const seconds=usingBank?Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0'):String(remaining);
 if(time.textContent!==seconds)time.textContent=seconds;
 time.hidden=!show;
 go.style.setProperty('--clock',(usingBank?bankMs/PREVIEW_BANK_MS:moveMs/12000)*360+'deg');
 go.classList.remove('banking');
 el('bank').hidden=true;
}
function updateClock(){
 if(computer){
  el('bank').hidden=true;el('go-time').hidden=true;el('go-time').textContent='';el('go').classList.remove('banking');
  el('go').style.removeProperty('--clock');return;
 }
 if(preview){if(previewMatchStarted&&!previewLeaving)updatePreviewClock();return;}
 const now=performance.now(),finished=['finished','opening'].includes(game.phase);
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
 if(seconds===0)finish(opposite(game.turn),1,!!computer);
}
function finish(winner,multiplier=1,forfeit=false){
 if(game.phase==='finished')return;
 game.winner=winner;
 game.pointsWon=forfeit?(singleHandComputer?1:target-scores[winner]):multiplier*(daily?1:game.cubeValue||1);
 game.phase='finished'; if(computer)scores[winner]+=game.pointsWon;
 flagStage=null;el('flag-panel').hidden=true;
 recordGuestTrialResult();
 if(isFinal()){recordGame();queuePractice();}

 render();
 showResult();
}
function recordGuestTrialResult(){
 if(!guestPreview||previewAbandoned||game?.phase!=='finished'||!['w','b'].includes(game.winner)||el('board').hasAttribute('data-guest-hand-complete'))return;
 el('board').dispatchEvent(new Event('nardino-preview-cpu-hand-complete'));
}
function guestResultRequiresSignIn(){
 return guestPreview&&(el('board').hasAttribute('data-guest-hand-complete')||el('board').previewGuestHandConsumed?.()===true);
}
let previewResultDock=null,cpuResultExit=null;
const simpleCPUResult=()=>!!preview&&singleHandComputer;
function syncPreviewResultDock(){
 if(!previewResultDock)return;
 if(simpleCPUResult()){previewResultDock.hidden=true;el('result-reopen').hidden=true;el('preview-result-new').hidden=true;return;}
 const show=!simpleCPUResult()&&game?.phase==='finished'&&el('result').hidden&&el('match-inspect').hidden&&el('daily-level').hidden;
 previewResultDock.hidden=!show;
 el('result-reopen').hidden=false;
 const next=el('preview-result-new'),fa=document.documentElement.lang==='fa';
 next.hidden=!show;
 next.textContent=guestResultRequiresSignIn()?(fa?'ورود برای بازی بعدی':'Sign in to play again'):isFinal()?(fa?'بازی جدید':'New Game'):(fa?'دست بعدی':'Next Game');
}
function closeResult(){
 el('result').hidden=true;
 el('confetti').replaceChildren();
 el('result-reopen').hidden=simpleCPUResult()||!computer||game?.phase!=='finished';
 syncPreviewResultDock();
}
function guestReplayRequiresSignIn(){
 return !!preview&&el('board').previewGuardNewGame?.()===true;
}
function advanceAfterResult(){
 if(guestReplayRequiresSignIn())return;
 forgetPreviewAnalysis();
 if(simpleCPUResult()){
  previewAnalysisFromArchive=false;target=1;dailyNewMatchPending=false;
  el('daily-level').hidden=true;el('board').inert=false;previewMatchStarted=true;previewLeaving=false;
  reset(true);return;
 }
 if(previewAnalysisFromArchive&&!isFinal()){
  const resumable=readMatchSnapshot();
  if(resumable?.practiceMatch!==practiceMatch){showDailySettings();return;}
  previewAnalysisFromArchive=false;
 }
 if(daily&&isFinal())showDailySettings();
 else reset();
}
function reset(newMatch=game&&isFinal(),discardActive=false){
 if(newMatch&&guestReplayRequiresSignIn())return;
 if(game&&game.phase!=='finished'&&handNumber&&!discardActive)return;
 if(newMatch){
  forgetPreviewAnalysis();previewAnalysisFromArchive=false;previewAbandoned=false;
  scores={w:0,b:0};crawfordPlayed=false;
  practiceMatch=crypto.randomUUID();
  handNumber=0;
  dailyHistory.length=0;
  closeLiveReview(false);
  reviewFrames=[];
  if(persistentComputer){
   computerMatch=practiceMatch;
   const route=new URL(location.href);
   route.searchParams.set('computerMatch',computerMatch);
   history.replaceState(history.state,'',route);
   publishComputer=newComputerPublisher(computerMatch);
   window.nardinoMatchResume?.remember(route.href);
   touchComputerTab();
  }
 }
 handNumber++;
 crawford=!!computer&&cubeEnabled&&!traditional&&target>1&&!crawfordPlayed&&Math.max(scores.w,scores.b)===target-1;
 if(crawford)crawfordPlayed=true;
 const phase=daily?'opening':'roll';
 game={points:[-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2],turn:'w',phase,remaining:[],barW:0,barB:0,offW:0,offB:0,cubeValue:0,cubeOwner:null,cubeOffer:null};
 diceOrder=[];undoStack=[];flagStage=null;computerPlan=[];
 lockedSource=null;
 let id=0;
 game.surfaces={points:game.points.map(count=>Array.from({length:Math.abs(count)},()=>++id)),w:[],b:[]};
 el('flag-panel').hidden=true;el('quick-chat').hidden=true;
 el('chat-white').textContent='';el('chat-black').textContent='';
 closeResult();
 banks={w:120000,b:120000};
 startClock();
 render();
}
function rollForTurn(a,b){
 diceOrder=[Math.min(a,b),Math.max(a,b)];
 game.remaining=a===b?[a,a,a,a]:diceOrder.slice();
 game.phase='move';
}
function visibleRoll(side,count,commit,prefix=[]){
 if(rolling)return;
 // The approved sample's first contact is about 0.04 s in; start it as the dice approach the board.
 if(preview&&!reducedMotion())setTimeout(()=>gameSound('dice'),260);
 else gameSound('dice');
 // The final result is generated once; interim pips are purely cosmetic.
 const result=Array.from({length:count},rollDie),position=game;
 const duration=preview?870:COMPUTER_PACING.rollDuration;
 if(computer&&duration===0){commit(result);render();return;}
 // Reserve the real result and grid up front. In-flight pips are purely visual.
 const shown=preview?(count===2?result.slice().sort((a,b)=>a-b):result):Array.from({length:count},rollDie);
 rolling={side,faces:[...prefix,...shown],animatedFrom:prefix.length};
 const reduced=reducedMotion();
 const changingFaces=preview&&!reduced;
 const startedAt=performance.now();
 rolling.startedAt=startedAt;
 if(changingFaces)rolling.tumbling=true;
 render();
 if(changingFaces){
  paintTumblingPips();
  rollFrameTimer=setInterval(()=>{
   if(!rolling)return;
   if(performance.now()-startedAt>=746){
    rolling.tumbling=false;
    paintTumblingPips(true);
    clearInterval(rollFrameTimer);rollFrameTimer=null;
   }else paintTumblingPips();
  },33);
 }
 if(!preview&&!reduced)rollFrameTimer=setInterval(()=>{
  if(!rolling)return;
  rolling.faces=[...prefix,...Array.from({length:count},rollDie)];
  paintDice(rolling.faces,true);
 },95);
 rollFinishTimer=setTimeout(()=>{
  clearInterval(rollFrameTimer);rollFrameTimer=null;rollFinishTimer=null;
  rolling=null;
  if(game!==position)return;
  commit(result);
  render();
 },reduced?(preview?0:260):duration);
}
function scheduleOpening(){
 clearTimeout(openingTimer);
 if((preview&&(!previewMatchStarted||previewLeaving||previewEndDialogOpen()))||!dailyLevel||game.phase!=='opening'||rolling||document.hidden||!el('daily-level').hidden)return;
 const position=game;
 if(game.openingWhite==null||game.openingWhite===game.openingBlack){
  if((!traditional&&!autoRoll)||previewSettingsMenuOpen())return;
  openingTimer=setTimeout(()=>{if(game===position&&!document.hidden&&!dailySettingsOpen())activateGo();},game.openingWhite==null?COMPUTER_PACING.rollDelay:COMPUTER_PACING.blockedDelay);
 }else if(game.openingBlack==null){
  openingTimer=setTimeout(()=>{
   if(game!==position||document.hidden||dailySettingsOpen())return;
   visibleRoll('b',1,([d])=>{game.openingBlack=d;diceOrder=[game.openingWhite,d];if(preview&&d===game.openingWhite)startClock();},[game.openingWhite]);
  },COMPUTER_PACING.openingDelay);
 }else{
  openingTimer=setTimeout(()=>{
   if(game!==position||document.hidden||dailySettingsOpen())return;
   const {openingWhite,openingBlack}=game;
   game.turn=openingWhite>openingBlack?'w':'b';
   if(traditional){game.phase='roll';diceOrder=[];}
   else rollForTurn(openingWhite,openingBlack);
   startClock();render();
  },COMPUTER_PACING.openingRead);
 }
}
function openingMessage(){
 const fa=document.documentElement.lang==='fa';
 const {openingWhite:w,openingBlack:b}=game;
 if(rolling)return rolling.side==='w'?(fa?'شما تاس می‌اندازید…':'You are rolling…'):(fa?'کامپیوتر تاس می‌اندازد…':'Computer is rolling…');
 if(w==null)return fa?'تاس آغاز بازی':'Opening roll';
 if(b==null)return fa?'کامپیوتر تاس می‌اندازد…':'Computer is rolling…';
 const dice=w+' – '+b+' · ';
 if(w===b)return dice+(fa?'مساوی · تاس مجدد':'Tie · rolling again');
 return dice+(w>b?(fa?'شما شروع می‌کنید':'You start'):(fa?'کامپیوتر شروع می‌کند':'Computer starts'));
}
function coords(x,y){return 'left:'+x/boardWidth*100+'%;top:'+(typeof y==='string'?y:y/852*100+'%')}
const checkerDiameter=preview?.diameter ?? 68;
function checker(color,x,y,n='',size=checkerDiameter,id=1,point=null){
 const visualSize=size*(preview?.checkerVisualScale??1);
 const fold=';--fold-angle:'+((id*137.5)%360)+'deg;--fold-x:'+((id*37)%101)+'%;--fold-y:'+((id*53)%101)+'%';
 return '<span class="checker '+color+'" data-surface="'+id+'"'+(point!==null?' data-drop-point="'+point+'"':'')+' style="'+coords(x,y)+';width:'+visualSize/boardWidth*100+'%'+fold+'">'+n+'</span>';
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
 if(computerTurn()||rolling||(traditional&&lockedSource!==null&&from!==lockedSource))return;
 const options=legalMoves(game,game.turn,traditional).filter(m=>m[0]===from);
 if(!options.length||flagStage)return;
 playMove(options.find(m=>m[2]===diceOrder.at(-1))||options.sort((x,y)=>y[2]-x[2])[0]);
}
function playMove(move){
 const visual=computerTurn()&&COMPUTER_PACING.glideDuration?captureComputerChecker(move):null;
 playCheckerPath([move]);
 if(visual)animateComputerChecker(visual,move);
}
function captureComputerChecker([from]){
 if(reducedMotion())return null;
 const stack=from===0?game.surfaces.b:game.surfaces.points[from-1];
 const id=stack.at(-1);
 const visibleId=from===0?id:stack[Math.min(4,stack.length-1)];
 const checker=el('pieces').querySelector('[data-surface="'+visibleId+'"]');
 if(!checker)return null;
 return {id,rect:checker.getBoundingClientRect(),ghost:checker.cloneNode()};
}
function animateComputerChecker({id,rect,ghost},[,to]){
 const board=el('board'),pieces=el('pieces'),bounds=board.getBoundingClientRect();
 if(!bounds.width||!rect.width||typeof ghost.animate!=='function')return;
 const target=to===25?pieces.querySelector('.tray-stack.tray-top .tray-checker:last-child'):pieces.querySelector('[data-surface="'+id+'"]');
 let end=target?.getBoundingClientRect();
 if(!end&&to!==25){
  const x=to<=12?xs[12-to]:xs[to-13];
  const y=to<=12?.897887:.1467136;
  end={left:bounds.left+x/boardWidth*bounds.width-rect.width/2,top:bounds.top+y*bounds.height-rect.height/2,width:rect.width,height:rect.height};
 }
 if(!end)return;
 delete ghost.dataset.surface;ghost.classList.add('computer-checker-glide');
 Object.assign(ghost.style,{position:'absolute',left:(rect.left-bounds.left)+'px',top:(rect.top-bounds.top)+'px',width:rect.width+'px',height:rect.height+'px',maxWidth:'none',transform:'none',zIndex:'18',pointerEvents:'none'});
 const actual=to!==25?target:null;
 if(actual)actual.style.visibility='hidden';
 board.append(ghost);
 const dx=end.left+(end.width-rect.width)/2-rect.left,dy=end.top+(end.height-rect.height)/2-rect.top;
 const animation=ghost.animate([{transform:'translate(0,0)'},{transform:'translate('+dx+'px,'+dy+'px)'}],{duration:COMPUTER_PACING.glideDuration,easing:'cubic-bezier(.22,.72,.24,1)',fill:'forwards'});
 const cleanup=()=>{ghost.remove();if(actual)actual.style.removeProperty('visibility');};
 animation.onfinish=cleanup;animation.oncancel=cleanup;
}

function playCheckerPath(path){
 lockedSource=null;
 const effects=new Set();
 const playEffects=()=>{const special=[...effects].filter(k=>k!=='checker');for(const k of special.length?special:effects)gameSound(k);};
 undoStack.push({game,diceOrder:diceOrder.slice(),reviewLength:reviewFrames.length});
 for(const [a,b,d] of path){
  const next=localSimulate(game,game.turn,a,b);
  for(const key of checkerSoundKeys(game,next))effects.add(key);
  next.surfaces=moveSurface(game,game.turn,a,b);
  next.remaining=game.remaining.slice();next.remaining.splice(next.remaining.indexOf(d),1);
  if((game.turn==='w'?next.offW:next.offB)===15){
   const winner=game.turn;
   const loserOff=winner==='w'?next.offB:next.offW;
   const loserBar=winner==='w'?next.barB:next.barW;
   const loserInWinnerHome=winner==='w'?next.points.slice(0,6).some(n=>n<0):next.points.slice(18,24).some(n=>n>0);
   game=next;captureReview([a,b,d]);playEffects();
   finish(winner,!computer||loserOff?1:loserBar||loserInWinnerHome?3:2);
   return;
  }
  game=next;
  captureReview([a,b,d]);
 }
 playEffects();render();
}
function captureReview(move=null,blocked=false){
 if(!computer||(daily&&!dailyLevel))return;
 const {points,barW,barB,offW,offB,turn,phase,remaining,cubeValue}=game;
 const position={points,barW,barB,offW,offB,turn,phase,remaining,cubeValue,handNumber,
  dice:diceOrder.slice(),score:matchScore()};
 const last=reviewFrames.at(-1);
 const {move:lastMove,blocked:lastBlocked,...previous}=last||{};
 if(move||JSON.stringify(previous)!==JSON.stringify(position)||blocked!==!!lastBlocked){
  if(move)position.move=move.slice();
  if(blocked)position.blocked=true;
  reviewFrames.push(position);
 }
}
function pipCount(position,side){
 return position.points.reduce((sum,count,i)=>
  sum+(side==='w'?Math.max(0,count)*(i+1):Math.max(0,-count)*(24-i)),0)+25*(side==='w'?position.barW:position.barB);
}
function positionPieces(game,starts=new Set()){
 let pieces='',targets='';
 rows.forEach((row,half)=>row.forEach((position,i)=>{
  const point=position;
  const n=game.points[point-1],x=xs[i];
  const y=j=>preview?(preview.pointY?.(half,j)??(half?preview.bottom-preview.inset-j*preview.stackStep:preview.top+preview.inset+j*preview.stackStep)):half?'calc(89.7887% - '+j+' * var(--checker-size))':'calc(14.67136% + '+j+' * var(--checker-size))';
  for(let j=0;j<Math.min(5,Math.abs(n));j++)pieces+=checker(n>0?'w':'b',x,y(j),j===4&&Math.abs(n)>5?Math.abs(n):'',checkerDiameter,game.surfaces?.points[point-1][j]??point*5+j,point);
  const lane=preview?.laneWidth ?? 106;
  if(starts.has(point))targets+='<button class="spot" data-point="'+point+'" aria-label="Move checker from point '+point+'" style="'+coords(x-lane/2,preview?(half?preview.bottom-preview.pointLength-55:preview.top):half?446:105)+';width:'+(preview?100*lane/boardWidth:5.74)+'%;height:40%"></button>';
 }));
 for(const color of ['w','b']){
  const near=color===view,bar=color==='w'?game.barW:game.barB,off=color==='w'?game.offW:game.offB;
  const y=near?505:376,step=near?1:-1;
  const spacing='min(var(--checker-size), '+(250/Math.max(1,bar-1)/852*100)+'cqh)';
  const barX=preview?.barX ?? 892;
  for(let j=0;j<bar;j++)pieces+=checker(color,barX,'calc('+y/852*100+'% + '+step*j+' * '+spacing+')','',checkerDiameter,game.surfaces?.[color][j]??125+j);
  if(off)pieces+='<div class="tray-stack tray-'+(near?'bottom':'top')+'" aria-hidden="true">'+
   ('<span class="tray-checker '+color+'"></span>').repeat(off)+'</div>';
  if(bar&&color===game.turn&&starts.has(0))targets+='<button class="spot" data-point="0" aria-label="Enter checker from the bar" style="'+coords(barX-checkerDiameter/2,near?471:91)+';width:'+(checkerDiameter/boardWidth*100)+'%;height:38.5%"></button>';
 }
 return {pieces,targets};
}
const dicePips=[[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
const pipMarkup=face=>dicePips[face].map(cell=>'<i style="grid-area:'+Math.ceil(cell/3)+'/'+((cell-1)%3+1)+'"></i>').join('');
function paintTumblingPips(settled=false){
 // Edit the pips only; replacing a die button would restart its throw.
 for(const [index,die] of [...el('dice').querySelectorAll('.lab-die-fall')].entries()){
  const final=Number(die.dataset.finalFace);
  const now=performance.now(),progress=Math.max(0,Math.min(1,(now-(rolling?.startedAt??now))/746));
  if(!settled&&el('board').previewPaintRollingDie?.(die,final,progress,index))continue;
  die.classList.remove('lab-has-spin');
  const old=Number(die.dataset.shownFace)||final;
  const face=settled?final:1+(old+Math.floor(Math.random()*5))%6;
  die.dataset.shownFace=String(face);
  die.innerHTML=pipMarkup(face);
 }
}
function paintDice(values,isRolling=false,moves=[]){
 const dice=el('dice');
 dice.classList.toggle('rolling',isRolling);
 dice.dataset.rollingSide=rolling?.side||'';
 const opening=game.phase==='opening',fa=document.documentElement.lang==='fa';
 const side=rolling?.side||(game.phase==='roll'?opposite(game.turn):game.turn);
 const doubleRoll=!!(preview&&isRolling&&!opening&&values.length===2&&values[0]===values[1]);
 const slots=diceSlots(doubleRoll?Array(4).fill(values[0]):values,game.phase==='move'?game.remaining:[],opening||isRolling);
 const playable=preview&&!opening&&!isRolling&&game.phase==='move'?new Set(moves.map(move=>move[2])):null;
 dice.dataset.zone=opening?'opening':side===view?'right':'left';
 dice.dataset.double=String(slots.length===4);
 if(preview)dice.dataset.rollMotion=isRolling?'drop':'';
 const markup=slots.map(({face,spent},index)=>{
  const blocked=playable&&!spent&&!playable.has(face);
  const extra=doubleRoll&&(index===0||index===3);
  const falling=preview&&isRolling&&!extra&&index>=rolling.animatedFrom;
  const label=dieLabel(face,spent,fa)+(blocked?(fa?' · حرکت ندارد':' · No legal move'):'');
  const style=(spent?'spent':blocked?'lab-die-blocked':'')+(extra?' lab-die-extra':falling?' lab-die-fall':'');
  const motionLabel=falling&&rolling.tumbling?(fa?'تاس در حال چرخش':'Die tumbling'):label;
  const finalFace=falling?' data-final-face="'+face+'"':'';
  return '<button data-die="'+index+'"'+finalFace+' aria-label="'+motionLabel+(index===slots.length-1&&game.phase==='move'&&!rolling&&slots.length===2&&!blocked?(fa?' · اولویت':' · Priority'):'')+'" '+(isRolling||computerTurn()?'disabled':'')+' class="'+style+'">'+pipMarkup(face)+'</button>';
 }).join('');
 // Avoid restarting a throw or moving a settled die on an unrelated render.
 if(!preview||dice.previewMarkup!==markup){dice.innerHTML=markup;if(preview)dice.previewMarkup=markup;}
}
function render(){
  // Lightweight, non-blocking activity marker; no effect on game state.
  try{setAnalyticsGameActive(!!game&&game.phase!=='finished'&&(!preview||(previewMatchStarted&&!previewLeaving&&!previewEndPending&&!previewAbandoned&&!previewAnalysisFromArchive))&&(!daily||!!dailyLevel));}catch{}
 if(preview)el('board').previewBoardForStyle?.(traditional);
 cancelCheckerDrag();
 const moves=legalMoves(game,game.turn,traditional),starts=new Set(computerTurn()?[]:moves.filter(m=>!traditional||lockedSource===null||m[0]===lockedSource).map(m=>m[0]));
 const {pieces,targets}=positionPieces(game,rolling||(preview&&flagStage)?new Set():starts);
 el('pieces').innerHTML=pieces;el('targets').innerHTML=targets;
 paintDice(rolling?.faces??diceOrder,!!rolling,moves);
 el('name-left').textContent=name(view);
 el('name-right').textContent=name(opposite(view));
 el('off-white').textContent=view==='w'?game.offW:game.offB;
 el('off-black').textContent=view==='w'?game.offB:game.offW;
 el('chat').hidden=!!computer;
 const newGame=el('daily-new-game');
 if(newGame)newGame.disabled=!dailyLevel||!!rolling||!!flagStage||dailySettingsOpen();
 el('undo').disabled=traditional||computerTurn()||!!rolling||!undoStack.length||game.phase!=='move'||!!flagStage;
 el('flag').disabled=!canResign()||!!flagStage||!!rolling;
 const fa=document.documentElement.lang==='fa';
 const opening=game.phase==='opening';
 const tie=opening&&game.openingWhite!=null&&game.openingWhite===game.openingBlack;
 const openingRoller=rolling?.side||(game.openingWhite==null||tie?'w':game.openingBlack==null?'b':null);
 const turnSide=game.phase==='finished'||game.cubeOffer?null:opening?openingRoller:game.turn;
 if(computer){
  const lightSide=!flagStage&&!game.cubeOffer&&['roll','move','ready_end'].includes(game.phase)&&['w','b'].includes(game.turn)?game.turn:null;
  if(lightSide)el('board').dataset.cpuCheckerTurn=lightSide;
  else delete el('board').dataset.cpuCheckerTurn;
 }
 // Computer games have no quick chat.
 el('chat').disabled=!!computer||game.phase==='finished'||!!game.cubeOffer||!!flagStage||
   (!!preview&&dailySettingsOpen());
 if(el('chat').disabled||chatMuted)el('quick-chat').hidden=true;
 showTurn(turnSide,view,fa);
 el('go-label').textContent=rolling?(fa?'تاس…':'ROLLING'):computerTurn()?'CPU':game.phase==='finished'?(isFinal()?(fa?'بازی دوباره':'PLAY AGAIN'):(fa?'دست بعدی':'NEXT GAME')):
  tie?(fa?'تاس دوباره':'RE-ROLL'):opening||game.phase==='roll'?(fa?'تاس':'ROLL'):(fa?'تمام':'DONE');
 el('go').classList.toggle('done',game.phase==='move');
 if(preview){
  const go=el('go'),label=el('go-label'),action=previewAction();
  const playing=action==='done'&&moves.length>0;
  go.dataset.labAction=playing?'playing':action;
  label.hidden=playing;
  if(playing&&!computer)go.setAttribute('aria-label',fa?'زمان باقی‌ماندهٔ حرکت':'Time remaining for moves');
  else go.removeAttribute('aria-label');
 }
 const cube=el('cube');
 const nextCube=game.cubeValue?Math.min(64,game.cubeValue*2):2;
 cube.hidden=!!computer||traditional;
 cube.classList.toggle('cube-offline',daily);
 cube.textContent=daily?'–':game.cubeValue||2;
 cube.dataset.owner=game.cubeOwner?(game.cubeOwner===view?'w':'b'):'center';
 cube.disabled=!cubeEnabled||traditional||crawford||computerTurn()||!!rolling||!!flagStage||game.phase!=='roll'||!!game.cubeOffer||game.cubeValue>=64||(game.cubeOwner!==null&&game.cubeOwner!==game.turn);
 cube.setAttribute('aria-label',daily?(fa?'کیوب غیرفعال است':'Doubling cube unavailable'):cube.disabled?'Doubling cube '+cube.textContent:'Offer a double to '+nextCube);
 el('cube-offer').hidden=!cubeEnabled||!game.cubeOffer;
 el('cube-message').textContent=game.cubeOffer?(name(game.turn)+' · Double to '+game.cubeOffer):'';
 el('go').disabled=previewAbandoned||!!rolling||computerTurn()||(opening&&game.openingWhite!=null&&!tie)||moves.length>0||!!game.cubeOffer||!!flagStage;
 const player=name(game.winner||game.turn);
 const blocked=!rolling&&game.phase==='move'&&game.remaining.length>0&&!moves.length;
 const skipped=game.phase==='move'?game.blockedBarSide:null;
 el('status').hidden=!blocked&&!skipped;
 el('status').textContent=blocked?(computer?(computerTurn()?(fa?'کامپیوتر حرکت قانونی ندارد · رد نوبت':'Computer has no legal moves · Passing turn'):!undoStack.length||traditional?(fa?'حرکت قانونی ندارید · رد خودکار نوبت':'No legal moves · Passing turn'):(fa?'حرکت قانونی دیگری ندارید · تمام':'No further legal moves · Tap DONE')):(fa?'حرکت قانونی ندارید. نوبت را تمام کنید.':'No legal moves · Tap DONE to pass')):
  skipped===view?(fa?'حرکت قانونی ندارید. نوبت رد شد.':'You have no legal moves · Turn skipped'):
  skipped?(fa?'حریف حرکت قانونی ندارد. دوباره نوبت شماست.':'Opponent has no legal moves · Your turn again'):'';
 el('status').classList.toggle('bar-pass-note',!!skipped&&!blocked);
 el('opening-status').hidden=!opening||!dailyLevel;
 el('opening-status').textContent=opening?openingMessage():'';
 el('pips-white').textContent=pipCount(game,view);
 el('pips-black').textContent=pipCount(game,opposite(view));
 el('score').textContent=computer?matchScore():game.phase==='finished'?(game.winner===view?game.pointsWon+' – 0':'0 – '+game.pointsWon):'0 – 0';
 if(preview){
  const matchInfo=el('lab-match-info'),hand=Math.max(1,handNumber);
  const label=fa?target+' امتیاز · دست '+hand:target+' PT · GAME '+hand;
  if(matchInfo&&matchInfo.textContent!==label)matchInfo.textContent=label;
 }
 el('result-reopen').hidden=simpleCPUResult()||!computer||game.phase!=='finished'||!el('result').hidden;
 syncPreviewResultDock();
 if(!previewAbandoned)captureReview(null,blocked&&!undoStack.length);
 syncLiveReview();
 updateClock();
 saveComputer();
 broadcastComputer();
 scheduleComputer();
 scheduleOpening();
 scheduleForced();

}
el('cube').onclick=()=>{
 if(!cubeEnabled||el('cube').disabled)return;
 game.cubeOffer=game.cubeValue?game.cubeValue*2:2;
 render();
};
function resolveCube(take){
 if(!cubeEnabled||!game.cubeOffer)return;
 if(take){
  game.cubeValue=game.cubeOffer;
  game.cubeOwner=game.turn==='w'?'b':'w';
  game.cubeOffer=null;
  render();return;
 }
 game.cubeOffer=null;
 finish(game.turn);
}
el('cube-accept').onclick=()=>resolveCube(true);
el('cube-pass').onclick=()=>resolveCube(false);
function rememberDailyTurn(){
 const before=undoStack[0]?.game;
 if(!daily||!before)return;
 const opponentBar=game.turn==='w'?'barB':'barW';
 dailyHistory.push({side:game.turn,hit:game[opponentBar]>before[opponentBar]});
 if(dailyHistory.length>8)dailyHistory.shift();
}
function barEntryClosed(position,side){
 const bar=side==='w'?position.barW:position.barB;
 const home=side==='w'?position.points.slice(18):position.points.slice(0,6);
 return bar>0&&home.every(count=>side==='w'?count<=-2:count>=2);
}
function activateGo(byComputer=false){
 if(!byComputer&&preview&&document.documentElement.dataset.labGameSound==='on')void prepareAudio(true);
 if(rolling||flagStage||(daily&&!el('daily-level').hidden)||(byComputer?(!computerTurn()||legalMoves(game,game.turn,traditional).length>0):el('go').disabled)||!el('result').hidden)return;
 if(game.phase==='finished'){advanceAfterResult();return}
 if(game.phase==='opening'){
  if(computer){visibleRoll('w',1,([d])=>{if(preview)banks.w=bankLeft();game.openingWhite=d;game.openingBlack=null;diceOrder=[d];});return;}
  game.openingWhite=rollDie();game.openingBlack=null;diceOrder=[game.openingWhite];
 }else if(game.phase==='roll'){
  if(computer||traditional){visibleRoll(game.turn,2,([a,b])=>rollForTurn(a,b));return;}
  rollForTurn(rollDie(),rollDie());
 }
 else{
  rememberDailyTurn();
  const previous=game.turn,next=opposite(previous);
  banks[previous]=bankLeft();
  const skip=!traditional&&!computer&&barEntryClosed(game,next)&&!barEntryClosed(game,previous);
  game.blockedBarSide=skip?next:null;
  game.turn=skip?previous:next;
  lockedSource=null;game.phase='roll';game.remaining=[];if(!computer)diceOrder=[];undoStack=[];computerPlan=[];game.traditionalHitPoint=0;game.traditionalHitPoints=[];
  startClock();if(computer)el('quick-chat').hidden=true;el('flag-panel').hidden=true;flagStage=null;
  if(skip)rollForTurn(rollDie(),rollDie());
 }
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
function checkerPaths(position,source){
 const destinations=new Map();
 function follow(state,point,path){
  const moves=legalMoves(state,state.turn,traditional)
   .filter(([from])=>from===point)
   .sort((a,b)=>diceOrder.lastIndexOf(b[2])-diceOrder.lastIndexOf(a[2]));
  for(const step of moves){
   const target=step[1],nextPath=[...path,step],previous=destinations.get(target);
   if(!previous||nextPath.length<previous.length)destinations.set(target,nextPath);
   if(target!==25)follow(simulateDie(state,step),target,nextPath);
  }
 }
 follow(position,source,[]);
 return destinations;
}

const checkerBoard=el('board');
const dropLayer=el('checker-drops');
let checkerDrag,suppressCheckerClick=false;
function cancelCheckerDrag(){
 if(!checkerDrag)return;
 checkerDrag.ghost?.remove();
 checkerDrag.checker.classList.remove('checker-lifted');
 dropLayer.replaceChildren();
 checkerBoard.classList.remove('dragging-checker');
 checkerDrag=null;
}
function destinationRect(point){
 if(point===25){
  const board=checkerBoard.getBoundingClientRect();
  if(preview){
   const well=checkerBoard.querySelector(game.turn===view?'.tray-well.tray-bottom':'.tray-well.tray-top');
   if(well){
    const r=well.getBoundingClientRect();
    return {x:(r.left-board.left)/board.width*boardWidth,y:(r.top-board.top)/board.height*852,
     width:r.width/board.width*boardWidth,height:r.height/board.height*852,shape:'tray'};
   }
  }
  const count=el(game.turn===view?'off-white':'off-black').getBoundingClientRect();
  const x=(count.left+count.width/2-board.left)/board.width*boardWidth;
  return {x:x-36,y:game.turn===view?452:92,width:72,height:308,shape:'tray'};
 }
 const bottom=point<=12;
 const column=bottom?12-point:point-13;
 const center=xs[column];
 // Match the triangle bases and tips of the 1846 × 852 board artwork.
 const burgundy=(column%2===0)===bottom;
 if(preview)return {x:center-preview.laneWidth/2,y:bottom?preview.bottom-preview.pointLength:preview.top,width:preview.laneWidth,height:preview.pointLength,shape:(bottom?'bottom':'top')+(burgundy?' burgundy':'')};
 return {x:center-53.25,y:bottom?472:94,width:106.5,height:bottom?331:316,
  shape:(bottom?'bottom':'top')+(burgundy?' burgundy':'')};
}
function dropAt(x,y){
 const hit=checkerDropHit(checkerDrag?.stackZones,x,y);
 if(hit.hit)return hit.marker;
 return document.elementsFromPoint(x,y).find(node=>dropLayer.contains(node)&&node.dataset.drop!==undefined);
}
function positionCheckerGhost(drag,event){
 const bounds=checkerBoard.getBoundingClientRect();
 drag.ghost.style.left=(event.clientX-bounds.left)/bounds.width*100+'%';
 drag.ghost.style.top=(event.clientY-bounds.top)/bounds.height*100+'%';
 const hover=dropAt(event.clientX,event.clientY);
 for(const marker of dropLayer.children)marker.classList.toggle('is-hover',marker===hover);
}
checkerBoard.addEventListener('pointerdown',event=>{
 if(event.button!==0||!event.isPrimary||rolling||computerTurn()||flagStage||game.cubeOffer)return;
 suppressCheckerClick=false;
 const source=event.target.closest('.spot[data-point]');
 if(!source)return;
 const from=Number(source.dataset.point);
 if(traditional&&lockedSource!==null&&from!==lockedSource)return;
 const stack=from===0?game.surfaces[game.turn]:game.surfaces.points[from-1];
 const checkerId=from===0?stack.at(-1):stack[Math.min(4,stack.length-1)];
 const checker=el('pieces').querySelector('[data-surface="'+checkerId+'"]');
 if(!checker)return;
 const paths=checkerPaths(game,from);
 if(!paths.size)return;
 checkerDrag={id:event.pointerId,x:event.clientX,y:event.clientY,from,paths,checker,position:game};
 // Capture on the source button so a tap still reaches its normal click handler.
 if(from===0)source.setPointerCapture(event.pointerId);
 for(const point of paths.keys()){
  const {x,y,width,height,shape}=destinationRect(point);
  const marker=document.createElement('span');
  marker.className='checker-drop '+shape;
  marker.dataset.drop=point;
  marker.style.cssText=coords(x,y)+';width:'+width/boardWidth*100+'%;height:'+height/852*100+'%';
  dropLayer.append(marker);
 }
 checkerDrag.stackZones=checkerDropZones(el('pieces'),dropLayer.children,'drop');
 clearTimeout(forcedTimer);
});
checkerBoard.addEventListener('pointermove',event=>{
 const drag=checkerDrag;
 if(!drag||drag.id!==event.pointerId)return;
 if(!drag.ghost){
  if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<7)return;
  suppressCheckerClick=true;
  // Against AI the lift is only a preview; the legal drop commits the move.
  if(traditional&&!computer)lockedSource=drag.from;
  if(!event.target.hasPointerCapture(event.pointerId))checkerBoard.setPointerCapture(event.pointerId);
  checkerBoard.classList.add('dragging-checker');
  drag.ghost=drag.checker.cloneNode();
  delete drag.ghost.dataset.surface;
  drag.ghost.classList.add('checker-ghost');
  drag.checker.classList.add('checker-lifted');
  checkerBoard.append(drag.ghost);
 }
 positionCheckerGhost(drag,event);
});
function releaseChecker(event){
 const drag=checkerDrag;
 if(!drag||drag.id!==event.pointerId)return;
 const marker=event.type==='pointerup'&&drag.ghost&&dropAt(event.clientX,event.clientY);
 const path=marker&&drag.paths.get(Number(marker.dataset.drop));
 cancelCheckerDrag();
 if(path&&game===drag.position&&!computerTurn()&&!flagStage&&!game.cubeOffer)playCheckerPath(path);
 else if(traditional&&lockedSource!==null){render();}
 else scheduleForced();
}
window.addEventListener('pointerup',releaseChecker);
window.addEventListener('pointercancel',releaseChecker);
checkerBoard.addEventListener('lostpointercapture',releaseChecker);
checkerBoard.addEventListener('click',event=>{
 if(!suppressCheckerClick||event.detail===0)return;
 suppressCheckerClick=false;
 event.preventDefault();
 event.stopImmediatePropagation();
},true);
el('targets').onclick=e=>{if(e.target.dataset.point!==undefined)move(Number(e.target.dataset.point))};
el('dice').onclick=e=>{if(game.phase==='move'&&!rolling&&!computerTurn()&&!(preview&&flagStage)&&e.target.closest('[data-die]')&&diceOrder.length>1){diceOrder.reverse();render()}};
el('undo').onclick=()=>{
 if(el('undo').disabled)return;
 const previous=undoStack.pop();
 ({game,diceOrder}=previous);forcedUndoPosition=game;
 if(Number.isInteger(previous.reviewLength)){reviewFrames.length=previous.reviewLength;reviewLength=-1;}
 render();clearTimeout(forcedTimer);forcedTimer=null;
};
const resignationTypes={1:'Single',2:'Gammon',3:'Backgammon'};
el('flag').onclick=()=>{
 if(!canResign()||flagStage)return;
 if(daily){
  const fa=document.documentElement.lang==='fa';
  flagStage={multiplier:null};
  el('flag-message').textContent=preview?(fa?'درخواست واگذاری':'Resignation Offer'):(fa?'نوع واگذاری را انتخاب کن':'Choose what to concede');
  const translations={1:'باخت ساده',2:'گمن',3:'بکگمون'};
  for(const button of el('flag-choices').querySelectorAll('[data-resign]')){
   const multiplier=Number(button.dataset.resign);
   button.hidden=target===1||(target===2&&multiplier!==1);
   button.textContent=(fa?translations[multiplier]:resignationTypes[multiplier])+' · '+multiplier*(game.cubeValue||1);
  }
  el('flag-choices').hidden=false;
  el('forfeit-match').hidden=false;
  el('forfeit-match').textContent=fa?(target===1?'واگذاری مسابقه':'واگذاری کل مسابقه'):(preview||target===1?'Concede Match':'Forfeit match');
  el('flag-confirm').hidden=true;
  el('flag-cancel').textContent=fa?'انصراف':'Cancel';
  el('flag-panel').hidden=false;
  render();
  el('flag-choices').querySelector('button:not([hidden])').focus();
  return;
 }
 flagStage={multiplier:null};
 el('quick-chat').hidden=true;
 el('flag-message').textContent=name(game.turn)+' · Choose resignation';
 el('flag-choices').hidden=false;
 el('forfeit-match').hidden=!computer||target===1;
 el('forfeit-match').textContent=document.documentElement.lang==='fa'?'واگذاری کل مسابقه':'Forfeit match';
 el('flag-confirm').hidden=true;
 el('flag-confirm').textContent='Accept';
 el('flag-cancel').textContent='Cancel';
 el('flag-panel').hidden=false;
 render();
};
el('flag-choices').onclick=event=>{
 const button=event.target.closest('button');
 if(!button||button.hidden||!canResign()||!flagStage||flagStage.winner)return;
 const forfeit=button.id==='forfeit-match';
 if(forfeit&&(!computer||(!daily&&target===1)))return;
 if(daily){
  const points=Number(button.dataset.resign)||1;
  finish('b',points,forfeit);
  return;
 }
 const multiplier=Number(button.dataset.resign),type=resignationTypes[multiplier];
 if(!forfeit&&!type)return;
 const cube=game.cubeValue||1;
 const winner=opposite(game.turn);
 if(computer&&!forfeit){finish(winner,multiplier);return;}
 flagStage={multiplier,winner,forfeit};
 const fa=document.documentElement.lang==='fa';
 el('flag-message').textContent=forfeit?(fa?'کل مسابقه به حریف واگذار شود؟':'Award the entire match to '+name(winner)+'?'):
  name(winner)+' · '+type+' · '+multiplier+' × '+cube+' = '+multiplier*cube+' points';
 el('flag-choices').hidden=true;
 el('flag-confirm').hidden=false;
 el('flag-confirm').textContent=forfeit?(fa?'واگذاری مسابقه':'Forfeit match'):'Accept';
 el('flag-cancel').textContent=forfeit?(fa?'انصراف':'Cancel'):'Decline';
};
el('flag-confirm').onclick=()=>{
 if(!canResign()||!flagStage?.winner)return;
 const {winner,multiplier,forfeit}=flagStage;
 finish(winner,multiplier,forfeit);
};
el('flag-cancel').onclick=()=>{
 flagStage=null;el('flag-panel').hidden=true;render();
 if(preview)el('flag').focus();
};
const phrases=['Good luck','Thanks','Well played','So lucky','Go...','😂','😭','😠',preview?'😡':'😬','👏','😴','😲','🤑'];
el('chat-options').innerHTML=computer?'':phrases.map((phrase,i)=>'<button class="'+(i<5?'word':'emoji')+'" data-phrase="'+i+'">'+phrase+'</button>').join('');
function closeChat(){el('quick-chat').hidden=true}
function clearChat(){
 el('chat-white').textContent='';el('chat-black').textContent='';
}
el('chat').onclick=()=>{
 if(computer||el('chat').disabled)return;
 if(chatMuted){
  chatMuted=false;
  el('chat').setAttribute('aria-pressed','false');
  el('chat').setAttribute('aria-label','Quick chat');
 }
 el('quick-chat').hidden=!el('quick-chat').hidden;
 if(preview&&!el('quick-chat').hidden)for(const button of el('chat-options').querySelectorAll('button.emoji'))reactionPickerArt(button,phrases[Number(button.dataset.phrase)]);
};
el('chat-close').onclick=()=>{
 chatMuted=true;
 el('chat').setAttribute('aria-pressed','true');
 el('chat').setAttribute('aria-label','Unmute quick chat');
 clearChat();closeChat();
};
function selectChatPhrase(choice){
 if(computer||!choice||el('chat').disabled||chatMuted||el('quick-chat').hidden)return;
 // Guest practice reactions belong to the human sender, regardless of whose turn it is.
 const target=el(preview?'chat-white':opposite(game.turn)===view?'chat-white':'chat-black');
 clearChat();
 target.textContent=phrases[Number(choice.dataset.phrase)];
 closeChat();
 clearTimeout(chatTimeout);
 chatTimeout=setTimeout(()=>{target.textContent=''},2800);
}
el('chat-options').addEventListener('click',event=>selectChatPhrase(event.target.closest('[data-phrase]')));
el('chat-options').addEventListener('touchend',event=>{
 if(event.changedTouches.length!==1)return;
 const choice=event.target.closest('[data-phrase]');
 if(!choice)return;
 const touch=event.changedTouches[0];
 if(!choice.contains(document.elementFromPoint(touch.clientX,touch.clientY)))return;
 event.preventDefault();
 selectChatPhrase(choice);
},{passive:false});
function sound(won){
 const volume=volumeGain(volumePercent(won?'victory':'defeat'));if(!volume||!audio||audio.state!=='running')return;
 const notes=won?[392,494,587,784,659,784]:[392,349,294];
 const interval=won?.32:.5;
 notes.forEach((frequency,i)=>{
  const osc=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime+i*interval;
  osc.type=won?'triangle':'sine';osc.frequency.value=frequency;
  gain.gain.setValueAtTime(.001,at);gain.gain.exponentialRampToValueAtTime(Math.max(.001,.12*volume),at+.04);
  gain.gain.exponentialRampToValueAtTime(.001,at+interval*.98);
  osc.connect(gain);gain.connect(audio.destination);osc.start(at);osc.stop(at+interval);
 });
}
const statsKey=preview?'nardino-board-preview-player-stats':'nardino-local-player-stats-v1';
const statRow=()=>({games:0,wins:0,streak:0,best:0});
let playerStats={w:statRow(),b:statRow()};
try{
 const saved=JSON.parse(globalThis.localStorage?.getItem(statsKey)||'null');
 for(const side of ['w','b']){
  if(saved?.[side]&&Object.keys(statRow()).every(key=>Number.isSafeInteger(saved[side][key])&&saved[side][key]>=0))playerStats[side]=saved[side];
 }
}catch{}
function updatePreviewLevels(){
 if(!preview)return;
 for(const [side,id] of [['w','profile-left'],['b','profile-right']]){
  const {games,wins}=playerStats[side];
  // The guest board uses the existing practice XP rates without signing in.
  const level=levelFor(15*games+15*Math.min(wins,games));
  const frame=el(id);
  frame.dataset.level=level;
  frame.setAttribute('aria-description','Level '+level);
 }
}
updatePreviewLevels();
function closeProfile(){
 document.querySelector('.player-profile[open]')?.close();
}
function openProfile(side){
 const username=name(side);
 if(side==='w'&&account?.user?.id){
  void showPlayerProfile({userId:account.user.id,name:username});
  return;
 }
 const stats=playerStats[side];
 const frame=el(side==='w'?'profile-left':'profile-right');
 const avatar=frame.querySelector('img');
 const avatarArtwork=side==='b'&&computer?frame.querySelector('svg.lab-ai-rain'):null;
 void showPlayerProfile({name:username,avatarArtwork,localProfile:{
  username,self:true,avatar_url:avatar?.src,
  progress:{games:stats.games,wins:stats.wins}
 }});
}
for(const [id,side] of [['profile-left','w'],['profile-right','b']]){
 const button=el(id);button.setAttribute('aria-haspopup','dialog');
 button.onclick=()=>openProfile(side);
}
function recordGame(){
 if(game.statsRecorded)return;
 game.statsRecorded=true;
 for(const side of ['w','b']){
  const record=playerStats[side];
  record.games++;
  if(game.winner===side){record.wins++;record.streak++;record.best=Math.max(record.best,record.streak)}
  else record.streak=0;
 }
 updatePreviewLevels();
 try{globalThis.localStorage?.setItem(statsKey,JSON.stringify(playerStats))}catch{}
}
const practicePrefix=()=> 'nardino-practice-result:'+account.user.id+':';
function queuePractice(){
 if(!computer||!account||!isFinal())return;
 const payload={p_match_id:practiceMatch,p_mode:traditional?'traditional':'modern',
  p_target:target,p_difficulty:difficulty(),p_cube:cubeEnabled&&!traditional,
  p_score_white:scores.w,p_score_black:scores.b};
 try{localStorage.setItem(practicePrefix()+practiceMatch,JSON.stringify(payload));}catch{
  void account.request('rpc/nardino_backgammon_record_practice',payload).then(setProgress).catch(()=>{});
 }
 void syncPractice();
}
function setProgress(data){
 progress=data;
 const frame=el('profile-left');
 frame.dataset.level=Number.isFinite(data?.xp)&&data.xp>=0?levelFor(data.xp):'';
}
async function syncPractice(){
 if(!account||practiceSync)return;
 practiceSync=true;
 try{
  const pending=Object.keys(localStorage).filter(key=>key.startsWith(practicePrefix()));
  for(const key of pending){
   const payload=JSON.parse(localStorage.getItem(key));
   if(!payload)continue;
   setProgress(await account.request('rpc/nardino_backgammon_record_practice',payload));
   localStorage.removeItem(key);
  }
 }catch{}finally{practiceSync=false;}
}
window.addEventListener('online',syncPractice);
window.addEventListener('focus',syncPractice);
function showResult(withSound=true){
 recordGuestTrialResult();
 closeProfile();
 const abandoned=previewAbandoned,won=!abandoned&&game.winner===view,final=isFinal();
 const simpleResult=singleHandComputer&&(!previewAnalysisFromArchive||simpleCPUResult());
 const fa=document.documentElement.lang==='fa',result=el('result');
 result.hidden=false;result.classList.toggle('is-win',won&&!simpleResult);
 rememberPreviewAnalysis('result');
 el('result-reopen').hidden=true;
 syncPreviewResultDock();
 el('winner-mark').hidden=!won||simpleResult;
 el('result-title').hidden=won&&!simpleResult;
 el('result-title').textContent=abandoned?(fa?'مسابقه پایان یافت':'MATCH ENDED'):
  simpleResult?(won?(fa?'بردی':'You win'):(fa?'باختی':'You lost')):
  won?(fa?'برد':'WIN'):final?(fa?'باخت مسابقه':'MATCH LOST'):(fa?'باخت دست':'GAME LOST');
 el('result-score').textContent=computer&&!simpleResult?matchScore():'';
 el('result-score').hidden=simpleResult;
 el('result-close').setAttribute('aria-label',fa?'بستن نتیجه':'Close result');
 el('result-close').hidden=!!cpuResultExit&&simpleResult;
 if(cpuResultExit){cpuResultExit.hidden=!simpleResult;cpuResultExit.textContent=fa?'خروج':'Exit';result.toggleAttribute('data-cpu-simple-actions',simpleResult);}
 el('result-review').hidden=!computer;
 el('result-analysis').hidden=!computer;
 el('result-review').textContent=fa?'مرور بازی':'Review';
 el('result-analysis').textContent=fa?'تحلیل بازی':'Analysis';
 el('result-again').hidden=!!preview&&!simpleCPUResult()&&!(singleHandComputer&&final&&!previewAnalysisFromArchive);
 el('result-again').textContent=guestResultRequiresSignIn()?(fa?'ورود برای بازی بعدی':'Sign in to play again'):simpleResult?(fa?'بازی دوباره':'Play Again'):final?(fa?'بازی جدید':'New Game'):(fa?'دست بعدی':'Next Game');
 if(!simpleResult&&!abandoned&&(!preview||!reducedMotion()))celebrate(el('confetti'),won);
 (el('result-close').hidden?el('result-again'):el('result-close')).focus();
 if(abandoned||!withSound||(preview&&document.documentElement.dataset.labGameSound==='off'))return;
 const resultSoundKey=(account?.user.id||'local')+':'+practiceMatch+':'+handNumber;
 if(won)playVictory(audio,resultSoundKey);
 else if(simpleResult)playDefeat(audio,resultSoundKey);
 else sound(false);
}
function drawPreviewReviewDice(board,frame){
 if(!board.querySelector('.lab-review-art')){
  const art=el('board').previewReviewBackdrop?.();if(art)board.prepend(art);
 }
 board.dataset.previewReview='true';
 let layer=board.querySelector('.lab-review-dice');
 if(!layer){layer=document.createElement('div');layer.className='lab-review-dice';layer.setAttribute('aria-hidden','true');board.append(layer);}
 const faces=(frame.dice||[]).filter(face=>Number.isInteger(face)&&face>=1&&face<=6).slice(0,2);
 layer.hidden=faces.length===0;
 const side=frame.phase==='roll'?opposite(frame.turn):frame.turn;
 const x=frame.phase==='opening'?'50%':el('board').style.getPropertyValue(side===view?'--lab-dice-right':'--lab-dice-left')||(side===view?'68%':'28%');
 layer.style.setProperty('--review-dice-center',x);
 layer.innerHTML=faces.map(face=>'<span class="lab-review-die">'+pipMarkup(face)+'</span>').join('');
}
function drawInspect(index){
 const frame=reviewFrames[index];
 if(!frame)return;
 reviewIndex=index;
 const fa=document.documentElement.lang==='fa';
 el('inspect-position').textContent=(index+1)+' / '+reviewFrames.length+
  ' · '+(fa?'دست ':'Game ')+frame.handNumber+' · '+frame.score+
  (frame.dice.length?' · '+(fa?'تاس ':'Dice ')+frame.dice.join('–'):'');
 el('inspect-prev').disabled=index===0;
 el('inspect-next').disabled=index===reviewFrames.length-1;
 el('inspect-play').disabled=reviewFrames.length<2;
 el('inspect-pieces').innerHTML=positionPieces(frame).pieces;
 if(preview){
  const board=el('inspect-board');
  if(inspectMode==='review')drawPreviewReviewDice(board,frame);
  else {const layer=board.querySelector('.lab-review-dice');if(layer)layer.hidden=true;}
 }
 if(inspectMode!=='analysis')return;
 const lines=['w','b'].map(side=>{
  const near=side==='w';
  const count=near?1:-1;
  const blots=frame.points.filter(point=>point===count).length;
  const made=(near?frame.points.slice(0,6):frame.points.slice(18)).filter(point=>point*count>=2).length;
  return [name(side),pipCount(frame,side)+(fa?' پیپ':' pips'),
   (near?frame.offW:frame.offB)+(fa?' خارج‌شده':' borne off'),
   (near?frame.barW:frame.barB)+(fa?' روی بار':' on bar'),
   blots+(fa?' تک‌مهره':' blots'),made+(fa?' خانهٔ بسته':' made home points')].join(' · ');
 });
 const lead=pipCount(frame,'w')-pipCount(frame,'b');
 lines.push(lead===0?(fa?'پیپ بازیکنان برابر است.':'Pip counts are tied.'):
  name(lead<0?'w':'b')+' · '+Math.abs(lead)+(fa?' پیپ کمتر':' fewer pips'));
 el('inspect-analysis').replaceChildren(...lines.map(line=>{
  const item=document.createElement('p');item.textContent=line;return item;
 }));
}

function collectPreviewTurns(frames){
 const turns=[];let active=null;
 const finish=()=>{if(active?.moves.length)turns.push(active);active=null;};
 for(let index=0;index<frames.length;index++){
  const frame=frames[index];
  if(active&&(frame.handNumber!==active.before.handNumber||frame.turn!==active.before.turn||frame.phase!=='move'))finish();
  if(frame.phase!=='move')continue;
  if(frame.move){
   if(active){active.moves.push(frame.move);active.played=frame;active.index=index;}
  }else if(!active&&frame.remaining?.length===(frame.dice?.[0]===frame.dice?.[1]?4:2)&&frame.dice?.length===2){
   active={before:frame,played:null,moves:[],index};
  }
 }
 finish();return turns;
}
let previewAnalysis=null;
function stopPreviewAnalysis(){previewAnalysis?.worker?.terminate();previewAnalysis=null;}
function selectPreviewAnalysisGame(job,hand){
 job.hand=hand;job.chosen=null;job.turns=job.byHand.get(hand)??[];
 job.results=job.cache.get(hand)??new Map();job.loading=job.turns.length>0&&!job.cache.has(hand)&&!!job.worker;
 job.seq++;
 if(job.loading){
  job.offset=0;
  requestPreviewAnalysisBatch(job);
 }
 paintPreviewAnalysis(job);
}
function requestPreviewAnalysisBatch(job){
 const current=job.turns.slice(job.offset,job.offset+32);
 job.worker.postMessage({id:job.seq,type:'preview-analysis',turns:current.map(({before,played})=>({before,played}))});
}
function startPreviewAnalysis(){
 stopPreviewAnalysis();
 const board=el('inspect-board'),box=el('inspect-analysis'),fa=document.documentElement.lang==='fa';
 box.replaceChildren();el('inspect-position').textContent='';
 el('inspect-pieces').replaceChildren();const layer=board.querySelector('.lab-review-dice');if(layer)layer.hidden=true;
 el('match-inspect').querySelector('.inspect-panel').classList.add('lab-analysis-open');
 if(traditional){box.textContent=fa?'تخمین شانس برد فعلاً فقط برای قوانین بین‌المللی آماده است.':'Win estimates are currently available for international rules only.';return;}
 const handIds=[...new Set(reviewFrames.map(frame=>frame.handNumber).filter(Number.isInteger))].sort((x,y)=>x-y);
 if(!handIds.length){box.textContent=fa?'دستی برای تحلیل ثبت نشده.':'There are no recorded games to analyse.';return;}
 const byHand=new Map(handIds.map(id=>[id,[]]));
 for(const turn of collectPreviewTurns(reviewFrames))byHand.get(turn.before.handNumber)?.push(turn);
 const job={byHand,handIds,cache:new Map(),turns:[],results:new Map(),hand:null,chosen:null,worker:null,fa,seq:0,offset:0,loading:false,error:false};
 previewAnalysis=job;
 try{
  const worker=job.worker=new Worker(new URL('./master-worker.mjs?v=board-analysis1',import.meta.url),{type:'module'});
  const fail=()=>{if(previewAnalysis===job){worker.terminate();job.worker=null;job.loading=false;job.error=true;paintPreviewAnalysis(job);}};
  worker.onerror=fail;
  worker.onmessage=({data})=>{
   if(previewAnalysis!==job)return;
   if(data.type==='error'||(data.id===job.seq&&data.error)){fail();return;}
   if(data.id!==job.seq)return;
   if(data.type==='preview-analysis-turn'){if(data.result)job.results.set(job.offset+data.index,data.result);return;}
   if(data.type==='preview-analysis-done'){
    job.offset+=32;
    if(job.offset<job.turns.length){requestPreviewAnalysisBatch(job);return;}
    job.loading=false;job.cache.set(job.hand,job.results);paintPreviewAnalysis(job);
   }
  };
 }catch{job.worker=null;job.error=true;}
 selectPreviewAnalysisGame(job,handIds.at(-1));
}
// Read-only visual annotations use the exact same point coordinates as the checkers.
function drawAnalysisArrows(board,moves=[],suggested=false){
 const analysisHeight=boardWidth*2/3,yMap=y=>y*analysisHeight/852;
 let layer=board.querySelector('.lab-analysis-map');
 const ns='http://www.w3.org/2000/svg';
 if(!layer){layer=document.createElementNS(ns,'svg');layer.classList.add('lab-analysis-map');
  layer.setAttribute('viewBox','0 0 '+boardWidth+' '+analysisHeight);layer.setAttribute('aria-hidden','true');board.append(layer);}
 layer.replaceChildren();
 const item=(kind,attributes,parent=layer)=>{
  const node=document.createElementNS(ns,kind);for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);parent.append(node);return node;};
 const ink=suggested?'#6df7ab':'#ffad55';
 const isActive=new Set(moves.flatMap(([a,b])=>[a,b]));
 const group=item('g',{'font-family':'system-ui, sans-serif','font-weight':800,'font-size':41,'text-anchor':'middle','dominant-baseline':'central'});
 rows.forEach((row,half)=>row.forEach((point,i)=>{
  const x=xs[i],y=yMap(half?837:-8),active=isActive.has(point);
  item('text',{x,y,fill:active?ink:'#fff1cf',stroke:'#0b1526','stroke-width':4,'stroke-linejoin':'round','paint-order':'stroke'},group).textContent=point;
 }));
 const defs=item('defs',{}),marker=item('marker',{id:'lab-analysis-move-tip',viewBox:'0 0 12 12',refX:10,refY:6,markerWidth:2.6,markerHeight:2.6,orient:'auto'},defs);
 item('path',{d:'M0 0 L12 6 L0 12 L2 6 Z',fill:ink,stroke:'#08111c','stroke-width':1},marker);
 const coordinate=(point,i)=>{
  if(point===0)return [preview.barX,yMap(430+i*15)];
  if(point===25)return [preview.width*0.892,yMap(640+i*15)];
  const half=point<=12?1:0;
  return [xs[rows[half].indexOf(point)],yMap(half?645-i*23:250+i*23)];
 };
 for(const [i,[from,to]] of moves.entries()){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>24||to<1||to>25)continue;
  const [x1,y1]=coordinate(from,i),[x2,y2]=coordinate(to,i),sameHalf=(from<=12)===(to<=12);
  const d=sameHalf&&from>0&&to<25
   ?'M'+x1+' '+y1+' Q'+(x1+x2)/2+' '+(y1+yMap(from<=12?-65:65))+' '+x2+' '+y2
   :'M'+x1+' '+y1+' C'+x1+' '+(y1+y2)/2+' '+x2+' '+(y1+y2)/2+' '+x2+' '+y2;
  item('path',{d,fill:'none',stroke:'#050b14','stroke-opacity':.9,'stroke-width':21,'stroke-linecap':'round'});
  item('path',{d,fill:'none',stroke:ink,'stroke-width':11,'stroke-linecap':'round','marker-end':'url(#lab-analysis-move-tip)'});
  item('circle',{cx:x1,cy:y1,r:10,fill:'#08111c',stroke:ink,'stroke-width':5});
 }
}
function paintPreviewAnalysis(job){
 const {fa,turns,results}=job,box=el('inspect-analysis'),board=el('inspect-board');
 board.parentElement.querySelector('.lab-analysis-views')?.remove();
 const {handIds}=job,handRows=[];
 turns.forEach((turn,index)=>{if(turn.before.handNumber===job.hand)handRows.push({turn,index,result:results.get(index)});});
 const graph=handRows.filter(x=>Number.isFinite(x.result?.playedWin));
 const top=handRows.filter(x=>x.turn.before.turn===view&&x.result?.suggested&&x.result.bestWin-x.result.playedWin>=.02)
  .sort((a,b)=>(b.result.bestWin-b.result.playedWin)-(a.result.bestWin-a.result.playedWin)).slice(0,10);
 const pick=top.find(x=>x.index===job.chosen)??top[0];
 const fallback=graph.at(-1);
 const chosen=pick??fallback;
 if(chosen){
  const turn=chosen.turn;
  el('inspect-pieces').innerHTML=positionPieces(turn.played).pieces;
  drawPreviewReviewDice(board,turn.before);
  drawAnalysisArrows(board,pick?turn.moves:[]);
 }else{el('inspect-pieces').replaceChildren();const layer=board.querySelector('.lab-review-dice');if(layer)layer.hidden=true;board.querySelector('.lab-analysis-map')?.remove();}
 const make=(tag,value,cls)=>{const e=document.createElement(tag);if(value!=null)e.textContent=value;if(cls)e.className=cls;return e;};
 const p=n=>new Intl.NumberFormat(fa?'fa':'en',{style:'percent',maximumFractionDigits:0}).format(n);
 const toolbar=make('div',null,'lab-analysis-toolbar'), title=make('strong',fa?'شانس تخمینی بردِ دست':'Estimated game win chance');
 toolbar.append(title);
 if(handIds.length>1){
  const select=make('select');select.setAttribute('aria-label',fa?'دست':'Game');
  for(const id of handIds){const option=make('option',(fa?'دست ':'Game ')+id);option.value=String(id);select.append(option);}
  select.value=String(job.hand);select.onchange=()=>selectPreviewAnalysisGame(job,Number(select.value));
  toolbar.append(select);
 }
 box.replaceChildren(toolbar);
 if(job.loading){box.append(make('p',fa?'در حال تحلیل این دست…':'Analysing this game…'));return;}
 if(!graph.length&&job.error){box.append(make('p',fa?'آنالیز در دسترس نیست.':'Analysis is unavailable.'));return;}
 if(!graph.length){box.append(make('p',fa?'برای این دست تخمین قابل نمایش نیست.':'No estimate is available for this game.'));return;}
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 260 54');svg.setAttribute('role','img');
 svg.setAttribute('aria-label',fa?'روند شانس بردِ شما پس از نوبت‌ها':'Your estimated win chance after each turn');
 const ns=svg.namespaceURI;
 const svgItem=(kind,attrs)=>{const n=document.createElementNS(ns,kind);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);svg.append(n);return n;};
 const x=i=>8+244*i/Math.max(1,handRows.length-1), vy=n=>48-42*n;
 const y=r=>vy(r.turn.before.turn===view?r.result.playedWin:1-r.result.playedWin);
 svgItem('path',{d:'M8 27H252',stroke:'#8b99b1','stroke-dasharray':'3 3','stroke-width':'1'});
 let drawing='',previous=-2;
 handRows.forEach((row,i)=>{if(Number.isFinite(row.result?.playedWin)){drawing+=(i===previous+1?'L':'M')+x(i)+' '+y(row)+' ';previous=i;}});
 svgItem('path',{d:drawing,fill:'none',stroke:'#ffad55','stroke-width':'2'});
 let recommended='',greenPrev=false;
 handRows.forEach((row,i)=>{
  if(row.turn.before.turn!==view)return;
  const value=row.result?.bestWin;
  if(!Number.isFinite(value)){greenPrev=false;return;}
  recommended+=(greenPrev?'L':'M')+x(i)+' '+vy(value)+' ';greenPrev=true;
 });
 svgItem('path',{d:recommended,fill:'none',stroke:'#6df7ab','stroke-width':'1.7','stroke-dasharray':'3 3'});
 for(const r of top){
  const i=handRows.indexOf(r),xx=x(i),yy=y(r),green=vy(r.result.bestWin);
  svgItem('line',{x1:xx,y1:yy,x2:xx,y2:green,stroke:'#bccde1','stroke-opacity':.6,'stroke-width':1});
  for(const [cy,color] of [[yy,'#ffad55'],[green,'#6df7ab']]){
   const c=svgItem('circle',{cx:xx,cy,r:r.index===pick?.index?3.5:2.6,fill:color,stroke:'#111c2e','stroke-width':1});
   c.style.cursor='pointer';c.addEventListener('click',()=>{job.chosen=r.index;paintPreviewAnalysis(job);});
  }
 }
 if(graph.length===1){const r=graph[0];svgItem('circle',{cx:x(handRows.indexOf(r)),cy:y(r),r:2,fill:'#ffad55'});}
 const legend=make('div',null,'lab-analysis-legend');
 legend.append(make('span',fa?'حرکت‌های واقعی':'Played','lab-analysis-played'),make('span',fa?'پیشنهاد برای همان تاس':'Suggested on the same roll','lab-analysis-suggested'));
 box.append(svg,legend,make('small',fa?'پیشنهاد هر نوبت از موقعیت واقعی همان نوبت حساب شده، نه از یک بازی فرضی.':'Each suggestion starts from that turn’s actual position, not from a separate hypothetical game.'));
 if(!pick){box.append(make('p',fa?'حرکت پیشنهادی با اختلاف معنادار پیدا نشد.':'No clearly stronger alternative was found.'));return;}
 const tabs=make('div',null,'lab-analysis-tabs');
 top.forEach((r,i)=>{const b=make('button',(fa?'نکتهٔ ':'Moment ')+(i+1));b.type='button';b.setAttribute('aria-pressed',String(r===pick));b.onclick=()=>{job.chosen=r.index;paintPreviewAnalysis(job);};tabs.append(b);});
 box.append(tabs);
 const {turn,result}=pick,points=new Intl.NumberFormat(fa?'fa':'en',{maximumFractionDigits:1}).format(100*(result.bestWin-result.playedWin));
 const point=n=>n===0?(fa?'بار':'Bar'):n===25?(fa?'خارج':'Off'):String(n);
 const sequence=steps=>steps.map(([from,to])=>point(from)+' → '+point(to)).join(' · ');
 const played=make('p',(fa?'حرکت شما: ':'Played: ')+sequence(turn.moves)+' ('+p(result.playedWin)+')');
 const better=make('p',(fa?'پیشنهاد: ':'Suggested: ')+sequence(result.suggested)+' ('+p(result.bestWin)+')');
 const after=result.suggestedPosition, mine=turn.played, mineIsW=view==='w';
 const sign=mineIsW?1:-1,ownOff=mineIsW?'offW':'offB',oppBar=mineIsW?'barB':'barW';
 const myHome=arr=>arr.slice(mineIsW?0:18,mineIsW?6:24).filter(n=>n*sign>=2).length;
 const blots=arr=>arr.filter(n=>n===sign).length;
 let why='';
 if(after[oppBar]>mine[oppBar])why=fa?'این مسیر مهرهٔ حریف را روی بار می‌فرستد؛ حریف باید اول آن را وارد کند.':'This line puts an opposing checker on the bar; it must re-enter first.';
 else if(blots(after.points)<blots(mine.points))why=fa?'این مسیر مهره‌های تک کمتری جا می‌گذارد و هدف‌های کمتری برای زدن می‌دهد.':'This line leaves fewer single checkers exposed to a hit.';
 else if(myHome(after.points)>myHome(mine.points))why=fa?'این مسیر خانه‌های بیشتری در زمین خودت می‌بندد و ورود حریف را دشوارتر می‌کند.':'This line makes more home-board points, which can restrict an opponent’s entry.';
 else if(after[ownOff]>mine[ownOff])why=fa?'با این ترتیب مهرهٔ بیشتری از تخته خارج می‌کنی.':'This order bears off more checkers.';
 else why=fa?'موتور این چیدمان را برای برد همین دست بهتر ارزیابی می‌کند؛ اختلاف مربوط به همین تاس است.':'The engine prefers this resulting position for winning this game. Both lines use the same roll.';
 played.className='lab-analysis-played';better.className='lab-analysis-suggested';
 const views=make('div',null,'lab-analysis-views');
 views.setAttribute('role','group');
 views.setAttribute('aria-label',fa?'مقایسهٔ حرکت‌ها':'Compare moves');
 const actualButton=make('button',fa?'نمایش حرکت شما':'Show Played','lab-analysis-played');
 const suggestButton=make('button',fa?'نمایش پیشنهاد':'Show Suggested','lab-analysis-suggested');
 const update=suggested=>{
  el('inspect-pieces').innerHTML=positionPieces(suggested?after:mine).pieces;
  drawAnalysisArrows(board,suggested?result.suggested:turn.moves,suggested);
  actualButton.setAttribute('aria-pressed',String(!suggested));
  suggestButton.setAttribute('aria-pressed',String(suggested));
 };
 for(const [button,suggested] of [[actualButton,false],[suggestButton,true]]){
  button.type='button';button.onclick=()=>update(suggested);views.append(button);
 }
 actualButton.setAttribute('aria-pressed','true');suggestButton.setAttribute('aria-pressed','false');
 board.after(views);
 box.append(played,better,make('strong',fa?'اختلاف تخمینی: '+points+' واحد درصد':'Estimated difference: '+points+' percentage points'),make('p',why));
}

function openInspect(mode){
 if(!computer||!reviewFrames.length)return;
 closeLiveReview(false);
 stopPreviewAnalysis();inspectMode=mode;
 el('board').previewSetReplayAppearance?.(true);
 rememberPreviewAnalysis(mode);
 const panel=el('match-inspect').querySelector('.inspect-panel');
 panel.classList.remove('lab-analysis-open');
 panel.querySelector('.lab-analysis-views')?.remove();
 el('inspect-board').querySelector('.lab-analysis-map')?.remove();
 const fa=document.documentElement.lang==='fa';
 closeResult();
 el('result-reopen').hidden=true;
 el('match-inspect').hidden=false;
 syncPreviewResultDock();
 playback.stop();
 el('inspect-title').textContent=mode==='analysis'?(fa?'تحلیل بازی':'Analysis'):(fa?'مرور بازی':'Review');
 el('inspect-analysis').hidden=mode!=='analysis';
 el('inspect-play').hidden=mode!=='review';
 el('inspect-prev').setAttribute('aria-label',fa?'موقعیت قبلی':'Previous position');
 el('inspect-next').setAttribute('aria-label',fa?'موقعیت بعدی':'Next position');
 const preview=el('inspect-board');
 if(!preview.style.backgroundImage)preview.style.backgroundImage=getComputedStyle(el('board')).backgroundImage;
 if(el('board').previewGeometry&&mode==='analysis')startPreviewAnalysis();else drawInspect(mode==='review'?0:reviewFrames.length-1);
 el('inspect-close').setAttribute('aria-label',fa?'بازگشت به نتیجه':'Back to result');
 el('inspect-close').focus();
}
function returnToResult(){
 forgetPreviewAnalysis();
 stopPreviewAnalysis();playback.stop();
 el('match-inspect').hidden=true;
 el('board').previewSetReplayAppearance?.(false);
 showResult(false);
}
el('result-again').onclick=advanceAfterResult;
el('result-review').onclick=()=>openInspect('review');
el('result-analysis').onclick=()=>openInspect('analysis');
el('result-close').onclick=()=>{if(el('result-close').hidden)return;closeResult();rememberPreviewAnalysis('dock');(previewResultDock&&!previewResultDock.hidden?el('result-reopen'):el('go')).focus();};
el('result-reopen').onclick=()=>showResult(false);
if(preview){
 if(computer){
  cpuResultExit=document.createElement('button');cpuResultExit.id='cpu-result-exit';cpuResultExit.type='button';cpuResultExit.hidden=true;cpuResultExit.textContent='Exit';
  cpuResultExit.onclick=()=>{forgetPreviewAnalysis();if(el('board').previewExitUrl)location.replace(el('board').previewExitUrl);};
  const controls=el('result').querySelector('.result-controls');controls.dir='ltr';controls.prepend(cpuResultExit);
  const css=document.createElement('style');css.textContent=`#board #result[data-cpu-simple-actions] #result-close[hidden],#board #result #cpu-result-exit[hidden]{display:none!important}#board[data-cpu-no-clock] .lab-result-choice-dock,#board[data-cpu-no-clock] #result-reopen,#board[data-cpu-no-clock] #daily-new-game{display:none!important}#board #result[data-cpu-simple-actions] #result-again{background:linear-gradient(155deg,#f5d477,#c28b28)!important;border-color:#fff0b2!important;color:#2b1b08!important}#board #result[data-cpu-simple-actions] #cpu-result-exit{background:linear-gradient(155deg,#a73742,#5c1826)!important;border-color:#ff9393!important;color:#fff0ef!important}`;document.head.append(css);
 }
 previewResultDock=document.createElement('nav');
 previewResultDock.className='lab-result-choice-dock';previewResultDock.hidden=true;previewResultDock.dir='ltr';
 const exit=document.createElement('button');exit.id='preview-result-exit';exit.type='button';
 exit.onclick=()=>{
  forgetPreviewAnalysis();
  if(el('board').previewExitUrl)location.replace(el('board').previewExitUrl);
 };
 const again=document.createElement('button');again.id='preview-result-new';again.type='button';
 again.onclick=advanceAfterResult;
 const localizeDock=()=>{
  const fa=document.documentElement.lang==='fa';
  previewResultDock.setAttribute('aria-label',fa?'گزینه‌های پایان بازی':'Match result actions');
  exit.textContent=fa?'خروج':'Exit';
  el('result-reopen').textContent=fa?'نتیجه':'Result';
  again.textContent=fa?'بازی جدید':'New Game';
 };
 localizeDock();document.addEventListener('languagechange',localizeDock);
 previewResultDock.append(exit,el('result-reopen'),again);el('board').append(previewResultDock);
}
let liveReviewIndex=null,liveReviewSteps=[],reviewSource=null,reviewLength=-1;
const liveReviewInert=new Set();
function getLiveReviewSteps(){
 if(reviewSource!==reviewFrames||reviewLength!==reviewFrames.length){
  reviewSource=reviewFrames;reviewLength=reviewFrames.length;
  liveReviewSteps=reviewTimeline(reviewFrames);
 }
 return liveReviewSteps;
}
function refreshLiveReviewNav(){
 const fa=document.documentElement.lang==='fa',active=liveReviewIndex!==null;
 const nav=el('live-review-controls');
 nav.hidden=!computer;
 nav.dataset.reviewing=String(active);
 el('live-review-label').textContent=fa?'مرور':'Review';
 nav.setAttribute('aria-label',fa?'بازبینی حرکت‌ها':'Move review');
 for(const [id,label] of [['live-review-prev',fa?'حرکت قبلی':'Previous move'],['live-review-next',fa?'حرکت بعدی':'Next move']]){
  el(id).setAttribute('aria-label',label);el(id).title=label;
 }
 const central=el('live-review-home');
 central.textContent=active?(fa?'زنده':'Live'):(fa?'بازبینی حرکت‌ها':'Review moves');
 central.setAttribute('aria-label',fa?'برگشت به بازی زنده':'Back to live');
 central.title=central.getAttribute('aria-label');
 const previous=active?getLiveReviewSteps()[0]?.index!==liveReviewIndex:hasReviewHistory(reviewFrames);
 el('live-review-prev').disabled=!previous;
 central.disabled=!active&&!previous;
 el('live-review-next').disabled=!active;
}
function syncLiveReview(){
 if(!computer)return;
 refreshLiveReviewNav();
 // Once selected, the historical board stays pinned while the real match advances.
 if(liveReviewIndex!==null&&!reviewFrames[liveReviewIndex])closeLiveReview(false);
}
function drawLiveReview(index){
 const frame=reviewFrames[index];if(!frame)return;
 const board=el('board'),layer=el('live-review-layer');
 if(liveReviewIndex===null){
  for(const node of board.children)if(node!==layer&&node.id!=='live-review-controls'&&!node.inert){
   node.inert=true;liveReviewInert.add(node);
  }
 }
 const fromLive=liveReviewIndex===null;
 liveReviewIndex=index;
 layer.hidden=false;
 const fa=document.documentElement.lang==='fa',steps=getLiveReviewSteps(),position=steps.findIndex(step=>step.index===index);
 const displayPoint=p=>p===0?(fa?'بار':'Bar'):p===25?(fa?'خارج':'Off'):String(p);
 const turn=frame.turn==='w'?(fa?'شما':'You'):(fa?'کامپیوتر':'Computer');
 const heading=fa?'بازبینی، بازی ادامه دارد':'Review · game continues';
 let detail=frame.blocked?(fa?'بدون حرکت قانونی':'No legal move'):
  frame.move?'\u2066'+displayPoint(frame.move[0])+' → '+displayPoint(frame.move[1])+' ('+frame.move[2]+')\u2069':
  (fa?'وضعیت شروع':'Starting position');
 el('live-review-caption').textContent=heading;
 el('live-review-detail').textContent=(position+1)+' / '+steps.length+' · '+turn+' · '+detail+
  (frame.dice?.length?' · '+(fa?'تاس ':'Dice ')+frame.dice.join('–'):'');
 el('live-review-pieces').innerHTML=positionPieces(frame).pieces;
 refreshLiveReviewNav();
 if(fromLive&&el('live-review-prev').disabled)el('live-review-home').focus();
}
function closeLiveReview(refocus=true){
 if(liveReviewIndex===null)return;
 liveReviewIndex=null;
 el('live-review-layer').hidden=true;
 for(const node of liveReviewInert)node.inert=false;
 liveReviewInert.clear();
 refreshLiveReviewNav();
 if(refocus){
  if(!el('result').hidden)(el('result-close').hidden?el('result-again'):el('result-close')).focus();
  else el('live-review-prev').focus();
 }
}
function stepLiveReview(direction){
 if(!computer||!el('match-inspect').hidden)return;
 const index=seekReview(getLiveReviewSteps(),liveReviewIndex,direction);
 if(index===null){closeLiveReview();return;}
 if(index!==liveReviewIndex)drawLiveReview(index);
}
el('live-review-prev').onclick=()=>stepLiveReview(-1);
el('live-review-next').onclick=()=>stepLiveReview(1);
el('live-review-home').onclick=()=>liveReviewIndex===null?stepLiveReview(-1):closeLiveReview();
document.addEventListener('languagechange',()=>{
 if(liveReviewIndex!==null)drawLiveReview(liveReviewIndex);
 else if(computer)refreshLiveReviewNav();
});
const playback=replayPlayer(el('inspect-play'),()=>reviewIndex,()=>reviewFrames.length,drawInspect);
el('inspect-prev').onclick=()=>{playback.stop();drawInspect(reviewIndex-1);};
el('inspect-next').onclick=()=>{playback.stop();drawInspect(reviewIndex+1);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)playback.stop();});
el('inspect-close').onclick=returnToResult;
el('inspect-result').onclick=returnToResult;
document.addEventListener('keydown',event=>{
 if(liveReviewIndex!==null&&['ArrowLeft','ArrowRight','Escape'].includes(event.key)){
  event.preventDefault();
  if(event.key==='Escape')closeLiveReview();
  else stepLiveReview(event.key==='ArrowLeft'?-1:1);
  return;
 }
 if(event.key!=='Escape')return;
 if(!el('match-inspect').hidden)returnToResult();
 else if(!el('result').hidden&&!el('result-close').hidden)el('result-close').click();
});
document.addEventListener?.('click',()=>{
 const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
 if(!Audio)return;
 try{audio??=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{})}catch{}
},{capture:true});
updateForcedButton();
const board=el('board');
function onPracticeAccount(api){
 if(account)return;
 account=api;
 void account.request('rpc/nardino_backgammon_progress',{}).then(data=>{if(!progress)setProgress(data);}).catch(()=>{});
 void syncPractice();
 if(preview&&(previewAnalysisFromArchive||history.state?.nardinoCpuAnalysis))return;
 if(!daily){
  if(game?.phase==='finished'&&isFinal())queuePractice();
  return;
 }
 if(restoreComputer()){
  if(game.phase==='finished'&&isFinal()){if(preview)showResult(false);else showDailySettings();return;}
  el('daily-level').hidden=true;
  board.inert=false;
  render();
 }
}
board.addEventListener('practice-account-ready',event=>onPracticeAccount(event.detail));
function showDailySettings(replaceActive=false){
 if(guestReplayRequiresSignIn())return;
 forgetPreviewAnalysis();
 dailyNewMatchPending=replaceActive;
 draftAutoRoll=autoRoll;
 clearTimeout(computerTimer);clearTimeout(openingTimer);clearTimeout(forcedTimer);clearComputerHint();
 closeLiveReview(false);
 closeResult();
 board.inert=true;
 el('daily-style').value=traditional?'traditional':'modern';
 el('daily-style').dispatchEvent(new Event('change'));
 el('daily-target').value=String(singleHandComputer?1:target);
 el('daily-speed').value=computerSpeed;
 syncPreviewSpeedButtons();
 syncPreviewTargetButtons();
 el('daily-engine').value=dailyEngine;
 for(const button of el('daily-level').querySelectorAll('[data-daily-level]')){
  button.setAttribute('aria-pressed',String(button.dataset.dailyLevel===(dailyLevel||(preview?'expert':null))));
 }
 el('daily-level').hidden=false;
 syncPreviewResultDock();
 el('daily-close-settings').setAttribute('aria-label',replaceActive?(document.documentElement.lang==='fa'?'ادامه بازی':'Resume game'):(document.documentElement.lang==='fa'?'بازگشت به تخته‌نرد':'Back to Backgammon'));
 (preview?el('daily-level').querySelector('[data-daily-target][aria-pressed="true"]')||el('daily-style'):el('daily-style')).focus();
}
function syncPreviewSpeedButtons(){
 if(!preview)return;
 const selected=el('daily-speed').value;
 for(const button of el('daily-level').querySelectorAll('[data-daily-speed]')){
  button.setAttribute('aria-pressed',String(button.dataset.dailySpeed===selected));
 }
}
function syncPreviewTargetButtons(){
 if(!preview)return;
 const selected=el('daily-target').value;
 for(const button of el('daily-level').querySelectorAll('[data-daily-target]')){
  button.setAttribute('aria-pressed',String(button.dataset.dailyTarget===selected));
 }
}
if(daily){
 const chooser=el('daily-level'),style=el('daily-style');
 if(singleHandComputer)el('daily-target')?.closest('.daily-setting')?.setAttribute('hidden','');
 const toggle=el('daily-auto-roll');
 // The guest preview uses the Quick Chat icon in this slot.
 if(!preview){
  const newGame=document.createElement('button');
  newGame.id='daily-new-game';newGame.type='button';newGame.className='control-hit chat-hit';
  const newGameStyle=document.createElement('style');
  newGameStyle.textContent='#board:has(#daily-new-game) #chat{display:none!important}#board #daily-new-game{top:21.8%;border:1px solid #c59a58;background:linear-gradient(145deg,#742933,#47151f);color:#ffe7a8;display:grid;place-items:center;font:700 clamp(9px,2.65cqh,17px)/1.08 system-ui;padding:2px;touch-action:manipulation;white-space:normal}#board #daily-new-game:disabled{opacity:.5;cursor:default}#board #daily-new-game:focus-visible{outline:2px solid #ffdb87;outline-offset:2px}';
  document.head.append(newGameStyle);
  board.append(newGame);
  const textNewGame=()=>{
   const label=document.documentElement.lang==='fa'?'بازی جدید':'New Game';
   newGame.textContent=label;newGame.title=label;newGame.setAttribute('aria-label',label);
  };
  textNewGame();document.addEventListener('languagechange',textNewGame);
  newGame.onclick=()=>{
   if(newGame.disabled||(!preview&&!account)||rolling||flagStage||dailySettingsOpen())return;
   saveComputer();
   showDailySettings(!isFinal());
  };
  function cancelNewGame(){
   if(!dailyNewMatchPending||chooser.hidden)return false;
   dailyNewMatchPending=false;chooser.hidden=true;board.inert=false;
   render();newGame.focus();return true;
  }
  el('daily-close-settings').addEventListener('click',event=>{
   if(cancelNewGame()){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  document.addEventListener('nardino:back',event=>{
   if(cancelNewGame())event.preventDefault();
  });
  document.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&cancelNewGame()){event.preventDefault();event.stopImmediatePropagation();}
  },true);
 }
 function syncDailyAutoRoll(){
  toggle.disabled=style.value==='traditional';
  toggle.checked=toggle.disabled||draftAutoRoll;
  el('daily-auto-roll-state').textContent=toggle.disabled?(document.documentElement.lang==='fa'?'روشن · اجباری':'ON · Required'):toggle.checked?(document.documentElement.lang==='fa'?'روشن':'ON'):(document.documentElement.lang==='fa'?'خاموش':'OFF');
 }
 style.addEventListener('change',()=>{
  syncDailyAutoRoll();
  if(preview)el('board').previewBoardForStyle?.(style.value==='traditional');
  if(preview)for(const button of chooser.querySelectorAll('[data-daily-style]')){
   button.setAttribute('aria-pressed',String(button.dataset.dailyStyle===style.value));
  }
 });
 toggle.addEventListener('change',()=>{draftAutoRoll=toggle.checked;syncDailyAutoRoll();});
 target=[1,2,3,5,9,11].includes(target)?target:1;
 if(preview){
  board.previewAutomation={
   state:()=>({roll:traditional||autoRoll,play:previewAutoPlay,locked:traditional,canEnd:canEndPreviewMatch()}),
   endMatch:endPreviewMatch,
   toggle(key){
    if(game.phase==='finished'||dailySettingsOpen())return;
    if(key==='roll'&&!traditional){autoRoll=!autoRoll;draftAutoRoll=autoRoll;saveComputer();}
    if(key==='play')previewAutoPlay=!previewAutoPlay;
    board.dispatchEvent(new Event('nardino-preview-automation'));
    scheduleForced();
   },
   menuChanged(){
    if(!game||dailySettingsOpen())return;
    scheduleForced();
    if(!computerTurn()&&game.phase==='roll')scheduleComputer();
    if(game.phase==='opening'&&(game.openingWhite==null||game.openingWhite===game.openingBlack))scheduleOpening();
   }
  };
  const backToEntry=()=>{
   saveComputer();
   const target=board.previewMenuUrl;
   if(board.previewReturnToSetup){board.previewReturnToSetup();return;}
   if(document.referrer===target)history.back();
   else location.replace(target);
  };
  function canEndPreviewMatch(){
   return previewMatchStarted&&!previewLeaving&&!!game&&game.phase!=='finished'&&!dailySettingsOpen();
  }
  board.addEventListener('nardino-preview-end-dialog',()=>{scheduleComputer();scheduleOpening();scheduleForced();});
  function previewHasPlayed(){
   return !!(rolling||game.phase!=='opening'||game.openingWhite!=null||game.openingBlack!=null||handNumber>1);
  }
  async function endPreviewMatch(){
   if(previewEndPending||!canEndPreviewMatch())return;
   const started=guestPreview||previewHasPlayed(),fa=document.documentElement.lang==='fa';
   if(started){
    previewEndPending=true;
    let confirmed=false;
    try{
     confirmed=board.confirmPreviewEndMatch?await board.confirmPreviewEndMatch():window.confirm(
      fa?'مسابقه پایان یابد؟ این دست باخت حساب می‌شود.':'End this match? This counts as a loss.');
    }finally{previewEndPending=false;}
    if(!confirmed||!canEndPreviewMatch())return;
   }
   if(!started&&!clearPreviewMatchSnapshot()){
    window.alert(fa?'پاک‌کردن بازی ذخیره‌شده ممکن نشد.':'Couldn’t clear the saved match.');return;
   }
   board.previewCloseSettings?.();
   for(const timer of [computerTimer,openingTimer,forcedTimer,rollFinishTimer])clearTimeout(timer);
   clearInterval(rollFrameTimer);rolling=null;
   clearComputerHint();cancelCheckerDrag();
   if(!started){
    previewLeaving=true;previewMatchStarted=false;board.inert=true;
    backToEntry();return;
   }
   closeLiveReview(false);
   game.cubeOffer=null;
   finish(opposite(view),1,true);
  }
  window.addEventListener('pageshow',event=>{if(event.persisted&&previewLeaving)location.reload();});
  el('daily-close-settings').onclick=backToEntry;
  document.addEventListener('nardino:back',event=>{
   if(event.defaultPrevented)return;event.preventDefault();backToEntry();
  });
  const analysisRequested=!!history.state?.nardinoCpuAnalysis;
  const endView=history.state?.nardinoCpuEndView||'analysis';
  const analysisSnapshot=readPreviewAnalysis();
  const analysisRestored=!!analysisSnapshot&&restoreComputer(analysisSnapshot,true);
  const restored=analysisRestored||restoreComputer();
  recordGuestTrialResult();
  if(!restored){dailyLevel='expert';reset();}
  if(analysisRestored){
   if(endView==='dock'&&!simpleCPUResult())closeResult();
   else if((endView==='analysis'||endView==='review')&&reviewFrames.length)openInspect(endView);
   else showResult(false);
  }
  else if(analysisRequested||(!restored&&params.get('entry')==='1')){
   if(analysisRequested)forgetPreviewAnalysis();
   showDailySettings();
   if(!analysisRequested)inlinePreviewStart=board.previewInlineAISettings||null;
  }
  else if(game.phase==='finished')showResult(false);else render();
  board.dispatchEvent(new Event('nardino-preview-automation'));
 }else{reset();showDailySettings();}
 chooser.onclick=event=>{
  if(chooser.hidden)return;
  let button=event.target.closest('[data-daily-level]');
  if(preview){
   const styleButton=event.target.closest('[data-daily-style]');
   if(styleButton){
    style.value=styleButton.dataset.dailyStyle;
    style.dispatchEvent(new Event('change'));
    return;
   }
   const speedButton=event.target.closest('[data-daily-speed]');
   if(speedButton){
    el('daily-speed').value=speedButton.dataset.dailySpeed;
    syncPreviewSpeedButtons();
    return;
   }
   const targetButton=event.target.closest('[data-daily-target]');
   if(targetButton){
    el('daily-target').value=targetButton.dataset.dailyTarget;
    syncPreviewTargetButtons();
    return;
   }
   if(button){
    for(const level of chooser.querySelectorAll('[data-daily-level]')){
     level.setAttribute('aria-pressed',String(level===button));
    }
    return;
   }
   if(!event.target.closest('#lab-setup-start'))return;
   button=chooser.querySelector('[data-daily-level][aria-pressed="true"]');
  }
  if(!button||button.disabled)return;
  const discardActive=dailyNewMatchPending;
  if(discardActive&&!window.confirm(document.documentElement.lang==='fa'
    ?'بازی جدید شروع شود؟ بازی نیمه‌تمام فعلی جایگزین خواهد شد.'
    :'Start a new game? Your unfinished match will be replaced.'))return;
  const newMatch=discardActive||(game.phase==='finished'&&isFinal());
  dailyNewMatchPending=false;
  autoRoll=draftAutoRoll;
  dailyLevel=button.dataset.dailyLevel;
  dailyEngine=el('daily-engine').value==='ai'?'ai':'classic';
  traditional=!previewInternationalOnly&&style.value==='traditional';
  setComputerSpeed(el('daily-speed').value);
  target=singleHandComputer?1:Number(el('daily-target').value);
  chooser.hidden=true;board.inert=false;
  if(preview){
   previewMatchStarted=true;
   previewAutoPlay=false;
   board.dispatchEvent(new Event('nardino-preview-automation'));
  }
  if(newMatch)reset(true,discardActive);
  else{startClock();render();}
  el('go').focus();
 };
 if(inlinePreviewStart){
  const options=inlinePreviewStart;
  el('daily-target').value='1';
  if(['slow','medium','fast'].includes(options.speed))el('daily-speed').value=options.speed;
  const level=options.level==='master'?'master':'expert';
  for(const b of chooser.querySelectorAll('[data-daily-level]'))b.setAttribute('aria-pressed',String(b.dataset.dailyLevel===level));
  draftAutoRoll=options.roll===true;syncDailyAutoRoll();syncPreviewTargetButtons();syncPreviewSpeedButtons();
  el('lab-setup-start').click();
 }
}else if(!restoreComputer())reset();
if(board.practiceAccount)onPracticeAccount(board.practiceAccount);
if(persistentComputer){
 touchComputerTab();
 if(!isFinal())window.nardinoMatchResume?.remember(location.href);
 setInterval(touchComputerTab,4000);
}
if(!computer)setInterval(updateClock,80);
