import {shopLocale,shopDirection,shopText,shopProduct} from './shop-i18n.mjs?v=2';
const params=new URLSearchParams(location.search);
let storage;try{storage=localStorage}catch{}
const locale=shopLocale(location.search,storage),t=(key,vars)=>shopText(locale,key,vars);
document.documentElement.dir=shopDirection(locale);document.documentElement.lang=locale;document.title=t('docTitle');
document.querySelectorAll('[data-copy]').forEach(e=>{const value=t(e.dataset.copy);if(e.dataset.copy==='title'){e.replaceChildren(...value.split('<br>').flatMap((s,i)=>i?[document.createElement('br'),s]:[s]));}else e.textContent=value;});
document.querySelector('.filters').setAttribute('aria-label',t('filter'));document.querySelector('#closeBag').setAttribute('aria-label',t('close'));
const back=document.querySelector('#back'), backURL=new URL(back.href);back.textContent=t('back');backURL.searchParams.set('lang',locale);back.href=backURL.href;
const wordmark=document.querySelector('.wordmark');wordmark.querySelector('small').textContent=t('wordmark');const wordURL=new URL(wordmark.href);wordURL.searchParams.set('lang',locale);if(params.get('admin')==='1')wordURL.searchParams.set('admin','1');wordmark.href=wordURL.href;
const model=[["persian","boards","persian.svg"],["international","boards","international.svg"],["leather","boards","leather.svg"],["gift-single","gifts","gift-single.svg"],["gift-pair","gifts","gift-pair.svg"],["gift-loose","gifts","gift-loose.svg"],["precision","dice","game-dice.svg"],["kit","extras","extras.svg"]];
const qty=new Map(), root=document.querySelector('#products'), cart=document.querySelector('#bag'), summary=document.querySelector('#bagSummary'),
 lines=document.querySelector('#bagItems'), result=document.querySelector('#orderResult'), preview=document.querySelector('#testOrder'), count=document.querySelector('#bagCount');
const countAll=()=>[...qty.values()].reduce((a,b)=>a+b,0);
const format=n=>new Intl.NumberFormat(locale).format(n);
function el(tag,text,cl){const e=document.createElement(tag);if(text)e.textContent=text;if(cl)e.className=cl;return e;}
function action(text,fn,label){const e=el('button',text);e.type='button';e.addEventListener('click',fn);if(label)e.setAttribute('aria-label',label);return e;}
function change(id,delta){const n=Math.max(0,Math.min(10,(qty.get(id)||0)+delta));if(n)qty.set(id,n);else qty.delete(id);refresh();result.textContent='';document.querySelector('#cartStatus').textContent=t('cartStatus',{count:format(countAll())});}
function category(value){root.replaceChildren();for(const [id,cat,art] of model){if(value!=='all'&&cat!==value)continue;const card=el('article',null,'product'),img=el('img'),info=el('div',null,'info');img.src='./shop-media/'+art;img.alt='';img.width=520;img.height=240;const product=shopProduct(locale,id),title=product.name;info.append(el('span',t('sample'),'tag'),el('h3',title),el('p',product.description));info.dataset.copyAnchor='product-'+id;card.append(img,info,action(t('add'),()=>change(id,1),t('addTo',{name:title})));root.append(card);}document.dispatchEvent(new Event('nardinoShopCategory'));}
function refresh(){const total=countAll();count.textContent=format(total);summary.textContent=total?t('noPayment'):t('empty');lines.replaceChildren();preview.hidden=!total;
for(const [id] of model){const n=qty.get(id);if(!n)continue;const row=el('div',null,'line'),controls=el('div',null,'qty');const name=shopProduct(locale,id).name;
for(const [char,delta,verb] of [['−',-1,t('removeOne',{name})],['+',1,t('addOne',{name})]]){const b=action(char,()=>{change(id,delta);(lines.querySelector('[data-control="'+id+':'+delta+'"]')??document.querySelector('#closeBag')).focus();},verb);b.dataset.control=id+':'+delta;controls.append(b);if(delta<0)controls.append(el('span',format(n)));}
row.append(el('span',name),controls);lines.append(row);}}
document.querySelectorAll('[data-category]').forEach(e=>e.addEventListener('click',()=>{document.querySelectorAll('[data-category]').forEach(other=>other.setAttribute('aria-pressed',String(other===e)));category(e.dataset.category);}));
document.querySelector('#cartOpen').addEventListener('click',()=>{result.textContent='';cart.showModal();});document.querySelector('#closeBag').addEventListener('click',()=>cart.close());
preview.addEventListener('click',()=>{result.textContent=t('completed');});
category('all');refresh();
