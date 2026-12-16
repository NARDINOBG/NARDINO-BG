import {mountLaurelDice} from './dice.mjs?v=313-logo-continuity';

const sourceURL='/NARDINO-BG/brand-logo.html?v=313-logo-continuity';
let templatePromise;
function getTemplate(){
 if(!templatePromise)templatePromise=fetch(sourceURL).then(async response=>{
  if(!response.ok)throw new Error('NARDINO logo could not be loaded');
  const source=new DOMParser().parseFromString(await response.text(),'text/html');
  const brand=source.querySelector('.hero > .brand');
  if(!brand)throw new Error('NARDINO logo artwork is missing');
  const template=document.createDocumentFragment();
  for(const sheet of source.querySelectorAll('link[rel=stylesheet]'))template.append(sheet.cloneNode(true));
  const frame=document.createElement('div');
  frame.className='logo-frame';
  frame.append(brand.cloneNode(true));
  template.append(frame);
  const fit=document.createElement('style');
  fit.textContent=`
   :host{display:block;container-type:size;background:none!important;box-sizing:border-box}
   .logo-frame{display:grid;place-items:center;width:100%;height:100%;background:none}
   .brand{--emblem-size:min(96cqw,106cqh,760px);box-sizing:border-box}
   .brand *{box-sizing:border-box}
   .brand .dice{pointer-events:auto}
   @media(pointer:coarse){
    .brand .dice::after{
     inset:auto;left:50%;top:50%;width:max(168%,44px);height:max(168%,40px);
     transform:translate(-50%,-50%)
    }
   }
  `;
  template.append(fit);
  return template;
 });
 return templatePromise;
}
export const HOME_URL=new URL('../index.html?menu=1',import.meta.url).pathname+'?menu=1';
export function goHome(){
 const home=new URL(HOME_URL,location.origin);
 if((location.pathname==='/'||location.pathname===home.pathname||location.pathname==='/index')&&location.search===home.search&&!location.hash)return;
 location.assign(home.href);
}
export class NardinoLogo extends HTMLElement{
 async connectedCallback(){
  this.setAttribute('role','link');
  this.setAttribute('tabindex','0');
  this.setAttribute('aria-label','NARDINO home');
  this.title='NARDINO home';
  this.style.cursor='pointer';
  this.style.touchAction='manipulation';
  const returnToMenu=()=>{
   const drawer=this.closest('#mainDrawer');
   if(drawer)drawer.open=false;
   goHome();
  };
  if(!this.hasAttribute('data-home-navigation')){
   this.setAttribute('data-home-navigation','');
   this.addEventListener('click',event=>{
    if(!event.defaultPrevented&&!event.composedPath().some(node=>node.classList?.contains('dice')))returnToMenu();
   });
   this.addEventListener('keydown',event=>{
    if(event.composedPath()[0]===this&&(event.key==='Enter'||event.key===' ')){event.preventDefault();returnToMenu();}
   });
  }
  if(this.shadowRoot)return;
  const root=this.attachShadow({mode:'open'});
  try{
   root.append((await getTemplate()).cloneNode(true));
   mountLaurelDice(root,returnToMenu);
  }catch{
   const fallback=document.createElement('img');
   fallback.src='/NARDINO-BG/nardino-logo.png';fallback.alt='NARDINO';
   fallback.style.cssText='display:block;width:100%;height:100%;object-fit:contain';
   root.append(fallback);
  }
  this.classList.add('brand-ready');
 }
}
if(!customElements.get('nardino-logo'))customElements.define('nardino-logo',NardinoLogo);
