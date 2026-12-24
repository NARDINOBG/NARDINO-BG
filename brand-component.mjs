import './button-haptics.mjs?v=274';
import './pull-to-refresh.mjs';
import {isPlayingBackgammonBoard,placeBoardControl,toolbarIcon} from './site-toolbar.mjs?v=317-no-board-toolbar';
import {HOME_URL,NardinoLogo,goHome} from './brand-laurel/component.mjs?v=264-hit-area';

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

function installPageShare(){
 const excluded=/^\/(?:account|admin|brand-logo)\.html$|^\/backgammon-online\/(?:tournament-admin|tournament-program-admin)\.html$/;
 if(isPlayingBackgammonBoard()||document.body.hasAttribute('data-no-page-share')||document.documentElement.classList.contains('nardino-embedded-match')||excluded.test(location.pathname)||document.querySelector('[data-nardino-page-share]'))return;
 const fa=()=>document.documentElement.lang==='fa';
 const text={
  title:()=>fa()?'اشتراک‌گذاری این صفحه':'Share this page',
  email:()=>fa()?'ایمیل':'Email',
  whatsapp:()=>fa()?'واتساپ':'WhatsApp',
  telegram:()=>fa()?'تلگرام':'Telegram',
  copy:()=>fa()?'کپی لینک':'Copy link',
  copied:()=>fa()?'لینک کپی شد':'Link copied',
  close:()=>fa()?'بستن':'Close',
  hint:()=>fa()?'لینک همین صفحه و اتاق را برای دوستت بفرست.':'Send your friend a link to this exact page or room.',
  invite:()=>fa()?'دعوت به ناردینو':'Join me on NARDINO',
  button:()=>fa()?'اشتراک‌گذاری':'Share page'
 };
 const button=document.createElement('button');
 button.type='button';button.dataset.nardinoPageShare='1';

 toolbarIcon(button,'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.7 6.8-4.1m-6.8 6.7 6.8 4.1"/></svg>');
 const label=()=>text.button();
 button.title=label();button.setAttribute('aria-label',label());
 const dialog=document.createElement('dialog');dialog.dataset.nardinoShareDialog='1';
 dialog.style.cssText='width:min(380px,calc(100vw - 32px));padding:0;border:1px solid #a98542;border-radius:18px;background:#101b30;color:#f5ead0;box-shadow:0 18px 70px #000b;font:15px system-ui,sans-serif;max-height:calc(100dvh - 32px)';
 const style=document.createElement('style');style.textContent='[data-nardino-share-dialog]::backdrop{background:#030812b8;backdrop-filter:blur(4px)}[data-nardino-share-dialog] button,[data-nardino-share-dialog] a{box-sizing:border-box;font:inherit}';
 const panel=document.createElement('div');panel.style.cssText='padding:20px;display:grid;gap:12px';
 const header=document.createElement('div');header.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px';
 const title=document.createElement('h2');title.style.cssText='font-size:19px;line-height:1.3;margin:0;color:#e4bd67';
 const close=document.createElement('button');close.type='button';close.textContent='×';close.style.cssText='width:36px;height:36px;border-radius:50%;border:1px solid #6f624b;background:#17253a;color:#f5ead0;font-size:24px;cursor:pointer';close.setAttribute('aria-label',text.close());close.title=text.close();close.addEventListener('click',()=>dialog.close());
 header.append(title,close);
 const hint=document.createElement('p');hint.style.cssText='margin:0;color:#d0c7b4;font-size:13px;line-height:1.6';
 const actions=document.createElement('div');actions.style.cssText='display:grid;gap:9px';
 const linkButton=(label,href)=>{const a=document.createElement('a');a.textContent=label;a.href=href;a.style.cssText='display:flex;align-items:center;justify-content:center;min-height:44px;padding:10px 14px;border:1px solid #a98542;border-radius:11px;background:#192a40;color:#f5e8c8;text-decoration:none;font-weight:700';if(!href.startsWith('mailto:')){a.target='_blank';a.rel='noopener noreferrer';}return a;};
 const copyButton=document.createElement('button');copyButton.type='button';copyButton.style.cssText='min-height:44px;padding:10px 14px;border:1px solid #c19b52;border-radius:11px;background:linear-gradient(135deg,#e3bd70,#aa7b2b);color:#111a29;font-weight:800;cursor:pointer';
 const refresh=()=>{title.textContent=text.title();hint.textContent=text.hint();close.setAttribute('aria-label',text.close());close.title=text.close();copyButton.textContent=text.copy();button.title=label();button.setAttribute('aria-label',label());};
 copyButton.addEventListener('click',async()=>{
  const shareURL=pageShareURL();
  try{await navigator.clipboard.writeText(shareURL);}catch{
   const input=document.createElement('textarea');input.value=shareURL;input.setAttribute('readonly','');input.style.cssText='position:fixed;opacity:0;inset:0';document.body.append(input);input.select();
   const copied=document.execCommand('copy');input.remove();if(!copied){window.prompt(text.copy(),shareURL);return;}
  }
  copyButton.textContent=text.copied();setTimeout(()=>copyButton.textContent=text.copy(),1800);
 });
 const updateActions=()=>{
  const shareURL=pageShareURL(),invite=text.invite();
  actions.replaceChildren(
   linkButton(text.email(),'mailto:?subject='+encodeURIComponent(invite)+'&body='+encodeURIComponent(shareURL)),
   linkButton(text.whatsapp(),'https://wa.me/?text='+encodeURIComponent(invite+' '+shareURL)),
   linkButton(text.telegram(),'https://t.me/share/url?url='+encodeURIComponent(shareURL)+'&text='+encodeURIComponent(invite))
  );
 };
 panel.append(header,hint,actions,copyButton);dialog.append(style,panel);
 button.addEventListener('click',()=>{refresh();updateActions();dialog.showModal();close.focus();});
 document.addEventListener('languagechange',refresh);
 document.body.append(button,dialog);placeBoardControl(button,'share');
 dispatchEvent(new Event('nardino-toolbar-share-ready'));refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installPageShare,{once:true});else installPageShare();


void import("/NARDINO-BG/site-notifications.mjs?v=booking-expiry1");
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

void import("./support-help.mjs?v=8").catch(()=>{});
