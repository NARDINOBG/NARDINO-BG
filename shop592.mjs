const params=new URLSearchParams(location.search);
let fa=params.get('lang')==='fa';
if(!params.has('lang'))try{fa=['lang','ndLang','nardino-language','nardino-language-v1'].some(k=>localStorage.getItem(k)==='fa')}catch{}
const dict={
 preview:'پیش‌نمایش فروشگاه',title:'تخته‌نرد،<br>بیرون از صفحه',intro:'تخته، تاس و لوازمی که بازی را کامل می‌کنند.',browse:'دیدن محصولات',range:'مجموعهٔ ناردینو',collection:'برای روی میز بازی',all:'همه',boards:'تخته‌نرد',gifts:'تاس کادویی',dice:'تاس بازی',extras:'لوازم جانبی',notice:'محصولات نمونه‌اند. فعلاً موجودی، قیمت و پرداخت واقعی نداریم.',bag:'سبد',bagTitle:'سبد آزمایشی',footer:'لوازم تخته‌نرد · فقط نسخهٔ تست',testOrder:'پیش‌نمایش سفارش'
};
document.documentElement.dir=fa?'rtl':'ltr';document.documentElement.lang=fa?'fa':'en';
document.querySelectorAll('[data-copy]').forEach(e=>{if(!fa)return; const value=dict[e.dataset.copy];if(e.dataset.copy==='title'){e.replaceChildren(...value.split('<br>').flatMap((s,i)=>i?[document.createElement('br'),s]:[s]));}else if(value)e.textContent=value;});
const back=document.querySelector('#back'), backURL=new URL(back.href);
if(fa){back.textContent='منوی اصلی ←';backURL.searchParams.set('lang','fa');}
back.href=backURL.href;
const msg=(en,faText)=>fa?faText:en;
const model=[
 ['persian','boards','persian.svg','Persian walnut board','تخته‌نرد نفیس ایرانی','Walnut body, with traditional decorative woodwork.','بدنهٔ گردو با تزیینات چوبی به سبک ایرانی.'],
 ['international','boards','international.svg','International metal board','تختهٔ اینترنشنال فلزی','Silver-toned frame and a modern competition-style layout.','قاب فلزی نقره‌ای با چیدمان مدرن اینترنشنال.'],
 ['leather','boards','leather.svg','International leather board','تختهٔ اینترنشنال چرمی','Quality timber case with a leather playing surface.','جعبهٔ چوب مرغوب با سطح بازی چرمی.'],
 ['gift-single','gifts','gift-single.svg','Single display die','تاس کادویی تکی روی پایه','Palm-size, gold-plated metal on a wooden display base.','فلزی آبکاری طلا، حدود یک کف دست، روی پایهٔ چوبی.'],
 ['gift-pair','gifts','gift-pair.svg','Twin display dice','دو تاس کادویی روی یک پایه','Chrome-plated dice mounted at an angle on one shared base.','دو تاس فلزی آبکاری کروم، زاویه‌دار روی یک پایهٔ مشترک.'],
 ['gift-loose','gifts','gift-loose.svg','Oversized wooden die','تاس چوبی بزرگِ آزاد','One palm-size die, without a stand. Sized for rolling by hand.','یک تاس چوبی کف‌دستی، بدون پایه و قابل پرتاب با دست.'],
 ['precision','dice','game-dice.svg','Precision playing dice','تاس بازی مرغوب','Small precision dice concept, in multiple playing sizes.','نمونهٔ تاس‌های کوچک دقیق در چند سایز بازی.'],
 ['kit','extras','extras.svg','Checkers & pouch','مهره و کیسهٔ بازی','Replacement checkers with a drawstring pouch.','مهرهٔ یدکی همراه با کیسهٔ بنددار.']
];
const qty=new Map(), root=document.querySelector('#products'), cart=document.querySelector('#bag'), summary=document.querySelector('#bagSummary'),
 lines=document.querySelector('#bagItems'), result=document.querySelector('#orderResult'), preview=document.querySelector('#testOrder'), count=document.querySelector('#bagCount');
const countAll=()=>[...qty.values()].reduce((a,b)=>a+b,0);
const format=n=>new Intl.NumberFormat(fa?'fa-IR':'en-AU').format(n);
function el(tag,text,cl){const e=document.createElement(tag);if(text)e.textContent=text;if(cl)e.className=cl;return e;}
function action(text,fn,label){const e=el('button',text);e.type='button';e.addEventListener('click',fn);if(label)e.setAttribute('aria-label',label);return e;}
function change(id,delta){const n=Math.max(0,Math.min(10,(qty.get(id)||0)+delta));if(n)qty.set(id,n);else qty.delete(id);refresh();result.textContent='';document.querySelector('#cartStatus').textContent=msg('Demo bag: '+countAll()+' items','تعداد در سبد آزمایشی: '+format(countAll()));}
function category(value){root.replaceChildren();for(const [id,cat,art,en,faText,desc,descFa] of model){if(value!=='all'&&cat!==value)continue;const card=el('article',null,'product'),img=el('img'),info=el('div',null,'info');img.src='./shop-media/'+art;img.alt='';img.width=520;img.height=240;const title=msg(en,faText);info.append(el('span',msg('Sample product','محصول نمونه'),'tag'),el('h3',title),el('p',msg(desc,descFa)));info.dataset.copyAnchor='product-'+id;card.append(img,info,action(msg('Add to demo bag','افزودن آزمایشی'),()=>change(id,1),msg('Add '+en+' to demo bag','افزودن آزمایشی '+faText)));root.append(card);}document.dispatchEvent(new Event('nardinoShopCategory'));}
function refresh(){const total=countAll();count.textContent=format(total);summary.textContent=total?msg('No payment or shipping details are collected.','اطلاعات پرداخت یا ارسال گرفته نمی‌شود.'):msg('Your demo bag is empty.','سبد آزمایشی خالی است.');lines.replaceChildren();preview.hidden=!total;
for(const [id,, ,en,title] of model){const n=qty.get(id);if(!n)continue;const row=el('div',null,'line'),controls=el('div',null,'qty');const name=msg(en,title);
for(const [char,delta,verb] of [['−',-1,msg('Remove one ','کم کردن ')],['+',1,msg('Add one ','اضافه کردن ')]]){const b=action(char,()=>{change(id,delta);(lines.querySelector('[data-control="'+id+':'+delta+'"]')??document.querySelector('#closeBag')).focus();},verb+name);b.dataset.control=id+':'+delta;controls.append(b);if(delta<0)controls.append(el('span',format(n)));}
row.append(el('span',name),controls);lines.append(row);}}
document.querySelectorAll('[data-category]').forEach(e=>e.addEventListener('click',()=>{document.querySelectorAll('[data-category]').forEach(other=>other.setAttribute('aria-pressed',String(other===e)));category(e.dataset.category);}));
document.querySelector('#cartOpen').addEventListener('click',()=>{result.textContent='';cart.showModal();});document.querySelector('#closeBag').addEventListener('click',()=>cart.close());if(fa)document.querySelector('#closeBag').setAttribute('aria-label','بستن');
preview.addEventListener('click',()=>{result.textContent=msg('Preview complete. No order was placed.','پیش‌نمایش کامل شد. هیچ سفارشی ثبت نشد.');});
category('all');refresh();
