import {mountWebInstall} from './nardino-android-install.mjs?v=605';
import {verifiedSession,storedSession} from './portal-session.mjs?v=admin-identity-790';
import {origin as authOrigin,key as publicAuthKey} from './nardino-auth-config.mjs';
import {openMainShare,shareGlyph} from './main-share.mjs?v=523';
import {reactionSource,reactionMotion} from './backgammon-play/chat-reactions.mjs?v=749';
import {requireAccount,signInURL,boundedVerification} from './account-gate.mjs?v=player-session-1';
import {bindMenuBack} from './menu-back-gesture.mjs?v=505';
import {mountMenuOrbit,prepareSettingsMotion,layoutSettingsRows} from './menu-orbit-dice.mjs?v=uniform-780';
import './button-haptics.mjs?v=277';
import {bindMenuRotation} from './menu-rotation.mjs?v=281';
import './brand-laurel/component.mjs?v=508';
import {makeAISettings,normalizeAI} from './backgammon-play/lab-ai-settings.mjs?v=765';
import {makeFriendCreate} from './backgammon-online/lab-create-friend.mjs?v=765';
import {createPrivateWait} from './backgammon-online/lab-private-wait.mjs?v=765';
import {attachQuickPlay} from './backgammon-online/quick-play.mjs?v=765';
import {createBoardDieRenderer} from './board-dice-renderer.mjs?v=preview191';
import {previewDieSpinMatrix} from './backgammon-icon/menu-dice-roll.mjs?v=preview142';
import {resolveMenuLanguage,menuText,makeMenuLanguagePanel} from './menu-language-panel.mjs?v=764';
import {loadPublishedMenu,applyPublishedMenu} from './menu-management-config.mjs?v=767';
function previewLanguage(saved,query){return resolveMenuLanguage(saved,query);}
const localized=(en,fa)=>menuText(document.documentElement.lang,en,fa);
let savedLanguage;try{savedLanguage=localStorage.getItem('nardino-language');}catch{}
document.documentElement.lang=previewLanguage(savedLanguage,new URLSearchParams(location.search).get('lang'));
// The preview uses the former empty left rail for the two playing fields.
const W = 1982, H = 852, top = 93, bottom = 803;
const leafWidth = 32.2;
const rightFieldEdge = 1740, trayRailEdge = rightFieldEdge + 70;
const sideGap = 12, sideWidth = 136, sideCorner = 26;
const rightMenuLeft = trayRailEdge + sideGap;
const leftTrayRailEdge = 32; // Outside edge of the removed empty rail.
const leftFieldEdge = leftTrayRailEdge + 70;
const barCenter = (leftFieldEdge + rightFieldEdge) / 2;
const barLeft = barCenter - leafWidth, barRight = barCenter + leafWidth;
const leftProfileCenter = leftTrayRailEdge + 33;
const rightProfileCenter = 2 * barCenter - leftProfileCenter; // Mirror about the main board, not the detached controls.
const fields = [[leftFieldEdge,barLeft],[barRight,rightFieldEdge]];
const widthOfLane = ([left,right]) => (right-left)/6;
const laneWidth = Math.min(...fields.map(widthOfLane));
const diameter = Math.min(widthOfLane(fields[0])*.94, laneWidth-1);
const pointLength = (bottom - top) * .382;
const stackStep = 62;
const iranianStackStep = 47;
const iranianSeatDepth = diameter * .51;
const iranianCheckerScale = .8585;
// Match the horizontal width of the tapered point at the inner edge of the
// first checker; its center and the independent hit target stay unchanged.
const firstCheckerCenter = diameter / 2;
const previewCheckerGrowth = 1.04;
const checkerVisualDiameter = previewCheckerGrowth * laneWidth * (pointLength - firstCheckerCenter) / (pointLength + laneWidth / 2);
const checkerVisualScale = checkerVisualDiameter / diameter;
// Compare the round checker to the perpendicular clearance of a tapered point.
function replayCheckerDiameter(aspect){
  const projectedLength=pointLength/H*W/aspect;
  const firstSeatWidth=laneWidth*(1-firstCheckerCenter/projectedLength);
  const pointClearance=firstSeatWidth/Math.hypot(1,laneWidth/(2*projectedLength));
  return Math.min(checkerVisualDiameter*1.12,pointClearance*.88);
}
document.documentElement.style.setProperty('--lab-inspect-checker', replayCheckerDiameter(1.5)/W*100+'cqw');
document.documentElement.style.setProperty('--lab-readonly-checker', replayCheckerDiameter(W/H)/W*100+'cqw');
document.documentElement.style.setProperty('--lab-inspect-center-shift', (W/2-barCenter)/W*100+'%');
const iranianCheckerRadius = checkerVisualDiameter * iranianCheckerScale / 2;
document.documentElement.style.setProperty('--lab-iranian-checker-scale', String(iranianCheckerScale));
// CSS individual scale also scales the base translate(-50%,-50%). Cancel only that positional shift.
document.documentElement.style.setProperty('--lab-iranian-checker-center-shift', ((iranianCheckerScale - 1) * 50).toFixed(3) + '%');
// Anchor the circle's edge, not a fixed center offset, after vertical resizing.
function pointY(lower, rank, look=displayLook('board')) {
  if(boardLooks[look]?.family==='iranian'){
    const offset=iranianSeatDepth+rank*iranianStackStep;
    return 100*(lower?bottom-offset:top+offset)/H+'%';
  }
  const anchor = lower ? bottom - rank * stackStep : top + rank * stackStep;
  return `calc(${100 * anchor / H}% ${lower ? '-' : '+'} var(--checker-size) / 2)`;
}
const ns = 'http://www.w3.org/2000/svg';
const boardLooks={
 original:{en:'Felt',fa:'جیر',family:'modern',colors:['#0a1b39','#05132e','#091934','#b3935b','#a58149','#650e17','#41040b','#641a20','#460911','#603121','#e0ab62','#82482b','#101b31']},
 leather:{en:'Leather',fa:'چرم',family:'modern',colors:['#614834','#3c2b20','#503a2a','#ead6ac','#c1a47a','#8a6343','#573d29','#6a4b34','#2d2118','#533925','#d3b185','#98704b','#493426']},
 stone:{en:'Gold & Bronze',fa:'طلایی و برنزی',family:'modern',colors:['#32130d','#250a07','#35110a','#f3bc88','#c87b4c','#670918','#340407','#54210f','#290b06','#672712','#dba35a','#813713','#2f100b']},
 walnut:{en:'Walnut',fa:'گردو',family:'iranian',colors:['#614735','#3f271c','#503728','#dfbb83','#bd8e54','#874c33','#582a1d','#7a4831','#3c2017','#57331f','#c49051','#6a4428','#2c201c']},
 beech:{en:'Beech',fa:'راش',family:'iranian',colors:['#c69766','#93714c','#bc905d','#efd6aa','#d4af78','#886346','#573b30','#a17145','#654025','#745132','#e1ae70','#8d5a33','#473124']},
 inlay:{en:'Inlaid Wood',fa:'چوب معرق',family:'iranian',colors:['#624339','#432820','#573730','#edce93','#bb9862','#574669','#302440','#704538','#382019','#513021','#c59b5a','#6b432b','#292034']}
};
// Three wood-only palettes sampled by eye from the supplied board references.
// Shapes are unchanged; exterior woods use separate shades to frame the reliefs.
const iranianBackPalettes={
 walnut:['#a5723e','#664023','#87592f','#f2ce93','#ca9c60','#a3703d','#5b351e','#9b6332','#59351d','#713e21','#c49358','#86562e','#6f492b'],
 beech:['#905535','#512b1b','#78462d','#edbb86','#b47a50','#91552f','#492416','#7d4728','#321c13','#5b2f1a','#b97849','#714026','#613923'],
 inlay:['#594436','#2e2118','#493529','#dfb578','#aa8353','#72513b','#35271e','#4b3326','#261b15','#543726','#a4774d','#694a34','#423024']
};
Object.assign(boardLooks.walnut,{colors:['#a67542','#6c462b','#8a5c37','#f3cd8c','#ce9e60','#8d5b33','#6c462a','#936033','#51301d','#794925','#b57d46','#6e4224','#684529']});
Object.assign(boardLooks.beech,{colors:['#885435','#492a1c','#70432a','#ddb07b','#b58050','#74482f','#50301f','#79462a','#44261a','#663b24','#ab7249','#74472f','#613d2a']});
Object.assign(boardLooks.inlay,{colors:['#524235','#2d231c','#413327','#e7bc78','#b98d50','#70573f','#423226','#594737','#281c15','#4c3629','#916849','#694b37','#3c2e23']});
const diceLooks={
 classic:{en:'Ivory White',fa:'سفید استخوانی',colors:['#f9f0dc','#bcae92','#242320'],one:'#a81727'},
 green:{en:'Emerald Glass',fa:'شیشهٔ زمردی',material:'emerald',colors:['#10c784','#05291d','#f1fff6']},
 gold:{en:'Nardino Gold',fa:'طلایی ناردینو',colors:['#ffe094','#a26b28','#24160a']},
 purple:{en:'Amethyst Glass',fa:'شیشهٔ بنفش',material:'amethyst',colors:['#8650df','#220c55','#fbf4ff']},
 red:{en:'Ruby Glass',fa:'شیشهٔ یاقوتی',material:'ruby',colors:['#cf123b','#390711','#fff8ed'],one:'#161414'},
 onyx:{en:'Black',fa:'مشکی',colors:['#454858','#14151a','#fff'],one:'#ed4350'}
};
const appearance={};
const replayLooks=Object.freeze({board:'original',dice:'classic'});
let fixedReplayAppearance=false;
const displayLook=kind=>fixedReplayAppearance?replayLooks[kind]:appearance[kind];
function setReplayAppearance(enabled){
 if(fixedReplayAppearance===!!enabled)return;
 fixedReplayAppearance=!!enabled;
 document.documentElement.classList.toggle('lab-fixed-replay',fixedReplayAppearance);
 paintAppearance('board',appearance.board);
 paintAppearance('dice',appearance.dice);
}
let explicitBoardLook=false;
function setAppearance(kind,id,save=false){
 const collection=kind==='board'?boardLooks:diceLooks;
 if(kind==='dice')id=({wood:'green',steel:'purple',cream:'purple'})[id]??id;
 if(!Object.hasOwn(collection,id))id=Object.keys(collection)[0];
 appearance[kind]=id;
 paintAppearance(kind,id);
 if(save&&kind==='board')explicitBoardLook=true;
 if(save)try{
  localStorage.setItem('nardino-preview-look:'+kind,id);
  if(kind==='board')localStorage.setItem('nardino-preview-board:'+collection[id].family,id);
 }catch{}
 return id;
}
function paintAppearance(kind,id){
 if(fixedReplayAppearance)id=replayLooks[kind];
 const look=(kind==='board'?boardLooks:diceLooks)[id];
 const root=document.documentElement;
 root.dataset[kind==='board'?'labBoardLook':'labDiceLook']=id;
 if(kind==='board')root.dataset.labBoardFamily=look.family;
 look.colors.forEach((color,index)=>root.style.setProperty('--lab-'+kind+'-color-'+index,color));
}
function readAppearance(kind){
 let saved;try{saved=localStorage.getItem('nardino-preview-look:'+kind);}catch{}
 if(kind==='board')explicitBoardLook=Object.hasOwn(boardLooks,saved);
 return setAppearance(kind,saved);
}
readAppearance('board');readAppearance('dice');
const entryBoardLook=appearance.board;
function applyBoardForStyle(traditional){
 if(explicitBoardLook)return; // An explicit cosmetic choice survives an unfinished match.
 const family=traditional?'iranian':'modern';
 if(boardLooks[appearance.board].family===family)return;
 let preferred;try{preferred=localStorage.getItem('nardino-preview-board:'+family);}catch{}
 setAppearance('board',boardLooks[preferred]?.family===family?preferred:boardLooks[entryBoardLook].family===family?entryBoardLook:traditional?'walnut':'original');
}

