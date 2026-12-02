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
