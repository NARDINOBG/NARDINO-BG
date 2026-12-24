import {createBoardDieRenderer} from '../board-dice-renderer.mjs?v=313-free-spin';

// Presentation-only dice. The match and AI never import this module.
const size = 160;
// Convex pockets on the felt, inset for the whole die. Each roll-out stays inside its
// pocket so it can't pass through the checker stacks or end up on the frame or hinge.
export const FLOOR_POCKETS = {
 left:[[25.1,43.8,35.5,45],[25.9,31.5,32.5,57],[39.8,43.8,32.4,47.4]],
 right:[[62.8,79.8,35.4,48],[62.8,73,26.3,58],[74,81.65,43,48.8],[59.3,71,38.8,40]]
};
const MIN_GAP = 7.2;
const FACE_NORMALS = [null,[0,0,1],[1,0,0],[0,-1,0],[0,1,0],[-1,0,0],[0,0,-1]];
const CAMERA_PITCH = .597;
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
export function facePose(value,yaw,pitch=CAMERA_PITCH){
 const [axis,angle]=STOPS[value];
 // Spin around the board's normal, then view the board from a fixed camera angle.
 // The same face remains on top regardless of yaw, with two smaller sides in view.
 return norm(mul(qrot([1,0,0],pitch),mul(qrot([0,0,1],yaw),qrot(axis,angle))));
}

