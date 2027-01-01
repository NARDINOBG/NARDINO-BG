import {isAdminRoute,adminBackURL,adminBackLabel} from './admin-back.mjs?v=3';
export function toolbarIcon(button,markup){
 button.classList.add('nardino-toolbar-button');
 const frame=document.createElement('span');
 frame.className='nardino-toolbar-icon';
 frame.setAttribute('aria-hidden','true');
 const root=frame.attachShadow({mode:'open'});
 root.innerHTML='<style>svg{display:block;width:100%;height:100%;margin:0;transform-origin:50% 25%}</style>'+markup;
 button.append(frame);
 return root.querySelector('svg');
}
const style=document.createElement('style');
style.textContent=`
:root{
 --nardino-header-top:calc(10px + env(safe-area-inset-top,0px));
 --nardino-header-end:calc(12px + env(safe-area-inset-right,0px));
 --nardino-header-action-size:42px;
 --nardino-header-action-gap:8px;
 --nardino-header-language-gap:12px;
}

body button.nardino-toolbar-button{
 appearance:none;box-sizing:border-box;position:fixed;
 top:var(--nardino-header-top);right:var(--nardino-header-end);
 z-index:10000;width:var(--nardino-header-action-size);height:var(--nardino-header-action-size);min-width:var(--nardino-header-action-size);min-height:var(--nardino-header-action-size);
 margin:0;padding:0;border:1px solid #bb9257;border-radius:9px;
 background:#13233b;color:#ffdf96;cursor:pointer;touch-action:manipulation;
 transform:none;
}
body button.nardino-toolbar-button.site-notification-bell{right:calc(var(--nardino-header-end) + var(--nardino-header-action-size) + var(--nardino-header-action-gap));z-index:10001}
body button.nardino-toolbar-button.site-back-button{z-index:10002}
body button.nardino-toolbar-button.site-back-next-to-share{right:calc(var(--nardino-header-end) + var(--nardino-header-action-size) + var(--nardino-header-action-gap))}
body :is(select.language,[data-game-header] select){
 position:fixed;inset:auto;
 top:calc(var(--nardino-header-top) + var(--nardino-header-action-size) + var(--nardino-header-language-gap));
 right:var(--nardino-header-end);
 box-sizing:border-box;
 inline-size:calc(2 * var(--nardino-header-action-size) + var(--nardino-header-action-gap));
 min-inline-size:0;max-inline-size:none;margin:0;transform:none;z-index:9999;
}
body .language-label:has(>select.language)>span{
 position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;
}
body button.nardino-toolbar-button.board-toolbar-control{
 right:auto;bottom:auto;left:var(--board-control-x,10px);top:var(--board-control-y,80dvh);
 width:var(--board-control-size,24px);height:var(--board-control-size,24px);
 min-width:0;min-height:0;transform:translateX(-50%);
 border-radius:6px;background:linear-gradient(145deg,#742933,#47151f);z-index:32;
}
body button.nardino-toolbar-button.board-toolbar-control>.nardino-toolbar-icon{width:14px;height:14px;bottom:0}
body button.nardino-toolbar-button.board-toolbar-control .site-back-label{display:none}
.site-back-label{position:absolute;inset:auto 0 3px;text-align:center;color:inherit;font:600 9px/1.1 system-ui;pointer-events:none}
body button.nardino-toolbar-button>.nardino-toolbar-icon{
 position:absolute;inset:0;box-sizing:border-box;display:block;
 width:22px;height:22px;margin:auto;padding:0;border:0;
 transform:none;pointer-events:none;
}
`;
document.head.append(style);

