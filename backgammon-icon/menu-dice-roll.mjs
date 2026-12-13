import {createBoardDieRenderer} from '../board-dice-renderer.mjs?v=313-free-spin';

// Presentation-only dice. The match and AI never import this module.
const size = 160;
const HOLD_RANGE = { left:[24,39.5], right:[62.5,78.8] };
const FLOOR_Y = [35.8,48.2];
const STOPS = [null,[[0,1,0],0],[[0,1,0],-Math.PI/2],[[1,0,0],-Math.PI/2],[[1,0,0],Math.PI/2],[[0,1,0],Math.PI/2],[[0,1,0],Math.PI]];
const PIPS = [null,[[0,0]],[[-1,-1],[1,1]],[[-1,-1],[0,0],[1,1]],[[-1,-1],[-1,1],[1,-1],[1,1]],[[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]];
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const mag=v=>Math.hypot(...v);
const norm=v=>v.map(n=>n/(mag(v)||1));
const mul=([a,b,c,d],[x,y,z,w])=>[d*x+a*w+b*z-c*y,d*y-a*z+b*w+c*x,d*z+a*y-b*x+c*w,d*w-a*x-b*y-c*z];
const qrot=(axis,rad)=>[...axis.map(n=>n*Math.sin(rad/2)),Math.cos(rad/2)];
function slerp(a,b,t){
 let c=a.reduce((n,x,i)=>n+x*b[i],0);
 if(c<0){b=b.map(x=>-x);c=-c;}
 if(c>.9995)return norm(a.map((x,i)=>mix(x,b[i],t)));
 const ang=Math.acos(clamp(c,-1,1)),denom=Math.sin(ang);
 return a.map((x,i)=>(x*Math.sin((1-t)*ang)+b[i]*Math.sin(t*ang))/denom);
}
const matrix=([x,y,z,w])=>new Float32Array([
 1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0,2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,
 2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0,0,0,0,1
]);
export function facePose(value,yaw,pitch){
 const [axis,angle]=STOPS[value];
 return norm(mul(qrot([0,0,1],yaw),mul(qrot([1,0,0],pitch),mul(qrot([0,1,0],.15),qrot(axis,angle)))));
}

export function planRoll(starts,side,rng=Math.random){
 const target=side==='right'?'left':'right';
 const [lower,upper]=HOLD_RANGE[target];
 const [loY,hiY]=FLOOR_Y;
 const between=(a,b)=>mix(a,b,rng());
 const aim=()=>[between(lower,upper),between(loY,hiY)];
 let ends=[aim(),aim()];
 for(let n=0;n<13&&mag(ends[0].map((x,i)=>x-ends[1][i]))<8;n++)ends[1]=aim();
 if(mag(ends[0].map((x,i)=>x-ends[1][i]))<8){
  const other=ends[0][0]<(lower+upper)/2?upper:lower;
  const y=ends[0][1]<(loY+hiY)/2?hiY:loY;
  ends[1]=[other,y];
 }
 const first=b=>Math.abs(b[0]-starts[0][0])+Math.abs(b[1]-starts[0][1]);
 if(first(ends[0])>first(ends[1])&&rng()<.54)ends.reverse();
 const facing=target==='left'?-1:1;
 return {
  target,
  paths:ends.map((end,i)=>{
   const dir=rng()<.5?-1:1;
   const land=[clamp(end[0]+dir*between(2.3,5.6),lower,upper),clamp(end[1]+between(-2.7,2.7),loY,hiY)];
   const rollDir=end[0]-land[0]||facing;
   const pitch=between(-.43,-.30);
   return {
     start:starts[i].slice(),end,land,
     apex:[50+(i?4.75:-4.75),i?11.9:10.7],
     rise:i?.022:0,
     hit:between(.59,.64)+i*.045,
     hop1:between(1.65,2.60),hop2:between(.68,1.25),
     rollAxis:norm([between(-.38,.38),Math.sign(rollDir),between(-.4,.4)]),
     tumbling:norm([between(-.8,.8),i?-1:1,between(-.54,.54)]),
     value:1+Math.floor(rng()*6),yaw:between(-.64,.64),pitch,
     spin:between(1.85,2.35)*Math.PI*2
   };
  })
 };
}

export function trajectory(path,t){
 t=clamp(t);
 const {start,end,apex,land,hit,rise}=path;
 if(t<=.34){
  const q=smooth((t-rise)/(.34-rise));
  const spread=8*Math.sin(Math.PI*q)*(apex[0]<50?-1:1);
  return [mix(start[0],apex[0],q)+spread,mix(start[1],apex[1],q),mix(1,2.10,q),0];
 }
 if(t<=hit){
  const q=(t-.34)/(hit-.34);
  return [mix(apex[0],land[0],smooth(q)),mix(apex[1],land[1],q*q),mix(2.10,1,q),0];
 }
 const q=clamp((t-hit)/(1-hit));
 const glide=1-(1-q)**2.15;
 let height=0;
 if(q<.48)height=path.hop1*Math.sin(Math.PI*q/.48);
 else if(q<.87)height=path.hop2*Math.sin(Math.PI*(q-.48)/.39);
 return [mix(land[0],end[0],glide),mix(land[1],end[1],glide),1+height*.016,height];
}

function colorFallback(ctx,s){
 const d=ctx.createLinearGradient(28,25,136,148);
 d.addColorStop(0,'#fff2b9');d.addColorStop(.49,'#e3ad52');d.addColorStop(1,'#80502a');
 ctx.save();ctx.clearRect(0,0,size,size);ctx.translate(80,80);ctx.rotate(s.yaw||0);
 const rounded=(x,y,w,h,r)=>{
  ctx.beginPath();ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
  ctx.fill();ctx.stroke();
 };
 ctx.lineWidth=3;ctx.strokeStyle='#a06934';ctx.fillStyle='#92592b';
 rounded(-45,-34,90,86,13);
 ctx.fillStyle=d;rounded(-45,-45,90,87,13);
 ctx.fillStyle=s.value===1?'#95242e':'#2b1c13';
 for(const [x,y] of PIPS[s.value]){ctx.beginPath();ctx.arc(x*24,y*23-1,5.8,0,Math.PI*2);ctx.fill();}
 ctx.restore();
}
export function mountEmbeddedBoard(doc){
 const stage=doc.querySelector('main');
 const buttons=[...doc.querySelectorAll('main button.die')];
 if(!stage||buttons.length!==2)return null;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const fallback=new Image();
 fallback.src=new URL('./board-die-frames.webp',import.meta.url).href;
 const render=createBoardDieRenderer();
 const layers=buttons.map((button,i)=>{
  const canvas=doc.createElement('canvas'),shadow=doc.createElement('span');
  canvas.width=canvas.height=size;
  canvas.setAttribute('aria-hidden','true');shadow.setAttribute('aria-hidden','true');
  canvas.className='nd-board-die-canvas';shadow.className='nd-board-die-contact';
  Object.assign(canvas.style,{position:'absolute',width:'8.3%',height:'8.3%',left:'50%',top:'50%',pointerEvents:'none',zIndex:'9',visibility:'hidden'});
  Object.assign(shadow.style,{position:'absolute',width:'6.4%',height:'2.0%',left:'50%',top:'50%',pointerEvents:'none',zIndex:'4',visibility:'hidden',background:'radial-gradient(ellipse,#210900a8,transparent 72%)'});
  stage.append(shadow,canvas);
  const point=[parseFloat(button.style.left)+parseFloat(button.style.width)/2,parseFloat(button.style.top)+parseFloat(button.style.height)/2];
  const value=i?6:1, yaw=i?.36:-.29;
  return {canvas,ctx:canvas.getContext('2d'),shadow,button,value,yaw,point,phase:i?.8:.2,pose:facePose(value,yaw,-.36),painted:false};
 });
 let side='right',flight=null,settled=false,visible=true,raf=0,last=0,born=0,didHide=false,disposed=false;
 function place(s,[x,y,scale,height=0],path,t){
  const sWidth=.083,sShadowW=.064,sShadowH=.020;
  s.canvas.style.transform=`translate(${(x-50)/sWidth-50}%,${(y-50)/sWidth-50}%) scale(${scale})`;
  const onFloor=!path||t>=path.hit;
  if(onFloor){
   s.shadow.style.opacity=String(.71-.19*height);
   s.shadow.style.transform=`translate(${(x-50)/sShadowW-50}%,${(y+1.9+height-50)/sShadowH-50}%) scale(${1+height*.17})`;
  }else s.shadow.style.opacity='0';
 }
 function drawDie(s,locked){
  if(!s.ctx)return false;
  if(render?.(s.ctx,matrix(s.pose))){s.canvas.style.rotate='';return true;}
  if(locked){s.canvas.style.rotate='';colorFallback(s.ctx,s);return true;}
  if(!fallback.complete||!fallback.naturalWidth)return false;
  const frame=Math.floor((s.phase%84+84)%84);
  s.ctx.clearRect(0,0,size,size);
  s.ctx.drawImage(fallback,(frame%12)*80,Math.floor(frame/12)*80,80,80,0,0,size,size);
  return true;
 }
 function show(s,locked){
  if(drawDie(s,locked)){
   s.painted=true;
   s.canvas.classList.add('nd-board-die-painted');
   s.canvas.style.visibility='visible';s.shadow.style.visibility='visible';
  }
 }
 function concealOld(){
  if(didHide||!layers.every(s=>s.painted))return;
  didHide=true;
  for(const {button} of layers){
    button.style.visibility='hidden';
    const shadow=button.previousElementSibling;
    if(shadow){shadow.style.visibility='hidden';const repair=shadow.previousElementSibling;if(repair)repair.style.visibility='hidden';}
  }
 }
 function settle(){
  if(!flight)return;
  side=flight.target;
  flight.paths.forEach((p,i)=>{
   const s=layers[i];s.point=p.end;s.value=p.value;s.yaw=p.yaw;s.pose=p.goal;
   s.canvas.dataset.dieFace=String(s.value);
   place(s,[...s.point,1]);show(s,true);
  });
  stage.dataset.menuDiceSide=side;stage.dataset.menuDiceMotion='landed';
  flight=null;settled=true;
  concealOld();
 }
 function tick(now){
  raf=0;
  if(disposed||doc.hidden||!visible){last=0;return;}
  if(!born)born=now;
  const dt=last?Math.min(.04,(now-last)/1000):0;
  last=now;
  if(flight){
   const t=clamp((now-flight.start)/flight.duration);
   if(t>=1){settle();return;}
   flight.paths.forEach((p,i)=>{
    const s=layers[i];
    const q=clamp((t-p.hit)/(1-p.hit));
    if(t<p.hit){
     s.pose=mul(qrot(p.tumbling,t*12*(i?-1:1)),p.from);
    } else {
     // Two distinct tumbles while travelling on the floor; ease the last face flat.
     const roll=mix(0,p.spin,1-(1-q)**1.48);
     const spun=mul(qrot(p.rollAxis,roll),p.impact);
     s.pose=slerp(spun,p.goal,smooth((q-.69)/.31));
    }
    s.phase+=dt*(i?-53:51);
    place(s,trajectory(p,t),p,t);show(s,false);
   });
  }else if(!settled){
   layers.forEach((s,i)=>{
    const age=(now-born)/1000;
    const angle=age*(i?.59:.84);
    const axis=norm([Math.sin(age*.31+i*Math.PI/2),Math.cos(age*.26+i*Math.PI/2),.15]);
    s.pose=norm(mul(qrot(axis,angle),facePose(s.value,s.yaw,-.36)));
    s.phase+=dt*(i?-8.2:7.4);
    place(s,[...s.point,1]);show(s,false);
   });
  }
  concealOld();kick();
 }
 function kick(){
  if(!raf&&!disposed&&visible&&!doc.hidden&&!reduced.matches&&(!settled||flight))raf=requestAnimationFrame(tick);
 }
 function sync(){
  if(disposed)return;
  if(reduced.matches){
   if(raf)cancelAnimationFrame(raf);raf=0;last=0;
   if(flight)settle();
   else {for(const s of layers){place(s,[...s.point,1]);show(s,true);}concealOld();}
  }else kick();
 }
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();}):null;
 if(doc.defaultView.frameElement)observer?.observe(doc.defaultView.frameElement);
 const pollInit=()=>{if(reduced.matches)sync();else {layers.forEach(s=>{place(s,[...s.point,1]);show(s,settled);});concealOld();kick();}};
 fallback.addEventListener('load',pollInit);
 doc.addEventListener('visibilitychange',sync);
 if(reduced.addEventListener)reduced.addEventListener('change',sync);else reduced.addListener?.(sync);
 pollInit();
 return {
  roll(){
   if(flight||disposed)return;
   const plan=planRoll(layers.map(s=>s.point),side);
   plan.paths.forEach((p,i)=>{
    p.from=layers[i].pose;p.impact=mul(qrot(p.tumbling,p.hit*12*(i?-1:1)),p.from);
    p.goal=facePose(p.value,p.yaw,p.pitch);delete layers[i].canvas.dataset.dieFace;
   });
   stage.dataset.menuDiceMotion='rolling';
   flight={...plan,start:performance.now(),duration:1690};
   if(reduced.matches)settle();else kick();
  },
  dispose(){
   disposed=true;
   if(raf)cancelAnimationFrame(raf);
   observer?.disconnect();
   fallback.removeEventListener('load',pollInit);
   doc.removeEventListener('visibilitychange',sync);
   if(reduced.removeEventListener)reduced.removeEventListener('change',sync);else reduced.removeListener?.(sync);
  }
 };
}