// Reuse the icon's quaternion rotation and exact face poses without its decorative roll RNG.
export function previewDieSpinMatrix(face, seconds, index=0, progress=null){
 const other=index%2===1,sign=other?-1:1,phase=progress===null?seconds:seconds*4.5;
 const axis=norm([Math.sin(phase*.31+index*Math.PI/2),Math.cos(phase*.26+index*Math.PI/2),.15]);
 const base=facePose(face,other?-.76:.69);
 if(progress===null)return matrix(norm(mul(qrot(axis,seconds*(other?.59:.84)*sign),base)));
 const t=clamp(progress),angle=t<.38?t*12*sign:mix(.38*12*sign,sign*Math.PI*4.5,1-(1-(t-.38)/.62)**1.48);
 const motion=norm(mul(qrot(axis,angle),base));
 return matrix(slerp(motion,facePose(face,0,0),smooth((t-.69)/.31)));
}
export function planRoll(starts,side,rng=Math.random){
 const target=side==='right'?'left':'right';
 const pockets=FLOOR_POCKETS[target];
 const between=(a,b)=>mix(a,b,rng());
 const aim=(box)=>[between(box[0],box[1]),between(box[2],box[3])];
 const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const yaw=()=>between(.53,1.02)+Math.floor(rng()*4)*Math.PI/2;
 let route;
 for(let attempt=0;attempt<32;attempt++){
  const boxes=starts.map(()=>pockets[Math.floor(rng()*pockets.length)]);
  const ends=boxes.map(aim);
  if(gap(...ends)<MIN_GAP)continue;
  const lands=ends.map((end,i)=>{
   const box=boxes[i];
   let best=aim(box);
   for(let n=0;n<12;n++){
    const candidate=aim(box),d=gap(end,candidate);
    if(d>=3.5&&d<=14)return candidate;
    if(Math.abs(d-8)<Math.abs(gap(end,best)-8))best=candidate;
   }
   const d=gap(end,best);
   return d>14?end.map((x,j)=>mix(x,best[j],14/d)):best;
  });
  // Avoid sending either die through the other's resting spot during the roll-out.
  const nearPath=(p,a,b)=>{
   const x=b[0]-a[0],y=b[1]-a[1], t=clamp(((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1));
   return gap(p,[a[0]+t*x,a[1]+t*y]);
  };
  if(nearPath(ends[0],lands[1],ends[1])<5.5||nearPath(ends[1],lands[0],ends[0])<5.5)continue;
  route={ends,lands};break;
 }
 if(!route){
  const [a,b,c,d]=pockets[0];
  route={ends:[[a,c],[b,d]],lands:[[a+3,d],[b-3,c]]};
 }
 const order=rng()<.5?[0,1]:[1,0];
 return {
  target, duration:between(1570,1850),
  paths:order.map((j,i)=>{
   const end=route.ends[j],land=route.lands[j],rollDir=end.map((x,k)=>x-land[k]);
   return {
     start:starts[i].slice(),end,land,
     apex:[50+(i?4.75:-4.75),i?11.9:10.7],
     rise:i?between(.014,.039):0,
     hit:between(.55,.625)+i*.048,
     hop1:between(1.30,3.22),hop2:between(.43,1.40),
     split:between(.40,.54),rest:between(.82,.94),
     rollAxis:norm([-rollDir[1],rollDir[0],between(-1.6,1.6)]),
     tumbling:norm([between(-.8,.8),i?-1:1,between(-.54,.54)]),
     value:1+Math.floor(rng()*6),yaw:yaw(),
     spin:between(.95,2.25)*Math.PI*2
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
 const glide=smooth(1-(1-q)**1.8);
 let height=0;
 if(q<path.split)height=path.hop1*Math.sin(Math.PI*q/path.split);
 else if(q<path.rest)height=path.hop2*Math.sin(Math.PI*(q-path.split)/(path.rest-path.split));
 return [mix(land[0],end[0],glide),mix(land[1],end[1],glide),1+.16*smooth(q)+height*.016,height];
}

// iOS low-power devices and missing WebGL get the same three-sided landing pose.
const FACES = [
 null,(u,v)=>[u,v,.5],(u,v)=>[.5,v,-u],(u,v)=>[u,-.5,v],
 (u,v)=>[u,.5,-v],(u,v)=>[-.5,v,u],(u,v)=>[-u,v,-.5]
];
function colorFallback(ctx,s){
 const m=matrix(s.pose);
 const transform=([a,b,c])=>[m[0]*a+m[4]*b+m[8]*c,m[1]*a+m[5]*b+m[9]*c,m[2]*a+m[6]*b+m[10]*c];
 const project=p=>{
  const [x,y,z]=transform(p), scale=72/(1-z/8.64);
  return [80+x*scale,80+y*scale];
 };
 ctx.clearRect(0,0,size,size);
 for(let value=1;value<=6;value++){
  const depth=transform(FACE_NORMALS[value])[2];
  if(depth<=.06)continue;
  const point=(u,v)=>project(FACES[value](u,v));
  const polygon=[point(-.5,-.5),point(.5,-.5),point(.5,.5),point(-.5,.5)];
  const g=ctx.createLinearGradient(...polygon[0],...polygon[2]);
  const main=value===s.value;
  g.addColorStop(0,main?'#fff5c0':'#edbc6c');
  g.addColorStop(.5,main?'#ecb65b':'#b57935');
  g.addColorStop(1,main?'#bf7d35':'#74401c');
  ctx.beginPath();polygon.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  ctx.fillStyle=g;ctx.fill();ctx.lineJoin='round';ctx.lineWidth=1.65;ctx.strokeStyle='#9b5f2f';ctx.stroke();
  ctx.fillStyle=value===1?'#9c242c':'#292016';
  for(const [x,y] of PIPS[value]){
   ctx.beginPath();
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6,xy=point(x*.235+.083*Math.cos(a),y*.235+.083*Math.sin(a));
    if(i)ctx.lineTo(...xy);else ctx.moveTo(...xy);
   }
   ctx.closePath();ctx.fill();
  }
 }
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
  const value=i?6:1, yaw=i?.88:-.66;
  return {canvas,ctx:canvas.getContext('2d'),shadow,button,value,yaw,point,phase:i?.8:.2,pose:facePose(value,yaw),painted:false};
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
   place(s,[...s.point,1.16]);show(s,true);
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
    s.pose=norm(mul(qrot(axis,angle),facePose(s.value,s.yaw)));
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
   else {for(const s of layers){place(s,[...s.point,settled?1.16:1]);show(s,true);}concealOld();}
  }else kick();
 }
 const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();}):null;
 if(doc.defaultView.frameElement)observer?.observe(doc.defaultView.frameElement);
 const pollInit=()=>{if(reduced.matches)sync();else {layers.forEach(s=>{place(s,[...s.point,settled?1.16:1]);show(s,settled);});concealOld();kick();}};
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
    p.goal=facePose(p.value,p.yaw);delete layers[i].canvas.dataset.dieFace;
   });
   stage.dataset.menuDiceMotion='rolling';
   flight={...plan,start:performance.now()};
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
