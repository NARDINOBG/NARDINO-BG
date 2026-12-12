// NARDINO V307 — decorative menu motion only. No game state or dice rolls.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const speed = 360 / 11.2 * 2.5; // logo's accelerated entrance angular speed, degrees/s
const range = (min,max) => min + Math.random()*(max-min);
const unit = v => { const n=Math.hypot(...v)||1; return v.map(x=>x/n); };
const axis = () => {const z=range(-1,1), a=range(0,Math.PI*2), r=Math.sqrt(1-z*z);return [r*Math.cos(a),r*Math.sin(a),z];};
const qmul = ([a,b,c,d],[x,y,z,w]) => [d*x+a*w+b*z-c*y,d*y-a*z+b*w+c*x,d*z+a*y-b*x+c*w,d*w-a*x-b*y-c*z];
const rotation = (a, deg) => {const half=deg*Math.PI/360, s=Math.sin(half);return [...a.map(x=>x*s),Math.cos(half)];};
const matrix = ([x,y,z,w]) => `matrix3d(${[
1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,
2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,
2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,0,0,0,1
].map(v=>v.toFixed(7)).join(',')})`;

const style=document.createElement('style');
style.textContent=`
.nd-menu-dice .cube,.nd-menu-dice .second .cube{animation:none!important;transform-style:preserve-3d!important;will-change:transform}
.nd-menu-dice{pointer-events:none;flex:none}
.nd-title-die{display:inline-flex!important;align-items:center;justify-content:center;margin:0!important;width:clamp(38px,10vw,60px);height:clamp(38px,10vw,60px);perspective:400px}
.nd-title-die .dice,.nd-title-die .cube,.nd-title-die .face{width:clamp(27px,7vw,39px)!important;height:clamp(27px,7vw,39px)!important}
.nd-title-die{--nd-depth:clamp(13.5px,3.5vw,19.5px)}
.nd-title-die .front{transform:translateZ(var(--nd-depth))!important}
.nd-title-die .back{transform:rotateY(180deg) translateZ(var(--nd-depth))!important}
.nd-title-die .rface{transform:rotateY(90deg) translateZ(var(--nd-depth))!important}
.nd-title-die .lface{transform:rotateY(-90deg) translateZ(var(--nd-depth))!important}
.nd-title-die .top{transform:rotateX(90deg) translateZ(var(--nd-depth))!important}
.nd-title-die .bottom{transform:rotateX(-90deg) translateZ(var(--nd-depth))!important}
.nd-title-die .face{border-radius:24%!important;background:linear-gradient(142deg,#fff1ba,#d4a354 35%,#a66b2c 67%,#f0c979)!important;box-shadow:inset 2px 2px 4px #fff6c099,inset -3px -3px 5px #71380988,0 1px 3px #0008!important}
.nd-library-title{display:flex!important;justify-content:center!important;align-items:center!important;gap:12px!important;text-align:center!important;margin:clamp(18px,4vw,40px) auto clamp(12px,3vw,24px)!important}.nd-library-title>h1{margin:0!important;text-align:center!important;color:#f5d486!important}
.nd-library-book{display:block;flex:none;width:clamp(39px,9vw,55px);height:auto;color:#e9c77d;filter:drop-shadow(0 2px 3px #0009);overflow:visible}
.nd-library-page{transform-box:fill-box;transform-origin:left center;animation:nd-book-turn 3.1s ease-in-out infinite}
.nd-library-page.second{animation-delay:1.55s}
@keyframes nd-book-turn{0%,12%{transform:scaleX(1);opacity:1}48%{transform:scaleX(-1);opacity:1}49%,100%{transform:scaleX(-1);opacity:0}}
@media(prefers-reduced-motion:reduce){.nd-library-page{animation:none}.nd-library-page.second{display:none}}
`;
document.head.append(style);
const nums=['','one','two','three','four','five','six'];
function makeDie(){
  const die=document.createElement('span');die.className='dice wood-die';
  const cube=document.createElement('span');cube.className='cube';
  // Standard opposite faces (1+6, 2+5, 3+4).
  for(const [name,n] of [['front',1],['back',6],['rface',3],['lface',4],['top',2],['bottom',5]]){
    const face=document.createElement('span');face.className='face '+name+' '+nums[n];
    for(let i=0;i<n;i++)face.append(document.createElement('i'));
    cube.append(face);
  }
  die.append(cube);return die;
}
function group(n,single=false){
  const wrap=document.createElement('span');
  wrap.className='play-dice bg-heading-dice nd-menu-dice'+(single?' nd-title-die':'');
  wrap.setAttribute('aria-hidden','true');
  for(let i=0;i<n;i++)wrap.append(makeDie());
  return wrap;
}
function prepare(){
 const heading=document.querySelector('h1.bg-title');
 if(heading){
  // Backgammon's animated image pair becomes real independent 3D decorative dice.
  heading.querySelectorAll('.bg-heading-gold-die').forEach(img=>img.replaceWith(group(1,true)));
  if(document.body.classList.contains('create-room-page')&&!heading.querySelector('.play-dice')){
   // Keep localization's text target separate so it cannot wipe the decorative dice.
   const label=document.createElement('span');
   if(heading.dataset.word!==undefined){label.dataset.word=heading.dataset.word;delete heading.dataset.word;}
   label.textContent=heading.textContent;heading.replaceChildren(label,group(2));
  }
  heading.querySelectorAll('.play-dice').forEach(wrap=>wrap.classList.add('nd-menu-dice'));
 }
 if(/\/library\.html$/.test(location.pathname)){
  const h=document.querySelector('h1[data-fa]');
  if(h&&!h.parentElement.classList.contains('nd-library-title')){
   const row=document.createElement('div');row.className='nd-library-title';
   h.before(row);row.append(h);h.style.marginInline='0';
   row.insertAdjacentHTML('beforeend',`<svg class="nd-library-book" aria-hidden="true" focusable="false" viewBox="0 0 64 48"><defs><linearGradient id="ndBookGold" x2="1" y2="1"><stop stop-color="#fff0b3"/><stop offset=".5" stop-color="#d49a41"/><stop offset="1" stop-color="#9e6327"/></linearGradient></defs><path d="M32 12C25 5 13 4 3 7v34c11-4 21-1 29 3 8-4 18-7 29-3V7c-10-3-22-2-29 5Z" fill="#6a3c19" stroke="#f3d18d" stroke-width="2" stroke-linejoin="round"/><path d="M32 12C25 5 15 4 7 7v29c9-2 17 0 25 6 8-6 16-8 25-6V7c-8-3-18-2-25 5Z" fill="url(#ndBookGold)" stroke="#f8dda3" stroke-width="1.5"/><path d="M32 12v30M13 15c6 0 10 2 14 4M13 22c6 0 10 2 14 4M13 29c6 0 10 2 14 4M37 19c5-2 10-4 14-4M37 26c5-2 10-4 14-4M37 33c5-2 10-4 14-4" fill="none" stroke="#79501e" stroke-width="1.5" stroke-linecap="round"/><g class="nd-library-page"><path d="M32 12Q44 3 57 7v29q-13-2-25 6Z" fill="#f9df9d" stroke="#d7a451"/><path d="M37 18l14-5M37 25l14-5M37 32l14-5" stroke="#9b6e31" stroke-width="1.4" stroke-linecap="round"/></g><g class="nd-library-page second"><path d="M32 12Q44 3 57 7v29q-13-2-25 6Z" fill="#f9df9d" stroke="#d7a451"/><path d="M37 18l14-5M37 25l14-5M37 32l14-5" stroke="#9b6e31" stroke-width="1.4" stroke-linecap="round"/></g></svg>`);
  }
 }
 // Scope strictly to headings; never actual board or match dice.
 const cubes=[...document.querySelectorAll('h1.bg-title .nd-menu-dice .cube')];
 const states=cubes.map(cube=>{
  const direction=axis(), q=rotation(axis(),range(0,360));
  cube.style.setProperty('transform',matrix(q),'important');
  return {cube,q,direction,target:axis(),next:range(1.2,2.8),age:0,speed:speed*range(.94,1.06)};
 });
 let previous=0,frame=0;
 function tick(now){
  frame=0;
  if(reduced.matches||document.hidden||!states.some(s=>s.cube.isConnected)){previous=0;return;}
  const dt=previous?Math.min(.05,(now-previous)/1000):0;previous=now;
  for(const s of states){
   s.age+=dt;
   if(s.age>=s.next){
    // Each die chooses a new axis and interval independently; no looping face sequence.
    let candidate;do{candidate=axis();}while(candidate.reduce((sum,v,i)=>sum+v*s.direction[i],0)<-.75);
    s.target=candidate;s.next=s.age+range(1.4,3.2);
   }
   const alpha=1-Math.exp(-dt*3.8);
   s.direction=unit(s.direction.map((v,i)=>v+(s.target[i]-v)*alpha));
   s.q=unit(qmul(rotation(s.direction,s.speed*dt),s.q));
   s.cube.style.setProperty('transform',matrix(s.q),'important');
  }
  frame=requestAnimationFrame(tick);
 }
 function refresh(){
  if(frame)cancelAnimationFrame(frame);frame=0;previous=0;
  if(states.length&&!reduced.matches&&!document.hidden)frame=requestAnimationFrame(tick);
 }
 document.addEventListener('visibilitychange',refresh);
 if(reduced.addEventListener)reduced.addEventListener('change',refresh);else reduced.addListener(refresh);
 refresh();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',prepare,{once:true});else prepare();
