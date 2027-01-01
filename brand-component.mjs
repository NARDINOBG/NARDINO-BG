import './button-haptics.mjs?v=274';
import './pull-to-refresh.mjs';
import {isPlayingBackgammonBoard} from './site-toolbar.mjs?v=admin-back-4';
import {HOME_URL,NardinoLogo,goHome} from './brand-laurel/component.mjs?v=463';

function makeLogoFocusable(image){
 image.setAttribute('role','link');
 image.setAttribute('tabindex','0');
 image.setAttribute('aria-label','NARDINO home');
 image.title='NARDINO home';
 image.style.cursor='pointer';
 image.style.touchAction='manipulation';
}
function installRawLogoNavigation(){
 document.querySelectorAll('img[alt="NARDINO"]').forEach(makeLogoFocusable);
 document.addEventListener('click',event=>{
  const path=event.composedPath();
  if(path.some(node=>node instanceof NardinoLogo))return;
  const image=path.find(node=>node instanceof HTMLImageElement&&node.alt==='NARDINO');
  if(image){event.preventDefault();goHome();}
 },true);
 document.addEventListener('keydown',event=>{
  if((event.key==='Enter'||event.key===' ')&&event.target instanceof HTMLImageElement&&event.target.alt==='NARDINO'){
   event.preventDefault();goHome();
  }
 },true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installRawLogoNavigation,{once:true});else installRawLogoNavigation();

export function pageShareURL(source=location.href){
 const url=new URL(source,location.origin);
 if(url.origin!==location.origin)return new URL(HOME_URL,location.origin).href;
 url.hash='';
 for(const key of [...url.searchParams.keys()]){
  if(/^(?:access_token|refresh_token|token|token_hash|code|password|session|return|redirect_to)$/i.test(key))url.searchParams.delete(key);
 }
 if(url.pathname==='/'||url.pathname==='/NARDINO-BG/index.html')url.searchParams.set('menu','1');
 return url.href;
}

void import("/NARDINO-BG/site-notifications.mjs?v=453");
if(!/\/(?:play|match)\.html$/i.test(location.pathname)){
 void import("/NARDINO-BG/backgammon-online/global-join-requests.mjs?v=same-tab-join1").catch(()=>{});
}
void import("/NARDINO-BG/site-presence.mjs");

// V279: keep language controls exclusively in main menu settings.
const languageControlStyle=document.createElement('style');languageControlStyle.textContent='label.language-label:not(.menu-language-row),label:has(>select.language):not(.menu-language-row),select.language:not(.menu-language-row select){display:none!important}';document.head.append(languageControlStyle);

// Public interior pages share the animated home logo. Keep it out of play surfaces.
function ensureInteriorBrand(){
 const path=location.pathname.replace(/^\/NARDINO-BG(?=\/)/i,'');
 if(isPlayingBackgammonBoard()||/^\/(?:|index\.html|brand-logo\.html|admin\.html|match\.html|offline\.html|backgammon-board-lab\.html)$/.test(path)||
    /\/(?:intro-final|backgammon-icon|card-games-icon|chess-preview|chess-studio|board-preview)\//.test(path)||
    /\/(?:match|watch|tournament-admin|tournament-program-admin)\.html$/.test(path)||
    new URLSearchParams(location.search).get('embed')==='1'||document.documentElement.classList.contains('nardino-embedded-match'))return;
 if(/^\/(?:poker-table|blackjack)\.html$/.test(path)){
  for(const logo of document.querySelectorAll('[data-game-header] nardino-logo'))logo.style.setProperty('display','none','important');
  return;
 }
 const style=document.createElement('style');
 style.textContent=`
  [data-interior-brand]{display:block!important;box-sizing:border-box;width:min(48vw,clamp(146px,28.9vw,248px),53dvh)!important;max-width:100%;height:auto!important;aspect-ratio:1.48!important;visibility:visible!important;flex:0 0 auto;margin-block-start:max(13px,env(safe-area-inset-top,0px))}
  .nardino-interior-brand-strip{display:flex;align-items:center;justify-content:center;min-height:52px;margin:0 auto .35rem}
  @media(max-width:680px){:is(header[data-game-header],.portal-top,.game-nav):has(>[data-interior-brand]){flex-wrap:wrap}}
  @media(orientation:landscape) and (max-height:450px){[data-interior-brand]{margin-block-start:calc(env(safe-area-inset-top,0px) + 13px)}}
  html:has(#chess-play:not([hidden])) .chess-page [data-interior-brand],
  .trick-table-page:has(#table[data-idle="false"]) [data-interior-brand]{display:none!important}
 `;
 document.head.append(style);
 const header=document.querySelector('header[data-game-header],.portal-top,.game-nav');
 let logo=header?.querySelector('nardino-logo')??document.querySelector('main nardino-logo:not(.drawer-brand)');
 if(!logo){
  const main=document.querySelector('main');
  if(!header&&!main)return;
  logo=document.createElement('nardino-logo');
  if(path==='/backgammon-online/tournaments.html')logo.setAttribute('data-no-home-navigation','');
  if(header)header.prepend(logo);
  else{const strip=document.createElement('div');strip.className='nardino-interior-brand-strip';strip.append(logo);main.prepend(strip);}
 }
 logo.classList.add('nardino-brand');logo.dataset.interiorBrand='';
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensureInteriorBrand,{once:true});else ensureInteriorBrand();

void import("./support-help.mjs?v=support-categories-2").catch(()=>{});
// Optional analytics on the test site only, on player-facing pages.
if(location.hostname==='nardinobg.github.io'&&window.top===window&&!/(?:^|\/)[^/]*admin[^/]*\.html$/i.test(location.pathname)&&new URLSearchParams(location.search).get('admin')!=='1'){
 void import('./site-analytics.mjs?v=admin-analytics-test-v2').then(({mountAnalyticsPrivacyNotice})=>mountAnalyticsPrivacyNotice()).catch(()=>{});
 void import('./site-section-analytics.mjs?v=788').catch(()=>{});
}
