"use strict";
const items=[
 ["walnut","boards","persian.svg","Premium Persian Walnut Board","Walnut case with decorative wood inlay."],
 ["metal","boards","international.svg","Metal Tournament Board","Silver-tone metal frame with a tournament layout."],
 ["leather","boards","leather.svg","Leather Tournament Board","Wooden case with a leather playing surface."],
 ["single","gifts","gift-single.svg","Single Display Die","Palm-sized gold-plated metal die mounted on a wooden stand."],
 ["twin","gifts","gift-pair.svg","Chrome Display Dice Pair","Two large dice mounted at an angle on a shared base."],
 ["wood","gifts","gift-loose.svg","Oversized Wooden Die","Palm-sized wooden die with no fixed stand."],
 ["precision","dice","game-dice.svg","Playing Dice","Dice for play, in several sizes."],
 ["accessories","extras","extras.svg","Spare Checkers and Pouch","A set of checkers with a drawstring pouch."],
 ["game-clock","extras","game-clock.svg","Digital Backgammon Clock","Separate timers for both players, with an adjustable delay each turn."],
 ["dice-tower","extras","dice-tower.svg","Tabletop Dice Tower","Dice drop through fixed ramps into a tray. No power or batteries needed."]
];
const groups={
 boards:["Boards","Backgammon boards for everyday play and collectors."],
 premium:["Premium Boards","The highest-end boards in the collection."],
 gifts:["Gift Dice","Mounted display dice and oversized wooden dice."],
 dice:["Playing Dice","Dice in several sizes for play."],
 extras:["Accessories","Spare checkers, pouches, game clocks and dice towers."]
};
const n=x=>new Intl.NumberFormat("en-AU").format(x);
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
const back=(to,label)=>'<a class="crumb" href="#'+to+'">Back to '+label+'</a>';
function front(){return '<div class="spotlights"><section class="tile hero">'+image("board.webp")+'<div class="copy"><h1>Boards</h1>'+btn("boards","Browse boards")+'</div></section><section class="tile">'+image("gift-pair.svg")+'<div class="copy"><h2>Gift Dice</h2><p>Singles, pairs on stands and oversized dice.</p><a class="more" href="#gifts">Browse gift dice ←</a></div></section><section class="tile">'+image("game-dice.svg")+'<div class="copy"><h2>Playing Dice</h2><p>Playing dice in several sizes.</p><a class="more" href="#dice">Browse playing dice ←</a></div></section></div><section class="accessories"><div><h2>Accessories</h2><p>Checkers, pouches, game clocks and dice towers</p></div>'+btn("extras","Browse accessories")+'</section>'}
function section(g){return (g==="premium"?back("boards","Boards"):back("home","Shop"))+'<section class="intro"><h1>'+groups[g][0]+'</h1><p>'+groups[g][1]+'</p>'+(g==='boards'?btn('premium','Premium Boards'):'')+'</section><div class="cards">'+items.filter(x=>g==='premium'?x[0]==='walnut':x[1]===g).map(([id,,art,title,desc])=>'<article class="card">'+image(art)+'<div class="copy"><h2>'+title+'</h2><p>'+desc+'</p>'+btn("item/"+id,"Details")+'</div></article>').join("")+'</div>';}
function detail(k){const [id,g,art,title,desc]=k;return back(g,groups[g][0])+'<article class="detail">'+image(art)+'<div class="copy"><h1>'+title+'</h1><p>'+desc+'</p><button type="button" class="cta" data-add="'+id+'">Add to demo cart</button></div></article>';}
function bag(){return back("home","Shop")+'<section class="receipt"><h1>Demo Cart</h1>'+(basket.size?[...basket].map(([id,qty])=>{const p=items.find(x=>x[0]===id);return '<div class="row"><span>'+p[3]+' · '+n(qty)+'</span><button data-remove="'+id+'" type="button">Remove</button></div>';}).join(""):'<p>Your cart is empty.</p>')+'<p class="note">No orders or payments are processed.</p></section>';}
function countIt(){count.textContent=n([...basket.values()].reduce((a,b)=>a+b,0));}
function render(){const k=location.hash.slice(1);const item=items.find(i=>"item/"+i[0]===k);const g=Object.hasOwn(groups,k)?k: item?.[1];root.innerHTML=item?detail(item):g?section(g):k==="bag"?bag():front();document.querySelectorAll(".top nav a").forEach(a=>{if(a.hash==="#"+(g==="premium"?"boards":g))a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");});countIt();}
root.addEventListener("click",e=>{const a=e.target.closest("button[data-add],button[data-remove]");if(!a)return;const id=a.dataset.add;if(id){basket.set(id,Math.min(9,1+(basket.get(id)||0)));saveBasket();countIt();notice.textContent="Added to cart. Total: "+count.textContent;a.textContent="Added · Add another";}else{basket.delete(a.dataset.remove);saveBasket();render();root.querySelector(".crumb").focus();}});
addEventListener("hashchange",()=>{render();scrollTo(0,0);const h=root.querySelector("h1");h.tabIndex=-1;h.focus({preventScroll:true});});render();

document.querySelector("[data-shop-refresh]")?.addEventListener("click",()=>location.reload());
