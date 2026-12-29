"use strict";
const items=[
 ["walnut","boards","persian.svg","تخته‌نرد نفیس ایرانی","بدنهٔ چوب گردو با تزیینات چوبی؛ طرح پیشنهادی برای سری ایرانی."],
 ["metal","boards","international.svg","تختهٔ اینترنشنال فلزی","قاب فلزی نقره‌ای با چیدمان اینترنشنال."],
 ["leather","boards","leather.svg","تختهٔ اینترنشنال چرمی","بدنهٔ چوب مرغوب و سطح بازی چرمی."],
 ["single","gifts","gift-single.svg","تاس کادویی تکی روی پایه","تاس فلزی کف‌دستی با آبکاری طلایی، ثابت روی پایهٔ چوبی."],
 ["twin","gifts","gift-pair.svg","جفت تاس کروم روی پایهٔ مشترک","دو تاس بزرگ با نصب زاویه‌دار روی یک کفه."],
 ["wood","gifts","gift-loose.svg","تاس چوبی بزرگِ آزاد","تاس تکی حدود یک کف دست، بی‌پایه و قابل پرتاب."],
 ["precision","dice","game-dice.svg","تاس بازی مرغوب","نمونهٔ تاس بازی در چند اندازه؛ جدا از تاس‌های کادویی."],
 ["accessories","extras","extras.svg","مهرهٔ یدکی و کیسه","ست مهره و کیسهٔ بنددار برای نگهداری و حمل."],
 ["game-clock","extras","game-clock.svg","ساعت دیجیتال تخته‌نرد","ساعت دوطرفه با زمان جدا برای هر بازیکن و مهلت قابل تنظیم در ابتدای هر نوبت."],
 ["dice-tower","extras","dice-tower.svg","تاس‌ریز رومیزی","تاس‌ها از بالا وارد می‌شوند، به شیب‌های ثابت داخل می‌خورند و در سینی پایین می‌افتند. بدون برق یا باتری."]
];
const groups={
 boards:["تخته‌ها","همهٔ تخته‌نردها، از مدل‌های بازی روزمره تا تخته‌های نفیس."],
 premium:["تخته‌های نفیس","مدل‌های رده‌بالای مجموعه."],
 gifts:["تاس‌های کادویی","تاس تکی روی پایه، جفت نصب‌شده روی یک کفه، و تاس چوبی بزرگِ آزاد."],
 dice:["تاس‌های بازی","تاس کوچک و مرغوب در چند اندازه برای بازی روی تخته."],
 extras:["لوازم تخته‌نرد","مهرهٔ یدکی، کیسه، ساعت بازی و تاس‌ریز."]
};
const n=x=>new Intl.NumberFormat("fa-IR").format(x);
const root=document.querySelector("#output"),count=document.querySelector("#bag-count"),notice=document.querySelector("#announce"),basket=new Map();
const basketKey='nardino-showcase-test-bag-v1';
try{
 const saved=JSON.parse(sessionStorage.getItem(basketKey));
 if(Array.isArray(saved))for(const entry of saved){
  if(!Array.isArray(entry))continue;
  const [id,qty]=entry;
  if(items.some(product=>product[0]===id)&&Number.isInteger(qty)&&qty>0&&qty<=9)basket.set(id,qty);
 }
}catch{}
function saveBasket(){try{sessionStorage.setItem(basketKey,JSON.stringify([...basket]));}catch{}}
const image=(file)=>'<img alt="" src="./shop-media/'+file+'">';
const btn=(href,label)=>'<a class="cta" href="#'+href+'">'+label+' <span aria-hidden="true">←</span></a>';
const back=(to,label)=>'<a class="crumb" href="#'+to+'">بازگشت به '+label+'</a>';
function front(){return '<div class="spotlights"><section class="tile hero">'+image("board.webp")+'<div class="copy"><span class="eyebrow preview">پیش‌نمایش ویترین</span><h1>تخته‌ها</h1><p>از گردوی ایرانی تا تختهٔ اینترنشنال با چرم یا فلز.</p>'+btn("boards","دیدن تخته‌ها")+'</div></section><section class="tile">'+image("gift-pair.svg")+'<div class="copy"><h2>تاس‌های کادویی</h2><p>تکی، جفت روی پایه یا بزرگِ آزاد.</p><a class="more" href="#gifts">دیدن مجموعه ←</a></div></section><section class="tile">'+image("game-dice.svg")+'<div class="copy"><h2>تاس‌های بازی</h2><p>تاس‌های کوچک مرغوب در چند اندازه.</p><a class="more" href="#dice">دیدن تاس‌ها ←</a></div></section></div><section class="accessories"><div><h2>لوازم تخته‌نرد</h2><p>مهره، کیسه، ساعت بازی و تاس‌ریز</p></div>'+btn("extras","دیدن لوازم")+'</section>'}
function section(g){return (g==="premium"?back("boards","تخته‌ها"):back("home","ویترین"))+'<section class="intro"><span class="eyebrow">مجموعهٔ ناردینو</span><h1>'+groups[g][0]+'</h1><p>'+groups[g][1]+'</p>'+(g==='boards'?btn('premium','تخته‌های نفیس'):'')+'</section><div class="cards">'+items.filter(x=>g==='premium'?x[0]==='walnut':x[1]===g).map(([id,,art,title,desc])=>'<article class="card">'+image(art)+'<div class="copy"><span class="eyebrow">طرح مفهومی</span><h2>'+title+'</h2><p>'+desc+'</p>'+btn("item/"+id,"جزئیات")+'</div></article>').join("")+'</div>';}
function detail(k){const [id,g,art,title,desc]=k;return back(g,groups[g][0])+'<article class="detail">'+image(art)+'<div class="copy"><span class="eyebrow">طرح مفهومی · '+groups[g][0]+'</span><h1>'+title+'</h1><p>'+desc+'</p><button type="button" class="cta" data-add="'+id+'">افزودن به سبد آزمایشی</button><p class="note">قیمت، موجودی و مشخصات نهایی هنوز تعیین نشده‌اند.</p></div></article>';}
function bag(){return back("home","ویترین")+'<section class="receipt"><h1>سبد آزمایشی</h1>'+(basket.size?[...basket].map(([id,qty])=>{const p=items.find(x=>x[0]===id);return '<div class="row"><span>'+p[3]+' · '+n(qty)+'</span><button data-remove="'+id+'" type="button">حذف</button></div>';}).join(""):'<p>سبد هنوز خالیه.</p>')+'<p class="note">هیچ سفارش یا پرداختی ثبت نمی‌شود.</p></section>';}
function countIt(){count.textContent=n([...basket.values()].reduce((a,b)=>a+b,0));}
function render(){const k=location.hash.slice(1);const item=items.find(i=>"item/"+i[0]===k);const g=Object.hasOwn(groups,k)?k: item?.[1];root.innerHTML=item?detail(item):g?section(g):k==="bag"?bag():front();document.querySelectorAll(".top nav a").forEach(a=>{if(a.hash==="#"+(g==="premium"?"boards":g))a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});countIt();}
root.addEventListener("click",e=>{const a=e.target.closest("button[data-add],button[data-remove]");if(!a)return;const id=a.dataset.add;if(id){basket.set(id,Math.min(9,1+(basket.get(id)||0)));saveBasket();countIt();notice.textContent="به سبد اضافه شد. مجموع: "+count.textContent;a.textContent="به سبد اضافه شد · افزودن دوباره";}else{basket.delete(a.dataset.remove);saveBasket();render();root.querySelector(".crumb").focus();}});
addEventListener("hashchange",()=>{render();scrollTo(0,0);const h=root.querySelector("h1");h.tabIndex=-1;h.focus({preventScroll:true});});render();

document.querySelector("[data-shop-refresh]")?.addEventListener("click",()=>location.reload());