let previewDieRenderer,menuAtlasRenderer;
const dieCanvasSize=160;
const hexRGB=hex=>(hex.length===4?[1,2,3].map(i=>parseInt(hex[i]+hex[i],16)/255):[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
const diceRGB=Object.fromEntries(Object.entries(diceLooks).map(([id,look])=>[id,look.colors.map(hexRGB)]));
function getPreviewDieRenderer(){
 if(previewDieRenderer===undefined){
  try{previewDieRenderer=createBoardDieRenderer()||null;}catch{previewDieRenderer=null;}
 }
 return previewDieRenderer;
}
function getMenuAtlas(){
 if(menuAtlasRenderer===undefined){
  try{menuAtlasRenderer=createBoardDieRenderer({atlas:true})?.batch??null;}catch{menuAtlasRenderer=null;}
 }
 return menuAtlasRenderer;
}
function drawPreviewDie(canvas,face,seconds,index,progress=null){
 const renderer=getPreviewDieRenderer(),ctx=canvas.getContext('2d');
 if(!renderer||!ctx)return false;
 const palette=displayLook('dice');
 return renderer(ctx,previewDieSpinMatrix(face,seconds,index,progress),palette==='gold'?null:diceRGB[palette],diceLooks[palette].material,diceLooks[palette].one?hexRGB(diceLooks[palette].one):null);
}
function makePreviewDieCanvas(){
 const c=document.createElement('canvas');c.width=c.height=dieCanvasSize;c.setAttribute('aria-hidden','true');return c;
}
function cssPreviewDie(){
 const rows=[[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
 return '<span class="lab-css-die" aria-hidden="true">'+rows.map((dots,i)=>'<span class="lab-css-die-face lab-css-face-'+(i+1)+'">'+dots.map(n=>'<i style="grid-area:'+Math.ceil(n/3)+'/'+((n-1)%3+1)+'"></i>').join('')+'</span>').join('')+'</span>';
}
function fallbackRollingDie(die){
 if(!die.querySelector('.lab-css-die'))die.insertAdjacentHTML('beforeend',cssPreviewDie());
 die.classList.add('lab-has-spin','lab-css-game-spin');
 return true;
}
function paintRollingDie(die,face,progress,index){
 if(die.classList.contains('lab-css-game-spin'))return true;
 if(!getPreviewDieRenderer())return fallbackRollingDie(die);
 let canvas=die.querySelector('.lab-spin-canvas');
 if(!canvas){
  canvas=makePreviewDieCanvas();canvas.className='lab-spin-canvas';die.append(canvas);
 }
 if(!drawPreviewDie(canvas,face,progress*.746,index,progress)){
  canvas.remove();return fallbackRollingDie(die);
 }
 die.classList.add('lab-has-spin');return true;
}
// A shallow circular seat for the first checker at the broad foot of each point.
// Carve six open scoops from one solid wooden strip, as on a physical shoneh.
function sharedCheckerRail(x,y,width,mouth,checkerRadius,lower,wood,edge,shade,yRatio=1,pointLengthFromRail=0,pointColors=[]){
 const n=v=>Number(v.toFixed(2)),step=width/6;
 const shadow=n(step*.018),outline=n(step*.045),clearance=outline/2+step*.018;
 // Leave a visible wood border around the whole visible arc, with short pointed teeth.
 const radius=Math.max(step*.439,Math.min(step*.478,checkerRadius+clearance)),rad=n(radius);
 const verticalRadius=n(radius*yRatio);
 const tip=n(mouth+step*.11),at=n(mouth);
 let cut='',inlay='';
 for(let i=5;i>=0;i--){
  const left=i*step,cx=left+step/2;
  const a=n(cx-radius),b=n(cx+radius);
  cut+='L'+b+' '+at+'A'+rad+' '+verticalRadius+' 0 0 0 '+a+' '+at+'L'+n(left)+' '+tip;
  if(pointLengthFromRail)inlay+='<path d="M'+a+' 0H'+b+'V'+at+'L'+n(cx)+' '+n(pointLengthFromRail)+'L'+a+' '+at+'Z" fill="'+pointColors[i%2]+'"/>';
 }
 const profile='M0 0H'+n(width)+'V'+tip+cut+'Z';
 const lip='M'+n(width)+' '+tip+cut;
 const transform=lower?'translate('+n(x+width)+' '+n(y)+') rotate(180)':'translate('+n(x)+' '+n(y)+')';
 return '<g class="lab-shared-checker-rail" transform="'+transform+'">'+
 inlay+'<path transform="translate(0 '+shadow+')" d="'+profile+'" fill="'+shade+'" opacity=".83"/>'+
 '<path d="'+profile+'" fill="'+wood+'"/>'+
 '<path d="'+lip+'" fill="none" stroke="'+edge+'" stroke-width="'+outline+'" stroke-linejoin="miter" opacity=".75"/>'+
 '<path d="M0 '+n(step*.1)+'H'+n(width)+'" fill="none" stroke="'+edge+'" stroke-width="'+n(step*.037)+'" opacity=".39"/></g>';
}
function modernMiniStorage(side,c){
 const x=side==='left'?2:45.3;
 const w=5.1;
 const well=(y,height,rx)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+height+'" rx="'+rx+'" fill="'+c[8]+'" stroke="'+c[10]+'" stroke-width=".46"/>'+
   '<path d="M'+(x+.9)+' '+(y+1.5)+'v'+(height-3)+'" stroke="'+c[11]+'" stroke-width=".5" stroke-linecap="round"/>';
 if(side==='right')return '<g class="lab-mini-bearing-trays">'+well(9,39,1.35)+well(56,39,1.35)+'</g>';
 return '<g class="lab-mini-cube-bar">'+well(11,8,1.2)+well(46,12,1.2)+well(85,8,1.2)+
  '<rect x="'+(x+.40)+'" y="49.9" width="4.3" height="4.3" rx=".55" fill="'+c[3]+'" stroke="'+c[11]+'" stroke-width=".42"/>'+
  '<path d="M'+(x+1.65)+' 51.35q0-.8 .9-.8t.85 .68q0 .45-.65 .8l-1.1 .86h1.85" fill="none" stroke="'+c[8]+'" stroke-width=".39" stroke-linecap="round" stroke-linejoin="round"/></g>';
}
function flatAchaemenidLotus(x,y,scale,color){
 const rosette=Array.from({length:8},(_,i)=>'<g transform="rotate('+(i*45)+')">'+
  '<path d="M0 -11.7C1.02 -9.85 2.22 -9 2.68 -7.67Q1.25 -7.22 0 -5.96Q-1.25 -7.22-2.68 -7.67C-2.22 -9-1.02 -9.85 0 -11.7Z"/>'+
  '<path transform="rotate(22.5)" d="M0 -6.35C.58 -5.13 1.18 -4.88 1.18 -4.08Q1.18 -3.02 0 -3.02Q-1.18 -3.02-1.18 -4.08C-1.18 -4.88-.58 -5.13 0 -6.35Z"/></g>').join('');
 return '<g class="lab-flat-achaemenid-lotus" transform="translate('+x+' '+y+') scale('+scale+')" fill="'+color+'">'+'<circle r="2.44"/>'+rosette+'</g>';
}
function flatInlayMedallion(x,y,scale,color){
 const center='<circle r="4.55" fill="none" stroke="'+color+'" stroke-width=".39"/><circle r="3.89" fill="none" stroke="'+color+'" stroke-width=".36" stroke-dasharray=".26 .38"/>'+
 '<path d="M-2.57 0Q0 -2.6 2.57 0Q0 2.6-2.57 0Z M-.58 0L0 -.55.58 0 0 .55Z" fill="none" stroke="'+color+'" stroke-width=".31"/>';
 const arm='<path d="M0 -4.9C-.2 -6.45-3.55 -6.4-2.8 -8.36C-2.28 -9.64-.78 -8.69-1.35 -7.85C-1.55 -7.57-2.1 -7.6-2.04 -8.1M0 -4.9C.2 -6.45 3.55 -6.4 2.8 -8.36C2.28 -9.64 .78 -8.69 1.35 -7.85C1.55 -7.57 2.1 -7.6 2.04 -8.1M0 -6.35Q-1.76 -8.73 0 -10.5Q1.76 -8.73 0 -6.35M-3.02 -6.87Q-4.47 -7.87-3.56 -9.07M3.02 -6.87Q4.47 -7.87 3.56 -9.07" fill="none" stroke="'+color+'" stroke-width=".46" stroke-linecap="round" stroke-linejoin="round"/>'+
 '<path d="M-.75 -9.44Q0 -12.12.75 -9.44Q0 -10.12-.75 -9.44Z" fill="'+color+'"/>';
 return '<g class="lab-flat-inlay-medallion" transform="translate('+x+' '+y+') scale('+scale+')">'+center+Array.from({length:8},(_,i)=>'<g transform="rotate('+(i*45)+')">'+arm+'</g>').join('')+'</g>';
}
function raisedWoodArt(motif){
 return '<g opacity=".64" transform="translate(1.0 1.58)" style="filter:brightness(0)">'+motif+'</g>'+
  '<g opacity=".90" transform="translate(.40 .76)" style="filter:brightness(.47)">'+motif+'</g>'+
  '<g style="filter:contrast(1.13) drop-shadow(-.22px -.28px .12px #ffcd8f91)">'+motif+'</g>';
}
function flatBoardFaravahar(x,y,width){
 return '<image class="lab-flat-board-faravahar" x="'+(x-width/2)+'" y="'+(y-width*.235)+'" width="'+width+'" height="'+(width*.47)+'" opacity=".80" href="/NARDINO-BG/board-preview-art/faravahar-wood.webp?v=156" preserveAspectRatio="xMidYMid meet"/>';
}
function scrollCarvedFaravahar(c){
 const scroll=['M25 32C21 23 10 28 9 17C8 9 17 7 20 13C23 18 15 22 13 17C11 13 16 11 17 15',
  'M24 28C17 27 16 32 9 31C5 31 5 25 8 24C11 22 13 26 10 27',
  'M20 23C23 19 25 14 23 8','M15 26C10 22 8 21 5 21','M21 11C19 7 16 6 14 7','M18 29C19 32 21 34 24 35'];
 const leaves=['M6 18Q8 12 11 10Q10 17 6 18Z','M10 21Q14 18 18 20Q15 25 10 21Z','M17 25Q18 21 23 19Q22 25 17 25Z','M5 28Q5 23 8 22Q9 26 5 28Z','M12 31Q15 28 18 29Q17 33 12 31Z','M21 25Q24 23 25 20Q26 25 21 25Z','M17 8Q20 5 23 6Q22 9 17 8Z'];
 const group=scroll.map(d=>'<path d="'+d+'" fill="none" stroke="'+c[8]+'" stroke-width="2.48"/><path d="'+d+'" transform="translate(.14 .37)" fill="none" stroke="#170e09" stroke-width="1.83"/><path d="'+d+'" fill="none" stroke="'+c[10]+'" stroke-width="1.14"/><path d="'+d+'" transform="translate(-.18 -.24)" fill="none" stroke="'+c[3]+'" stroke-opacity=".69" stroke-width=".38"/>').join('')+
 leaves.map(d=>'<path d="'+d+'" fill="'+c[11]+'" stroke="'+c[10]+'" stroke-width=".55"/>').join('');
 const tendrils='<g stroke-linecap="round" stroke-linejoin="round">'+group+'<g transform="translate(52 0) scale(-1 1)">'+group+'</g></g>';
 const ring='<circle cx="26" cy="52" r="19" fill="'+c[8]+'" stroke="'+c[10]+'" stroke-width="1.15"/><circle cx="26" cy="51.65" r="17.45" fill="'+c[9]+'" stroke="'+c[4]+'" stroke-width=".58"/><circle cx="26" cy="51.65" r="15.95" fill="'+c[7]+'" stroke="'+c[11]+'" stroke-width=".64"/>';
 const motif='<image href="/NARDINO-BG/board-preview-art/faravahar-wood.webp?v=156" x="10.4" y="39" width="31.2" height="25" preserveAspectRatio="xMidYMid meet"/>';
 const frame='<rect x="2.3" y="2.3" width="47.4" height="99.4" rx="3.3" fill="none" stroke="'+c[5]+'" stroke-width="1.5"/>'+
 '<rect x="4.8" y="4.8" width="42.4" height="94.4" rx="3" fill="'+c[8]+'" stroke="'+c[10]+'" stroke-width=".72"/>'+
 '<rect x="3.45" y="3.45" width="45.1" height="97.1" rx="3" fill="none" stroke="'+c[3]+'" stroke-width=".41" stroke-dasharray=".8 .73"/>';
 return '<g class="lab-scroll-carved-faravahar"><title>Ornate wooden relief with Faravahar</title>'+frame+tendrils+
  '<g transform="translate(0 104) scale(1 -1)">'+tendrils+'</g>'+ring+
  raisedWoodArt(motif)+'</g>';
}

const miniIranianSeatDepth=5.05,miniIranianCheckerScale=.7395*previewCheckerGrowth*1.12,miniIranianCheckerRadius=3.03*miniIranianCheckerScale;
const miniOpeningRows=[[5,0,0,0,-3,0,-5,0,0,0,0,2],[-5,0,0,0,3,0,5,0,0,0,0,-2]];
function brassHingeWing(x,y,side,scale=1){
 const mirror=side==='right'?-scale:scale;
 return '<g class="lab-fold-hinge-wing" transform="translate('+x+' '+y+') scale('+mirror+' '+scale+')">'+
  '<rect x="-23" y="-13" width="22" height="27" rx="2.5" fill="#25170f" opacity=".58" transform="translate(0 1.6)"/>'+
  '<path d="M-20 -12H0v24h-20q-2 0-2-2v-20q0-2 2-2Z" fill="#97672e" stroke="#513417" stroke-width=".9"/>'+
  '<path d="M-20 -10H-1M-20 -9v16" fill="none" stroke="#dfb776" stroke-width="1" opacity=".82"/>'+
  '<path d="M-19 10H-2" stroke="#593a1c" stroke-width="1" opacity=".88"/>'+
  [-5.4,5.4].map(yy=>'<circle cx="-13.1" cy="'+yy+'" r="2.1" fill="#d3a468" stroke="#5a3b1e" stroke-width=".55"/>'+
    '<path d="M-14.35 '+(yy+.6)+'l2.5 -1.2" stroke="#644220" stroke-width=".65"/>').join('')+
  '<path d="M-3 -14H0v28h-3q-1 0-1-1v-26q0-1 1-1" fill="#bc8849" stroke="#593919" stroke-width=".65"/>'+
  '<path d="M-1.45 -12v24" stroke="#edc98b" stroke-width=".8"/>'+
  '<path d="M-3.3 -4H0m-3.3 8H0" stroke="#66431e" stroke-width=".65"/></g>';
}
// Use real wood from the website's own NARDINO intro photograph.
const introBoardPhoto='/NARDINO-BG/intro-final/assets/backgammon-logo-gold.webp';
function introWood(x,y,w,h,{rail=false,live=false,opacity=.9,crop}={}){
 const box=crop??(rail?'395 144 66 21':'757 202 92 34');
 return '<svg class="'+(live?'lab-live-intro-wood ':'')+'lab-intro-grain" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" viewBox="'+box+'" preserveAspectRatio="none" opacity="'+opacity+'" style="width:'+w+'px;height:'+h+'px;overflow:hidden;pointer-events:none" aria-hidden="true"><image href="'+introBoardPhoto+'" width="900" height="391"/></svg>';
}
let introCheckerSequence=0;
function boardMiniFace(id,look,side){
 const c=look.colors,iranian=look.family==='iranian',intro=id==='stone';
 const stem=intro?'lab-intro-metal-'+(++introCheckerSequence):'';
 const metalDefs=intro?'<defs>'+
  [['gold','#fff1ad','#f2b542','#8c4708','#482005','#f5bc5f'],['bronze','#ffd5b8','#d48456','#7c3921','#39130a','#ec9c6d']].map(([key,glint,mid,shade,deep,edge])=>
   '<linearGradient id="'+stem+'-rim-'+key+'" x1="0%" y1="100%" x2="100%" y2="0%"><stop stop-color="'+deep+'"/><stop offset=".34" stop-color="'+mid+'"/><stop offset=".57" stop-color="'+shade+'"/><stop offset=".83" stop-color="'+glint+'"/><stop offset="1" stop-color="'+edge+'"/></linearGradient>'+
   '<radialGradient id="'+stem+'-dish-'+key+'" cx="38%" cy="35%" r="67%"><stop stop-color="'+shade+'"/><stop offset=".43" stop-color="'+mid+'"/><stop offset=".63" stop-color="'+glint+'"/><stop offset=".82" stop-color="'+mid+'"/><stop offset="1" stop-color="'+shade+'"/></radialGradient>'
  ).join('')+
  '<linearGradient id="'+stem+'-wood-edge" x2="100%" y2="100%"><stop stop-color="#b4662e"/><stop offset=".42" stop-color="#efb16e"/><stop offset=".70" stop-color="#6d280c"/><stop offset="1" stop-color="#ca8144"/></linearGradient>'+
  [['ivory','701 263 14 14'],['garnet','557 292 44 23']].map(([key,crop])=>'<pattern id="'+stem+'-point-'+key+'" width="1" height="1" patternContentUnits="objectBoundingBox">'+introWood(0,0,1,1,{crop,opacity:1})+'</pattern>').join('')+'</defs>':'';
 const origin=iranian?4:(side==='left'?9:4),span=iranian?44:40,lane=span/6;
 const light=intro?'url(#'+stem+'-point-ivory)':c[3],dark=intro?'url(#'+stem+'-point-garnet)':c[5];
 const points=iranian?'':Array.from({length:6},(_,i)=>{
  const x=origin+i*lane,m=x+lane/2;
  return '<path d="M'+x+' 8h'+lane+'L'+m+' 43Z" fill="'+(i%2?light:dark)+'"/><path d="M'+x+' 96h'+lane+'L'+m+' 61Z" fill="'+(i%2?dark:light)+'"/>';
 }).join('');
 const stack=(i,n,fromTop,dark)=>{
  const x=origin+(i+.5)*lane;
  return Array.from({length:n},(_,j)=>{
   // The modern mini stacks sit against the inner frame; preserve checker size and stack spacing.
   const modernRadius=(intro?3.07:2.925)*previewCheckerGrowth;
   const y=iranian?(fromTop?7.1+miniIranianSeatDepth+j*2.98:96.9-miniIranianSeatDepth-j*2.98):
    (fromTop?7.4+modernRadius+j*4:96.6-modernRadius-j*4);
   if(intro){
    const metal=dark?'bronze':'gold',edge=dark?'#eba27a':'#ffcf69';
    return '<g class="lab-intro-metal-checker" data-metal="'+metal+'" transform="translate('+x+' '+y+') scale('+previewCheckerGrowth+')">'+
     '<ellipse cy=".7" rx="3.08" ry="2.85" fill="#120405" opacity=".69"/>'+
     '<circle r="2.98" fill="url(#'+stem+'-rim-'+metal+')" stroke="'+(dark?'#693018':'#78410c')+'" stroke-width=".18"/>'+
     '<circle r="2.3" fill="url(#'+stem+'-dish-'+metal+')" stroke="#41200a" stroke-width=".18"/>'+
     '<path d="M-2.42 -.57A2.50 2.50 0 0 1 .67 -2.38M.79 2.24A2.40 2.40 0 0 0 2.4 .22" fill="none" stroke="'+edge+'" stroke-opacity=".91" stroke-width=".22" stroke-linecap="round"/></g>';
   }
   if(id==='original')return '<circle cx="'+x+'" cy="'+y+'" r="'+(2.6*previewCheckerGrowth)+'" fill="'+(dark?'#312633':'#efe2c6')+'" stroke="'+(dark?'#946e6d':'#faf0d0')+'" stroke-width="'+(.65*previewCheckerGrowth)+'"/>';
   const palettes={
    iranian:['#99754b','#f5e1b5','#b79a6f','#f9e8c2','#e3cda3','#a99068'],
    charcoal:['#171210','#6e6253','#161413','#56473a','#3b3530','#756a58'],
    brown:['#412719','#b98450','#472817','#9e6b3e','#794c2e','#bf9565'],
    gold:['#a7875c','#fff1cc','#9e7f52','#f6e3bd','#dfc69c','#fff7de'],
    bronze:['#39271b','#a88561','#4a3020','#977252','#63452f','#af8f6c'],
    introGold:['#764513','#ffe6a0','#9d621b','#efbd55','#ddb04f','#fff4bd'],
    introBronze:['#381e15','#e09b6e','#633522','#cb8861','#a45d3d','#ffd0a7']
   };
   const shades=palettes[iranian?(dark?(id==='walnut'?'brown':'charcoal'):'iranian'):(id==='leather'?(dark?'bronze':'gold'):(dark?'introBronze':'introGold'))];
   const scale=iranian?miniIranianCheckerScale:(2.925*previewCheckerGrowth/3.03);
   return '<g class="lab-iranian-checker-art" transform="translate('+x+' '+Number(y.toFixed(3))+') scale('+scale+')">'+
    '<circle cy=".26" r="3.05" fill="#190e09" opacity=".48"/>'+
    '<circle r="3.03" fill="'+shades[0]+'"/><circle cy="-.10" r="2.82" fill="'+shades[1]+'"/>'+
    '<circle cy=".04" r="2.43" fill="'+shades[2]+'"/><circle cy="-.07" r="2.23" fill="'+shades[3]+'"/>'+
    '<circle cy=".10" r="1.82" fill="'+shades[4]+'"/>'+
    (iranian?'<circle cy=".03" r=".28" fill="'+shades[5]+'"/><circle cy=".01" r=".12" fill="'+shades[0]+'"/>':'')+
    '<path d="M-1.47 .69Q0 1.76 1.42 .73M-2.03 -1.21Q-.89 -2.5 .98 -2.39" fill="none" stroke="'+shades[5]+'" stroke-width=".27" stroke-linecap="round" opacity=".79"/></g>';
  }).join('');
 };
 const offset=side==='left'?0:6;
 const pieces=iranian?miniOpeningRows.map((row,r)=>row.slice(offset,offset+6).map((n,i)=>stack(i,Math.abs(n),r===0,n<0)).join('')).join(''):
   side==='left'?stack(0,5,true,true)+stack(4,3,true,false)+stack(0,5,false,false)+stack(4,3,false,true):stack(0,5,true,false)+stack(5,2,true,true)+stack(0,5,false,true)+stack(5,2,false,false);
 const seats=iranian?sharedCheckerRail(origin,7.1,span,miniIranianSeatDepth,miniIranianCheckerRadius,false,c[9],c[10],c[8],1,35.9,[c[5],c[3]])+
  sharedCheckerRail(origin,96.9,span,miniIranianSeatDepth,miniIranianCheckerRadius,true,c[9],c[10],c[8],1,35.9,[c[5],c[3]]):modernMiniStorage(side,c);
 const grain=(iranian?'<path d="M0 49c12-8 18 12 30 4s16-4 22 1M0 55c12-8 18 13 30 5s16-5 22 0" fill="none" stroke="'+c[10]+'" opacity=".24" stroke-width=".8"/>':'');
 const rounded=side==='left'?'M51 1H5Q1 1 1 5v94q0 4 4 4h46Z':'M1 1h46q4 0 4 4v94q0 4-4 4H1Z';
 // Keep the small brass hinge plates entirely inside the centre seam, clear of the checker rail.
 const hinges=iranian?[20,84].map(y=>brassHingeWing(side==='left'?51.9:.1,y,side,.135)).join(''):'';
 return '<svg viewBox="0 0 52 104" aria-hidden="true">'+metalDefs+(intro?'<defs><clipPath id="'+stem+'-outline"><path d="'+rounded+'"/></clipPath></defs><g clip-path="url(#'+stem+'-outline)">'+introWood(0,0,52,104,{rail:true,opacity:1})+'</g><path d="'+rounded+'" fill="none" stroke="url(#'+stem+'-wood-edge)" stroke-width=".72"/>':'<path d="'+rounded+'" fill="'+c[7]+'" stroke="'+c[10]+'" stroke-width="1.6"/>')+'<rect x="'+origin+'" y="7" width="'+span+'" height="90" rx="1.5" fill="'+c[0]+'" stroke="'+c[11]+'" stroke-width=".8"/>'+(intro?introWood(origin,7,span,90)+introWood(side==='left'?48.5:.8,5,2.7,94,{rail:true,opacity:1}):'')+points+grain+(id==='walnut'?flatAchaemenidLotus(26,52,1.08,c[3]):id==='inlay'?flatInlayMedallion(26,52,1.07,c[3]):id==='beech'?flatBoardFaravahar(26,52,28):'')+seats+pieces+'<path d="M'+(side==='left'?50:2)+' 4v96" stroke="'+c[11]+'" opacity=".82"/>'+hinges+'</svg>';
}
function carvedTrim(c){
 const diamonds=Array.from({length:6},(_,i)=>{
  const x=6.5+i*7.8;
  return '<path d="M'+(x-2.5)+' 11l2.5-3 2.5 3-2.5 3z M'+(x-2.5)+' 93l2.5-3 2.5 3-2.5 3z" fill="none" stroke="'+c[10]+'" stroke-width=".8"/>';
 }).join('');
 return '<rect x="4" y="4" width="44" height="96" rx="3" fill="none" stroke="'+c[10]+'" stroke-width=".8"/>'+diamonds;
}
function floralBackTrim(c){
 const petal='<path d="M0-.6C-2.7-1.65-2.6-4.1 0-5.5C2.6-4.1 2.7-1.65 0-.6Z"/>';
 const blossoms=[];
 for(const y of [12,92]) for(const x of [11,26,41]){
  blossoms.push('<g transform="translate('+x+' '+y+')" fill="'+c[11]+'" stroke="'+c[10]+'" stroke-width=".47">'+
   Array.from({length:6},(_,k)=>'<g transform="rotate('+(k*60)+')">'+petal+'</g>').join('')+
   '<circle r="1.28" fill="'+c[3]+'" stroke="'+c[9]+'"/></g>');
 }
 return '<rect x="3.5" y="3.5" width="45" height="97" rx="3" fill="none" stroke="'+c[10]+'" stroke-width=".55"/>'+blossoms.join('');
}
function boardMiniBack(id,look){
 const c=iranianBackPalettes[id]||look.colors;
 const base='<rect x="1" y="1" width="50" height="102" rx="4" fill="'+c[8]+'" stroke="'+c[10]+'" stroke-width="1.5"/>';
 let art='';
 if(id==='walnut'){
  const chess=Array.from({length:64},(_,n)=>'<rect x="'+(7+n%8*4.75)+'" y="'+(33+Math.floor(n/8)*4.75)+'" width="4.75" height="4.75" fill="'+((n%8+Math.floor(n/8))%2?c[6]:c[3])+'"/>').join('');
  art=carvedTrim(c)+chess+'<rect x="6" y="32" width="40" height="40" fill="none" stroke="'+c[10]+'"/>';
 }else if(id==='inlay'){
  art=scrollCarvedFaravahar(c);
 }else if(id==='beech'){
  const gate=true;
  const src='/NARDINO-BG/board-preview-art/'+(gate?'gate-wood.webp':'faravahar-wood.webp')+'?v=156';
  const box=gate?'x="7" y="24" width="38" height="56"':'x="4" y="36" width="44" height="32"';
  const motif='<image '+box+' href="'+src+'" preserveAspectRatio="xMidYMid meet"/>';
  const attribution=gate?'Gate of All Nations, after the photograph by M.,T.,M. Burri (CC BY-SA 4.0).':'Faravahar, after Shaahin’s public-domain artwork.';
  art='<title>'+attribution+'</title>'+floralBackTrim(c)+
   raisedWoodArt(motif);
 }else if(id==='stone'){
  art=introWood(3,4,46,96,{rail:true,opacity:.58})+'<path d="M3 4h46v96H3Z" fill="none" stroke="'+c[11]+'" stroke-width="1.1"/>';
 }else{
  art='<rect x="4" y="4" width="44" height="96" rx="3" fill="'+c[7]+'" stroke="'+c[10]+'" stroke-width=".8" '+(id==='leather'?'stroke-dasharray="1.4 1.7"':'')+'/><path d="M16 5v94m20-94v94" stroke="'+c[11]+'" opacity=".27" stroke-width="2"/><path d="M21 4q0 7 5 7t5-7" fill="none" stroke="'+c[10]+'" stroke-width="1.6"/>';
 }
 return '<svg viewBox="0 0 52 104" aria-hidden="true">'+base+art+'</svg>';
}

function makeMiniBoard(id,look){
 return '<span class="lab-mini-board" aria-hidden="true">'+['left','right'].map(side=>
  '<span class="lab-mini-lid lab-mini-'+side+'" data-side="'+side+'"><span class="lab-mini-front">'+boardMiniFace(id,look,side)+'</span><span class="lab-mini-back">'+boardMiniBack(id,look)+'</span></span>'
 ).join('')+'</span>';
}
function bindLookDrag(target,handlers,twoAxis=false){
 let start=null,blockClick=false;
 const root=target.ownerDocument?.defaultView;
 const lost=e=>finish(e,true), up=e=>finish(e,false);
 const stop=()=>{if(start)finish({pointerId:start.id,clientX:start.x,clientY:start.y,timeStamp:performance.now()},true);};
 function guards(on){
  if(!twoAxis||!root)return;
  const method=on?'addEventListener':'removeEventListener';
  root[method]('pointerup',up,true);root[method]('pointercancel',lost,true);
  root[method]('blur',stop);root[method]('pagehide',stop);
  target.ownerDocument[method]('visibilitychange',stop);
 }
 target.addEventListener('pointerdown',e=>{
  if(start||!e.isPrimary||e.button!==0)return;
  blockClick=false;start={id:e.pointerId,x:e.clientX,y:e.clientY,drag:false,moved:false};
  handlers.start?.(e);guards(true);
  try{target.setPointerCapture?.(e.pointerId);}catch{}
 });
 target.addEventListener('pointermove',e=>{
  if(start?.id!==e.pointerId)return;
  if(twoAxis&&e.pointerType==='mouse'&&e.buttons===0){finish(e,true);return;}
  const x=e.clientX-start.x,y=e.clientY-start.y;
  if(Math.hypot(x,y)>=8)start.moved=true;
  if(!start.drag&&(twoAxis?start.moved:Math.abs(x)>=8&&Math.abs(x)>Math.abs(y)))start.drag=true;
  if(start.drag)handlers.move(x,y,e);
 });
 function finish(e,cancelled){
  if(start?.id!==e.pointerId)return;
  const {x,y,drag,moved}=start;start=null;guards(false);
  if(cancelled||moved||Math.hypot(e.clientX-x,e.clientY-y)>=8)blockClick=true;
  if(handlers.release?.(e,cancelled,drag))blockClick=true;
  if(drag){
   handlers.end(e.clientX-x,e.clientY-y,cancelled,e);
  }else if(!blockClick&&e.pointerType&&e.pointerType!=='mouse'&&handlers.tap){
   // Handle a real touch tap even if Safari does not synthesize a click
   // after releasing pointer capture. The corresponding click is suppressed.
   blockClick=true;handlers.tap(e);
  }
 }
 target.addEventListener('pointerup',e=>finish(e,false));
 target.addEventListener('pointercancel',e=>finish(e,true));
 target.addEventListener('lostpointercapture',e=>finish(e,true));
 // Suppress a synthesized click after drag; fresh pointer and keyboard activations still work.
 target.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')blockClick=false;},true);
 target.addEventListener('click',e=>{
  if(blockClick){blockClick=false;e.preventDefault();e.stopImmediatePropagation();}
 },true);
}
function foldAngle(side,closed,x,width){
 const sign=side==='left'?1:-1;
 return sign*Math.max(0,Math.min(179,(closed?179:0)+sign*x/Math.max(1,width)*179));
}
function bindBoardFold(target,art,select){
 let closed=null,side='left',width=1;
 const draw=angle=>art.querySelector('[data-side="'+side+'"]').style.transform='rotateY('+angle+'deg)';
 bindLookDrag(target,{
  tap:select,
  start(e){
   const box=art.getBoundingClientRect();
   side=closed||(e.clientX<box.left+box.width/2?'left':'right');
   width=box.width/2;
  },
  move(x){
   art.dataset.interacting=side;
   for(const lid of art.querySelectorAll('.lab-mini-lid'))lid.getAnimations?.().forEach(a=>{if(a.effect?.target===lid)a.cancel();});
   draw(foldAngle(side,!!closed,x,width));
  },
  end(x,_y,cancelled){
   const inward=(side==='left'?1:-1)*x;
   const threshold=Math.max(12,width*.26);
   if(!cancelled){
    if(closed&&inward<-threshold)closed=null;
    else if(!closed&&inward>threshold)closed=side;
   }
   delete art.dataset.interacting;
   art.dataset.closed=closed||'';
   draw(closed?(side==='left'?179:-179):0);
  }
 });
}
const menuDiceState=new WeakMap();
let pendingMenuDice=null,menuDiceSaveTimer=0;
function flushMenuDiceSelection(){
 if(!pendingMenuDice)return;
 const id=pendingMenuDice;pendingMenuDice=null;
 clearTimeout(menuDiceSaveTimer);
 try{localStorage.setItem('nardino-preview-look:dice',id);}catch{}
}
function chooseMenuDice(id){
 if(appearance.dice===id)return id;
 appearance.dice=id;pendingMenuDice=id;
 // Don't restyle the document or write storage during the tap frame.
 clearTimeout(menuDiceSaveTimer);
 menuDiceSaveTimer=setTimeout(()=>{
  if(typeof requestIdleCallback==='function')requestIdleCallback(flushMenuDiceSelection,{timeout:1000});
  else flushMenuDiceSelection();
 },1000);
 return id;
}
const coastMs=875;
function releaseVelocity(samples,t){
 const last=samples.at(-1);
 if(samples.length<2||!last||t-last.t>75)return {x:0,y:0};
 const first=samples.find(p=>p!==last&&last.t-p.t<=105)??samples.at(-2);
 const duration=Math.max(16,t-first.t);
 const x=(last.x-first.x)/duration,y=(last.y-first.y)/duration,length=Math.hypot(x,y);
 if(length<.085)return {x:0,y:0};
 const scale=Math.min(1,1.15/length);
 return {x:x*scale,y:y*scale};
}
function coastState(elapsed){
 const t=Math.max(0,elapsed),u=Math.min(1,t/coastMs);
 // Integrated easing: hand speed falls to zero, while autopilot gently takes over.
 return {coast:coastMs*(u-u*u+u*u*u/3),
  ambient:coastMs*(u*u*u-.5*u*u*u*u)+Math.max(0,t-coastMs),
  fade:u*u*(3-2*u)};
}
function dicePose(state,t){
 if(state.drag)return state.drag;
 if(state.held)return state.held;
 const ms=t-state.epoch,seconds=ms/1000;
 const glide=state.glide?coastState(ms):{coast:0,ambient:ms,fade:1};
 const spin=glide.ambient/1000*state.speed*state.dir;
 const vx=state.glide?.x||0,vy=state.glide?.y||0,dir=state.dir;
 const x=-vy*glide.coast*3.2*dir,y=vx*glide.coast*3.2*dir,z=vx*glide.coast*.32*dir;
 return 'translateY('+((-2+2.2*Math.sin(seconds*1.7+state.phase))*glide.fade)+'px) rotateX('+(spin*state.axis)+'deg) rotateY('+spin+'deg) rotateZ('+(spin*.42)+'deg) rotateX('+x+'deg) rotateY('+y+'deg) rotateZ('+z+'deg) '+state.base;
}
function safeDieMatrix(pose){
 try{
  const matrix=pose&&pose!=='none'?new DOMMatrix(pose):new DOMMatrix();
  return Number.isFinite(matrix.m11)&&Number.isFinite(matrix.m33)?matrix:new DOMMatrix();
 }catch{return new DOMMatrix();}
}
// Draw menu faces into a stable 2D layer. Safari no longer has to composite
// six backface-culled DOM children per cube while a finger is on the menu.
const menuFaceMaps=[
 (u,v)=>[u,v,1],(u,v)=>[1,v,-u],(u,v)=>[u,1,-v],
 (u,v)=>[u,-1,v],(u,v)=>[-1,v,u],(u,v)=>[-u,v,-1]
];
const menuPipCells=[[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]];
function pointThrough(matrix,x,y,z){
 return [matrix.m11*x+matrix.m21*y+matrix.m31*z,matrix.m12*x+matrix.m22*y+matrix.m32*z,matrix.m13*x+matrix.m23*y+matrix.m33*z];
}
function paintMenuCube(ctx,matrix,key){
 const look=diceLooks[key],size=dieCanvasSize, center=size/2, lift=Math.max(-8,Math.min(8,matrix.m42||0))*1.25;
 const view=xyz=>{
  const [x,y,z]=pointThrough(matrix,...xyz);
  const scale=34/(1-z*.115);
  return [center+x*scale,center+y*scale+lift];
 };
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
 const normals=[[0,0,1],[1,0,0],[0,1,0],[0,-1,0],[-1,0,0],[0,0,-1]];
 const rounded=.18,jewel=key==='red'||key==='green'||key==='purple';
 ctx.clearRect(0,0,size,size);
 for(const face of normals.map((normal,i)=>({i,rot:pointThrough(matrix,...normal)})).filter(f=>jewel?Math.abs(f.rot[2])>.02:f.rot[2]>.01).sort((a,b)=>a.rot[2]-b.rot[2])){
  const rear=face.rot[2]<0;
  const i=face.i,map=menuFaceMaps[i],p=corners.map(([x,y])=>view(map(x,y)));
  const g=ctx.createLinearGradient(p[0][0],p[0][1],p[2][0],p[2][1]);
  if(key==='red'){
   g.addColorStop(0,'#fff0e8');g.addColorStop(.085,'#ff8792');g.addColorStop(.25,'#bd153b');
   g.addColorStop(.53,'#5a071b');g.addColorStop(.70,'#a2062e');g.addColorStop(.88,'#e6425d');g.addColorStop(1,'#6b071c');
  }else if(key==='green'){
   g.addColorStop(0,'#d9fff1');g.addColorStop(.14,'#55fbc1');g.addColorStop(.34,'#0c9c62');
   g.addColorStop(.60,'#043122');g.addColorStop(.77,'#078355');g.addColorStop(1,'#64ffb6');
  }else if(key==='purple'){
   g.addColorStop(0,'#fff3ff');g.addColorStop(.12,'#bd98ff');g.addColorStop(.31,'#7832c6');
   g.addColorStop(.55,'#290c55');g.addColorStop(.75,'#6e27b2');g.addColorStop(1,'#be78ff');
  }else{g.addColorStop(0,look.colors[0]);g.addColorStop(.44,look.colors[0]);g.addColorStop(1,look.colors[1]);}
  const path=()=>{
   ctx.beginPath();
   p.forEach(([x,y],k)=>{
    const q=p[(k+3)%4],n=p[(k+1)%4];
    const a=[x+(q[0]-x)*rounded,y+(q[1]-y)*rounded],b=[x+(n[0]-x)*rounded,y+(n[1]-y)*rounded];
    if(k===0)ctx.moveTo(...a);else ctx.lineTo(...a);
    ctx.quadraticCurveTo(x,y,...b);
   });
   ctx.closePath();
  };
  path();ctx.fillStyle=g;ctx.globalAlpha=jewel?(rear?.15:.37):1;ctx.fill();ctx.globalAlpha=1;
  ctx.save();path();ctx.clip();
  ctx.fillStyle='rgba(20,12,6,'+(jewel?(rear?.015:.04):Math.max(.05,.24+face.rot[1]*.1-face.rot[2]*.17))+')';ctx.fillRect(0,0,size,size);
  if(jewel&&!rear){
   const luminous={red:['#ffe3decc','#ff4b749e','#f6285442'],green:['#d6fff1d0','#44ffb4b0','#10f49a3e'],purple:['#f7e2ffd0','#c779ffb0','#8b3bff47']}[key];
   const cx=p.reduce((sum,v)=>sum+v[0],0)/4,cy=p.reduce((sum,v)=>sum+v[1],0)/4;
   const width=Math.max(4,Math.min(Math.hypot(p[0][0]-p[1][0],p[0][1]-p[1][1]),Math.hypot(p[1][0]-p[2][0],p[1][1]-p[2][1])));
   const core=ctx.createRadialGradient(cx-width*.12,cy+width*.14,0,cx-width*.12,cy+width*.14,width*.48);
   core.addColorStop(0,luminous[0]);core.addColorStop(.18,luminous[1]);core.addColorStop(.57,luminous[2]);core.addColorStop(1,'#ffffff00');
   ctx.fillStyle=core;ctx.fillRect(0,0,size,size);
   const reflection=ctx.createLinearGradient(p[1][0],p[1][1],p[3][0],p[3][1]);
   const mint=key==='green';
   reflection.addColorStop(0,mint?'#e3fff477':'#fff2df77');reflection.addColorStop(.17,mint?'#b4ffd42a':'#ffd9d42a');reflection.addColorStop(.32,'#ffffff00');
   reflection.addColorStop(.64,'#ffffff00');reflection.addColorStop(.88,mint?'#59ffbf47':'#ff6d7f47');reflection.addColorStop(1,mint?'#28f898a0':'#f43650a0');
   ctx.fillStyle=reflection;ctx.fillRect(0,0,size,size);
  }
  ctx.globalAlpha=rear?.32:1;
  ctx.strokeStyle=key==='red'?'#ffd1cae0':key==='green'?'#b6ffe1da':key==='purple'?'#e6c9ffe0':'#fff7e674';ctx.lineWidth=jewel?(rear?1.2:2):1.25;path();ctx.stroke();
  ctx.globalAlpha=rear?.32:1;
  ctx.fillStyle=i===0?(look.one||(key==='gold'?'#a51f36':look.colors[2])):look.colors[2];
  for(const cell of menuPipCells[i]){
   const px=((cell-1)%3-1)*.42,py=(Math.floor((cell-1)/3)-1)*.42;
   ctx.beginPath();
   for(let j=0;j<10;j++){
    const t=j*Math.PI/5,L=view(map(px+Math.cos(t)*.135,py+Math.sin(t)*.135));
    if(j===0)ctx.moveTo(...L);else ctx.lineTo(...L);
   }
   ctx.closePath();ctx.fill();
  }
  ctx.restore();ctx.globalAlpha=1;
 }
}
function paintMenuDie(die,state,t){
 const pose=dicePose(state,t);
 if(state.held&&state.pose===pose)return;
 state.pose=pose;
 const surface=state.surface;
 if(surface?.ctx){
  try{
   const matrix=safeDieMatrix(pose);
   paintMenuCube(surface.ctx,matrix,state.key);
   surface.canvas.style.transform='translate(-50%,-50%)';
   surface.canvas.hidden=false;die.classList.add('lab-menu-die-rendered');return;
  }catch{surface.canvas.hidden=true;die.classList.remove('lab-menu-die-rendered');}
 }
 die.style.transform=pose;
}
function animateMenuDice(layer){
 let dice=[],atlas,readyToDraw=false;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,lastPaint=-Infinity;
 const canSpin=()=>layer.isConnected&&!layer.hidden&&(layer.tagName!=='DIALOG'||layer.open)&&!document.hidden&&!reduce.matches&&document.documentElement.dataset.labAnimations!=='off';
 function attachSurface(die,state){
  if(state.surface)return;
  const canvas=makePreviewDieCanvas();canvas.className='lab-menu-die-canvas';canvas.hidden=true;
  die.after(canvas);state.surface={canvas,ctx:canvas.getContext('2d')};
 }
 const afterPaint=()=>requestAnimationFrame(()=>setTimeout(()=>{readyToDraw=true;sync();},0));
 function draw(t){
  frame=0;
  if(!canSpin()||!readyToDraw)return;
  frame=requestAnimationFrame(draw);
  const dragging=dice.some(die=>menuDiceState.get(die)?.drag);
  if(!dragging&&t-lastPaint<25)return;
  lastPaint=t;
  if(atlas===undefined)atlas=getMenuAtlas();
  if(atlas){
   try{
    const jobs=dice.map(die=>{
     const state=menuDiceState.get(die);
     if(!state)return null;
     attachSurface(die,state);
     if(!state.surface?.ctx)return null;
     const pose=dicePose(state,t),matrix=safeDieMatrix(pose),lift=matrix.m42,look=diceLooks[state.key];
     matrix.m41=matrix.m42=matrix.m43=0;
     return {die,state,pose,lift,ctx:state.surface.ctx,matrix:matrix.toFloat32Array(),colors:state.key==='gold'?null:diceRGB[state.key],material:look.material,onePip:look.one?hexRGB(look.one):null};
    }).filter(Boolean);
    if(jobs.length===dice.length&&atlas(jobs)){
     for(const {die,state,pose,lift} of jobs){
      state.pose=pose;
      const canvas=state.surface.canvas;
      canvas.style.transform='translate(-50%,-50%) translateY('+lift+'px)';
      if(canvas.hidden)canvas.hidden=false;
      if(!die.classList.contains('lab-menu-die-rendered'))die.classList.add('lab-menu-die-rendered');
     }
     return;
    }
   }catch{}
   atlas=null;
  }
  for(const die of dice){
   const state=menuDiceState.get(die);
   if(state){
    try{attachSurface(die,state);paintMenuDie(die,state,t);}
    catch{if(state.surface)state.surface.canvas.hidden=true;state.surface=null;die.classList.remove('lab-menu-die-rendered');}
   }
  }
 }
 function sync(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;
  dice=[...layer.querySelectorAll('.lab-menu-die-pair .lab-css-die')];
  if(readyToDraw&&dice.length&&canSpin())frame=requestAnimationFrame(draw);
 }
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('pageshow',sync);
 reduce.addEventListener?.('change',sync);
 const observer=new MutationObserver(sync);
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-lab-animations']});
 observer.observe(layer,{attributes:true,attributeFilter:['hidden','open']});
 const grid=layer.querySelector('.lab-cosmetics-grid');
 if(grid)observer.observe(grid,{childList:true});
 afterPaint();
}
function bindDiceDrag(button,select){
 const dice=[...button.querySelectorAll('.lab-css-die')];
 const flip=Math.random()<.5?-1:1,states=dice.map((die,i)=>{
  const state={dir:i?-flip:flip,speed:39+Math.random()*20,axis:.65+Math.random()*.65,phase:Math.random()*7,epoch:performance.now(),
   base:'rotateX('+(-38+Math.random()*80)+'deg) rotateY('+(Math.random()*360)+'deg)',drag:null};
  state.key=button.dataset.look;
  menuDiceState.set(die,state);die.style.transform=dicePose(state,state.epoch);return state;
 });
 let lastX,lastY,matrices,samples,holdTimer,held=false,downAt;
 const holdMs=190;
 function grabStill(t){
  if(held)return;
  held=true;
  for(const state of states)state.held=dicePose(state,t);
 }
 bindLookDrag(button,{
  tap:select,
  start(e){
   // Pointer down must not touch epoch, glide, velocity or the painted pose.
   lastX=0;lastY=0;matrices=null;samples=[{x:0,y:0,t:e.timeStamp}];
   held=false;downAt=performance.now();
   clearTimeout(holdTimer);holdTimer=setTimeout(()=>grabStill(performance.now()),holdMs);
  },
  release(_e,cancelled,dragged){
   clearTimeout(holdTimer);
   if(dragged)return held;
   const now=performance.now();
   if(!cancelled&&!held&&now-downAt>=holdMs)grabStill(now);
   if(!held)return false;
   for(const state of states){
    state.base=state.held;state.held=null;state.epoch=now;state.glide={x:0,y:0};
   }
   held=false;
   return true;
  },
  move(x,y,e){
   clearTimeout(holdTimer);
   if(!matrices){
    const now=performance.now();
    matrices=states.map(state=>safeDieMatrix(dicePose(state,now)));
    for(const state of states)state.held=null;
   }
   samples.push({x,y,t:e.timeStamp});
   while(samples.length>2&&e.timeStamp-samples[0].t>105)samples.shift();
   const dx=x-lastX,dy=y-lastY;lastX=x;lastY=y;
   for(let i=0;i<dice.length;i++){
    const z=states[i].dir;
    const delta=new DOMMatrix().rotate(-dy*3.2*z,dx*3.2*z,dx*.32*z);
    matrices[i]=delta.multiply(matrices[i]);
    states[i].drag=matrices[i].toString();
    if(!menuAtlasRenderer||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.labAnimations==='off')paintMenuDie(dice[i],states[i],performance.now());
   }
  },
  end(_x,_y,cancelled,e){
   const noMotion=cancelled||matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.labAnimations==='off';
   const velocity=noMotion?{x:0,y:0}:releaseVelocity(samples,e.timeStamp);
   const now=performance.now();
   for(let i=0;i<dice.length;i++){
    const state=states[i];
    if(!state.drag)continue;
    state.base=state.drag;state.epoch=now;state.drag=null;state.glide=velocity;
    if(!menuAtlasRenderer||noMotion)paintMenuDie(dice[i],state,now);
   }
  }
 },true);
}

function randomThree(nodes,rng=Math.random){
 const pool=[...nodes];
 for(let i=0;i<Math.min(3,pool.length);i++){
  const j=i+Math.floor(rng()*(pool.length-i));[pool[i],pool[j]]=[pool[j],pool[i]];
 }
 return pool.slice(0,3);
}
function animateBoardLids(layer){
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let timer,active=[];
 const canAnimate=()=>layer.isConnected&&!layer.hidden&&!document.hidden&&!reduce.matches&&document.documentElement.dataset.labAnimations!=='off';
 function tick(){
  if(!canAnimate())return;
  active=randomThree([...layer.querySelectorAll('.lab-mini-board')].filter(art=>!art.dataset.closed&&!art.dataset.interacting&&!document.querySelector('.lab-board-detail[open]')).map(art=>art.querySelector('.lab-mini-left'))).map((lid,i)=>lid.animate?.([
   {transform:'rotateY(0deg)',offset:0,easing:'ease-in-out'},
   {transform:'rotateY(179deg)',offset:.36},
   {transform:'rotateY(179deg)',offset:.62,easing:'ease-in-out'},
   {transform:'rotateY(0deg)',offset:1}
  ],{duration:1570,delay:i*215})).filter(Boolean);
  timer=setTimeout(tick,4800+Math.random()*3600);
 }
 function sync(){
  clearTimeout(timer);active.forEach(animation=>animation.cancel());active=[];
  if(canAnimate())timer=setTimeout(tick,2600+Math.random()*2300);
 }
 document.addEventListener('visibilitychange',sync);window.addEventListener('pageshow',sync);
 reduce.addEventListener?.('change',sync);sync();
}
function makeAppearanceChoices(kind,fa,onSelect,family=null,onActivate=null){
 const collection=kind==='board'?boardLooks:diceLooks;
 const group=document.createElement('section');group.className='lab-look-group lab-look-'+kind;
 group.setAttribute('aria-label',kind==='board'?(localized('Board designs','طرح تخته')):(localized('Dice designs','طرح تاس')));
 const grid=document.createElement('div');grid.className='lab-look-options';
 for(const [id,look] of Object.entries(collection)){
  if(kind==='board'&&family&&look.family!==family)continue;
  const button=document.createElement('button');button.type='button';button.className='lab-look-choice';
  button.dataset.look=id;button.setAttribute('aria-label',fa?look.fa:look.en);
  const shell=document.createElement('span');shell.className='lab-choice-shell';
  const halo=document.createElement('span');halo.className='lab-choice-halo';halo.setAttribute('aria-hidden','true');
  const setSelected=(option,selected)=>{
   option.setAttribute('aria-pressed',String(selected));
   option.querySelector('.lab-choice-halo').hidden=!selected;
  };
  const select=event=>{
   const selected=kind==='dice'?chooseMenuDice(id):setAppearance(kind,id,true);
   for(const option of grid.children)setSelected(option,option.dataset.look===selected);
   onSelect?.(selected);
   onActivate?.(button,event);
  };
  if(kind==='board'){
   shell.innerHTML=makeMiniBoard(id,look);
   bindBoardFold(button,shell.firstElementChild,select);
  }else{
   look.colors.forEach((color,i)=>button.style.setProperty('--lab-dice-color-'+i,color));
   if(look.one)button.style.setProperty('--lab-dice-single-pip',look.one);
   shell.innerHTML='<span class="lab-menu-die-pair" aria-hidden="true">'+('<span class="lab-menu-die-slot">'+cssPreviewDie()+'</span>').repeat(2)+'</span>';
  }
  shell.append(halo);button.append(shell);
  if(kind==='dice')bindDiceDrag(button,select);
  grid.append(button);setSelected(button,id===appearance[kind]);
  button.addEventListener('click',select);
 }
 group.append(grid);return group;
}

function fullSizeCheckerSeats(left,right,yRatio=1,checkerRadius=iranianCheckerRadius) {
  const wood='var(--lab-board-color-9)',edge='var(--lab-board-color-10)',shade='var(--lab-board-color-8)';
  const colors=['url(#lab-gold)','url(#lab-red)'];
  return sharedCheckerRail(left,top,right-left,iranianSeatDepth,checkerRadius,false,wood,edge,shade,yRatio,pointLength,colors)+
    sharedCheckerRail(left,bottom,right-left,iranianSeatDepth,checkerRadius,true,wood,edge,shade,yRatio,pointLength,colors);
}

function drawField({playSurfaceOnly=false}={}) {
  const svg = document.createElementNS(ns, 'svg');
  svg.classList.add('lab-field');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  // Keep the original top corners; match both lower corners to the side panels.
  const x0=playSurfaceOnly?leftFieldEdge:leftTrayRailEdge, x1=playSurfaceOnly?rightFieldEdge:trayRailEdge, y0=playSurfaceOnly?top-12:17.5, y1=807.5, t=54, b=sideCorner;
  const boardOutline = `M${x0+t} ${y0}H${x1-t}A${t} ${t} 0 0 1 ${x1} ${y0+t}V${y1-b}A${b} ${b} 0 0 1 ${x1-b} ${y1}H${x0+b}A${b} ${b} 0 0 1 ${x0} ${y1-b}V${y0+t}A${t} ${t} 0 0 1 ${x0+t} ${y0}Z`;
  // Palette sampled from Nardino's own felt and points; texture has no stitched edges.
  const defs = `<defs>
    <linearGradient id="lab-felt" x1="0%" y1="0%" x2="0%" y2="100%" gradientUnits="objectBoundingBox"><stop style="stop-color:var(--lab-board-color-0,#0a1b39)"/><stop offset=".5" style="stop-color:var(--lab-board-color-1,#05132e)"/><stop offset="1" style="stop-color:var(--lab-board-color-2,#091934)"/></linearGradient>
    <linearGradient id="lab-gold" x2="0%" y2="100%"><stop style="stop-color:var(--lab-board-color-3,#b3935b)"/><stop offset="1" style="stop-color:var(--lab-board-color-4,#a58149)"/></linearGradient>
    <linearGradient id="lab-red" x2="0%" y2="100%"><stop style="stop-color:var(--lab-board-color-5,#650e17)"/><stop offset="1" style="stop-color:var(--lab-board-color-6,#41040b)"/></linearGradient>
    <linearGradient id="lab-tray-velvet" x2="0%" y2="100%"><stop style="stop-color:var(--lab-board-color-7,#641a20)"/><stop offset=".5" style="stop-color:var(--lab-tray-mid-tone,#661018)"/><stop offset="1" style="stop-color:var(--lab-board-color-8,#460911)"/></linearGradient>
    <linearGradient id="lab-tray-trim" x2="100%" y2="0%"><stop style="stop-color:var(--lab-board-color-9,#603121)"/><stop offset=".5" style="stop-color:var(--lab-board-color-10,#e0ab62)"/><stop offset="1" style="stop-color:var(--lab-board-color-11,#82482b)"/></linearGradient>
    <linearGradient id="lab-rim-gold" x1="0%" y1="0%" x2="0%" y2="100%"><stop style="stop-color:var(--lab-rim-1,#fff0b0)"/><stop offset=".22" style="stop-color:var(--lab-rim-2,#bd7b38)"/><stop offset=".52" style="stop-color:var(--lab-rim-3,#f4cd7f)"/><stop offset=".78" style="stop-color:var(--lab-rim-4,#b57639)"/><stop offset="1" style="stop-color:var(--lab-rim-5,#ffde97)"/></linearGradient>
    <linearGradient id="lab-red-seam" x2="100%" y2="0%"><stop style="stop-color:var(--lab-seam-0,#6f2028)"/><stop offset=".49" style="stop-color:var(--lab-seam-1,#2e0a11)"/><stop offset=".58" style="stop-color:var(--lab-seam-1,#350c12)"/><stop offset="1" style="stop-color:var(--lab-seam-2,#9a3c42)"/></linearGradient>
    <clipPath id="lab-main-clip"><path d="${boardOutline}"/></clipPath>
    <filter id="lab-skin-grain"><feTurbulence type="fractalNoise" baseFrequency=".37 .47" numOctaves="3" seed="24" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    <filter id="lab-skin-mineral"><feTurbulence type="turbulence" baseFrequency=".021 .084" numOctaves="3" seed="8" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    <filter id="lab-skin-wood"><feTurbulence type="fractalNoise" baseFrequency=".016 .15" numOctaves="2" seed="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    <pattern id="lab-inlay-trim" width="24" height="25" patternUnits="userSpaceOnUse"><path d="M0 12.5 12 1l12 11.5L12 24Z" fill="none" stroke="#f1cb93" stroke-width="1.4"/><path d="M6 12.5 12 7l6 5.5L12 18Z" fill="#a97460"/></pattern>
    <filter id="lab-nap" x="0%" y="0%" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="14" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
  </defs>`;
  const divider = x => `<rect x="${x}" y="${top+1}" width="4" height="${bottom-top-1}" fill="url(#lab-tray-trim)"/>`;
  const velvet = (a,b) => `<rect x="${a}" y="${top+1}" width="${b-a}" height="${bottom-top-1}" fill="url(#lab-tray-velvet)"/>
    <rect x="${a}" y="${top+1}" width="${b-a}" height="${bottom-top-1}" filter="url(#lab-nap)" opacity=".26" style="mix-blend-mode:soft-light"/>`;
  // Keep the cube and bear-off wells attached to the two playing halves.
  const rail = velvet(leftTrayRailEdge,leftFieldEdge) + velvet(rightFieldEdge,trayRailEdge)
    + divider(leftTrayRailEdge-2) + divider(leftFieldEdge-2)
    + divider(rightFieldEdge-2) + divider(trayRailEdge-2);
  const bar = velvet(barLeft,barCenter) + velvet(barCenter,barRight)
    + divider(barLeft) + divider(barRight-4)
    + `<rect x="${barCenter-3}" y="${top+1}" width="6" height="${bottom-top-1}" fill="url(#lab-red-seam)"/>`;
  const foldedSeam=`<g class="lab-iranian-fold-hardware" aria-hidden="true">
    <rect x="${barLeft+2}" y="${top+2}" width="${leafWidth-4}" height="${bottom-top-4}" rx="2" fill="var(--lab-board-color-9)" stroke="var(--lab-board-color-11)" stroke-width="1.75"/>
    <rect x="${barCenter+2}" y="${top+2}" width="${leafWidth-4}" height="${bottom-top-4}" rx="2" fill="var(--lab-board-color-9)" stroke="var(--lab-board-color-11)" stroke-width="1.75"/>
    <path d="M${barCenter-4} ${top+3}V${bottom-3}M${barCenter+4} ${top+3}V${bottom-3}" stroke="var(--lab-board-color-10)" opacity=".46" stroke-width="1.4"/>
    <path d="M${barCenter} ${top+2}V${bottom-2}" stroke="var(--lab-board-color-8)" stroke-width="3.2"/>
    ${[top+100,bottom-100].map(y=>brassHingeWing(barCenter,y,'left')+brassHingeWing(barCenter,y,'right')).join('')}
  </g>`;
  const frameRect = (x,y,w,h,rx) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
  const boardShape = `<path d="${boardOutline}"/>`;
  const sideRects = !playSurfaceOnly && new URLSearchParams(location.search).get('controls') === 'framed'
    ? frameRect(rightMenuLeft,145,sideWidth,662.5,sideCorner) : '';
  const base = boardShape + sideRects;
  // Continue the perimeter’s bevel and gold across the bottom of the score header.
  const headerRule = playSurfaceOnly ? '' : `<path class="lab-header-rule" d="M${x0} ${top-3}H${x1}"/>`;
  const rim = `<g class="lab-rim-strokes" fill="none">
    <g class="lab-rim-under" stroke="#4a2217" stroke-width="8">${base}${headerRule}</g>
    <g class="lab-rim-material" stroke="url(#lab-rim-gold)" stroke-width="5.3">${base}${headerRule}</g>
    <g class="lab-rim-edge" stroke="#ffe3a5" stroke-opacity=".64" stroke-width="1.5">${base}${headerRule}</g>
  </g>`;
  svg.innerHTML = defs + `<defs><clipPath id="lab-velvet-clip">${base}</clipPath></defs>` + rim + `<g fill="url(#lab-tray-velvet)">${base}</g>
    <g clip-path="url(#lab-velvet-clip)"><g filter="url(#lab-nap)" opacity=".24" style="mix-blend-mode:soft-light">${base}</g></g>
    ${playSurfaceOnly?'':`<path style="fill:var(--lab-board-color-12,#101b31)" clip-path="url(#lab-main-clip)" d="M${leftTrayRailEdge} 17.5H${trayRailEdge}V90H${leftTrayRailEdge}Z"/>`}
    <g clip-path="url(#lab-main-clip)">` + (playSurfaceOnly?'':rail) + bar + introWood(barLeft+4,top+2,barRight-barLeft-8,bottom-top-4,{rail:true,live:true,opacity:.62}) + fields.map(([left,right]) => {
    const lane = widthOfLane([left,right]);
    let shapes = `<rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}" fill="url(#lab-felt)"/>`;
    shapes+=introWood(left,top,right-left,bottom-top,{live:true});
    const seats=fullSizeCheckerSeats(left,right);
    for (let i=0;i<6;i++) {
      const a=left+i*lane,b=a+lane,m=(a+b)/2;
      const up=i%2 ? 'lab-red' : 'lab-gold', down=i%2 ? 'lab-gold' : 'lab-red';
      shapes += `<polygon class="lab-modern-point" points="${a},${top} ${b},${top} ${m},${top+pointLength}" fill="url(#${up})"/>`;
      shapes += `<polygon class="lab-modern-point" points="${a},${bottom} ${b},${bottom} ${m},${bottom-pointLength}" fill="url(#${down})"/>`;

    }
    return shapes+'<g class="lab-walnut-lotus">'+flatAchaemenidLotus((left+right)/2,(top+bottom)/2,9.5,'var(--lab-board-color-3)')+'</g><g class="lab-inlay-medallion">'+flatInlayMedallion((left+right)/2,(top+bottom)/2,9.5,'var(--lab-board-color-3)')+'</g><g class="lab-beech-faravahar">'+flatBoardFaravahar((left+right)/2,(top+bottom)/2,(right-left)*.54)+'</g>' + '<g class="lab-checker-seats">'+seats+'</g>' + `<rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}" filter="url(#lab-nap)" opacity=".19" style="mix-blend-mode:soft-light"/>`;
  }).join('') + `<g aria-hidden="true">
    <rect class="lab-material lab-material-leather" x="${leftFieldEdge}" y="${top}" width="${rightFieldEdge-leftFieldEdge}" height="${bottom-top}" filter="url(#lab-skin-grain)"/>
    <rect class="lab-material lab-material-stone" x="${leftFieldEdge}" y="${top}" width="${rightFieldEdge-leftFieldEdge}" height="${bottom-top}" filter="url(#lab-skin-mineral)"/>
    <rect class="lab-material lab-material-wood" x="${leftFieldEdge}" y="${top}" width="${rightFieldEdge-leftFieldEdge}" height="${bottom-top}" filter="url(#lab-skin-wood)"/>
    <rect class="lab-material lab-material-inlay" x="${barCenter-12}" y="${top+8}" width="24" height="${bottom-top-16}" fill="url(#lab-inlay-trim)"/>
  </g>${foldedSeam}</g>`;
  // Use the physical disk that the game actually draws, not its nominal CSS width:
  // cached engines and the mobile viewport can otherwise make the wooden rim disappear.
  if (!playSurfaceOnly && typeof ResizeObserver === 'function') {
    let last='',pieces, mutation;
    const fit=()=>{
      const {width,height}=svg.getBoundingClientRect();
      if(!width||!height)return;
      const nextPieces=svg.parentElement?.querySelector('#pieces,#inspect-pieces');
      if(nextPieces!==pieces){
        mutation?.disconnect();pieces=nextPieces;
        if(pieces){mutation=new MutationObserver(fit);mutation.observe(pieces,{childList:true});}
      }
      const iranian=document.documentElement.dataset.labBoardFamily==='iranian';
      const disk=iranian?pieces?.querySelector('.checker:not(.checker-ghost)')?.getBoundingClientRect():null;
      const ratio=(width/W)/(height/H),radius=disk?.width?disk.width/(2*width/W):iranianCheckerRadius;
      const key=ratio.toFixed(3)+'/'+radius.toFixed(1);
      if(key===last)return;
      last=key;
      svg.querySelectorAll('.lab-checker-seats').forEach((seats,i)=>{
        const [left,right]=fields[i];
        seats.innerHTML=fullSizeCheckerSeats(left,right,ratio,radius);
      });
    };
    new ResizeObserver(fit).observe(svg);
    new MutationObserver(fit).observe(document.documentElement,{attributes:true,attributeFilter:['data-lab-board-family']});
  }
  return svg;
}


// Safari's visible height changes with its controls, independently of screen size.
const landscape = matchMedia('(orientation: landscape)');
const viewport = window.visualViewport;
function syncBoardHeight() {
  const root = document.documentElement;
  if (landscape.matches && viewport && Math.abs(viewport.scale - 1) < .01 && viewport.height > 0) {
    const iphone=/iPhone|iPod/i.test(navigator.userAgent)||navigator.platform==='iPhone';
    const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
    const width=viewport.width||innerWidth;
    const full=window.ndIPhoneFullscreenViewport?.();
    const heights=[innerHeight,root.clientHeight,viewport.height,...(full&&full.width>full.height?[full.height]:[])].filter(h=>h>0&&h<width);
    const height=iphone&&standalone&&window.parent===window&&heights.length?Math.max(...heights):viewport.height;
    root.style.setProperty('--lab-visible-height',Math.ceil(height)+'px');
  } else {
    root.style.removeProperty('--lab-visible-height');
  }
}
syncBoardHeight();
if(/iPhone|iPod/i.test(navigator.userAgent)||navigator.platform==='iPhone'){setTimeout(syncBoardHeight,200);setTimeout(syncBoardHeight,700);}
viewport?.addEventListener('resize', syncBoardHeight);
window.addEventListener('resize', syncBoardHeight);
window.addEventListener('nd-ios-viewport-fit',syncBoardHeight);
window.addEventListener('pageshow', syncBoardHeight);
landscape.addEventListener?.('change', syncBoardHeight);

// This is a hint, not an orientation lock or a layout rule.
function cameraOnRight({wide,mobile,iphone,left,right,legacyAngle,screenAngle}){
 if(!wide||!mobile)return false;
 if(Math.max(left,right)>=16&&Math.abs(left-right)>8)return right>left;
 // Notched iPhones can expose equal landscape insets at both ends.
 if(iphone&&Math.max(left,right)>=28)return Number.isFinite(legacyAngle)?legacyAngle===-90:screenAngle===270;
 return false;
}
function installReversePhoneHint(){
 const iphone=/iPhone/i.test(navigator.userAgent),mobile=iphone||/Android.*Mobile|Mobile.*Android/i.test(navigator.userAgent);
 if(!mobile)return;
 const probe=document.querySelector('#lab-edge-probe'),hint=document.querySelector('#lab-reverse-phone');
 if(!probe||!hint)return;
 let raf,settleCheck;
 function check(){
  const style=getComputedStyle(probe);
  hint.hidden=!cameraOnRight({wide:landscape.matches,mobile,iphone,left:parseFloat(style.paddingLeft)||0,
   right:parseFloat(style.paddingRight)||0,legacyAngle:window.orientation,screenAngle:screen.orientation?.angle});
 }
 function queue(){
  cancelAnimationFrame(raf);clearTimeout(settleCheck);
  raf=requestAnimationFrame(check);settleCheck=setTimeout(check,230);
 }
 window.addEventListener('orientationchange',queue);
 window.addEventListener('resize',queue);
 window.addEventListener('pageshow',queue);
 viewport?.addEventListener('resize',queue);
 screen.orientation?.addEventListener?.('change',queue);
 landscape.addEventListener?.('change',queue);
 queue();
}

function installEndMatchDialog(board){
 const dialog=document.createElement('dialog');
 if(typeof dialog.showModal!=='function')return;
 const fa=document.documentElement.lang==='fa',text=(en,faText)=>fa?faText:en;
 dialog.id='lab-end-confirm';dialog.dir=fa?'rtl':'ltr';
 dialog.setAttribute('aria-labelledby','lab-end-title');
 dialog.setAttribute('aria-describedby','lab-end-detail');
 const badge=document.createElement('div');badge.className='lab-end-badge';badge.setAttribute('aria-hidden','true');
 badge.innerHTML='<svg viewBox="0 0 64 48" fill="none"><ellipse cx="23" cy="28" rx="13" ry="10" fill="#672139" stroke="#f1bd72" stroke-width="2"/><ellipse cx="23" cy="26" rx="11" ry="7" stroke="#dfa968"/><ellipse cx="40" cy="20" rx="13" ry="10" fill="#d6a456" stroke="#ffe6a4" stroke-width="2"/><ellipse cx="40" cy="18" rx="10" ry="6" stroke="#fff0c5"/></svg>';
 const title=document.createElement('h2');title.id='lab-end-title';title.textContent=text('End this match?','مسابقه رو می‌بندی؟');
 const detail=document.createElement('p');detail.id='lab-end-detail';
 detail.textContent=text("This counts as a loss. You can still review this game.",'این دست باخت حساب می‌شه. هنوز می‌تونی بازی رو مرور کنی.');
 const actions=document.createElement('div');actions.className='lab-end-actions';
 const keep=document.createElement('button');keep.type='button';keep.autofocus=true;keep.textContent=text('Keep Playing','ادامهٔ بازی');
 const end=document.createElement('button');end.type='button';end.className='lab-end-action';end.textContent=text('End Match','پایان مسابقه');
 keep.onclick=()=>dialog.close('keep');
 end.onclick=()=>dialog.close('end');
 actions.append(keep,end);dialog.append(badge,title,detail,actions);document.body.append(dialog);
 board.confirmPreviewEndMatch=()=>new Promise(resolve=>{
  if(dialog.open){resolve(false);return;}
  dialog.returnValue='';
  dialog.addEventListener('close',()=>{
   resolve(dialog.returnValue==='end');
   board.dispatchEvent(new Event('nardino-preview-end-dialog'));
  },{once:true});
  dialog.showModal();
  keep.focus();
  board.dispatchEvent(new Event('nardino-preview-end-dialog'));
 });
}
function makeAppearanceClose(fa){
 const button=document.createElement('button');
 button.type='button';button.className='lab-cosmetics-close';
 const label=localized('Close','بستن');
 button.setAttribute('aria-label',label);button.title=label;
 button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
 return button;
}
function bindAppearanceDismiss(dialog,button,close){
 let prior=null,outsideDown=false,closing=false;
 const request=()=>{if(!dialog.open||closing)return;closing=true;close();};
 const outside=event=>{
  if(event.target!==dialog)return false;
  const r=dialog.getBoundingClientRect();
  return event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom;
 };
 button.addEventListener('click',request);
 dialog.addEventListener('cancel',event=>{event.preventDefault();request();});
 dialog.addEventListener('pointerdown',event=>{outsideDown=event.isPrimary&&event.button===0&&outside(event);});
 dialog.addEventListener('pointercancel',()=>{outsideDown=false;});
 dialog.addEventListener('click',event=>{
  const dismiss=outsideDown&&outside(event);
  outsideDown=false;
  if(dismiss)request();
 });
 dialog.addEventListener('close',()=>{prior=null;outsideDown=false;closing=false;});
 return (item,event)=>{
  if(!event||(event.type!=='pointerup'&&!(event.detail>0))){prior=null;return;}
  const now=performance.now(),isDouble=prior?.item===item&&now-prior.at<=420;
  prior=isDouble?null:{item,at:now};
  if(isDouble)request();
 };
}
function openLiveAppearance(board,opener){
 const fa=document.documentElement.lang==='fa';
 const dialog=document.createElement('dialog');
 if(typeof dialog.showModal!=='function')return;
 dialog.className='lab-cosmetics-picker';
 const title=document.createElement('h2');title.id='lab-live-cosmetics-title';title.textContent=localized('Board & Dice','تخته و تاس');title.tabIndex=-1;title.autofocus=true;
 dialog.setAttribute('aria-labelledby',title.id);
 const grid=document.createElement('div');grid.className='lab-cosmetics-grid';
 const close=makeAppearanceClose(fa),activate=bindAppearanceDismiss(dialog,close,()=>dialog.close());
 grid.append(makeAppearanceChoices('board',fa,id=>{
  const url=new URL(location.href);url.searchParams.set('aiBoard',id);history.replaceState(history.state,'',url);
 },'modern',activate),makeAppearanceChoices('dice',fa,id=>{paintAppearance('dice',id);flushMenuDiceSelection();},null,activate));
 dialog.append(title,close,grid);document.body.append(dialog);
 dialog.addEventListener('close',()=>{flushMenuDiceSelection();dialog.remove();document.dispatchEvent(new Event('visibilitychange'));opener.focus();},{once:true});
 dialog.showModal();title.focus({preventScroll:true});
}
function installPreviewSettings(board,{cpu=false}={}){
  const root=document.documentElement;
  const read=k=>{try{return localStorage.getItem('nardino-preview-setting:'+k)!=='off';}catch{return true;}};
  const prefs={sound:read('sound'),animations:read('animations'),cube:read('cube')};
  const entrance=document.createElement('button');
  entrance.id='lab-settings-button';entrance.type='button';
  entrance.setAttribute('aria-controls','lab-settings-panel');entrance.setAttribute('aria-expanded','false');
  entrance.setAttribute('aria-label',root.lang==='fa'?'تنظیمات بازی':'Game Settings');
  entrance.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  const shade=document.createElement('div');shade.id='lab-settings-backdrop';shade.hidden=true;shade.setAttribute('aria-hidden','true');
  const panel=document.createElement('section');panel.id='lab-settings-panel';panel.hidden=true;
  panel.setAttribute('aria-labelledby','lab-settings-title');panel.setAttribute('role','region');
  const title=document.createElement('h2');title.id='lab-settings-title';title.textContent=root.lang==='fa'?'تنظیمات بازی':'Game Settings';panel.append(title);
  const endMatch=document.createElement('button');
  endMatch.id='lab-settings-end-match';endMatch.type='button';endMatch.className='lab-setting';
  endMatch.textContent=root.lang==='fa'?'پایان مسابقه':'End Match';
  endMatch.onclick=()=>board.previewAutomation?.endMatch();
  panel.append(endMatch);
  const appearanceButton=document.createElement('button');appearanceButton.type='button';appearanceButton.className='lab-setting';appearanceButton.textContent=root.lang==='fa'?'تخته و تاس':'Board & Dice';
  appearanceButton.onclick=()=>openLiveAppearance(board,appearanceButton);panel.append(appearanceButton);
  const friends=document.createElement('a');friends.className='lab-setting';
  friends.textContent=root.lang==='fa'?'فهرست دوستان':'Friends List';
  friends.href=new URL('./contacts.html?lang='+(root.lang==='fa'?'fa':'en'),location.href).href;
  if(!cpu)panel.append(friends);
  const controls=[];
  for(const [key,en,fa] of [['sound','Game Sound','صدای بازی'],['animations','Animations','انیمیشن‌ها']]){
    const button=document.createElement('button');button.type='button';button.className='lab-setting';button.setAttribute('role','switch');button.setAttribute('aria-label',root.lang==='fa'?fa:en);
    const label=document.createElement('span');label.textContent=root.lang==='fa'?fa:en;
    const state=document.createElement('span');state.className='lab-setting-state';state.setAttribute('aria-hidden','true');
    if(cpu)state.classList.add('lab-gold-switch');
    button.append(label,state);panel.append(button);controls.push({key,button,state});
    button.onclick=()=>{
      prefs[key]=!prefs[key];
      try{localStorage.setItem('nardino-preview-setting:'+key,prefs[key]?'on':'off');}catch{}
      sync();if(key==='animations')board.dispatchEvent(new Event('nardino-preview-motion'));
      else document.dispatchEvent(new Event('nardino-preview-sound'));
    };
  }
  const playSwitches=[['roll','Auto Roll','تاس خودکار']];
  if(!cpu)playSwitches.push(['cube','Double Cube','دابل کیوب']);
  for(const [key,en,fa] of playSwitches){
    const button=document.createElement('button');button.type='button';button.className='lab-setting';
    button.setAttribute('role','switch');button.setAttribute('aria-label',root.lang==='fa'?fa:en);
    const label=document.createElement('span');label.textContent=root.lang==='fa'?fa:en;
    const state=document.createElement('span');state.className='lab-setting-state';state.setAttribute('aria-hidden','true');
    button.append(label,state);state.classList.add('lab-gold-switch');panel.append(button);controls.push({key,button,state});
    button.onclick=()=>{
      if(key!=='cube'){board.previewAutomation?.toggle(key);return;}
      if(board.previewAutomation?.state().locked||board.previewAutomation?.state().canToggleCube===false)return;
      prefs.cube=!prefs.cube;
      try{localStorage.setItem('nardino-preview-setting:cube',prefs.cube?'on':'off');}catch{}
      sync();
    };
  }
  function sync(){
    const modes=board.previewAutomation?.state();
    endMatch.hidden=!modes?.canEnd;
    root.dataset.labGameSound=prefs.sound?'on':'off';root.dataset.labAnimations=prefs.animations?'on':'off';
    const cubeVisible=!cpu&&(modes?.canToggleCube===false?!!modes.cubeEnabled:prefs.cube)&&!modes?.locked;
    board.dataset.labCubeVisible=cubeVisible?'on':'off';
    for(const {key,button,state} of controls){
      const isMode=key==='roll'||key==='play',on=key==='cube'?cubeVisible:isMode?!!modes?.[key]:prefs[key],
        locked=(key==='cube'&&!!modes?.locked)||(key==='roll'&&!!(modes?.rollLocked??(cpu&&modes?.locked)));
      button.setAttribute('aria-checked',String(on));
      button.disabled=locked||(isMode&&!modes)||(key==='roll'&&!cpu&&modes?.canToggleRoll!==true)||(key==='cube'&&modes?.canToggleCube===false);
      if(state.classList.contains('lab-gold-switch')&&!locked){
       if(!state.children.length){state.textContent='';for(const name of ['Off','On']){const label=document.createElement('span');label.textContent=name;state.append(label);}}
      }else state.textContent=locked?(key==='roll'?(root.lang==='fa'?'اجباری در IRN':'IRN Required'):(root.lang==='fa'?'بدون کیوب در IRN':'Not in IRN')):(root.lang==='fa'?(on?'روشن':'خاموش'):(on?'On':'Off'));
      if(locked){
        const required=key==='cube'?(root.lang==='fa'?'دابل کیوب در سبک ایرانی وجود ندارد':'Double Cube unavailable in Traditional Iranian'):(root.lang==='fa'?'تاس خودکار، اجباری در سبک ایرانی':'Auto Roll, required in Traditional Iranian');
        button.setAttribute('aria-label',required);button.title=required;
      }else if(key==='roll'||key==='cube'){
        button.setAttribute('aria-label',key==='cube'?(root.lang==='fa'?'دابل کیوب':'Double Cube'):(root.lang==='fa'?'تاس خودکار':'Auto Roll'));
        button.removeAttribute('title');
      }
    }
  }
  function open(yes){
    panel.hidden=shade.hidden=!yes;entrance.setAttribute('aria-expanded',String(yes));sync();
    board.previewAutomation?.menuChanged();
    if(yes){const chat=board.querySelector('#quick-chat');if(chat)chat.hidden=true;controls[0]?.button.focus();}
    else entrance.focus();
  }
  board.previewCloseSettings=()=>{if(!panel.hidden)open(false);};
  entrance.onclick=()=>open(panel.hidden);shade.onclick=()=>open(false);
  board.addEventListener('keydown',event=>{if(!panel.hidden&&event.key==='Escape'){event.stopPropagation();open(false);}});
  board.addEventListener('nardino-preview-automation',sync);
  board.append(shade,panel,entrance);sync();
}

async function installSignedInAIPlayer(board){
 try{
  const {friendlySession}=await import('./backgammon-online/friendly-api.mjs?v=760');
  const api=await friendlySession();
  if(!api?.user?.id||!board.isConnected)return;
  const rows=await api.request('nardino_card_player_profiles?'+new URLSearchParams({
   select:'username,avatar_url',user_id:'eq.'+api.user.id,limit:'1'
  }));
  const profile=rows?.[0],frame=board.querySelector('#profile-left');
  if(!frame||!profile||!board.isConnected)return;
  const username=typeof profile.username==='string'?profile.username.trim():'';
  if(username){
   board.dataset.profileName=username;
   const label=board.querySelector('#name-left');
   if(label)label.textContent=username;
  }
  if(typeof profile.avatar_url==='string'&&profile.avatar_url.startsWith('https://')){
   const portrait=new Image();portrait.alt='';portrait.referrerPolicy='no-referrer';
   portrait.onload=()=>{if(frame.isConnected){frame.replaceChildren(portrait);frame.classList.add('has-photo');}};
   portrait.src=profile.avatar_url;
  }
 }catch{/* Guest art stays available offline or if the account has no photo. */}
}
const labAiMonogram='M23 23V75H37Z M63 23H77V75Z M23 23H33L77 75H67Z';
function installNardinoAIAvatar(board){
 const profile=board.querySelector('#profile-right'),portrait=profile?.querySelector('img');if(!portrait)return;
 const avatar='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="b"><stop stop-color="#143840"/><stop offset="1" stop-color="#071220"/></radialGradient></defs><rect width="100" height="100" fill="url(#b)"/></svg>';
 portrait.src='data:image/svg+xml,'+encodeURIComponent(avatar);
 const rain=document.createElementNS('http://www.w3.org/2000/svg','svg');
 rain.setAttribute('viewBox','0 0 100 100');rain.setAttribute('aria-hidden','true');rain.classList.add('lab-ai-rain');
 const spacing=[.64,1.51,2.31,1.08,.12,2.2,1.7,.35];
 const binaryPatterns=['01011','1010','00101','100110','10101','010110','11000','00101'];
 const lines=spacing.map((delay,column)=>{
  const x=6.2+12.5*column+(column%3-1)*.6,pattern=binaryPatterns[column],len=pattern.length,duration=((2.85+(column*3%8)*.19)/.85).toFixed(2);
  const glyphs=Array.from({length:len},(_,row)=>{
   const y=-(len-1-row)*(12.4+(column%3)*.46);
   const opacity=(.28+.72*(row/(len-1))**1.35).toFixed(2),head=row===len-1;
   return '<text x="'+x+'" y="'+y+'" opacity="'+opacity+'"'+(head?' class="lab-ai-rain-head"':'')+'>'+pattern[row]+'</text>';
  }).join('');
  return '<g class="lab-ai-rain-stream" style="--rain-time:'+duration+'s;--rain-delay:-'+delay+'s;--rain-rest:'+(22+(column*17)%86)+'px">'+glyphs+'</g>';
 }).join('');
 const traces='<g><path class="lab-ai-pcb-trace" d="M -4 24 H 12 L 23 35 H 36 L 45 44 H 51"/><path class="lab-ai-pcb-pulse" d="M -4 24 H 12 L 23 35 H 36 L 45 44 H 51" pathLength="100" style="--pcb-time:3.20s;--pcb-delay:-0.00s"/><circle class="lab-ai-pcb-node" cx="51" cy="44" r="1.55"/></g><g><path class="lab-ai-pcb-trace" d="M 14 5 V 14 L 24 24 H 44 L 54 34 H 69"/><path class="lab-ai-pcb-pulse" d="M 14 5 V 14 L 24 24 H 44 L 54 34 H 69" pathLength="100" style="--pcb-time:3.71s;--pcb-delay:-0.77s"/><circle class="lab-ai-pcb-node" cx="69" cy="34" r="1.55"/></g><g><path class="lab-ai-pcb-trace" d="M 103 19 H 87 L 74 32 V 47 L 62 59 H 49"/><path class="lab-ai-pcb-pulse" d="M 103 19 H 87 L 74 32 V 47 L 62 59 H 49" pathLength="100" style="--pcb-time:4.22s;--pcb-delay:-1.54s"/><circle class="lab-ai-pcb-node" cx="49" cy="59" r="1.55"/></g><g><path class="lab-ai-pcb-trace" d="M -3 66 H 14 L 28 52 H 39"/><path class="lab-ai-pcb-pulse" d="M -3 66 H 14 L 28 52 H 39" pathLength="100" style="--pcb-time:3.54s;--pcb-delay:-2.31s"/><circle class="lab-ai-pcb-node" cx="39" cy="52" r="1.55"/></g><g><path class="lab-ai-pcb-trace" d="M 18 100 V 86 L 30 74 H 45 L 54 65 H 69"/><path class="lab-ai-pcb-pulse" d="M 18 100 V 86 L 30 74 H 45 L 54 65 H 69" pathLength="100" style="--pcb-time:4.05s;--pcb-delay:-0.08s"/><circle class="lab-ai-pcb-node" cx="69" cy="65" r="1.55"/></g><g><path class="lab-ai-pcb-trace" d="M 101 66 H 86 L 78 74 V 82 L 63 97 V 103"/><path class="lab-ai-pcb-pulse" d="M 101 66 H 86 L 78 74 V 82 L 63 97 V 103" pathLength="100" style="--pcb-time:3.37s;--pcb-delay:-0.85s"/><circle class="lab-ai-pcb-node" cx="86" cy="66" r="1.55"/></g>';
 rain.innerHTML='<defs><clipPath id="lab-ai-rain-clip"><circle cx="50" cy="50" r="49"/></clipPath></defs><g clip-path="url(#lab-ai-rain-clip)">'+traces+lines+'</g>';
 profile.append(rain);
}
const entryCheckerPoints=Object.freeze([-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2]);
// Two complete, legal turns per player; this scene is only used behind the menus.
const landscapeMenuCheckerPoints=Object.freeze([-1,0,0,0,1,4,-1,3,0,1,1,-4,3,-1,0,0,-2,1,-4,0,0,-2,0,1]);
function drawEntryCheckers(board,look=appearance.board){
 const points=landscapeMenuCheckerPoints;
 const rows=[[13,14,15,16,17,18,19,20,21,22,23,24],[12,11,10,9,8,7,6,5,4,3,2,1]];
 const pieces=board.querySelector('#pieces');pieces.replaceChildren();
 rows.forEach((row,half)=>row.forEach((point,index)=>{
  const n=points[point-1],x=board.previewGeometry.centers[index];
  for(let rank=0;rank<Math.abs(n);rank++){
   const checker=document.createElement('span');checker.className='checker '+(n<0?'b':'w');
   checker.style.left=100*x/W+'%';checker.style.top=pointY(half,rank,look);
   checker.style.width=100*diameter*checkerVisualScale/W+'%';pieces.append(checker);
  }
 }));
}
function installPlayNowColors(title){
 const palettes=[
  ['#ff80ca','#d467ff'], // pink
  ['#bd8aff','#9154ff'], // purple
  ['#ff766e','#fb503d'], // red
  ['#fff08d','#ffc246'], // yellow
  ['#ffad69','#f77e44'], // orange
  ['#ea91ff','#ff75ab']  // purple and pink
 ];
 let previous=-1;
 const next=()=>{
  const count=previous<0?palettes.length:palettes.length-1;
  let pick=Math.floor(Math.random()*count);
  if(previous>=0&&pick>=previous)pick++;
  previous=pick;
  const [neon,halo]=palettes[pick];
  title.style.setProperty('--play-now-neon',neon);
  title.style.setProperty('--play-now-halo',halo);
 };
 return next;
}
function runEntryLights(title,button,chooseColor){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const random=(lo,hi)=>lo+Math.random()*(hi-lo);
 const lights=[
  {node:title,first:[150,480],bright:[800,1450],dim:[820,1750],on:false,timer:null},
  {node:button,first:[520,950],bright:[850,1550],dim:[691,1630],on:false,timer:null}
 ];
 const sync=()=>{
  const animate=!document.hidden&&!reduced.matches&&document.documentElement.dataset.labAnimations!=='off';
  for(const light of lights){
   clearTimeout(light.timer);light.on=false;light.node.dataset.bright='off';
   if(!animate)continue;
   const toggle=()=>{
    light.on=!light.on;
    if(light.on&&light.node===title)chooseColor();
    light.node.dataset.bright=light.on?'on':'off';
    light.timer=setTimeout(toggle,random(...(light.on?light.bright:light.dim)));
   };
   light.timer=setTimeout(toggle,random(...light.first));
  }
 };
 document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);sync();
 return ()=>{document.removeEventListener('visibilitychange',sync);reduced.removeEventListener('change',sync);for(const light of lights)clearTimeout(light.timer);};
}
function makeEntryMode(kind){
 const fa=document.documentElement.lang==='fa';
 const friend=kind==='friends',button=document.createElement('button');
 button.type='button';
 button.className='lab-entry-mode lab-entry-mode-'+kind;
 const label=document.createElement('span');
 if(friend){
  label.className='lab-quick-copy';
  const title=document.createElement('span');title.className='lab-quick-title';title.textContent=localized('Private Match','بازی خصوصی');
  const subtitle=document.createElement('span');subtitle.className='lab-quick-caption';subtitle.textContent=localized('Invite Friend','دعوت دوست');
  label.append(title,subtitle);
 }else{label.className='lab-quick-copy';const t=document.createElement('span');t.className='lab-quick-title';t.textContent=localized('Tournament','تورنومنت');const subtitle=document.createElement('span');subtitle.className='lab-quick-caption';subtitle.textContent=localized('Coming Soon','به‌زودی');label.append(t,subtitle);}
 if(!friend){
  const art=document.createElement('span');art.className='lab-entry-mode-icon lab-tourney-art';art.setAttribute('aria-hidden','true');
  const poster=document.createElement('img'),spin=document.createElement('img');
  for(const img of [poster,spin]){img.alt='';img.draggable=false;img.decoding='async';}
  poster.src=new URL('./menu-posters/tournament-cup-navy-medals-still-v651.webp',import.meta.url).href;
  spin.fetchPriority='low';art.append(poster,spin);button.append(label,art);return button;
 }
 const art=document.createElement('span');art.className='lab-entry-mode-icon lab-private-icon';art.setAttribute('aria-hidden','true');
 const handshake=document.createElement('img');handshake.alt='';handshake.draggable=false;handshake.decoding='async';
 handshake.src=new URL('./menu-posters/private-match-handshake-v446.webp',import.meta.url).href;
 art.append(handshake);button.append(label,art);return button;
}
function makePortraitBoardBacking(board){
 const art=document.createElement('div');art.className='lab-portrait-board-art';art.setAttribute('aria-hidden','true');
 boardLooks.original.colors.forEach((c,i)=>art.style.setProperty('--lab-board-color-'+i,c));
 art.style.setProperty('--lab-seam-0','#82482b');art.style.setProperty('--lab-seam-1','#460911');art.style.setProperty('--lab-seam-2','#603121');
 // Zoom both axes equally. The opening crops the sidelines, not the checkers.
 const rimGap=(diameter-checkerVisualDiameter)/2-4;
 const cropTop=top+rimGap,cropHeight=bottom-top-2*rimGap;
 art.style.setProperty('--portrait-cover-width',String(W/cropHeight));
 art.style.setProperty('--portrait-cover-height',String(H/cropHeight));
 art.style.setProperty('--portrait-cover-inset',String(cropTop/cropHeight));
 // Use the left field only. Keep the center bar out even on wider portrait screens.
 art.style.setProperty('--portrait-cover-focus',String((leftFieldEdge+(barLeft-leftFieldEdge)*.75)/W));
 art.style.setProperty('--portrait-cover-right',String((barLeft-8)/W));
 const canvas=document.createElement('div');canvas.className='lab-portrait-board-face';
 canvas.style.setProperty('--checker-size',(diameter/W*100)+'cqw');
 const svg=drawField({playSurfaceOnly:true});
 svg.innerHTML=svg.innerHTML.replace(/(id="|url\(#|href="#)(lab-)/g,'$1portrait-game-$2');
 canvas.append(svg);
 // A legal position reached after five turns per side from the normal start.
 const points=[-1,0,0,1,3,3,-1,2,0,2,0,-1,2,-1,-1,-2,-2,1,-3,1,0,-3,0,0];
 const rows=[[13,14,15,16,17,18,19,20,21,22,23,24],[12,11,10,9,8,7,6,5,4,3,2,1]];
 for(const [half,row] of rows.entries()){
  for(const [lane,point] of row.entries()){
   const count=points[point-1],color=count>0?'w':'b';
   for(let rank=0;rank<Math.abs(count);rank++){
    const piece=document.createElement('span');piece.className='lab-portrait-checker '+color;
    piece.style.left=100*board.previewGeometry.centers[lane]/W+'%';
    piece.style.top=pointY(Boolean(half),rank,'original');
    piece.style.width=100*checkerVisualDiameter/W+'%';
    canvas.append(piece);
   }
  }
 }
 art.append(canvas);
 const pair=document.createElementNS(ns,'svg');
 pair.classList.add('lab-portrait-board-dice');pair.setAttribute('viewBox','0 0 96 64');pair.setAttribute('aria-hidden','true');
 const [ivory,edge,ink]=diceLooks.classic.colors;
 const face=(x,y,angle,dots)=>'<g transform="translate('+x+' '+y+') rotate('+angle+' 17 17)">'
  +'<rect x="2" y="4" width="33" height="33" rx="7" fill="'+edge+'" opacity=".86"/>'
  +'<rect x="0.75" y="0.75" width="32.5" height="32.5" rx="6.5" fill="url(#lab-portrait-ivory)" stroke="'+edge+'" stroke-width="1"/>'
  +'<path d="M7 2.4h19" stroke="#fff9e7" stroke-width="1.2" opacity=".54" stroke-linecap="round"/>'
  +dots.map(([px,py])=>'<circle cx="'+px+'" cy="'+py+'" r="2.6" fill="'+ink+'"/>').join('')+'</g>';
 pair.innerHTML='<defs><linearGradient id="lab-portrait-ivory" x1="0" x2="0.84" y1="0" y2="1"><stop stop-color="'+ivory+'"/><stop offset="1" stop-color="'+edge+'"/></linearGradient></defs>'
  +face(12,17,-13,[[9,9],[25,9],[17,17],[9,25],[25,25]])
  +face(53,8,17,[[9,9],[17,17],[25,25]]);
 art.append(pair);
 return art;
}

function syncAIEntryHistory(history,launcher,setup,game=null,referrer=''){
 const state=history.state??{};
 if(!game){
  if(state.labPanelBack){history.replaceState(state,'',setup.href);return;}
  history.replaceState({...state,labPanelBack:false,labSubBack:false,labCosmetics:false},'',launcher.href);
  history.pushState({...state,labPanelBack:true,labSubBack:false},'',setup.href);
  return;
 }
 let cameFromSetup=false;
 try{
  const ref=new URL(referrer);
  cameFromSetup=ref.origin===setup.origin&&ref.pathname===setup.pathname&&ref.searchParams.get('panel')==='ai';
 }catch{}
 const insertParents=!state.labAISetupParent&&!cameFromSetup;
 if(insertParents){
  history.replaceState({...state,labPanelBack:false,labSubBack:false,labCosmetics:false},'',launcher.href);
  history.pushState({labPanelBack:true},'',setup.href);
 }
 history[insertParents?'pushState':'replaceState']({...state,labAISetupParent:true},'',game.href);
}

function showEntryMenu(board,openAI,publishedMenu){
 function showOriginalBoard(){paintAppearance('board','original');drawEntryCheckers(board,'original');}
 showOriginalBoard();
 const root=document.documentElement,fa=root.lang==='fa';
 if(new URLSearchParams(location.search).get('matte')==='sea')root.dataset.labMatte='sea';
 try{root.dataset.labAnimations=localStorage.getItem('nardino-preview-setting:animations')==='off'?'off':'on';}catch{}
 const old=[...board.children].filter(node=>!node.inert);
 for(const node of old)node.inert=true;
 const layer=document.createElement('div');layer.className='lab-entry';layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');
 layer.setAttribute('aria-labelledby','lab-entry-title');layer.tabIndex=-1;
 const card=document.createElement('section');card.className='lab-entry-card';
 const title=document.createElement('span');title.id='lab-entry-title';title.textContent=localized('Play Now','همین حالا بازی کن');const chooseColor=installPlayNowColors(title);
 const play=document.createElement('button');play.className='lab-entry-ai';play.type='button';
 const action=document.createElement('span');action.className='lab-entry-ai-action';
 const label=document.createElement('span');label.id='lab-entry-ai-label';label.textContent=localized('Play vs CPU','بازی با کامپیوتر');
 const aiCopy=document.createElement('span');aiCopy.className='lab-entry-ai-copy';aiCopy.append(title,label);action.append(aiCopy);play.append(action);play.setAttribute('aria-labelledby',title.id+' '+label.id);
 const badge=document.createElement('span');badge.className='lab-cpu-circuit-art';badge.setAttribute('aria-hidden','true');
 const cpuPoster=document.createElement('img');cpuPoster.className='lab-cpu-circuit-poster';cpuPoster.alt='';cpuPoster.decoding='async';cpuPoster.draggable=false;
 cpuPoster.src=new URL('./menu-posters/play-now-cpu-still.webp?v=329',import.meta.url).href;
 const cpuSpin=document.createElement('img');cpuSpin.className='lab-cpu-circuit-spin';cpuSpin.alt='';cpuSpin.decoding='async';cpuSpin.draggable=false;cpuSpin.fetchPriority='low';
 badge.append(cpuPoster,cpuSpin);
 action.append(badge);
 const error=document.createElement('p');error.className='lab-entry-error';error.hidden=true;error.setAttribute('role','status');
 const modes=document.createElement('div');modes.className='lab-entry-modes';
 // Keep the tournament assets and screen for a future release.
 const showTournament=true;
 const friends=makeEntryMode('friends'),tournaments=showTournament?makeEntryMode('tournaments'):null;
 modes.dataset.launcherCount=showTournament?'5':'4';
 const quick=document.createElement('button');quick.type='button';quick.className='lab-entry-mode lab-entry-mode-quick';
 const quickLabel=document.createElement('span');quickLabel.className='lab-quick-title';quickLabel.textContent=localized('Play Online','بازی آنلاین');
 const quickCaption=document.createElement('span');quickCaption.className='lab-quick-caption';quickCaption.textContent=localized('Find Opponent','پیدا کردن حریف');
 const quickCopy=document.createElement('span');quickCopy.className='lab-quick-copy';quickCopy.append(quickLabel,quickCaption);
 const quickMark=document.createElementNS(ns,'svg');
 quickMark.classList.add('lab-online-globe-still');
 quickMark.setAttribute('viewBox','0 0 64 64');quickMark.setAttribute('aria-hidden','true');
 quickMark.setAttribute('viewBox','0 0 72 72');
 const quickStill=document.createElementNS(ns,'image');
 quickStill.setAttribute('href',new URL('./menu-posters/play-online-globe-land-navy-still-v650.webp',import.meta.url).href);
 quickStill.setAttribute('width','72');quickStill.setAttribute('height','72');quickMark.append(quickStill);
 const quickGlobe=document.createElement('span');quickGlobe.className='lab-entry-mode-icon lab-online-globe';quickGlobe.setAttribute('aria-hidden','true');
 const quickSpin=document.createElement('img');quickSpin.className='lab-online-globe-spin';quickSpin.alt='';quickSpin.decoding='async';quickSpin.fetchPriority='low';quickSpin.draggable=false;
 quickGlobe.append(quickMark,quickSpin);
 // Golden network beacons in a separate surface layer, so the continents'
 // colors and original rotation remain untouched.
 const quickSpark=document.createElementNS(ns,'svg');
 quickSpark.classList.add('nd-globe-beacons');quickSpark.setAttribute('viewBox','0 0 72 72');quickSpark.setAttribute('aria-hidden','true');
 for(let i=0;i<2;i++){
  const g=document.createElementNS(ns,'g');g.classList.add('nd-globe-beacon');
  g.style.setProperty('--nd-beacon-delay',(i*2.1+.25)+'s');
  const halo=document.createElementNS(ns,'circle');halo.classList.add('nd-globe-halo');halo.setAttribute('r','2.8');halo.setAttribute('fill','none');halo.setAttribute('stroke','#ffc96c');halo.setAttribute('stroke-width','.85');
  const dot=document.createElementNS(ns,'circle');dot.setAttribute('r','1.25');dot.setAttribute('fill','#fff3c4');
  const move=()=>{
   const ang=Math.random()*Math.PI*2,rad=Math.sqrt(Math.random())*18;
   const x=32.5+Math.cos(ang)*rad,y=37.5+Math.sin(ang)*rad;
   for(const el of [halo,dot]){el.setAttribute('cx',x.toFixed(2));el.setAttribute('cy',y.toFixed(2));}
  };
  move();g.append(halo,dot);g.addEventListener('animationiteration',move);quickSpark.append(g);
 }
 quickGlobe.append(quickSpark);
 quick.append(quickCopy,quickGlobe);
 const launchers=[play,quick,friends];
 if(tournaments)launchers.push(tournaments);
 modes.append(...launchers);
 for(const button of launchers)button.addEventListener('contextmenu',event=>event.preventDefault());
 const desktopMac=(navigator.userAgentData?.platform==='macOS'||/Macintosh|MacIntel/.test(navigator.userAgent+' '+navigator.platform))&&(navigator.maxTouchPoints||0)<2;
 const iphone=/iPhone/.test(navigator.userAgent+' '+navigator.platform);
 if(iphone)document.documentElement.dataset.nardinoIphone='';
 if(desktopMac)document.documentElement.dataset.nardinoDesktopMac='';
 const androidPhone=/Android.*Mobile|Mobile.*Android/i.test(navigator.userAgent)||navigator.userAgentData?.platform==='Android'&&navigator.userAgentData.mobile===true;
 const launcherDice=(desktopMac||iphone||androidPhone)?document.createElement('span'):null;
 if(launcherDice){
  launcherDice.className='nd-section-dice '+(desktopMac?'nd-launcher-dice':iphone?'nd-launcher-dice-iphone':'nd-launcher-dice-android');
  launcherDice.setAttribute('aria-hidden','true');
 }
 if(desktopMac)card.append(launcherDice);
 card.append(modes,error);
 if(!desktopMac&&launcherDice)card.append(launcherDice);

 const layout=document.createElement('div');layout.className='lab-entry-layout lab-entry-first';
 const activeMatchReturn=document.createElement('button');activeMatchReturn.type='button';activeMatchReturn.className='lab-active-match-return';activeMatchReturn.hidden=true;
 activeMatchReturn.textContent=localized('Match in progress · Back to your match','مسابقه فعال است · برگشت به بازی');
 layout.append(card,activeMatchReturn);
 // The five-button phone home menu is a fixed composition. Disable only
 // two-finger zoom there, not single-finger die grabs or any other page.
 if(iphone||androidPhone){
  const menuZoomLocked=()=>layer.isConnected&&!layer.hidden&&!layout.hidden&&!layer.hasAttribute('data-lab-picker')&&!document.querySelector('dialog[open]');
  const guardMenuZoom=event=>{
   if(menuZoomLocked()&&event.cancelable&&(!event.touches||event.touches.length>1))event.preventDefault();
  };
  for(const type of ['gesturestart','gesturechange','touchmove']){
   document.addEventListener(type,guardMenuZoom,{capture:true,passive:false});
  }
 }

 const setup=document.createElement('div');setup.className='lab-entry-layout lab-appearance-step';setup.hidden=true;
 const setupCard=document.createElement('section');setupCard.className='lab-entry-card';
 const validKey=id=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id||'');
 const privateWait=createPrivateWait({fa,onCancel:leavePrivateWaiting,onConnect:(room,booking)=>{
  if(!validKey(room)||!validKey(booking))return;
  const match=new URL('./backgammon-online/match.html',location.href);
  flushMenuDiceSelection();setAppearance('board',appearance.board,true);
  match.search=new URLSearchParams({room,booking,appearance:'1',lang:document.documentElement.lang,v:'762'});
  location.assign(match.href);
 }});
 const setupActions=document.createElement('div');setupActions.className='lab-entry-modes';
 const aiSettings=makeAISettings(fa);aiSettings.form.hidden=true;
 const setupTitle=document.createElement('h2');setupTitle.textContent=localized('Board & Dice','تخته و تاس');
 const start=document.createElement('button');start.className='lab-entry-mode';start.type='button';
 const back=document.createElement('button');back.className='lab-entry-back';back.type='button';back.setAttribute('aria-label',localized('Back','بازگشت'));back.hidden=true;
 back.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 6-6 6 6 6m-6-6h12"/></svg>';

 const invite=makeFriendCreate({fa,active:()=>!setup.hidden&&selectedMode==='friend',onSignIn:()=>{
  const returnTo=new URL(location.href);returnTo.searchParams.set('friend','start');returnTo.searchParams.set('entry','1');
  const account=new URL('./account.html',location.href);account.searchParams.set('return',returnTo.pathname+returnTo.search);location.assign(account.href);
 },onCreated:(booking,failed,player,config)=>showInviteConfirmation(booking,true,{failed,player,config})});
 invite.form.hidden=true;
 setupActions.append(setupTitle,aiSettings.form,start);setupCard.append(setupActions,invite.form,privateWait.box);
 const sectionDice=document.createElement('span');sectionDice.className='nd-section-dice'+(desktopMac?' nd-mac-section-dice':iphone?' nd-iphone-section-dice':'');sectionDice.hidden=true;
 sectionDice.setAttribute('aria-hidden','true');
 if(desktopMac)setup.append(sectionDice);else if(!iphone)setupCard.prepend(sectionDice);
 setup.append(setupCard);
 // Lock pan on Create Room whenever the full form fits the available box.
 // Keep the short-screen / enlarged-text fallback and nested controls accessible.
 const roomFits=()=>{
  const active=!layer.hidden&&!setup.hidden&&setup.matches('.lab-invite-setup.lab-setup-compact:not(.lab-invite-confirm)');
  if(!active){setup.removeAttribute('data-room-fit-lock');return;}
  const form=invite.form;
  const roomRect=setup.getBoundingClientRect(),formRect=form.getBoundingClientRect();
  const fit=roomRect.height>0&&formRect.height>0&&formRect.height<=roomRect.height+2;
  if(fit&&setup.scrollTop)setup.scrollTop=0;
  setup.toggleAttribute('data-room-fit-lock',fit);
 };
 const roomFitWatch=new MutationObserver(roomFits);
 roomFitWatch.observe(setup,{attributes:true,attributeFilter:['hidden','class']});
 roomFitWatch.observe(layer,{attributes:true,attributeFilter:['hidden']});
 if(typeof ResizeObserver==='function'){
  const fitResize=new ResizeObserver(roomFits);fitResize.observe(setup);fitResize.observe(invite.form);
 }
 window.addEventListener('resize',roomFits,{passive:true});
 layer.addEventListener('touchmove',event=>{
  if(event.touches.length!==1||!setup.hasAttribute('data-room-fit-lock')||setup.hidden||!event.cancelable)return;
  if(document.querySelector('dialog[open]'))return;
  const target=event.target instanceof Element?event.target:null;
  if(target?.closest('input,textarea,select,[contenteditable],.nd-orbit-grab,#lab-entry-tools-menu,.lab-friend-setup-contact'))return;
  event.preventDefault();
 },{passive:false});

 const tournamentPage=document.createElement('section');tournamentPage.className='lab-tournament-placeholder';tournamentPage.setAttribute('aria-label',localized('Tournament','مسابقات'));tournamentPage.hidden=true;const tournamentComing=document.createElement('p');tournamentComing.textContent=localized('Coming Soon','به‌زودی');tournamentPage.append(tournamentComing);
 const comingDice=document.createElement('span');comingDice.className='nd-section-dice lab-coming-dice';comingDice.hidden=true;comingDice.setAttribute('aria-hidden','true');
 if(iphone)setup.append(sectionDice);
 let selectedMode='ai',choiceBoards,choiceDice,setupFamily;
 function chooseFamily(family){
  if(boardLooks[appearance.board]?.family!==family){
   let saved;try{saved=localStorage.getItem('nardino-preview-board:'+family);}catch{}
   setAppearance('board',boardLooks[saved]?.family===family?saved:family==='iranian'?'walnut':'original');
   drawEntryCheckers(board);
  }
 }
 function showAppearance(mode,family='modern'){
  root.toggleAttribute('data-nd-search-shell',mode==='quick');
  const restoreFocus=!!document.activeElement?.matches(':focus-visible');
  if(!privateWait.box.hidden)privateWait.stop();
  if(toolsOpen())toggleTools(false);
  selectedMode=mode;
  const comingSoon=mode==='tournament'||mode==='shop';
  tournamentPage.hidden=!comingSoon;comingDice.hidden=!comingSoon;
  layer.toggleAttribute('data-lab-tournament',comingSoon);
  if(comingSoon){
   tournamentPage.setAttribute('aria-label',mode==='shop'?localized('NARDINO Shop','فروشگاه ناردینو'):localized('Tournament','مسابقات'));
   layout.hidden=true;setup.hidden=true;credit.hidden=true;back.hidden=false;back.disabled=false;
   back.focus({preventScroll:true});return;
  }
  // Setup routes share the photographed backdrop. SVG board work belongs
  // to the board picker or to starting a game, never to a menu-frame swap.
  if(mode==='look'){
   readAppearance('board');if(family)chooseFamily(family);
   drawEntryCheckers(board);
  }
  if(mode==='look'&&(setupFamily!==family||!choiceBoards)){
   choiceBoards?.remove();
   choiceBoards=makeAppearanceChoices('board',fa,()=>drawEntryCheckers(board),family);
   setup.prepend(choiceBoards);
   setupFamily=family;
  }
  if(mode==='look'&&!choiceDice){choiceDice=makeAppearanceChoices('dice',fa);setup.append(choiceDice);}
  if(choiceBoards)choiceBoards.hidden=mode!=='look';if(choiceDice)choiceDice.hidden=mode!=='look';
  setup.classList.toggle('lab-setup-compact',mode!=='look');
  start.textContent=mode==='ai'?(localized('Start Game','شروع بازی')):
   mode==='quick'?(localized('Start Search','شروع جست‌وجو')):(localized('Continue','ادامه'));
  setupTitle.textContent=mode==='quick'?(localized('Quick Play','بازی سریع')):(localized('Board & Dice','تخته و تاس'));
  sectionDice.hidden=!['ai','quick','friend'].includes(mode);
  layout.hidden=true;setup.hidden=false;credit.hidden=true;
  const friendMode=mode==='friend';start.hidden=friendMode||mode==='quick';back.hidden=false;back.disabled=false;
  setup.classList.remove('lab-invite-confirm');setupActions.hidden=friendMode;invite.form.hidden=!friendMode;
   setupTitle.hidden=true;aiSettings.form.hidden=mode!=='ai';start.disabled=false;
  setup.classList.toggle('lab-inline-ai',mode==='ai');setup.classList.toggle('lab-invite-setup',friendMode);
  if(friendMode)invite.open();
  requestAnimationFrame(()=>setTimeout(()=>{
   if(setup.hidden||selectedMode!==mode)return;
   syncSetupAxis();
   if(restoreFocus&&(!document.activeElement||document.activeElement===document.body))
    (friendMode||start.hidden?back:start).focus({preventScroll:true});
  },0));
  if(mode==='look'&&!setup.dataset.animated){setup.dataset.animated='1';animateBoardLids(setup);animateMenuDice(setup);}
 }
 function leaveAppearance(){
  root.removeAttribute('data-nd-search-shell');
  const restoreFocus=!!document.activeElement?.matches(':focus-visible');
  setup.hidden=true;layout.hidden=false;tournamentPage.hidden=true;comingDice.hidden=true;layer.removeAttribute('data-lab-tournament');error.hidden=true;credit.hidden=true;back.hidden=true;queueMicrotask(refreshActiveMatchNotice);
  // The menu uses its own photograph; don't rebuild the offscreen board on Back.
  const focusTarget=selectedMode==='shop'?shopShortcut:selectedMode==='tournament'?tournaments:selectedMode==='quick'?quick:['look','friend'].includes(selectedMode)?friends:layer;
  requestAnimationFrame(()=>setTimeout(()=>{
   if(layout.hidden)return;
   syncSetupAxis();
   if(restoreFocus&&(!document.activeElement||document.activeElement===document.body))focusTarget?.focus({preventScroll:true});
   startBlink();
  },0));
  if(!privateWait.box.hidden)privateWait.stop();
 }
 const currentRoute=()=>new URL(location.href);
 function openLauncher(open){
  if(layer.isConnected&&!layout.hidden)open();
 }
 const selectedPanel=()=>{const p=currentRoute().searchParams.get('panel');return (['ai','quick','friend','shop'].includes(p)||(showTournament&&p==='tournament'))?p:null;};
 const step=()=>currentRoute().searchParams.get('sub');
 let confirmingBooking=null,quickSearchOpen=false;
 function goPanel(mode){
  const url=currentRoute();url.searchParams.set('panel',mode);url.searchParams.delete('sub');if(mode==='quick')url.searchParams.set('sub','search');
  if(selectedPanel()!==mode)history.pushState({...history.state,labPanelBack:true,labSubBack:false,labCosmetics:false},'',url);
  showAppearance(mode,mode==='friend'||mode==='tournament'||mode==='shop'?null:'modern');
 }
 function addStep(name){
  if(step()===name)return;
  const url=currentRoute();url.searchParams.set('sub',name);
  history.pushState({...history.state,labSubBack:true,labCosmetics:false},'',url);
 }
 function leavePrivateWaiting(){
  if(selectedPanel()!=='friend')return;
  const url=currentRoute(),state={...history.state},goBack=step()==='invite'&&state.labSubBack;
  url.searchParams.delete('sub');delete state.labPrivateBooking;delete state.labPrivateWait;state.labSubBack=false;confirmingBooking=null;
  history.replaceState(state,'',url);
  showAppearance('friend',null);
  if(goBack)history.back();
 }
 function showInviteConfirmation(booking,record=true,data={}){
  if(!validKey(booking))return;
  confirmingBooking=booking;const metadata=record?data:history.state?.labPrivateWait||{};
  if(record&&selectedPanel()==='friend'){
   addStep('invite');
   history.replaceState({...history.state,labPrivateBooking:booking,labPrivateWait:metadata},'',location.href);
  }
  invite.form.hidden=true;setupActions.hidden=true;back.hidden=true;
  setup.classList.add('lab-invite-confirm');sectionDice.hidden=true;
  privateWait.show({booking,...metadata});requestAnimationFrame(syncSetupAxis);
 }
 function backAfterPaint(){
  const from=location.href;
  leaveAppearance();
  requestAnimationFrame(()=>setTimeout(()=>{
   if(layer.isConnected&&!layout.hidden&&location.href===from)history.back();
  },0));
 }
 function returnToPreviousMenu(){
  if(toolsOpen())toggleTools(false);
  const p=selectedPanel();if(!p){if(!layout.hidden)openGameSelector();else leaveAppearance();return;}
  if(p==='quick'&&quickSearchOpen){quickFlow.cancel();return;}
  if(step()==='invite'||step()==='rooms'){
   if(history.state?.labSubBack){showAppearance('friend',null);history.back();return;}
   const url=currentRoute();url.searchParams.delete('sub');history.replaceState(history.state,'',url);showAppearance('friend',null);return;
  }
  if(history.state?.labPanelBack||history.state?.nardinoAISetupBack){backAfterPaint();return;}
  const url=currentRoute();url.searchParams.delete('panel');url.searchParams.delete('sub');url.searchParams.delete('friend');history.replaceState(history.state,'',url);leaveAppearance();
 }
 back.addEventListener('click',returnToPreviousMenu);
 function syncRoute(){
  back.disabled=false;
  if(history.state?.labCosmetics){openPicker(false);return;}else if(picker.open){closePicker();return;}
  const p=selectedPanel(),sub=step();
  if(quickSearchOpen&&!(p==='quick'&&sub==='search'))quickFlow.cancel();
  if(!p){if(layout.hidden)leaveAppearance();return;}
  if(((p==='tournament'||p==='shop')?tournamentPage.hidden:setup.hidden)||selectedMode!==p||(p==='friend'&&((setup.classList.contains('lab-invite-confirm')&&sub!=='invite'))))showAppearance(p,p==='friend'?null:'modern');
  if(p==='quick'&&!quickSearchOpen)beginDirectSearch();
  if(p==='friend'&&sub==='invite'&&!setup.classList.contains('lab-invite-confirm'))showInviteConfirmation(history.state?.labPrivateBooking||confirmingBooking,false);
 }
 window.addEventListener('popstate',syncRoute);
 // Use the same Back action for the visible button and menu-only gestures.
 bindMenuBack({
  layer,mac:desktopMac,isLandscape:()=>landscape.matches,
  safeLeft:()=>{const p=document.querySelector('#lab-edge-probe');return p?parseFloat(getComputedStyle(p).paddingLeft)||0:0;},
  canBack:()=>layer.isConnected&&!layer.hidden&&layout.hidden&&!back.hidden&&!back.disabled
   &&!picker.open&&!document.documentElement.hasAttribute('data-nd-intro'),
  goBack:returnToPreviousMenu
 });
 function protectedDestination(params){
  const u=new URL('./backgammon-board-lab.html',location.href);
  u.search=new URLSearchParams({entry:'1',menu:'1',lang:document.documentElement.lang,...params});
  return u;
 }
 let menuGateBusy=false;
 async function enterProtected(destination,onGranted){
  if(menuGateBusy)return;
  menuGateBusy=true;
  try{
   if(!storedSession()||!await boundedVerification()){location.assign(signInURL(destination).href);return;}
   await onGranted();
  }catch{
   error.textContent=localized('Could not verify your sign-in. Check your connection and try again.','ورود بررسی نشد. اینترنت رو چک کن و دوباره بزن.');
   error.hidden=false;
  }finally{menuGateBusy=false;}
 }
 // A match is considered resumable only when the server confirms it.
 async function lookupActiveMatch(token){
  const response=await fetch(authOrigin+'/rest/v1/rpc/nardino_online_match',{
   method:'POST',headers:{apikey:publicAuthKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',cache:'no-store'
  });
  if(!response.ok)throw new Error('Active match lookup unavailable');
  return response.json();
 }
 function activeBackgammon(active){return active?.kind==='backgammon'&&validKey(active.room);}
 async function openActiveMatch(active,token){
  const route=new URL('./backgammon-online/match.html',location.href);
  route.search=new URLSearchParams({room:active.room,appearance:'1',resume:'1',lang:document.documentElement.lang,v:'762'});
  const saved=window.nardinoMatchResume?.current?.();
  if(saved?.room===active.room)try{
   const savedRoute=new URL(saved.path,location.origin);
   if(savedRoute.searchParams.get('private')==='1'||savedRoute.searchParams.has('booking'))route.searchParams.set('private','1');
   if(validKey(savedRoute.searchParams.get('booking')))route.searchParams.set('booking',savedRoute.searchParams.get('booking'));
   if(savedRoute.searchParams.get('quick')==='1')route.searchParams.set('quick','1');
   if(validKey(savedRoute.searchParams.get('tournament')))route.searchParams.set('tournament',savedRoute.searchParams.get('tournament'));
  }catch{}
  try{
   const query=new URLSearchParams({select:'friendly_private,tournament_match_id,app_friendly,match_length',id:'eq.'+active.room,limit:'1'});
   const response=await fetch(authOrigin+'/rest/v1/nardino_lobby_rooms?'+query,{headers:{apikey:publicAuthKey,Authorization:'Bearer '+token},cache:'no-store'});
   if(response.ok){
    const info=(await response.json())?.[0];
    if(info?.friendly_private){route.searchParams.set('private','1');route.searchParams.delete('quick');}
    else if(validKey(info?.tournament_match_id)){route.searchParams.set('tournament',info.tournament_match_id);route.searchParams.delete('quick');route.searchParams.delete('private');}
    else if(info&&!info.app_friendly&&String(info.match_length).split(':')[0]==='1')route.searchParams.set('quick','1');
   }
  }catch{}
  location.assign(route.href);
 }
 async function reopenActiveBeforeNewMatch(onNoActive){
  const token=storedSession()?.session?.access_token;
  if(!token)throw new Error('Missing verified session');
  const active=await lookupActiveMatch(token);
  if(activeBackgammon(active)){await openActiveMatch(active,token);return;}
  if(active?.room){
   error.textContent=localized('Finish the existing active match before starting another.','اول مسابقهٔ فعال قبلی را تعیین تکلیف کن.');
   error.hidden=false;return;
  }
  openLauncher(onNoActive);
 }
 let activeNoticeBusy=false;
 function activeNoticeVisible(){return layer.isConnected&&!layer.hidden&&!layout.hidden&&!document.hidden&&!picker.open&&!toolsOpen()&&!selectedPanel()&&!root.hasAttribute('data-nd-intro');}
 async function refreshActiveMatchNotice(){
  if(!activeNoticeVisible()){activeMatchReturn.hidden=true;return;}
  const token=storedSession()?.session?.access_token;
  if(!token){activeMatchReturn.hidden=true;return;}
  if(activeNoticeBusy)return;activeNoticeBusy=true;
  try{
   const active=await lookupActiveMatch(token);
   activeMatchReturn.hidden=!(activeNoticeVisible()&&storedSession()?.session?.access_token===token&&activeBackgammon(active));
  }catch{activeMatchReturn.hidden=true;}finally{activeNoticeBusy=false;}
 }
 activeMatchReturn.addEventListener('click',()=>enterProtected(protectedDestination({}),async()=>{
  const token=storedSession()?.session?.access_token;
  const active=await lookupActiveMatch(token);
  if(activeBackgammon(active)){await openActiveMatch(active,token);return;}
  activeMatchReturn.hidden=true;
 }));
 friends.addEventListener('click',()=>enterProtected(protectedDestination({panel:'friend'}),()=>reopenActiveBeforeNewMatch(()=>goPanel('friend'))));
 quick.addEventListener('click',()=>enterProtected(protectedDestination({panel:'quick'}),()=>reopenActiveBeforeNewMatch(()=>{goPanel('quick');beginDirectSearch();})));
 tournaments?.addEventListener('click',()=>openLauncher(()=>goPanel('tournament')));
 const goQuick=document.createElement('button');
 function beginDirectSearch(){root.setAttribute('data-nd-search-shell','');if(quickSearchOpen)return;quickSearchOpen=true;setup.classList.add('lab-search-active');goQuick.click();}
 start.addEventListener('click',()=>{
  flushMenuDiceSelection();
  if(selectedMode==='quick'){
   addStep('search');quickSearchOpen=true;setup.classList.add('lab-search-active');
   goQuick.click();return;
  }
  if(selectedMode==='look'){finishAppearance();return;}
  if(selectedMode==='ai'&&guestHandFinished()){
   void enterProtected(protectedDestination({panel:'ai'}),()=>startCPU());return;
  }
  startCPU();
 });
 function startCPU(){
  start.disabled=true;
  try{readAppearance('board');chooseFamily('modern');openAI(aiSettings.settings());}catch{
   start.disabled=false;error.hidden=false;
   error.textContent=localized('The game could not open. Try again.','بازی باز نشد. دوباره امتحان کن.');
   leaveAppearance();error.hidden=false;
  }
 }
 function finishAppearance(){
  const params=new URLSearchParams(location.search);
  const kind=params.get('setup'),lang=document.documentElement.lang, booking=params.get('booking');
  let target;
  if(kind==='friend'){
   target=new URL('./backgammon-board-lab.html',location.href);
   target.search=new URLSearchParams({entry:'1',v:'197',friend:'start',lang});
  }else if(kind==='invite-claim'||kind==='invite-booking'){
   target=new URL('./board-preview-menu.html',location.href);
   target.search=new URLSearchParams(kind==='invite-claim'?{menu:'1',gameLink:'1',lang}:{menu:'1',gameInvite:booking,lang});
  }else{leaveAppearance();return;}
  try{location.assign(target.href);}catch{leaveAppearance();}
 }

 const credit=document.createElement('a');credit.className='lab-board-art-credit';
 credit.href='/NARDINO-BG/board-preview-art/credits.html';credit.target='_blank';credit.rel='noopener';
 credit.textContent=localized('Artwork sources','منبع طرح‌ها');
 credit.hidden=true;
 const makeMenuBrand=()=>{const logo=document.createElement('nardino-logo');logo.className='lab-menu-brand';logo.setAttribute('data-no-home-navigation','');return logo;};
 const menuBrand=makeMenuBrand();
 const menuTools=document.createElement('div');menuTools.className='lab-entry-tools';
 const menuToggle=document.createElement('button');menuToggle.type='button';menuToggle.className='lab-entry-hamburger';
 menuToggle.setAttribute('aria-label',localized('Settings','تنظیمات'));menuToggle.setAttribute('aria-controls','lab-entry-tools-menu');menuToggle.setAttribute('aria-expanded','false');
 menuToggle.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
 const toolsMenu=document.createElement('div');toolsMenu.id='lab-entry-tools-menu';toolsMenu.hidden=true;
 function makeToolsButton(label){
  const button=document.createElement('button');button.type='button';button.textContent=label;return button;
 }
 const mainMenu=makeToolsButton(localized('Main Menu','منوی اصلی'));
 const boardTool=makeToolsButton(localized('Board','تخته'));
 const diceTool=makeToolsButton(localized('Dice','تاس'));
 const learningTool=document.createElement('a');
 const learningURL=new URL('/NARDINO-BG/library.html',location.href);
 learningURL.searchParams.set('section','learning');learningURL.searchParams.set('v','780');
 learningURL.searchParams.set('group','backgammon');
 learningURL.searchParams.set('lang',document.documentElement.lang);
 learningTool.href=learningURL.href;
 learningTool.textContent=localized('Tutorials & Rules','آموزش‌ها و قوانین');
 learningTool.addEventListener('click',()=>toggleTools(false));
 const historyTool=document.createElement('a');
 const historyURL=new URL('./backgammon-history.html',location.href);
 historyURL.search=new URLSearchParams({lang:document.documentElement.lang,v:'784'});
 historyTool.href=historyURL.href;
 historyTool.textContent=localized('Match History','سابقهٔ بازی‌ها');
 historyTool.addEventListener('click',()=>toggleTools(false));
 const menuLink=(path,en,faText)=>{
  const a=document.createElement('a'),u=new URL(path,location.href);
  u.searchParams.set('lang',document.documentElement.lang);a.href=u.href;a.textContent=localized(en,faText);return a;
 };
 const shareTool=makeToolsButton(localized('Share','اشتراک‌گذاری'));
 const shareMenuIcon=document.createElement('span');shareMenuIcon.className='nd-menu-share-icon';shareMenuIcon.innerHTML=shareGlyph;shareTool.prepend(shareMenuIcon);
 shareTool.setAttribute('aria-haspopup','dialog');
 shareTool.addEventListener('click',()=>{if(layout.hidden)return;toggleTools(false);openMainShare({fa,restoreFocus:menuToggle});});
 const accountTool=menuLink('./account.html?v=780','Account','حساب کاربری');
 const accountTarget=new URL(accountTool.href);accountTarget.searchParams.set('return','/NARDINO-BG/backgammon-board-lab.html?entry=1&menu=1&v=455');accountTool.href=accountTarget.href;
 const language=makeMenuLanguagePanel({document,selected:document.documentElement.lang,onSelect:code=>{
  try{localStorage.setItem('nardino-language',code);localStorage.setItem('nardino_lang',code);}catch{}
  const u=new URL(location.href);u.searchParams.set('lang',code);location.replace(u.href);
 }});
 const languageSummary=language.querySelector('summary');
 language.addEventListener('toggle',()=>{
  if(!language.open||toolsMenu.hidden)return;
  requestAnimationFrame(()=>{
   if(!language.open||toolsMenu.hidden)return;
   toolsMenu.scrollTop=toolsMenu.scrollHeight;
   const menu=toolsMenu.getBoundingClientRect(),anchor=languageSummary.getBoundingClientRect();
   language.style.setProperty('--nd-language-space',Math.max(76,Math.floor(anchor.top-menu.top-7))+'px');
  });
 });
 const soundSettings=document.createElement('details');soundSettings.id='soundSettings';
 const soundHeading=document.createElement('summary');soundHeading.textContent=localized('Sounds','صداها');
 const soundBody=document.createElement('div');soundBody.className='sound-body';soundSettings.append(soundHeading,soundBody);
 soundSettings.addEventListener('toggle',()=>{
  if(!soundSettings.open)return;
  requestAnimationFrame(()=>{
   if(!soundSettings.open||toolsMenu.hidden)return;
   const padding=6, menu=toolsMenu.getBoundingClientRect(), header=soundHeading.getBoundingClientRect();
   toolsMenu.scrollTop+=header.top-menu.top-padding;
  });
 });
 const shopTool=menuLink('./backgammon-board-lab.html?entry=1&panel=shop','Shop','فروشگاه');
 const shopShortcut=shopTool.cloneNode(true);shopShortcut.className='lab-entry-mode lab-entry-mode-shop';
 const shopArt=document.createElement('span');shopArt.className='lab-entry-mode-icon lab-nardino-shop-art';shopArt.setAttribute('aria-hidden','true');
 const shopIcon=document.createElementNS(ns,'svg');shopIcon.setAttribute('viewBox','0 0 64 64');shopIcon.setAttribute('aria-hidden','true');
 shopIcon.innerHTML='<defs><linearGradient id="nd-menu-shop-front" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#354762"/><stop offset=".48" stop-color="#1b2d49"/><stop offset="1" stop-color="#0c192d"/></linearGradient><linearGradient id="nd-menu-shop-side" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#243751"/><stop offset="1" stop-color="#07111f"/></linearGradient><linearGradient id="nd-menu-shop-rope"><stop stop-color="#a36b26"/><stop offset=".4" stop-color="#f8df9e"/><stop offset="1" stop-color="#b67e35"/></linearGradient></defs><path d="M11 27 45 22 52 25 55 54 16 59 7 51Z" fill="url(#nd-menu-shop-side)" stroke="#d6ad63" stroke-width="1.5" stroke-linejoin="round"/><path d="M17 28C18 5 34 2 38 24" fill="none" stroke="#b7863e" stroke-width="2.6" stroke-linecap="round"/><path class="nd-shop-mouth" d="M11 27 45 22 52 25 17 31Z" fill="#060e19" stroke="#f2d18a" stroke-width="1.6" stroke-linejoin="round"/><g class="nd-shop-die"><image x="20.5" y="25" width="23" height="23" preserveAspectRatio="xMidYMid meet"/></g><g class="nd-shop-front"><path d="M17 30 52 25 56 58 17 62Z" fill="url(#nd-menu-shop-front)" stroke="#f3d497" stroke-width="1.6" stroke-linejoin="round"/><path d="M17 31 16 59 7 51 11 27Z" fill="url(#nd-menu-shop-side)" stroke="#ce9e56" stroke-width=".85" stroke-linejoin="round"/><path d="M23 35C24 11 42 7 45 32" fill="none" stroke="url(#nd-menu-shop-rope)" stroke-width="2.9" stroke-linecap="round"/><circle cx="23" cy="35" r="1.7" fill="#e6be78" stroke="#98652a" stroke-width=".7"/><circle cx="45" cy="32" r="1.7" fill="#e6be78" stroke="#98652a" stroke-width=".7"/></g>';
 // Show a different authentic three-face gold die pose every bag jump.
 const shopDie=shopIcon.querySelector('.nd-shop-die'),shopDieView=shopDie?.querySelector('image');
 const shopDiceFrames=[0,17,24,37,60,64,85,91];
 let shopDiceFrame=-1;
 const shopDiePictures=new Map();
 const changeShopDieFace=()=>{
  const choices=shopDiceFrames.filter(frame=>frame!==shopDiceFrame&&shopDiePictures.has(frame));
  if(!choices.length)return;
  shopDiceFrame=choices[Math.floor(Math.random()*choices.length)];
  const pic=shopDiePictures.get(shopDiceFrame);
  shopDieView?.setAttribute('href',pic);
  shopDieView?.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',pic);
 };
 // Crop the sprite in an offscreen canvas. Only individual die pictures ever
 // enter the visible SVG: CSS cannot accidentally expose the entire sheet.
 const shopAtlas=new Image();
 shopAtlas.onload=()=>{
  try{
   const w=shopAtlas.naturalWidth/12,h=shopAtlas.naturalHeight/8;
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d');if(!ctx||!w||!h)return;
   for(const frame of shopDiceFrames){
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(shopAtlas,(frame%12)*w,Math.floor(frame/12)*h,w,h,0,0,w,h);
    shopDiePictures.set(frame,canvas.toDataURL('image/png'));
   }
   changeShopDieFace();
  }catch{/* a missing image never reveals the full atlas */}
 };
 shopAtlas.src=new URL('./menu-posters/menu-logo-gold-orbit.webp?v=495',import.meta.url).href;
 shopDie?.addEventListener('animationiteration',changeShopDieFace);
 shopArt.append(shopIcon);
 const shopLabel=document.createElement('span');shopLabel.className='lab-quick-copy';const shopTitle=document.createElement('span');shopTitle.className='lab-quick-title';shopTitle.textContent=localized('NARDINO Shop','فروشگاه ناردینو');const shopCaption=document.createElement('span');shopCaption.className='lab-quick-caption';shopCaption.textContent=localized('Boards & Accessories','تخته‌ها و لوازم');shopLabel.append(shopTitle,shopCaption);
 shopShortcut.replaceChildren(shopLabel,shopArt);modes.append(shopShortcut);
 const bindTitle=(node,label=node)=>({node,title:text=>{label.textContent=text;}});
 const bindPair=(node,header,caption)=>({...bindTitle(node,header),subtitle:text=>{caption.textContent=text;}});
 const launcherBindings={'play-now':bindPair(play,title,label),'play-online':bindPair(quick,quickLabel,quickCaption),'private-match':bindPair(friends,friends.querySelector('.lab-quick-title'),friends.querySelector('.lab-quick-caption')),'shop-launcher':bindPair(shopShortcut,shopTitle,shopCaption)};
 if(tournaments)launcherBindings.tournament=bindPair(tournaments,tournaments.querySelector('.lab-quick-title'),tournaments.querySelector('.lab-quick-caption'));
 applyPublishedMenu(publishedMenu,'launcher',modes,launcherBindings,root.lang);
 modes.dataset.launcherCount=String(Object.values(launcherBindings).filter(x=>!x.node.hidden).length);
 mountWebInstall(modes,fa);
 const openComingShop=event=>{event.preventDefault();toggleTools(false);goPanel('shop');};shopTool.addEventListener('click',openComingShop);shopShortcut.addEventListener('click',openComingShop);
 const friendsTool=menuLink('./contacts.html?v=781','Friends','دوستان'),newsTool=menuLink('./news.html?v=780','News & Announcements','اخبار و اعلان‌ها'),feedbackTool=menuLink('./feedback.html?v=780','Feedback','بازخورد'),contactTool=menuLink('./contact.html?v=780','Contact Us','تماس با ما'),legalTool=menuLink('./legal.html?v=780','Legal & Policies','قوانین و سیاست‌ها');
 toolsMenu.append(mainMenu,accountTool,friendsTool,shopTool,boardTool,diceTool,historyTool,learningTool,newsTool,feedbackTool,contactTool,shareTool,legalTool,soundSettings,language);
 const toolsBindings={'main-menu':bindTitle(mainMenu),account:bindTitle(accountTool),friends:bindTitle(friendsTool),shop:bindTitle(shopTool),board:bindTitle(boardTool),dice:bindTitle(diceTool),history:bindTitle(historyTool),learning:bindTitle(learningTool),news:bindTitle(newsTool),feedback:bindTitle(feedbackTool),contact:bindTitle(contactTool),share:{node:shareTool,title:text=>{const label=[...shareTool.childNodes].find(n=>n.nodeType===Node.TEXT_NODE);if(label)label.nodeValue=text;}},legal:bindTitle(legalTool),sounds:bindTitle(soundSettings,soundHeading),language:bindTitle(language,language.querySelector('.lab-language-title'))};
 applyPublishedMenu(publishedMenu,'tools',toolsMenu,toolsBindings,root.lang);
 // Structural recovery remains outside managed display items when all launchers and Account are hidden.
 if(Object.values(launcherBindings).every(x=>x.node.hidden)&&accountTool.hidden){const recovery=accountTool.cloneNode(true);recovery.hidden=false;recovery.removeAttribute('data-menu-admin-hidden');recovery.textContent=localized('Account','حساب کاربری');recovery.dataset.menuRecovery='';toolsMenu.append(recovery);}
 const help=document.createElement('button');help.type='button';help.className='lab-entry-help';
 help.addEventListener('click',()=>{
  const view={ai:'daily',quick:'lobby',friend:'invitation',tournament:'tournament'}[selectedPanel()]||'menu';
  toggleTools(false);
  void import('./support-help.mjs?v=contact-alias-777').then(({openInlineHelp})=>openInlineHelp(help,view)).catch(()=>{});
 });
 contactTool.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();toggleTools(false);
  const view={ai:'daily',quick:'lobby',friend:'invitation',tournament:'tournament'}[selectedPanel()]||'menu';
  void import('./support-help.mjs?v=contact-alias-777').then(({openInlineHelp})=>{if(!openInlineHelp(help,view,{focusSupport:true}))location.assign(contactTool.href);}).catch(()=>location.assign(contactTool.href));
 });
 help.setAttribute('aria-label',localized('Help','راهنما'));help.title=localized('Help','راهنما');
 help.innerHTML='<img width="24" height="24" alt="" aria-hidden="true" style="pointer-events:none" src="'+new URL('nardino-help-gold-v5.svg',import.meta.url).href+'">';
 const shareShortcut=makeToolsButton(localized('Share','اشتراک‌گذاری'));
 shareShortcut.className='lab-entry-share';shareShortcut.innerHTML=shareGlyph;
 shareShortcut.setAttribute('aria-label',localized('Share','اشتراک‌گذاری'));
 shareShortcut.setAttribute('aria-haspopup','dialog');shareShortcut.title=localized('Share','اشتراک‌گذاری');
 shareShortcut.addEventListener('click',()=>{if(layout.hidden)return;toggleTools(false);openMainShare({fa,restoreFocus:shareShortcut});});
 const toolRow=document.createElement('div');toolRow.className='lab-entry-tool-row';toolRow.append(back,menuToggle,help,shareShortcut);
 menuTools.append(toolRow,toolsMenu);
 const picker=document.createElement('dialog');picker.hidden=true;picker.className='lab-cosmetics-picker';picker.setAttribute('aria-labelledby','lab-cosmetics-title');
 const pickerTitle=document.createElement('h2');pickerTitle.id='lab-cosmetics-title';pickerTitle.textContent=localized('Board & Dice','تخته و تاس');pickerTitle.tabIndex=-1;pickerTitle.autofocus=true;
 const pickerGrid=document.createElement('div');pickerGrid.className='lab-cosmetics-grid';
 const pickerClose=makeAppearanceClose(fa);const pickerHeader=document.createElement('header');pickerHeader.className='lab-cosmetics-brand-header';pickerHeader.append(pickerTitle);
 const activatePicker=bindAppearanceDismiss(picker,pickerClose,returnFromPicker);
 let boardDetail,pickerReturnTools=false;
 function closeBoardDetail(){
  if(!boardDetail)return;
  const detail=boardDetail;boardDetail=null;
  if(detail.open)detail.close();
  detail.remove();document.dispatchEvent(new Event('nardino-orbit-obstacles'));
 }
 function showBoardDetail(option){
  const id=option.dataset.look,look=boardLooks[id];
  if(!look||boardDetail?.open||!picker.open)return;
  const detail=document.createElement('dialog');detail.className='lab-board-detail';detail.dataset.look=id;
  if(typeof detail.showModal!=='function')return;
  const title=document.createElement('h2');title.id='lab-board-detail-title';title.textContent=fa?look.fa:look.en;
  detail.setAttribute('aria-labelledby',title.id);
  const close=makeAppearanceClose(fa);close.autofocus=true;
  const art=document.createElement('div');art.className='lab-board-detail-art';
  art.innerHTML=boardMiniFace(id,look,'left')+boardMiniFace(id,look,'right');
  function dismiss(){
   closeBoardDetail();
   if(picker.open&&option.isConnected)option.focus({preventScroll:true});
  }
  close.addEventListener('click',dismiss);
  detail.addEventListener('cancel',event=>{event.preventDefault();dismiss();});
  detail.append(title,close,art);document.body.append(detail);
  boardDetail=detail;detail.showModal();document.dispatchEvent(new Event('nardino-orbit-obstacles'));close.focus({preventScroll:true});
 }
 window.addEventListener('pagehide',closeBoardDetail);
 window.addEventListener('popstate',closeBoardDetail);
 picker.append(pickerHeader,pickerClose,pickerGrid);
 let closeToolsTimer=0,toolsMotionEnd=null;
 function clearToolsMotion(){
  clearTimeout(closeToolsTimer);
  if(toolsMotionEnd)toolsMenu.removeEventListener('animationend',toolsMotionEnd);
  toolsMotionEnd=null;
 }
 function settleToolsMotion(name,remaining,callback){
  const finish=()=>{clearToolsMotion();callback();};
  toolsMotionEnd=e=>{if(e.target===toolsMenu&&e.animationName===name)finish();};
  toolsMenu.addEventListener('animationend',toolsMotionEnd);
  // Wait for the actual last frame: the timer is only a safety net for interrupted browsers.
  closeToolsTimer=setTimeout(finish,remaining+80);
 }
 function toggleTools(open){
  clearToolsMotion();
  menuToggle.setAttribute('aria-expanded',String(open));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(open){
   shareTool.style.display=layout.hidden?'none':'';
   mainMenu.style.display=layout.hidden?'':'none';
   const remaining=reduced?0:prepareSettingsMotion(toolsMenu,true);
   toolsMenu.hidden=false;toolsMenu.inert=!reduced;delete toolsMenu.dataset.closing;
   layoutSettingsRows(toolsMenu);
   const activate=()=>{if(!toolsOpen())return;toolsMenu.inert=false;const target=[...toolsMenu.children].find(n=>!n.hidden&&n.style.display!=='none');(target?.querySelector('summary')||target||menuToggle).focus({preventScroll:true});};
   if(reduced||remaining===0)activate();else settleToolsMotion('nd-settings-unfold',remaining,activate);
   return;
  }
  toolsMenu.inert=true;
  if(toolsMenu.hidden||reduced){toolsMenu.hidden=true;delete toolsMenu.dataset.closing;return;}
  const remaining=prepareSettingsMotion(toolsMenu,false);
  toolsMenu.dataset.closing='true';
  settleToolsMotion('nd-settings-rollup',remaining,()=>{toolsMenu.hidden=true;delete toolsMenu.dataset.closing;});
 }
 const toolsOpen=()=>menuToggle.getAttribute('aria-expanded')==='true';
 const toolsEvents=new AbortController();
 const outsideTools=event=>{if(toolsOpen()&&!event.composedPath().includes(menuTools))toggleTools(false);};
 document.addEventListener('pointerdown',outsideTools,{capture:true,signal:toolsEvents.signal});
 document.addEventListener('click',outsideTools,{capture:true,signal:toolsEvents.signal});
 layer.addEventListener('keydown',event=>{if(event.key==='Escape'&&toolsOpen()){event.preventDefault();toggleTools(false);menuToggle.focus({preventScroll:true});}});
 toolsMenu.addEventListener('click',event=>{const control=event.target.closest('button,a');if(control&&!soundSettings.contains(control)&&!language.contains(control))toggleTools(false);});
 help.addEventListener('click',()=>toggleTools(false));
 const watchTools=new MutationObserver(()=>{if(!layer.isConnected){toolsEvents.abort();watchTools.disconnect();clearTimeout(closeToolsTimer);}});
 watchTools.observe(document.body,{childList:true});
 function closePicker(){
  closeBoardDetail();if(!picker.open)return;flushMenuDiceSelection();picker.close();picker.hidden=true;delete layer.dataset.labPicker;document.dispatchEvent(new Event('nardino-orbit-obstacles'));
  if(layout.hidden){paintAppearance('board',appearance.board);drawEntryCheckers(board);}else showOriginalBoard();
  layer.append(menuBrand);menuToggle.focus({preventScroll:true});
  const reopen=pickerReturnTools;pickerReturnTools=false;if(reopen)toggleTools(true);
 }
 function openPicker(record=true,section=record?'board':history.state?.labCosmeticsSection||'all'){
  if(picker.open||typeof picker.showModal!=='function')return;
  const family=layout.hidden&&['ai','quick'].includes(selectedMode)?'modern':null;
  readAppearance('board');if(family)chooseFamily(family);
  paintAppearance('board',appearance.board);drawEntryCheckers(board);
  const kind=section==='board'||section==='dice'?section:'all';
  pickerGrid.dataset.section=kind;pickerClose.hidden=false;pickerReturnTools=kind==='board'||kind==='dice';
  picker.dataset.cosmeticsKind=kind;
  picker.toggleAttribute('data-main-cosmetics-picker',kind==='dice'||(kind==='board'&&!layout.hidden));
  pickerTitle.textContent=kind==='board'?(localized('Board','تخته')):kind==='dice'?(localized('Dice','تاس')):(localized('Board & Dice','تخته و تاس'));
  const choices=[];
  if(kind!=='dice')choices.push(makeAppearanceChoices('board',fa,()=>drawEntryCheckers(board),family,activatePicker));
  if(kind!=='board')choices.push(makeAppearanceChoices('dice',fa,null,null,activatePicker));
  pickerGrid.replaceChildren(...choices);
  toggleTools(false);layer.dataset.labPicker='open';pickerHeader.prepend(menuBrand);picker.hidden=false;picker.showModal();document.dispatchEvent(new Event('nardino-orbit-obstacles'));pickerTitle.focus({preventScroll:true});
  if(!picker.dataset.animated){picker.dataset.animated='1';animateBoardLids(picker);animateMenuDice(picker);}
  else document.dispatchEvent(new Event('visibilitychange'));
  if(record)history.pushState({...history.state,labCosmetics:true,labCosmeticsSection:kind},'',location.href);
 }
 function returnFromPicker(){if(history.state?.labCosmetics)history.back();else closePicker();}
 menuToggle.onclick=()=>toggleTools(!toolsOpen());
 function openGameSelector(){
  toggleTools(false);
  flushMenuDiceSelection();
  if(!selectedPanel()&&!layout.hidden){layout.focus({preventScroll:true});return;}
  const target=new URL('./backgammon-board-lab.html',location.href);
  target.search=new URLSearchParams({entry:'1',menu:'1',v:'455',lang:document.documentElement.lang});
  location.assign(target.href);
 }
 mainMenu.onclick=openGameSelector;
 boardTool.onclick=()=>openPicker(true,'board');
 diceTool.onclick=()=>openPicker(true,'dice');
 function syncSetupAxis(){
  if(!landscape.matches||(!desktopMac&&!iphone)||!layer.isConnected)return;
  const field=board.getBoundingClientRect(),height=layer.clientHeight,overlay=layer.getBoundingClientRect();
  if(!field.height||!height)return;
  const fieldTop=Math.max(0,field.top-overlay.top+field.height*top/H);
  const fieldBottom=Math.min(height,field.top-overlay.top+field.height*bottom/H);
  if(fieldBottom<=fieldTop)return;
  // Use the actual visible board field, excluding its upper controls and the dice decoration.
  const center=Math.max(height*.42,Math.min(height*.58,(fieldTop+fieldBottom)/2));
  layer.style.setProperty('--lab-setup-axis',center.toFixed(1)+'px');
  if(iphone){
   const panelHeight=setup.hidden?modes.offsetHeight:setupCard.offsetHeight;
   const room=Math.max(28,2*(center-panelHeight/2-13));
   layer.style.setProperty('--lab-landscape-dice-room',room.toFixed(1)+'px');
  }
 }
 if(desktopMac||iphone)window.addEventListener('resize',()=>requestAnimationFrame(syncSetupAxis),{passive:true});
 if(typeof ResizeObserver==='function'&&(desktopMac||iphone)){
  const axisWatch=new ResizeObserver(syncSetupAxis);axisWatch.observe(setupCard);axisWatch.observe(modes);axisWatch.observe(board);
 }
 const sectionControls=new Map([[boardTool,'board'],[diceTool,'dice'],[help,'help'],[shareTool,'share'],[shareShortcut,'share'],[soundHeading,'sound'],[languageSummary,'language']]);
 let menuReplay=false;
 menuTools.addEventListener('click',event=>{
  if(menuReplay)return;
  const control=event.target.closest('a[href],button,summary');
  if(!control||control===accountTool||control===shopTool||control===mainMenu||control===back||control===menuToggle||control===help||control===contactTool)return;
  const section=sectionControls.get(control)||(control.matches('.site-notification-bell')?'notifications':null);
  if(!section&&!control.matches('a[href]'))return;
  event.preventDefault();event.stopImmediatePropagation();
  const dest=section?protectedDestination({guestSection:section}):control.href;
  void enterProtected(dest,()=>{
   if(control.matches('a[href]')){location.assign(control.href);return;}
   menuReplay=true;try{control.click();}finally{menuReplay=false;}
  });
 },true);
 layer.append(layout,setup,tournamentPage,comingDice,menuBrand,menuTools,picker,credit);document.body.append(layer);
 const resumeSection=incomingParams.get('guestSection');
 if(resumeSection&&protectedMenuRoute){
  const target=currentRoute();target.searchParams.delete('guestSection');history.replaceState(history.state,'',target);
  if(resumeSection!=='notifications')requestAnimationFrame(()=>{
   const controls={board:boardTool,dice:diceTool,help,share:shareShortcut,sound:soundHeading,language:languageSummary};
   if(!Object.hasOwn(controls,resumeSection))return;
   if(['sound','language'].includes(resumeSection))toggleTools(true);
   menuReplay=true;try{controls[resumeSection].click();}finally{menuReplay=false;}
  });
 }
 const notificationWelcome=document.createElement('aside');notificationWelcome.id='match-notification-welcome';notificationWelcome.hidden=true;layer.append(notificationWelcome);
 void import('./match-notification-onboarding.mjs?v=529').catch(()=>{});
 void import('./sound-menu.mjs?v=778').catch(()=>{});
 void import('./board-preview-notifications.mjs?v=759').then(({mountMenuNotifications})=>{mountMenuNotifications(toolRow,()=>layer.isConnected&&!layer.hidden&&!picker.open,{acceptLinks:true});if(location.hash==='#match-notification-settings'||resumeSection==='notifications'){menuReplay=true;try{toolRow.querySelector('.site-notification-bell')?.click();}finally{menuReplay=false;}}}).catch(()=>{});const mountMenuDice=()=>mountMenuOrbit([{slot:sectionDice,section:setup,isMain:false},{slot:comingDice,section:tournamentPage,isMain:false},...(launcherDice?[{slot:launcherDice,section:layout,isMain:true}]:[])]);
 if(document.documentElement.hasAttribute('data-nd-intro')){
  let mounted=false;
  const warm=()=>{if(mounted)return;mounted=true;mountMenuDice();};
  window.addEventListener('nardino-tap-accepted',warm,{once:true});
  window.addEventListener('nardino-menu-revealed',warm,{once:true});
 }else mountMenuDice();
 // Only decode the tiny pre-rendered globe while the Play Online tile is visible.
 const globeMotion=matchMedia('(prefers-reduced-motion: reduce)');
 const globeUrl=new URL('./menu-posters/play-online-globe-land-navy-v650.webp',import.meta.url).href;
 let globeTimer=0,globeFailed=false;
 const wantGlobe=()=>!document.documentElement.hasAttribute('data-nd-intro')&&layer.isConnected&&!layout.hidden&&!layer.hidden&&!document.hidden&&!globeMotion.matches&&document.documentElement.dataset.labAnimations!=='off';
 const refreshGlobe=()=>{
  clearTimeout(globeTimer);globeTimer=0;
  if(!layer.isConnected){globeWatch.disconnect();document.removeEventListener('visibilitychange',refreshGlobe);globeMotion.removeEventListener?.('change',refreshGlobe);}
  if(!wantGlobe()){
   // Preserve decoded art when changing panels; the hidden panel doesn't paint.
   if(layer.hidden||!layer.isConnected){quickGlobe.classList.remove('lab-online-globe-ready');quickSpin.removeAttribute('src');}return;
  }
  if(globeFailed)return;
  if(quickSpin.hasAttribute('src')){if(quickSpin.complete&&quickSpin.naturalWidth)quickGlobe.classList.add('lab-online-globe-ready');return;}
  globeTimer=setTimeout(()=>{if(wantGlobe())quickSpin.src=globeUrl;},650);
 };
 quickSpin.addEventListener('load',()=>{if(wantGlobe()&&quickSpin.naturalWidth)quickGlobe.classList.add('lab-online-globe-ready');});
 quickSpin.addEventListener('error',()=>{globeFailed=true;quickGlobe.classList.remove('lab-online-globe-ready');});
 const globeWatch=new MutationObserver(refreshGlobe);
 for(const node of [layer,layout])globeWatch.observe(node,{attributes:true,attributeFilter:['hidden']});
 globeWatch.observe(document.documentElement,{attributes:true,attributeFilter:['data-lab-animations']});
 globeWatch.observe(document.body,{childList:true});
 globeMotion.addEventListener?.('change',refreshGlobe);
 document.addEventListener('visibilitychange',refreshGlobe);window.addEventListener('nardino-menu-revealed',refreshGlobe,{once:true});refreshGlobe();
 // Let the menu paint and accept taps before non-essential art and WebGL work.
 const afterMenuPaint=(work,delay=0)=>requestAnimationFrame(()=>setTimeout(work,delay));
 // Prepare both compositions after first paint, not during a rotation.
 afterMenuPaint(()=>{
  if(!layer.isConnected)return;
  const portrait=makePortraitBoardBacking(board);
  const boardDice=portrait.querySelector('.lab-portrait-board-dice').cloneNode(true);
  boardDice.classList.replace('lab-portrait-board-dice','lab-landscape-board-dice');
  boardDice.querySelector('linearGradient').id='lab-landscape-ivory';
  for(const face of boardDice.querySelectorAll('[fill="url(#lab-portrait-ivory)"]'))face.setAttribute('fill','url(#lab-landscape-ivory)');
  board.querySelector('.lab-landscape-board-dice')?.remove();
  board.append(boardDice);if(!iphone)layer.before(portrait);syncSetupAxis();
 });
 bindMenuRotation(()=>layer.isConnected&&!layer.hidden,()=>{
  if(layer.scrollTop)layer.scrollTop=0;
  if(layer.scrollLeft)layer.scrollLeft=0;
 });
 // One pre-rendered alpha animation; no separate WebGL loop for the CPU tile.
 const cpuUrl=new URL('./menu-posters/play-now-cpu-loop-v352.webp',import.meta.url).href;
 const tourArt=tournaments?.querySelector('.lab-tourney-art'),tourSpin=tourArt?.lastElementChild;
 const tourUrl=new URL('./menu-posters/tournament-cup-navy-medals-loop-v651.webp',import.meta.url).href;
 let cpuTimer=0,cpuFailed=false,leaving=false,tourTimer=0,tourFailed=false;
 const refreshTour=()=>{
  if(!tourSpin)return;
  clearTimeout(tourTimer);
  if(!cpuVisible()){tourArt.classList.remove('is-spinning');tourSpin.removeAttribute('src');return;}
  if(!tourFailed&&!tourSpin.hasAttribute('src'))tourTimer=setTimeout(()=>{if(cpuVisible())tourSpin.src=tourUrl;},950);
 };
 tourSpin?.addEventListener('load',()=>{if(cpuVisible()&&tourSpin.naturalWidth)tourArt.classList.add('is-spinning');});
 tourSpin?.addEventListener('error',()=>{if(!tourSpin.hasAttribute('src'))return;tourFailed=true;tourArt.classList.remove('is-spinning');});
 const cpuVisible=()=>wantGlobe()&&!leaving;
 const refreshCpu=()=>{
  refreshTour();
  clearTimeout(cpuTimer);cpuTimer=0;
  if(!layer.isConnected){
   cpuWatch.disconnect();document.removeEventListener('visibilitychange',refreshCpu);
   globeMotion.removeEventListener?.('change',refreshCpu);
   window.removeEventListener('pagehide',stopCpu);window.removeEventListener('pageshow',resumeCpu);
  }
  if(!cpuVisible()){
   if(leaving||layer.hidden||!layer.isConnected){badge.classList.remove('lab-cpu-circuit-ready');cpuSpin.removeAttribute('src');}return;
  }
  if(cpuFailed)return;
  if(cpuSpin.hasAttribute('src')){if(cpuSpin.complete&&cpuSpin.naturalWidth)badge.classList.add('lab-cpu-circuit-ready');return;}
  cpuTimer=setTimeout(()=>{if(cpuVisible())cpuSpin.src=cpuUrl;},800);
 };
 const stopCpu=()=>{leaving=true;refreshCpu();};
 const resumeCpu=()=>{leaving=false;refreshCpu();};
 cpuSpin.addEventListener('load',()=>{if(cpuVisible()&&cpuSpin.naturalWidth)badge.classList.add('lab-cpu-circuit-ready');});
 cpuSpin.addEventListener('error',()=>{if(!cpuSpin.hasAttribute('src'))return;cpuFailed=true;badge.classList.remove('lab-cpu-circuit-ready');});
 const cpuWatch=new MutationObserver(refreshCpu);
 for(const node of [layer,layout])cpuWatch.observe(node,{attributes:true,attributeFilter:['hidden']});
 cpuWatch.observe(document.documentElement,{attributes:true,attributeFilter:['data-lab-animations']});
 cpuWatch.observe(document.body,{childList:true});
 globeMotion.addEventListener?.('change',refreshCpu);document.addEventListener('visibilitychange',refreshCpu);
 window.addEventListener('pagehide',stopCpu);window.addEventListener('pageshow',resumeCpu);window.addEventListener('nardino-menu-revealed',refreshCpu,{once:true});refreshCpu();
 window.addEventListener('pagehide',flushMenuDiceSelection);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flushMenuDiceSelection();});
 const startBlink=()=>{blinkOff??=runEntryLights(title,play,chooseColor);};
 let blinkOff;const stopBlink=()=>{blinkOff?.();blinkOff=null;};startBlink();layer.focus({preventScroll:true});
 const routeParams=new URLSearchParams(location.search),initialPanel=selectedPanel();
 if(initialPanel)showAppearance(initialPanel,initialPanel==='friend'?null:'modern');
 if(!initialPanel&&routeParams.get('share')==='1'&&!routeParams.has('friend')&&!routeParams.has('quick')&&!routeParams.has('look')){
  const clean=new URL(location.href);clean.searchParams.delete('share');history.replaceState(history.state,'',clean);
  openMainShare({fa,restoreFocus:menuToggle});
 }
 if(initialPanel==='friend'&&step()==='invite'&&validKey(history.state?.labPrivateBooking))showInviteConfirmation(history.state.labPrivateBooking,false);
 if(routeParams.get('quick')==='start'){
  if(initialPanel!=='quick')showAppearance('quick');
  const resume=currentRoute();resume.searchParams.set('panel','quick');resume.searchParams.set('sub','search');
  history.replaceState(history.state,'',resume);
  quickSearchOpen=true;setup.classList.add('lab-search-active');
 }
 const quickFlow=attachQuickPlay({modes:setupActions,button:goQuick,board,onStart:flushMenuDiceSelection,
  onClose:()=>{
   quickSearchOpen=false;setup.classList.remove('lab-search-active');
   if(selectedPanel()==='quick'){
    if(history.state?.labPanelBack){backAfterPaint();}
    else{const url=currentRoute();url.searchParams.delete('panel');url.searchParams.delete('sub');history.replaceState(history.state,'',url);leaveAppearance();}
   }
  }});
 if(initialPanel==='quick'&&routeParams.get('quick')!=='start')beginDirectSearch();
 if(routeParams.get('friend')==='start'&&!initialPanel)goPanel('friend');
 if(routeParams.get('look')==='choose')showAppearance('look',routeParams.get('all')==='1'?null:routeParams.get('rules')==='traditional'?'iranian':'modern');
 if(history.state?.labCosmetics)openPicker(false);

 layer.addEventListener('keydown',event=>{
  if(event.key!=='Tab'||picker.open)return;
  const controls=[...layer.querySelectorAll('button:not([disabled]),a[href],nardino-logo[tabindex]')].filter(node=>!node.closest('[hidden]'));
  const at=controls.indexOf(document.activeElement);
  if(at<0||(!event.shiftKey&&at===controls.length-1)||(event.shiftKey&&at===0)){
   event.preventDefault();(event.shiftKey?controls.at(-1):controls[0])?.focus({preventScroll:true});
  }
 });
 let menuVersionPending=false;
 function refreshMenuVersion(){
  if(menuVersionPending||document.hidden||selectedPanel()||picker.open||toolsOpen())return;
  menuVersionPending=true;
  const originalUrl=location.href,localVersion=document.querySelector('meta[name="board-preview-version"]')?.content;
  const probe=new URL(location.pathname,location.origin);
  probe.searchParams.set('menuVersionCheck',Date.now().toString(36));
  fetch(probe.href,{cache:'no-store',credentials:'omit'}).then(reply=>reply.ok?reply.text():'').then(html=>{
   const freshVersion=html.match(/<meta name="board-preview-version" content="(\d+)">/)?.[1];
   if(!freshVersion||!(Number(freshVersion)>Number(localVersion))||location.href!==originalUrl||selectedPanel()||picker.open||toolsOpen())return;
   const target=currentRoute();
   target.searchParams.set('v',freshVersion);
   target.searchParams.set('menuOpen',Date.now().toString(36));
   location.replace(target.href);
  }).catch(()=>{}).finally(()=>{menuVersionPending=false;});
 }
 const previewHost=location.hostname==='nardinobg.github.io';
 if(previewHost){
  refreshMenuVersion();
  document.addEventListener('visibilitychange',refreshMenuVersion);
  refreshActiveMatchNotice();
  document.addEventListener('visibilitychange',refreshActiveMatchNotice);
  window.addEventListener('pageshow',refreshActiveMatchNotice);
  window.addEventListener('nardino-menu-revealed',refreshActiveMatchNotice);
  const activeNoticeTimer=setInterval(()=>{
   if(!layer.isConnected){clearInterval(activeNoticeTimer);return;}
   void refreshActiveMatchNotice();
  },10000);
 }
 window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  refreshMenuVersion();
  stopBlink();play.disabled=false;start.disabled=false;back.disabled=false;error.hidden=true;
  if(selectedPanel())syncRoute();else {showOriginalBoard();stopBlink=runEntryLights(title,play,chooseColor);layer.focus({preventScroll:true});}
 });
 play.addEventListener('click',()=>{
  const open=()=>openLauncher(()=>goPanel('ai'));
  if(guestHandFinished())void enterProtected(protectedDestination({panel:'ai'}),open);
  else open();
 });
}

