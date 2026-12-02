import {enableBrandDice} from './brand-dice.mjs?v=swipe-direction';

const sourceURL='/brand-logo.html?v=foreground-dice';
let templatePromise;
function getTemplate(){
 if(!templatePromise)templatePromise=fetch(sourceURL).then(async response=>{
  if(!response.ok)throw new Error('NARDINO logo could not be loaded');
  const source=new DOMParser().parseFromString(await response.text(),'text/html');
  const brand=source.querySelector('.hero > .brand');
  if(!brand)throw new Error('NARDINO logo artwork is missing');
  const template=document.createDocumentFragment();
  for(const style of source.querySelectorAll('style'))template.append(style.cloneNode(true));
  const frame=document.createElement('div');
  frame.className='logo-frame';
  frame.append(brand.cloneNode(true));
  template.append(frame);
  const fit=document.createElement('style');
  fit.textContent=`
   :host{display:block;container-type:size;background:none!important;box-sizing:border-box}
   .logo-frame{display:grid;place-items:center;width:100%;height:100%;background:none}
   .brand{width:min(94cqw,141cqh,1000px)!important;max-width:100%;margin:0!important;background:none!important}
   .brand,.brand *{box-sizing:border-box}
   .brand{container-type:inline-size}
   .brand .dice{--depth:4.05cqw;pointer-events:none!important}
   :host([interactive-dice]) .brand .dice{pointer-events:auto!important}
   .brand .dice .face{
    background:#d6a451!important;border:0!important;box-shadow:none!important;border-radius:15%!important;
    backface-visibility:hidden!important;-webkit-backface-visibility:hidden!important;
    padding:10%!important;gap:2%!important;
   }
   .brand .dice .face .pip,.brand .dice .face:first-child .pip{
    width:72%;height:72%;align-self:center;justify-self:center;
    background:#2b170e!important;box-shadow:none!important;transform:none!important;
   }
   .brand .dice .face:first-child .pip{background:#621727!important}
  `;
  template.append(fit);
  return template;
 });
 return templatePromise;
}
const HOME_URL='/index.html?menu=1';
function goHome(){
 const home=new URL(HOME_URL,location.origin);
 if(location.pathname===home.pathname&&location.search===home.search&&!location.hash)return;
 location.assign(home.href);
}
function makeLogoFocusable(image){
 image.setAttribute('role','link');
 image.setAttribute('tabindex','0');
 image.setAttribute('aria-label','NARDINO home');
 image.title='NARDINO home';
 image.style.cursor='pointer';
 image.style.touchAction='manipulation';
}
class NardinoLogo extends HTMLElement{
 async connectedCallback(){
  this.setAttribute('role','link');
  this.setAttribute('tabindex','0');
  this.setAttribute('aria-label','NARDINO home');
  this.title='NARDINO home';
  this.style.cursor='pointer';
  this.style.touchAction='manipulation';
  if(!this.hasAttribute('data-home-navigation')){
   this.setAttribute('data-home-navigation','');
   this.addEventListener('click',event=>{
    if(!event.defaultPrevented&&!event.composedPath().some(node=>node.classList?.contains('dice')))goHome();
   });
   this.addEventListener('keydown',event=>{
    if(event.composedPath()[0]===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();goHome();}
   });
  }
  if(this.shadowRoot)return;
  const root=this.attachShadow({mode:'open'});
  try{
   root.append((await getTemplate()).cloneNode(true));
   if(this.hasAttribute('interactive-dice'))enableBrandDice(root);
  }catch{
   const fallback=document.createElement('img');
   fallback.src='/nardino-logo.png';fallback.alt='NARDINO';
   fallback.style.cssText='display:block;width:100%;height:100%;object-fit:contain';
   root.append(fallback);
  }
  this.classList.add('brand-ready');
 }
}
if(!customElements.get('nardino-logo'))customElements.define('nardino-logo',NardinoLogo);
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
 if(url.pathname==='/'||url.pathname==='/index.html')url.searchParams.set('menu','1');
 return url.href;
}

function installPageShare(){
 const excluded=/^\/(?:account|admin|brand-logo)\.html$|^\/backgammon-online\/(?:tournament-admin|tournament-program-admin)\.html$/;
 if(excluded.test(location.pathname)||document.querySelector('[data-nardino-page-share]'))return;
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
 button.style.cssText='position:fixed;inset-inline-end:12px;top:calc(10px + env(safe-area-inset-top,0px));z-index:10000;width:42px;height:42px;border:1px solid #a98542;border-radius:50%;background:#101b30;color:#e4bd67;display:grid;place-items:center;cursor:pointer;box-shadow:0 3px 12px #0008';
 button.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.7 6.8-4.1m-6.8 6.7 6.8 4.1"/></svg>';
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
 document.body.append(button,dialog);refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installPageShare,{once:true});else installPageShare();