const siteBase=new URL('./',import.meta.url);
const localPath=path=>path.startsWith(siteBase.pathname)?'/'+path.slice(siteBase.pathname.length):path;
const siteURL=path=>new URL(path.replace(/^\//,''),siteBase).href;
const home='/index.html?menu=1';
const parentPages={
 '/backgammon.html':home,
 '/in-person-tournaments.html':'/backgammon.html?menu=1',
 '/backgammon-board.html':'/backgammon.html',
 '/backgammon-history.html':'/backgammon.html?menu=1',
 '/backgammon-online/friendly.html':'/backgammon.html?menu=1',
 '/backgammon-online/friendly-room.html':'/backgammon-online/play.html?lobby=1&view=rooms',
 '/backgammon-online/play.html':'/backgammon.html?menu=1',
 '/backgammon-online/tournaments.html':'/backgammon.html?menu=1',
 '/backgammon-online/tournament-admin.html':'/backgammon-online/tournaments.html',
 '/backgammon-online/tournament-program-admin.html':'/backgammon-online/tournaments.html',
 '/backgammon-online/board-preview/':'/backgammon.html',
 '/backgammon-online/board-preview/index.html':'/backgammon.html',
 '/card-games.html':home,
 '/hokm.html':'/card-games.html','/shalam.html':'/card-games.html',
 '/blackjack.html':'/card-games.html','/poker.html':'/card-games.html',
 '/poker-table.html':'/poker.html','/poker-rules.html':'/poker.html',
 '/poker-training.html':'/poker.html','/poker-history.html':'/poker.html'
};
const matchPages={
 '/backgammon-online/match.html':'#matchPageBack',
 '/backgammon-online/watch.html':'#back',
 '/backgammon-online/join-pending.html':'#rooms',
 '/backgammon-board.html':'.board-back-to-rooms'
};
export function isBackgammonBoard(path=location.pathname){
 return ['/backgammon-board.html','/backgammon-online/match.html',
  '/backgammon-online/watch.html','/backgammon-online/board-preview/','/backgammon-online/board-preview/index.html'].includes(localPath(path));
}
export function isPlayingBackgammonBoard(path=location.pathname){
 return ['/backgammon-board.html','/backgammon-online/match.html','/backgammon-online/board-preview/','/backgammon-online/board-preview/index.html'].includes(localPath(path));
}
const boardControls=new Map();
let boardLayoutFrame=0,boardObserver;
function scheduleBoardControls(){
 if(!boardLayoutFrame)boardLayoutFrame=requestAnimationFrame(positionBoardControls);
}
function positionBoardControls(){
 boardLayoutFrame=0;
 const board=document.querySelector('#board');
 if(!board)return;
 const surface=board.classList.contains('board-frame')?(board.querySelector(':scope > svg')||board):board;
 const box=surface.getBoundingClientRect();
 if(!box.width||!box.height)return;
 const size=Math.round(Math.min(28,Math.max(18,box.height*.075)));
 const gap=3;
 for(const [kind,button] of boardControls){
  const cubeSide=kind==='back';
  const anchor=board.querySelector(cubeSide?'[data-cube-well-bottom],.rail-well.well-bottom':'[data-ui="flag"],#flag');
  const rect=anchor?.getBoundingClientRect();
  const positioned=rect?.width&&rect?.height;
  let x=positioned?rect.left+rect.width/2:box.left+box.width*(cubeSide ? 0.084 : 0.925);
  let y=positioned?rect.bottom+gap:box.top+box.height*0.86;
  const available=Math.floor(Math.min(box.bottom,innerHeight)-y-2);
  const fitted=available>=14?Math.min(size,available):14;
  if(positioned&&available<14){
   y=Math.max(rect.bottom,Math.min(y,innerHeight-fitted-2));
  }
  x=Math.min(innerWidth-size/2-2,Math.max(size/2+2,x));
  y=Math.min(innerHeight-fitted-2,Math.max(2,y));
  button.style.setProperty('--board-control-x',x+'px');
  button.style.setProperty('--board-control-y',y+'px');
  button.style.setProperty('--board-control-size',fitted+'px');
 }
}
export function placeBoardControl(button,kind){
 if(!isBackgammonBoard())return;
 boardControls.set(kind,button);
 button.classList.add('board-toolbar-control');
 if(!boardObserver){
  const board=document.querySelector('#board');
  if(board){
   boardObserver=new MutationObserver(scheduleBoardControls);
   boardObserver.observe(board,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','viewBox']});
   if(typeof ResizeObserver==='function')new ResizeObserver(scheduleBoardControls).observe(board);
  }
  addEventListener('resize',scheduleBoardControls);
  addEventListener('scroll',scheduleBoardControls,{passive:true});
 }
 scheduleBoardControls();
}
function existingBack(path){
 return document.querySelector(matchPages[path]||'.poker-back,[data-game-header] a.bg-back,a.portal-home,a.bg-back');
}
function backThroughHistory(source){
 if(history.length<2||!document.referrer)return false;
 const previous=new URL(document.referrer);
 if(previous.origin!==location.origin||previous.href===location.href)return false;
 if(source){
  // Keep cleanup performed by the original navigation control.
  source.addEventListener('click',event=>event.preventDefault(),{once:true,capture:true});
  source.click();
 }
 history.back();
 return true;
}
function installLobbyBack(){
 const panels=[...document.querySelectorAll('#createRoomColumn,#myRoomColumn,#otherRoomColumn,#pastPublicRooms')];
 const opened=panels.filter(panel=>panel.open);
 for(const panel of panels)panel.addEventListener('toggle',()=>{
  const index=opened.indexOf(panel);
  if(index!==-1)opened.splice(index,1);
  if(panel.open)opened.push(panel);
 });
 document.addEventListener('nardino:back',event=>{
  const expired=document.querySelector('#pastPublicRooms');
  // Close an inner subsection before closing its parent; never delete a room.
  const panel=expired?.open&&expired.closest('#myRoomColumn')?.open?expired:
   [...opened,...panels.filter(p=>!opened.includes(p))].reverse().find(p=>p.open&&p!==expired);
  if(!panel)return;
  event.preventDefault();panel.open=false;
  const url=new URL(location.href);
  url.hash='';url.searchParams.set('view','rooms');
  history.replaceState(history.state,'',url);
  try{sessionStorage.setItem('nardino_bg_lobby_sections_v1',JSON.stringify(panels.filter(p=>p!==expired&&p.open).map(p=>p.id)));}catch{}
  panel.querySelector('summary')?.focus({preventScroll:true});
 });
}
function installToolbarBack(){
 const path=localPath(location.pathname);
 if(path==='/'||path==='/index.html'||path==='/board-preview-menu.html'||path==='/backgammon-board-lab.html'||path==='/brand-logo.html'||document.querySelector('.site-back-button'))return;
 const params=new URLSearchParams(location.search);
 if(path==='/backgammon-online/play.html')installLobbyBack();
 const legacySelector='.poker-back,[data-game-header] a.bg-back,a.portal-home,a.bg-back';
 const oldButton=matchPages[path];
 const selectors=[legacySelector,oldButton,path==='/backgammon-online/match.html'?'.desktop-top #back':null].filter(Boolean).join(',');
 const hide=document.createElement('style');
 hide.textContent=selectors.split(',').map(selector=>'body.has-toolbar-back '+selector).join(',')+'{display:none!important}';
 document.head.append(hide);
 // Playing boards have no page-level Back button, including standalone previews.
 if(isPlayingBackgammonBoard(path)){document.body.classList.add('has-toolbar-back');return;}
 const button=document.createElement('button');
 button.type='button';button.className='site-back-button';

 toolbarIcon(button,'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m6 6-6-6 6-6"/></svg>');
 const label=document.createElement('span');label.className='site-back-label';label.textContent='Back';
 button.append(label);
 function localize(){
  const localized=isAdminRoute()?adminBackLabel():document.documentElement.lang==='fa'?'بازگشت':'Back';
  button.title=localized;button.setAttribute('aria-label',localized);
 }
 button.addEventListener('click',()=>{
  if(isAdminRoute()){location.assign(adminBackURL());return;}
  if(!document.dispatchEvent(new Event('nardino:back',{cancelable:true})))return;
  const source=existingBack(path);
  if(path==='/backgammon.html'){location.replace(siteURL(home));return;}
  if(path==='/backgammon-board.html'||path==='/backgammon-online/match.html'){try{const saved=window.nardinoMatchResume?.current();if(saved)sessionStorage.setItem('nardino-resume-dismissed',saved.room);}catch{}}
  if(!parentPages[path]&&!matchPages[path]&&backThroughHistory(source))return;
  if(path==='/backgammon-board.html'){
   const parent=new URL(siteURL('/backgammon.html?menu=1'));
   if(params.has('lang'))parent.searchParams.set('lang',params.get('lang'));
   if(source){
    source.href=parent.href;
    source.click();
   }else location.assign(parent.href);
   return;
  }
  if(path==='/news.html'&&params.get('category')==='in_person'){
   location.assign(siteURL('/backgammon.html'));return;
  }
  if(params.has('room')&&['/hokm.html','/shalam.html','/blackjack.html','/poker-table.html'].includes(path)){
   const lobby=new URL(location.href);lobby.searchParams.delete('room');location.assign(lobby.href);return;
  }
  if(matchPages[path]&&source?.getAttribute('href')){source.click();return;}
  if(!parentPages[path]&&source?.getAttribute('href')){source.click();return;}
  const parent=new URL(siteURL(parentPages[path]||home));
  if(params.has('lang'))parent.searchParams.set('lang',params.get('lang'));
  location.assign(parent.href);
 });
 const place=()=>{
  button.classList.toggle('site-back-next-to-share',!isBackgammonBoard()&&Boolean(document.querySelector('[data-nardino-page-share]')));
 };
 document.body.append(button);placeBoardControl(button,'back');document.body.classList.add('has-toolbar-back');
 place();localize();
 addEventListener('nardino-toolbar-share-ready',place);
 document.addEventListener('languagechange',localize);
 document.addEventListener('backgammonlanguage',localize);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installToolbarBack,{once:true});else installToolbarBack();

function alignInteriorToolbar(){
 if(isBackgammonBoard())return;
 const header=document.querySelector('[data-game-header],.portal-top,.game-nav');if(!header)return;
 const sync=()=>{const r=header.getBoundingClientRect();if(r.width>0){document.documentElement.style.setProperty('--nardino-header-end',Math.max(8,innerWidth-r.right)+'px');document.documentElement.style.setProperty('--nardino-header-top',Math.max(8,r.top+(r.height-42)/2)+'px');}};
 sync();addEventListener('resize',sync);addEventListener('scroll',sync,{passive:true});if(typeof ResizeObserver==='function')new ResizeObserver(sync).observe(header);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',alignInteriorToolbar,{once:true});else alignInteriorToolbar();

// V291: desktop Mac interior pages use the full available browser width.
if(/Macintosh|MacIntel/.test(navigator.userAgent+' '+navigator.platform)&&navigator.maxTouchPoints<2&&!isBackgammonBoard()){
 const wide=document.createElement('style');wide.textContent='@media(min-width:900px){body:has([data-game-header],.portal-top,.game-nav) :is(main.bg-wrap,main.card-lobby,main.portal-page){width:100%!important;max-width:none!important;box-sizing:border-box;padding-left:24px!important;padding-right:24px!important;margin-left:0!important;margin-right:0!important}body:has([data-game-header],.portal-top,.game-nav) :is([data-game-header],.portal-top,.game-nav){width:100%!important;max-width:none!important;box-sizing:border-box;margin-left:0!important;margin-right:0!important}}';document.head.append(wide);
}
