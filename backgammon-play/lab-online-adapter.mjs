import {playVictory,playDefeat} from './match-result.mjs?v=749';
import {mountArchivedAnalysis} from './online-match-analysis.mjs?v=749-iranian-analysis';
const board=document.getElementById('board');
if(!board?.previewGeometry)throw new Error('Reference board unavailable');
const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./lab-online-adapter.css?v=737-chat-countdown',import.meta.url).href;document.head.append(link);
const aux=document.createElement('div');
aux.innerHTML='<div id="opening-dice" hidden><span id="opening-left"></span><span id="opening-right"></span></div><span id="opening-start-note" hidden></span><div id="profile-overlay" hidden><button id="profile-dismiss" type="button" aria-label="Close player statistics"></button><section id="profile-panel" role="dialog" aria-label="Player statistics"><strong id="profile-name"></strong><div id="online-profile-progress"></div></section></div>';
board.append(...aux.children);
// The actual game gestures happen in this same-origin board iframe.
window.ndPlayMatchResultSound=(won,key)=>(won?playVictory:playDefeat)(null,key);
await import('../backgammon-online/board-preview/game-online.js?rev=749-result-audio');

let analysisView=null, analysisCleanup=null;
function syncAnalysis(){
 let bridge,state;
 try{bridge=window.parent!==window?window.parent.nardinoOnlineBoard:null;state=bridge?.analysis??null;}catch{}
 if(state===analysisView)return;
 analysisCleanup?.();analysisCleanup=null;analysisView=state;
 if(state){
  analysisCleanup=mountArchivedAnalysis(board,state,()=>bridge.closeAnalysis?.());
  bridge.analysisReady?.();
 }
}
window.addEventListener('nardino-online-board-update',syncAnalysis);
syncAnalysis();
