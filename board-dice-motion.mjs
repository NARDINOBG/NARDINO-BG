import {createBoardDieRenderer} from './board-dice-renderer.mjs?v=313-free-spin';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const size = 160;
const live = new Set();
const image = new Image();
image.src = new URL('./backgammon-icon/board-die-frames.webp', import.meta.url).href;
const render = createBoardDieRenderer();
let raf = 0, last = null;
const rand = (lo,hi) => lo + (hi-lo) * Math.random();
const norm = v => {const n=Math.hypot(...v)||1;return v.map(x=>x/n);};
const mul = ([a,b,c,d],[x,y,z,w]) => [d*x+a*w+b*z-c*y,d*y-a*z+b*w+c*x,d*z+a*y-b*x+c*w,d*w-a*x-b*y-c*z];
const qrot = (xyz,rad) => [...xyz.map(x=>x*Math.sin(rad/2)),Math.cos(rad/2)];
const matrix = ([x,y,z,w]) => new Float32Array([
  1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,
  2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,0,0,0,1
]);
const blend = (a,b,u) => {
 const sign=a.reduce((n,x,i)=>n+x*b[i],0)<0?-1:1;
 return norm(a.map((x,i)=>x*(1-u)+sign*b[i]*u));
};
const ease = u => {u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);};
const motion = [
 [0,0,0,1],[.29,6.6,-25,2.18],[.43,7.0,-28,2.34],[.58,2.3,-29.5,2.18],
 [.86,0,0,1],[.93,.4,-2.8,1.06],[1,0,0,1]
];
const menuMotion = t => {
 const next=motion.findIndex(p=>p[0]>=t);
 if(next<1)return motion[Math.max(next,0)].slice(1);
 const a=motion[next-1],b=motion[next];
 const interpolate=ease((t-a[0])/(b[0]-a[0]));
 return a.slice(1).map((x,i)=>x+(b[i+1]-x)*interpolate);
};
const orientation = (slot,angle=slot ? .36 : -.29) =>
 mul(qrot([0,0,1],angle),mul(qrot([1,0,0],-.33),qrot([0,1,0],slot ? Math.PI+.23 : -.31)));
function state(canvas,i){
 const ctx=canvas.getContext('2d');
 const pose=orientation(i);
 return {canvas,ctx,i,pose,from:pose,goal:pose,axis:i?[0,1,0]:[1,0,0],target:i?[0,1,0]:[1,0,0],rate:rand(.65,1.3),phase:i?.78:.12,age:0};
}
function scheduleAxes(group,now,initial=false){
 // The two axes stay close to perpendicular; both drift, reverse and trade directions over time.
 const a=(initial?0:rand(0,Math.PI*2));
 group.states.forEach((s,i)=>{
   const angle=a+(i ? (Math.random()<.5?-1:1)*Math.PI/2+rand(-.24,.24) : 0);
   s.target=norm([Math.cos(angle),Math.sin(angle),rand(-.26,.26)]);
   s.rate=rand(.64,1.36);
 });
 group.next=now+rand(1800,3600);
}
function show(s){
 if (!s.ctx) return false;
 if (render?.(s.ctx,matrix(s.pose))) return true;
 if (!image.complete || !image.naturalWidth) return false;
 // Same approved artwork on graphics-limited devices, with separate phase ranges.
 const wave=.5+.5*Math.sin(s.phase);
 const frame=s.i ? 40+Math.floor(wave*32) : Math.floor(wave*34);
 s.ctx.clearRect(0,0,size,size);
 s.ctx.drawImage(image,(frame%12)*80,Math.floor(frame/12)*80,80,80,0,0,size,size);
 s.canvas.style.rotate = (s.i ? 36+27*Math.cos(s.phase*.87) : -15-28*Math.sin(s.phase*1.2))+'deg';
 return true;
}
function drawGroup(group,now,dt){
 if(group.active && now>group.next) scheduleAxes(group,now);
 const inFlight=group.lift!==null;
 const elapsed=inFlight ? (now-group.lift)/1100 : 0;
 for(const s of group.states){
   if(!reduced.matches){
     s.axis=norm(s.axis.map((v,i)=>v+(s.target[i]-v)*(1-Math.exp(-dt*2.9))));
     const boost=inFlight ? (1+4*Math.sin(Math.PI*Math.min(1,elapsed))) : 1;
     s.pose=norm(mul(qrot(s.axis,s.rate*boost*dt),s.pose));
     s.phase+=dt*(s.i ? -1.25 : 1.63)*boost;
     if(inFlight && elapsed>=.62){
       if(!s.landing){s.from=s.pose;s.landing=true;}
       s.pose=blend(s.from,s.goal,ease((elapsed-.62)/.36));
     }
   }
   if(group.place && (inFlight || group.wasFlying)) group.place(s,menuMotion(Math.min(elapsed,1)));
   if(show(s)) s.canvas.classList.add('nd-board-die-painted');
 }
 group.ready?.();
 group.wasFlying=inFlight;
 if(inFlight && elapsed>=1){group.lift=null;group.states.forEach(s=>s.landing=false);}
}
function tick(now){
 raf=0;
 if(document.hidden || reduced.matches){last=null;return;}
 const dt=last===null?0:Math.min(.05,(now-last)/1000);
 last=now;
 let any=false;
 for(const group of live){
   if(group.active){drawGroup(group,now,dt);any=true;}
 }
 if(any) raf=requestAnimationFrame(tick);
 else last=null;
}
function kick(){if(!raf&&!document.hidden&&!reduced.matches && [...live].some(g=>g.active))raf=requestAnimationFrame(tick);}
function refresh(){if(reduced.matches){for(const g of live){g.lift=null;g.states.forEach((s,i)=>{s.pose=orientation(i);s.phase=i?.78:.12;s.landing=false;});drawGroup(g,performance.now(),0);}} else kick();}
document.addEventListener('visibilitychange',refresh);
if(reduced.addEventListener)reduced.addEventListener('change',refresh);else reduced.addListener?.(refresh);
image.addEventListener('load',()=>{for(const g of live)drawGroup(g,performance.now(),0);});