const incoming=new URL(location.href),incomingParams=incoming.searchParams;
const trialKey='nardino-guest-cpu-hand-completed';
const guestSnapshotKey='nardino-board-preview-match:guest-intl-v1';
const trialCookiePath=new URL('.',import.meta.url).pathname;
let guestTrialConsumed=false;
function guestHandFinished(){
 if(guestTrialConsumed)return true;
 try{if(document.cookie.split(';').some(value=>value.trim()===trialKey+'=1'))return true;}catch{}
 for(const area of ['localStorage','sessionStorage'])try{
  const storage=globalThis[area];
  if(storage.getItem(trialKey)==='1')return true;
  const snapshot=JSON.parse(storage.getItem(guestSnapshotKey)||'null');
  if(snapshot?.guestTrial===true&&snapshot.game?.phase==='finished'&&['w','b'].includes(snapshot.game.winner))return true;
 }catch{}
 return false;
}
function rememberGuestHandFinished(){
 guestTrialConsumed=true;
 try{localStorage.setItem(trialKey,'1');}catch{}
 try{sessionStorage.setItem(trialKey,'1');}catch{}
 try{document.cookie=trialKey+'=1; Path='+trialCookiePath+'; Max-Age=31536000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch{}
}
const protectedMenuRoute=
 (guestHandFinished()&&(incomingParams.get('panel')==='ai'||incomingParams.get('stage')==='ai'))||
 (incomingParams.has('stage')&&incomingParams.get('stage')!=='ai')||
 (incomingParams.has('panel')&&!['ai','shop','tournament'].includes(incomingParams.get('panel')))||
 ['quick','friend','look','setup','booking','room','gameInvite','gameLink','share','guestSection'].some(k=>incomingParams.has(k))||
 !!incoming.hash;
if(protectedMenuRoute){
 document.documentElement.dataset.nardinoProtectedRoute='';
 if(!await requireAccount())await new Promise(()=>{});
}
if(location.hostname==='nardinobg.github.io'&&'serviceWorker' in navigator&&!incomingParams.has('stage')){
 void navigator.serviceWorker.register(new URL('./sw.js',import.meta.url),{updateViaCache:'none'}).catch(()=>{});
}
const onlineStage=incomingParams.get('stage')==='online';
if(onlineStage&&location.hostname==='nardinobg.github.io'&&window.parent!==window){
 try{
  const outer=new URL(window.parent.location.href);
  const localVersion=Number(document.querySelector('meta[name="board-preview-version"]')?.content||0);
  const parentVersion=Number(window.parent.document.querySelector('meta[name="nardino-match-version"]')?.content||0);
  if(outer.origin===location.origin&&outer.pathname==='/NARDINO-BG/backgammon-online/match.html'&&localVersion>parentVersion){
   const key='nd-parent-refresh:'+outer.searchParams.get('room')+':'+localVersion;
   let attempted=outer.searchParams.get('v')===String(localVersion)&&!!outer.searchParams.get('_refresh');try{attempted=attempted||Number(sessionStorage.getItem(key)||0)>Date.now()-20000;}catch{}
   if(!attempted){
    try{sessionStorage.setItem(key,String(Date.now()));}catch{}
    outer.searchParams.set('v',String(localVersion));outer.searchParams.set('_refresh',Date.now().toString(36));
    window.parent.location.replace(outer.href);
    await new Promise(()=>{});
   }
  }
 }catch{}
}
const status = document.querySelector('#lab-status');
try {
  const root = '/NARDINO-BG/';
  let sourceText=await window.nardinoLabMenuSource;
  delete window.nardinoLabMenuSource;
  if(!sourceText){
   const response=await fetch(root+'backgammon-board.html?v=516',{credentials:'omit'});
   if(!response.ok)throw new Error('Board source unavailable');
   sourceText=await response.text();
  }
  // Import the real board's layout and styles without executing its portal/auth scripts.
  const source=document.createElement('template');
  source.innerHTML=sourceText;
  const templateBoard = source.content.querySelector('#board');
  const main = templateBoard?.closest('main');
  if (!main?.querySelector('#daily-level')) throw new Error('Board layout unavailable');
  const layout = document.querySelector('#lab-layout');
  const sheets = new Set(['board-rails.css','match-result.css','level-shield.css','checker-layout.css','backgammon-landscape.css','turn-cue.css']);
  for (const style of source.content.querySelectorAll('style,link[rel=stylesheet]')) {
     // The source board keeps its own account cover; don't import its document-wide mask.
     if(style.tagName==='STYLE'&&style.textContent.includes('#nd-access-cover')&&style.textContent.includes('data-nardino-access'))continue;
    if(style.tagName==='STYLE' || sheets.has(new URL(style.getAttribute('href'),document.baseURI).pathname.split('/').pop())){
      layout.before(style.cloneNode(true));
    }
  }
  const boardPage = main.cloneNode(true);
  boardPage.querySelectorAll('script,[id^=daily-auth],#daily-sign-in').forEach(node=>node.remove());
  boardPage.querySelectorAll('[data-daily-level]').forEach(button=>button.disabled=false);
  const matchLengthLabel = boardPage.querySelector('label[for="daily-target"]');
  matchLengthLabel.textContent = 'Match Length';
  matchLengthLabel.dataset.fa = 'طول مسابقه';
  boardPage.querySelectorAll('#daily-target option').forEach(option => {
    const points = option.value;
    if(points==='2'){option.remove();return;}
    option.value = points;
    option.textContent = points + (points==='1'?' point':' points');
    option.dataset.fa = Number(points).toLocaleString('fa-IR') + ' امتیاز';
  });
  const levelLabel = boardPage.querySelector('#daily-level .daily-level-options')?.previousElementSibling;
  if(levelLabel?.tagName==='LEGEND'){
    levelLabel.textContent = 'Game Level';
    levelLabel.dataset.fa = 'سطح بازی';
  }
  const speedLabel = boardPage.querySelector('label[for="daily-speed"]');
  speedLabel.textContent = 'Game Speed';
  speedLabel.dataset.fa = 'سرعت بازی';
  const slowSpeed = boardPage.querySelector('#daily-speed option[value="slow"]');
  slowSpeed.textContent = 'Slow';
  slowSpeed.dataset.fa = 'آهسته';
  const chooser = boardPage.querySelector('#daily-level');
  const headline = chooser.querySelector('#daily-level-title');
  headline.textContent = 'Game setup';
  headline.dataset.fa = 'تنظیمات بازی';
  headline.classList.add('lab-setup-sr-title');
  chooser.querySelector('#daily-opponent').remove();
  const styleLabel = chooser.querySelector('label[for="daily-style"]');
  styleLabel.textContent = 'Game Style';
  styleLabel.dataset.fa = 'سبک بازی';
  const styleSelect = chooser.querySelector('#daily-style');
  for(const option of [...styleSelect.options])if(option.value!=='modern')option.remove();
  styleSelect.value='modern';
  const styleSetting = styleLabel.closest('.daily-setting');
  const styleGroup = document.createElement('fieldset');
  styleGroup.className = 'lab-setup-choice lab-setup-style';
  const styleLegend = document.createElement('legend');
  styleLegend.textContent = styleLabel.textContent;
  styleLegend.dataset.fa = styleLabel.dataset.fa;
  const styleButtons = document.createElement('div');
  styleButtons.className = 'daily-level-options';
  for(const option of styleSelect.options){
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.dailyStyle = option.value;
    button.dataset.fa = option.value==='traditional'?'سنتی ایرانی':'بین‌المللی';
    button.textContent = option.value==='traditional'?'Traditional Iranian':'International';
    button.setAttribute('aria-pressed', String(option.selected));
    styleButtons.append(button);
  }
  styleGroup.append(styleLegend, styleButtons);
  styleSetting.hidden = true;
  styleSetting.before(styleGroup);
  chooser.querySelector('.auto-roll-row').hidden = true;

  const speedSelect = chooser.querySelector('#daily-speed');
  const speedSetting = speedLabel.closest('.daily-setting');
  const speedGroup = document.createElement('fieldset');
  speedGroup.className = 'lab-setup-choice lab-setup-speed';
  const speedLegend = document.createElement('legend');
  speedLegend.textContent = speedLabel.textContent;
  speedLegend.dataset.fa = speedLabel.dataset.fa;
  const speedButtons = document.createElement('div');
  speedButtons.className = 'daily-level-options';
  for(const option of speedSelect.options){
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.dailySpeed = option.value;
    button.dataset.fa = option.dataset.fa;
    button.textContent = option.textContent;
    button.setAttribute('aria-pressed', String(option.selected));
    speedButtons.append(button);
  }
  speedGroup.append(speedLegend, speedButtons);
  speedSetting.hidden = true;
  speedSetting.before(speedGroup);
  levelLabel.closest('fieldset').classList.add('lab-setup-choice');
  speedGroup.after(levelLabel.closest('fieldset'));
  const targetSelect=chooser.querySelector('#daily-target');
  targetSelect.value='1';
  matchLengthLabel.closest('.daily-setting').hidden=true;
  const start = document.createElement('button');
  start.id = 'lab-setup-start';
  start.type = 'button';
  start.textContent = 'Start Game';
  start.dataset.fa = 'شروع بازی';
  chooser.querySelector('section').append(start);
  const board = boardPage.querySelector('#board');
  board.previewBoardForStyle=applyBoardForStyle;
  board.previewSetReplayAppearance=setReplayAppearance;
  board.previewPaintRollingDie=paintRollingDie;
  board.previewInternationalOnly=!onlineStage;
  board.querySelectorAll('.lotus,.rail-well').forEach(node => node.remove());
  const rightWellCenter = (rightFieldEdge + trayRailEdge) / 2;
  board.style.setProperty('--lab-tray-center', 100 * rightWellCenter / W + '%');
  board.style.setProperty('--lab-control-center', 100 * (rightMenuLeft + sideWidth / 2) / W + '%');
  board.style.setProperty('--lab-profile-left', 100 * leftProfileCenter / W + '%');
  board.style.setProperty('--lab-profile-right', 100 * rightProfileCenter / W + '%');
  const avatarEnd = 'min(3.2598cqw,6.775cqh) + .6054cqw';
  board.style.setProperty('--lab-player-left', 'calc('+100 * leftProfileCenter / W+'% + '+avatarEnd+')');
  board.style.setProperty('--lab-player-right', 'calc('+100 * (W-rightProfileCenter) / W+'% + '+avatarEnd+')');
  board.style.setProperty('--lab-cube-center', 100 * (leftTrayRailEdge + 35) / W + '%');
  board.style.setProperty('--lab-field-left', 100 * leftFieldEdge / W + '%');
  board.style.setProperty('--lab-field-right', 100 * (W - rightFieldEdge) / W + '%');
  const leftDiceCenter = (leftFieldEdge + barLeft)/2, rightDiceCenter = (barRight + rightFieldEdge)/2;
  const openingWidth = (rightDiceCenter-leftDiceCenter)/.762;
  board.style.setProperty('--lab-score-center',100*barCenter/W+'%');
  board.style.setProperty('--lab-bank-center-y',100*(top+bottom)/(2*H)+'%');
  board.style.setProperty('--lab-dice-left',100*leftDiceCenter/W+'%');
  board.style.setProperty('--lab-dice-right',100*rightDiceCenter/W+'%');
  board.style.setProperty('--lab-dice-opening-left',100*(leftDiceCenter-.119*openingWidth)/W+'%');
  board.style.setProperty('--lab-dice-opening-width',100*openingWidth/W+'%');
  // The cube remains a visual preview when doubling is unavailable.
  installPreviewSettings(board,{cpu:!onlineStage});
  if(onlineStage){const end=board.querySelector('#lab-settings-end-match');if(end)end.hidden=true;}
  const flagPanel=board.querySelector('#flag-panel');
  const overlay=document.createElement('div');
  overlay.className='lab-resign-overlay';
  overlay.setAttribute('aria-hidden','true');
  flagPanel.before(overlay);
  flagPanel.setAttribute('role','dialog');
  flagPanel.setAttribute('aria-modal','true');
  flagPanel.setAttribute('aria-labelledby','flag-message');
  document.addEventListener('keydown',event=>{
    if(flagPanel.hidden)return;
    if(event.key==='Escape'){
      event.preventDefault();
      board.querySelector('#flag-cancel').click();
    }else if(event.key==='Tab'){
      const buttons=[...flagPanel.querySelectorAll('button')].filter(button=>!button.disabled&&!button.closest('[hidden]'));
      if(!buttons.length)return;
      const index=buttons.indexOf(document.activeElement);
      if(index<0||(!event.shiftKey&&index===buttons.length-1)||(event.shiftKey&&index===0)){
        event.preventDefault();
        buttons[event.shiftKey?buttons.length-1:0].focus();
      }
    }
  },true);
  const cube = board.querySelector('#cube');
  const cubeRail = document.createElement('div');
  cubeRail.className = 'lab-cube-rail';
  cubeRail.setAttribute('aria-hidden', 'true');
  cubeRail.innerHTML = '<div class="rail-well lab-cube-slot lab-cube-slot-top"></div><div class="rail-well lab-cube-slot lab-cube-slot-bottom"></div>';
  board.insertBefore(cubeRail, cube);
  const sampleCube = document.createElement('span');
  sampleCube.className = 'cube lab-cube-sample';
  sampleCube.setAttribute('aria-hidden', 'true');
  sampleCube.textContent = '2';
  cube.after(sampleCube);
  // Noto's actual frame-animated reactions, stored locally for portable deployment.
  const emojiCache = [];
  if(onlineStage&&reactionMotion.matches)for(const phrase of ['😂','😭','😠','😬','👏']){
    const img=new Image();img.src=reactionSource(phrase);emojiCache.push(img);
  }
  const credit=document.createElement('a');
  credit.className='lab-emoji-credit';credit.href=root+'backgammon-play/animated-emoji/notice.html';
  credit.textContent='Emoji: Noto · CC BY 4.0';
  credit.target='_blank';credit.rel='noopener';
  board.querySelector('#quick-chat').append(credit);
  // Keep both statuses immediately after their own pip counter in the preview header.
  for (const [side,selector] of [['white','.player-left'],['black','.player-right']]) {
    const reaction = board.querySelector('#chat-'+side);
    const row = board.querySelector(selector);
    if (!reaction || !row) continue;
    const slot = document.createElement('span');
    slot.className = 'lab-chat-slot';
    slot.append(reaction);
    row.append(slot);
    const bubble=onlineStage?document.createElement('span'):null;
    if(bubble){
      bubble.className='lab-speech-bubble speech-'+side;
      bubble.hidden=true;bubble.dir='auto';bubble.setAttribute('aria-hidden','true');
      board.append(bubble);
    }
    const art=document.createElement('span');
    art.className='lab-emoji-art';art.hidden=true;art.setAttribute('aria-hidden','true');
    slot.append(art);
    const fit = () => {
      const message = reaction.textContent.trim();
      if (!message || slot.clientWidth < 4 || slot.clientHeight < 4) return;
      reaction.dataset.chatKind = /\p{Extended_Pictographic}/u.test(message) ? 'emoji' : 'text';
      if(!art.hidden){
        art.style.setProperty('--lab-emoji-size',Math.floor(Math.min(slot.clientWidth-4,slot.clientHeight-3))+'px');
        return;
      }
      reaction.style.setProperty('--lab-chat-fit','30px');
      const bounds = {width:reaction.offsetWidth,height:reaction.offsetHeight};
      if (!bounds.width || !bounds.height) return;
      const size = Math.floor(300 * Math.min((slot.clientWidth - 4) / bounds.width,
        (slot.clientHeight - 3) / bounds.height)) / 10;
      reaction.style.setProperty('--lab-chat-fit',Math.max(1,size)+'px');
    };
    const showReaction = () => {
      art.classList.remove('lab-emoji-pop');art.hidden=true;art.replaceChildren();
      slot.classList.remove('lab-has-art');
      const message=reaction.textContent.trim(),src=reactionSource(message);
      const spoken=!!(bubble&&message&&!/\p{Extended_Pictographic}/u.test(message));
      slot.classList.toggle('lab-has-speech',spoken);
      if(bubble){
        bubble.hidden=!spoken;bubble.textContent=spoken?message:'';
        if(spoken){bubble.classList.remove('lab-speech-open');void bubble.offsetWidth;bubble.classList.add('lab-speech-open');}
      }
      if(!message||spoken)return;
      if(src&&reactionMotion.matches){
        const img=new Image();img.alt='';img.referrerPolicy='no-referrer';
        img.onerror=()=>{if(img.parentElement===art){
          art.hidden=true;art.classList.remove('lab-emoji-pop');slot.classList.remove('lab-has-art');fit();
        }};
        art.dataset.chatMood=message==='😡'||message==='😠'?'angry':'';
        art.append(img);
        img.src=src;
        slot.classList.add('lab-has-art');art.hidden=false;
        fit();void art.offsetWidth;art.classList.add('lab-emoji-pop');
      }else fit();
    };
    new MutationObserver(showReaction).observe(reaction,{childList:true,characterData:true,subtree:true});
    new ResizeObserver(fit).observe(slot);
    board.addEventListener('nardino-preview-motion',showReaction);
  }
  const undo = board.querySelector('#undo');
  const undoArrow = undo?.querySelector('svg path');
  if (undoArrow) {
    undoArrow.setAttribute('d', 'M9 5 4 10l5 5M4 10h9c4 0 7 2.1 7 5.4s-3 5.1-7 5.1H9');
  }
  // Add a real gold vector outline around each glyph, never around the hit area.
  for (const id of ['chat','undo','flag']) {
    const icon=board.querySelector('#'+id+' svg');
    if(!icon)continue;
    const outline=document.createElementNS(ns,'g');
    outline.setAttribute('class','lab-icon-outline');
    outline.setAttribute('stroke','#e9bd6b');
    outline.setAttribute('stroke-width','3.6');
    outline.setAttribute('fill','none');
    outline.setAttribute('stroke-linecap','round');
    outline.setAttribute('stroke-linejoin','round');
    for(const path of [...icon.querySelectorAll('path')]) outline.append(path.cloneNode(true));
    icon.prepend(outline);
  }
  const score=board.querySelector('#score');
  const matchInfo=document.createElement('span');matchInfo.id='lab-match-info';matchInfo.dir='auto';
  const scoreStack=document.createElement('span');scoreStack.className='lab-score-stack';
  score.replaceWith(scoreStack);scoreStack.append(matchInfo,score);
  board.dataset.profileName='Player';
  board.previewGeometry = Object.freeze({width:W,top,bottom,laneWidth,diameter,checkerVisualScale,pointLength,stackStep,barX:barCenter,inset:diameter/2+3,pointY,
    centers:fields.flatMap(field=>Array.from({length:6},(_,i)=>field[0]+(i+.5)*widthOfLane(field)))});
  board.style.setProperty('--checker-size', (diameter/W*100)+'cqw');
  board.previewReviewBackdrop=()=>{
    const image=drawField();
    image.innerHTML=image.innerHTML.replace(/(id="|url\(#)(lab-)/g,'$1review-$2');
    image.classList.add('lab-review-art');
    image.setAttribute('aria-hidden','true');
    return image;
  };
  const field = drawField();
  // Draw the perimeter above the original inner rails, including the bottom edge.
  const rimLayer = field.cloneNode(false);
  rimLayer.classList.replace('lab-field','lab-rim');
  rimLayer.append(field.querySelector('.lab-rim-strokes'));
  board.prepend(field,rimLayer);
  const avatar=document.createElement('img');
  avatar.alt='';avatar.src=root+'backgammon-play/preview-player.svg?v=5';
  board.querySelector('#profile-left').append(avatar);
  if(!onlineStage)installNardinoAIAvatar(board);
  if(document.documentElement.lang==='fa'){
   boardPage.querySelectorAll('[data-fa]').forEach(node=>{node.textContent=node.dataset.fa;});
   boardPage.querySelectorAll('[data-fa-aria-label]').forEach(node=>node.setAttribute('aria-label',node.dataset.faAriaLabel));
  }
  document.querySelector('main').replaceWith(boardPage);
  const route=new URL(location.href);
  const release=document.querySelector('meta[name="board-preview-version"]').content;
  const menu=new URL(route.pathname,route.origin);
  menu.searchParams.set('v',release);menu.searchParams.set('entry','1');
  for(const key of ['lang','controls','shape','quick','look','rules','room','setup','booking','friend','all','help-preview'])if(route.searchParams.has(key))menu.searchParams.set(key,route.searchParams.get(key));
  const aiLauncherRoute=new URL(menu);
  for(const key of ['panel','sub','friend','quick','look'])aiLauncherRoute.searchParams.delete(key);
  const aiSetupRoute=new URL(aiLauncherRoute);aiSetupRoute.searchParams.set('panel','ai');
  const playRoute=new URL(menu);playRoute.searchParams.set('stage','ai');
  board.previewMenuUrl=aiSetupRoute.href;
  board.previewExitUrl=aiLauncherRoute.href;
  if(onlineStage){
   document.documentElement.classList.add('lab-online-board','nardino-embedded-match');
   document.body.classList.add('backgammon-landscape-only');
   for(const id of ['daily-level','daily-settings','daily-new-game','result-reopen']){const node=boardPage.querySelector('#'+id);if(node)node.hidden=true;}
   // No CPU controller runs here: only the same freshly assembled board and appearance controls.
   await import(root+'backgammon-play/lab-online-adapter.mjs?v=758');
  }else if(route.searchParams.get('stage')==='ai'){
   const cpuChat=board.querySelector('#chat'),cpuChatPanel=board.querySelector('#quick-chat');
   cpuChat.hidden=true;cpuChat.disabled=true;cpuChat.inert=true;
   cpuChatPanel.hidden=true;cpuChatPanel.inert=true;
   // Menus work in portrait; the orientation guides belong to actual gameplay.
   document.body.classList.add('backgammon-landscape-only');
   const rotate=source.content.querySelector('.board-rotate-guide')?.cloneNode(true);
   if(rotate)document.body.prepend(rotate);
   installReversePhoneHint();
   const params=route.searchParams;
   if(params.get('aiStart')==='1'){
    const settings=normalizeAI({length:params.get('aiLength'),speed:params.get('aiSpeed'),level:params.get('aiLevel'),roll:params.get('aiRoll')});
    board.previewInlineAISettings=settings;
    const boardChoice=params.get('aiBoard');
    if(Object.hasOwn(boardLooks,boardChoice)&&boardLooks[boardChoice].family==='modern'){setAppearance('board',boardChoice);playRoute.searchParams.set('aiBoard',boardChoice);}
    for(const [key,value] of Object.entries({aiStart:'1',aiLength:settings.length,aiSpeed:settings.speed,aiLevel:settings.level,aiRoll:settings.roll?'1':'0'}))playRoute.searchParams.set(key,value);
   }
   installEndMatchDialog(board);
   void installSignedInAIPlayer(board);
   syncAIEntryHistory(history,aiLauncherRoute,aiSetupRoute,playRoute,document.referrer);
   board.previewReturnToSetup=()=>history.back();
   // A direct game link can have same-document menu parents. Reload only when leaving the game route.
   window.addEventListener('popstate',()=>{
    if(new URL(location.href).searchParams.get('stage')!=='ai')location.reload();
   });
   let signedCpu=document.documentElement.dataset.nardinoAccess==='granted';
   if(!signedCpu&&storedSession())try{signedCpu=!!await boundedVerification();}catch{}
   board.previewGuestMode=!signedCpu;
   if(!signedCpu){
    board.addEventListener('nardino-preview-cpu-hand-complete',()=>{
     rememberGuestHandFinished();
     board.dataset.guestHandComplete='';
     const next=board.querySelector('#result-again');
     if(next)next.textContent=document.documentElement.lang==='fa'?'ورود برای بازی بعدی':'Sign in to play again';
    },{once:true});
    board.previewGuestHandConsumed=guestHandFinished;
    board.previewGuardNewGame=()=>{
     if(!guestHandFinished()&&!board.hasAttribute('data-guest-hand-complete'))return false;
     location.assign(signInURL(aiSetupRoute).href);return true;
    };
   }
   await import(root+'backgammon-play/game-v16.js?v=758-analytics');
  }else{
   const panel=route.searchParams.get('panel');
   for(const key of ['menu','sub','gameInvite','gameLink','share'])if(route.searchParams.has(key))menu.searchParams.set(key,route.searchParams.get(key));
   if(route.hash==='#match-notification-settings'||new URLSearchParams(route.hash.slice(1)).has('opponent'))menu.hash=route.hash;
   if(['ai','quick','friend'].includes(panel))menu.searchParams.set('panel',panel);
   if(panel==='ai')syncAIEntryHistory(history,aiLauncherRoute,aiSetupRoute);
   else if(document.documentElement.hasAttribute('data-nd-intro'))window.addEventListener('nardino-menu-revealed',()=>history.replaceState(history.state,'',menu.href),{once:true});
   else history.replaceState(history.state,'',menu.href);
   const publishedMenu=await loadPublishedMenu({origin:authOrigin,key:publicAuthKey});
   showEntryMenu(board,settings=>{
    const target=new URL(playRoute);target.searchParams.set('aiBoard',appearance.board);
    for(const [key,value] of Object.entries({aiStart:'1',aiLength:settings.length,aiSpeed:settings.speed,aiLevel:settings.level,aiRoll:settings.roll?'1':'0'}))target.searchParams.set(key,value);
    location.assign(target.href);
   },publishedMenu);
  }
} catch (error) {
  status.dataset.labLoadError='';
  status.textContent = 'The board could not load. Reload this page to try again.';
  if(!status.isConnected)document.querySelector('main')?.replaceChildren(status);
  console.error(error);
}