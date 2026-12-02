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
class NardinoLogo extends HTMLElement{
 async connectedCallback(){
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

function installPageShare(){
 const allowed=/^\/(?:index|card-games|backgammon|backgammon-board|hokm|shalam|blackjack|poker|share)\.html$/;
 if(location.pathname!=='/'&&!allowed.test(location.pathname)&&!/^\/backgammon-online\/[a-z-]+\.html$/.test(location.pathname)&&!/^\/(?:poker-table|backgammon-tournaments|backgammon-friendly|backgammon-rooms|tournaments)\.html$/.test(location.pathname))return;
 if(document.querySelector('[data-nardino-page-share]'))return;
 const button=document.createElement('button');
 button.type='button';button.dataset.nardinoPageShare='1';
 button.style.cssText='position:fixed;inset-inline-end:16px;top:calc(12px + env(safe-area-inset-top,0px));z-index:1000;width:38px;height:38px;border:1px solid #a98542;border-radius:50%;background:#101b30;color:#e4bd67;display:grid;place-items:center;cursor:pointer';
 button.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8"/></svg>';
 const label=()=>document.documentElement.lang==='fa'?'اشتراک‌گذاری صفحه':'Share page';
 button.title=label();button.setAttribute('aria-label',label());
 document.addEventListener('languagechange',()=>{button.title=label();button.setAttribute('aria-label',label());});
 button.addEventListener('click',async()=>{
  const url=new URL(location.pathname,location.origin);
  const current=new URL(location.href);
  for(const name of ['room','tournament','mode','seats','count','lang','computer','points','difficulty','style']){
   const value=current.searchParams.get(name);
   if(value&&/^[A-Za-z0-9_-]{1,80}$/.test(value))url.searchParams.set(name,value);
  }
  if(url.pathname==='/'||url.pathname==='/index.html')url.searchParams.set('menu','1');
  try{if(navigator.share){await navigator.share({title:'NARDINO',url:url.href});return;}}catch(error){if(error.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(url.href);button.title=document.documentElement.lang==='fa'?'لینک کپی شد':'Link copied';}catch{window.prompt(label(),url.href);}
 });
 document.body.append(button);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installPageShare,{once:true});else installPageShare();