function canvasFor(doc){
 const canvas=doc.createElement('canvas');
 canvas.width=canvas.height=size;
 canvas.setAttribute('aria-hidden','true');
 canvas.className='nd-board-die-canvas';
 return canvas;
}
function register(group) {
 live.add(group);
 scheduleAxes(group,performance.now(),true);
 drawGroup(group,performance.now(),0);
 kick();
}
function mountPage(){
 const pairs=[...document.querySelectorAll('h1,.event-roll')];
 const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries=>{
   for(const e of entries) {
     const g=[...live].find(x=>x.target===e.target);if(g)g.active=e.isIntersecting;
   }
   kick();
 }) : null;
 for(const target of pairs){
   const pictures=[...target.querySelectorAll('picture.nd-board-die')];
   if(pictures.length!==2) continue;
   const states=pictures.map((p,i)=>{
     const c=canvasFor(document);
     Object.assign(c.style,{width:'100%',height:'100%',position:'absolute',inset:'0',visibility:'hidden',pointerEvents:'none'});
     // Use the picture as the sizing box, with canvas stacked inside the same footprint.
     p.style.position='relative';p.append(c);
     return state(c,i);
   });
   register({target,states,active:true,lift:null,ready(){
    for(const s of states) if(s.canvas.classList.contains('nd-board-die-painted')){
      s.canvas.style.visibility='visible';
      s.canvas.previousElementSibling.style.visibility='hidden';
    }
   }});
   observer?.observe(target);
 }
}
mountPage();

export function mountEmbeddedBoard(doc) {
 const stage=doc.querySelector('main');
 const buttons=[...doc.querySelectorAll('main button.die')];
 if(!stage || buttons.length!==2) return null;
 const states=buttons.map((button,i)=>{
   const c=canvasFor(doc);
   Object.assign(c.style,{
     position:'absolute',width:'8.3%',height:'8.3%',
     left:`calc(${button.style.left} + ${parseFloat(button.style.width)/2}%)`,
     top:`calc(${button.style.top} + ${parseFloat(button.style.height)/2}%)`,
     pointerEvents:'none',zIndex:'9',visibility:'hidden'
   });
   stage.append(c);
   return state(c,i);
 });
 const place=(s,[x,y,scale])=>{
   const direction=s.i ? 1 : -1;
   // Translate relative to an 8.3%-wide layer (its containing board is square).
   s.canvas.style.transform=`translate(${-50+direction*x/0.083}%,${-50+y/0.083}%) scale(${scale})`;
 };
 const observer='IntersectionObserver' in window ? new IntersectionObserver(entries=>{
   group.active=entries[0].isIntersecting;kick();
 }) : null;
 const group={states,active:true,lift:null,place,ready(){
   if (!states.every(s=>s.canvas.classList.contains('nd-board-die-painted'))) return;
   states.forEach(s=>s.canvas.style.visibility='visible');
   if(group.didHide) return;
   group.didHide=true;
   buttons.forEach(button=>{
     button.style.visibility='hidden';
     button.previousElementSibling.classList.remove('original');
     button.previousElementSibling.previousElementSibling.classList.remove('original');
   });
 }};
 for(const s of states)place(s,[0,0,1]);
 register(group);
 const frame=doc.defaultView.frameElement;
 if(frame) observer?.observe(frame);
 return {
   roll(){
     if(reduced.matches || group.lift!==null)return;
     group.lift=performance.now();
     const first=Math.random()<.5 ? 0 : 1;
     states.forEach((s,i)=>{s.goal=orientation(i===0?first:1-first,rand(-.48,.48));s.landing=false;});
     kick();
   },
   dispose(){
     observer?.disconnect();
     live.delete(group);
   }
 };
}
