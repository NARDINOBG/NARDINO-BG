// The two decorative menu dice live in their existing slot, measured in
// slot-height units. This simulation never touches the logo die or game dice.
const radius=.335, dt=1/120, speed=.155;
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const pips=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
export function newOrbitPair(w,random=Math.random){
 const turn=(random()-.5)*.23;
 return [{x:radius+.008,y:.45,vx:speed,vy:turn,rx:22,ry:-31,rz:5},
         {x:w-radius-.008,y:.55,vx:-speed*.93,vy:-turn*.35,rx:-17,ry:34,rz:-8}];
}
function contain(d,w){
 if(d.x<radius){d.x=radius+(radius-d.x);d.vx=Math.abs(d.vx);}
 if(d.x>w-radius){d.x=w-radius-(d.x-(w-radius));d.vx=-Math.abs(d.vx);}
 if(d.y<radius){d.y=radius+(radius-d.y);d.vy=Math.abs(d.vy);}
 if(d.y>1-radius){d.y=1-radius-(d.y-(1-radius));d.vy=-Math.abs(d.vy);}
 d.x=Math.min(w-radius,Math.max(radius,d.x));d.y=Math.min(1-radius,Math.max(radius,d.y));
}
export function advanceOrbitPair(pair,w,elapsed){
 const [a,b]=pair;
 for(const d of pair){d.x+=d.vx*elapsed;d.y+=d.vy*elapsed;contain(d,w);}
 let nx=b.x-a.x,ny=b.y-a.y,dist=Math.hypot(nx,ny);
 if(dist>=radius*2)return false;
 if(dist<1e-7){nx=1;ny=0;dist=1e-7;}else{nx/=dist;ny/=dist;}
 const separation=radius*2-dist+2e-5;
 // Separate along the contact normal without reflecting a wall merely
 // because the separation correction touched it.
 const room=(d,x,y)=>Math.max(0,Math.min(
  x>0?(w-radius-d.x)/x:x<0?(radius-d.x)/x:Infinity,
  y>0?(1-radius-d.y)/y:y<0?(radius-d.y)/y:Infinity
 ));
 const aa=room(a,-nx,-ny),bb=room(b,nx,ny);
 const sa=Math.min(aa,Math.max(separation*.5,separation-bb));
 const sb=Math.min(bb,separation-sa);
 a.x-=nx*sa;a.y-=ny*sa;b.x+=nx*sb;b.y+=ny*sb;
 const v=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
 if(v>0){a.vx-=v*nx;a.vy-=v*ny;b.vx+=v*nx;b.vy+=v*ny;}
 return v>0;
}
function cube(){
 const mover=document.createElement('span'), die=document.createElement('span');
 mover.className='nd-orbit-mover';die.className='nd-orbit-cube';mover.append(die);
 // Opposite faces add to seven. Painted surfaces only; rotation is real 3-D.
 [1,6,3,4,2,5].forEach((num,i)=>{
  const face=document.createElement('span');face.className='nd-orbit-face';face.dataset.face=String(i);
  for(const cell of pips[num]){
   const dot=document.createElement('i');dot.style.gridArea=(1+Math.floor(cell/3))+' / '+(1+cell%3);face.append(dot);
  }
  die.append(face);
 });
 return {mover,die};
}
export function mountMenuOrbit(slot,section=slot){
 if(!slot||slot.dataset.ndOrbitMounted)return;slot.dataset.ndOrbitMounted='';
 const stage=document.createElement('span');stage.className='nd-orbit-stage';stage.setAttribute('aria-hidden','true');
 const actors=[cube(),cube()];stage.append(...actors.map(x=>x.mover));slot.append(stage);
 let pair,raf=0,timer=0,last=0,bank=0,height=0,width=2,visible=true;
 const root=document.documentElement;
 const ok=()=>slot.isConnected&&visible&&!slot.hidden&&!section.hidden&&!document.hidden&&!reduced?.matches&&root.dataset.labAnimations!=='off'&&!root.hasAttribute('data-nd-intro')&&height>0;
 function fit(){
  const r=slot.getBoundingClientRect();
  if(!r.height)return;
  const next=Math.max(1.6,r.width/r.height);
  if(pair&&Math.abs(next-width)>.01)for(const d of pair){d.x*=next/width;contain(d,next);}
  width=next;height=r.height;stage.style.setProperty('--nd-orbit-edge',height*.47+'px');
 }
 function stop(){clearTimeout(timer);cancelAnimationFrame(raf);timer=raf=0;last=bank=0;delete slot.dataset.ndOrbitRunning;}
 function dispose(){
  stop();visibleWatch?.disconnect();boxWatch?.disconnect();stateWatch.disconnect();
  document.removeEventListener('visibilitychange',refresh);window.removeEventListener('pagehide',stop);
  window.removeEventListener('pageshow',refresh);window.removeEventListener('nardino-menu-revealed',refresh);
  reduced?.removeEventListener?.('change',refresh);
 }
 function refresh(){
  if(!slot.isConnected){dispose();return;}
  fit();
  if(!ok()){stop();return;}
  if(raf||timer)return;
  const wait=Number(section.dataset.ndDiceReadyAt||0)-performance.now();
  if(wait>10){timer=setTimeout(()=>{timer=0;refresh();},wait);return;}
  if(!pair)pair=newOrbitPair(width);
  last=0;raf=requestAnimationFrame(draw);
 }
 function draw(now){
  raf=0;if(!ok()){stop();return;}
  const elapsed=last?Math.min(.05,(now-last)/1000):0;last=now;bank+=elapsed;
  while(bank>=dt){advanceOrbitPair(pair,width,dt);bank-=dt;}
  pair.forEach((d,i)=>{
   const n=i?-1:1;
   d.rx=(d.rx+elapsed*8*n)%360;d.ry=(d.ry+elapsed*(i?10:11)*n)%360;d.rz=(d.rz+elapsed*4*n)%360;
   const {mover,die}=actors[i];
   mover.style.transform='translate3d('+(d.x*height).toFixed(2)+'px,'+(d.y*height).toFixed(2)+'px,0)';
   die.style.transform='translate(-50%,-50%) rotateX('+d.rx.toFixed(2)+'deg) rotateY('+d.ry.toFixed(2)+'deg) rotateZ('+d.rz.toFixed(2)+'deg)';
  });
  if(!slot.hasAttribute('data-nd-orbit-running'))slot.dataset.ndOrbitRunning='';raf=requestAnimationFrame(draw);
 }
 const stateWatch=new MutationObserver(refresh);
 stateWatch.observe(root,{attributes:true,attributeFilter:['data-nd-intro','data-lab-animations']});
 stateWatch.observe(section,{attributes:true,attributeFilter:['hidden']});
 if(slot!==section)stateWatch.observe(slot,{attributes:true,attributeFilter:['hidden']});
 const visibleWatch=typeof IntersectionObserver==='function'?new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();}):null;
 visibleWatch?.observe(slot);
 const boxWatch=typeof ResizeObserver==='function'?new ResizeObserver(refresh):null;boxWatch?.observe(slot);
 document.addEventListener('visibilitychange',refresh);window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',refresh);window.addEventListener('nardino-menu-revealed',refresh);
 reduced?.addEventListener?.('change',refresh);refresh();
}
