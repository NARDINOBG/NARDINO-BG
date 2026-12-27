// The two decorative menu dice live in their existing slot, measured in
// slot-height units. This simulation never touches the logo die or game dice.
const radius=.335, dt=1/120, speed=.155;
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
let atlas;
const pips=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
export function newOrbitPair(w,random=Math.random){
 const turn=(random()-.5)*.23;
 return [{x:radius+.008,y:.45,vx:speed,vy:turn,rx:22,ry:-31,rz:5},
         {x:w-radius-.008,y:.55,vx:-speed*.93,vy:-turn*.35,rx:-17,ry:34,rz:-8}];
}
function contain(d,w,h=1){
 if(d.x<radius){d.x=radius+(radius-d.x);d.vx=Math.abs(d.vx);}
 if(d.x>w-radius){d.x=w-radius-(d.x-(w-radius));d.vx=-Math.abs(d.vx);}
 if(d.y<radius){d.y=radius+(radius-d.y);d.vy=Math.abs(d.vy);}
 if(d.y>h-radius){d.y=h-radius-(d.y-(h-radius));d.vy=-Math.abs(d.vy);}
 d.x=Math.min(w-radius,Math.max(radius,d.x));d.y=Math.min(h-radius,Math.max(radius,d.y));
}
export function advanceOrbitPair(pair,w,elapsed,h=1,obstacles=[]){
 const [a,b]=pair;
 for(const d of pair){d.x+=d.vx*elapsed;d.y+=d.vy*elapsed;contain(d,w,h);for(const block of obstacles)bounceOrbitObstacle(d,block);contain(d,w,h);}
 let nx=b.x-a.x,ny=b.y-a.y,dist=Math.hypot(nx,ny);
 if(dist>=radius*2)return false;
 if(dist<1e-7){nx=1;ny=0;dist=1e-7;}else{nx/=dist;ny/=dist;}
 const separation=radius*2-dist+2e-5;
 // Separate along the contact normal without reflecting a wall merely
 // because the separation correction touched it.
 const room=(d,x,y)=>Math.max(0,Math.min(
  x>0?(w-radius-d.x)/x:x<0?(radius-d.x)/x:Infinity,
  y>0?(h-radius-d.y)/y:y<0?(radius-d.y)/y:Infinity
 ));
 const aa=room(a,-nx,-ny),bb=room(b,nx,ny);
 const sa=Math.min(aa,Math.max(separation*.5,separation-bb));
 const sb=Math.min(bb,separation-sa);
 a.x-=nx*sa;a.y-=ny*sa;b.x+=nx*sb;b.y+=ny*sb;
 const v=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
 if(v>0){a.vx-=v*nx;a.vy-=v*ny;b.vx+=v*nx;b.vy+=v*ny;}
 return v>0;
}
export function bounceOrbitObstacle(d,b){
 const {l,t,r,z}=b;
 if(d.x<l-radius||d.x>r+radius||d.y<t-radius||d.y>z+radius)return false;
 let nx,ny,over;
 if(b.mask){
  const {cells,n}=b.mask,gx=n/(r-l),gy=n/(z-t);
  const ix=Math.min(n-1,Math.max(0,Math.floor((d.x-l)*gx))),iy=Math.min(n-1,Math.max(0,Math.floor((d.y-t)*gy)));
  const inRect=d.x>=l&&d.x<=r&&d.y>=t&&d.y<=z,inside=inRect&&cells[iy*n+ix];
  const reach=inside?Math.ceil(radius*Math.max(gx,gy))*2+3:Math.ceil(radius*Math.max(gx,gy))+2;
  let best=Infinity,ox=0,oy=0;
  for(let y=Math.max(0,iy-reach);y<=Math.min(n-1,iy+reach);y++){
   const row=y*n,dy=d.y-(t+(y+.5)/gy);
   for(let x=Math.max(0,ix-reach);x<=Math.min(n-1,ix+reach);x++){
    if(Boolean(cells[row+x])===Boolean(inside))continue;
    const dx=d.x-(l+(x+.5)/gx),ds=dx*dx+dy*dy;
    if(ds<best){best=ds;ox=dx;oy=dy;}
   }
  }
  if(best===Infinity)return false;
  const len=Math.sqrt(best),margin=.5*Math.hypot(1/gx,1/gy);
  if(!inside&&len>=radius+margin)return false;
  if(len<1e-7){nx=d.vx>0?-1:1;ny=0;}else{nx=(inside?-1:1)*ox/len;ny=(inside?-1:1)*oy/len;}
  over=radius+margin+(inside?len:-len);
 }else{
  const x=Math.max(l,Math.min(r,d.x)),y=Math.max(t,Math.min(z,d.y));
  const dx=d.x-x,dy=d.y-y,q=Math.hypot(dx,dy);
  if(q>=radius)return false;
  if(q>1e-7){nx=dx/q;ny=dy/q;over=radius-q;}
  else{
   const edges=[[d.x-l,-1,0],[r-d.x,1,0],[d.y-t,0,-1],[z-d.y,0,1]].sort((a,b)=>a[0]-b[0]);
   nx=edges[0][1];ny=edges[0][2];over=radius+edges[0][0];
  }
 }
 d.x+=nx*(over+1e-5);d.y+=ny*(over+1e-5);
 const vn=d.vx*nx+d.vy*ny;
 if(vn<0){d.vx-=2*vn*nx;d.vy-=2*vn*ny;return true;}
 return false;
}
const logoCache=new WeakMap();
function logoSilhouette(host){
 const brand=host.shadowRoot?.querySelector('.brand');
 if(!brand)return null;
 const r=brand.getBoundingClientRect(),art=[...brand.querySelectorAll('.art,.reference-crown')];
 if(r.width<2||r.height<2||!art.length||art.some(img=>!img.complete||!img.naturalWidth))return null;
 const n=96;
 const sizes=art.map(img=>img.getBoundingClientRect());
 const b=brand.querySelector('.dice')?.getBoundingClientRect();
 const key=[r.width,r.height,...sizes.flatMap(x=>[x.left-r.left,x.top-r.top,x.width,x.height]),...(b?[b.left-r.left,b.top-r.top,b.width,b.height]:[])].map(x=>x.toFixed(1)).join(':');
 let prior=logoCache.get(host);
 if(prior?.key===key)return {rect:r,mask:prior.mask};
 const canvas=document.createElement('canvas');canvas.width=canvas.height=n;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return null;
 const slot=x=>[(x.left-r.left)*n/r.width,(x.top-r.top)*n/r.height,x.width*n/r.width,x.height*n/r.height];
 art.forEach((img,i)=>ctx.drawImage(img,...slot(sizes[i])));
 if(b){ctx.fillStyle='#fff';ctx.fillRect(...slot(b));}
 const corners=ctx.getImageData(0,0,n,n).data,cells=new Uint8Array(n*n);
 for(let i=0;i<cells.length;i++)cells[i]=corners[i*4+3]>60?1:0;
 const mask={n,cells};logoCache.set(host,{key,mask});
 return {rect:r,mask};
}
function cube(){
 const mover=document.createElement('span'), die=document.createElement('span');
 const canvas=document.createElement('canvas');canvas.className='nd-orbit-gold';canvas.width=canvas.height=96;
 let ctx;try{ctx=canvas.getContext('2d',{alpha:true});}catch{}
 mover.className='nd-orbit-mover';die.className='nd-orbit-cube';mover.append(die);
 // Opposite faces add to seven. Painted surfaces only; rotation is real 3-D.
 [1,6,3,4,2,5].forEach((num,i)=>{
  const face=document.createElement('span');face.className='nd-orbit-face';face.dataset.face=String(i);
  for(const cell of pips[num]){
   const dot=document.createElement('i');dot.style.gridArea=(1+Math.floor(cell/3))+' / '+(1+cell%3);face.append(dot);
  }
  die.append(face);
 });
 mover.append(canvas);return {mover,die,canvas,ctx};
}
export function mountMenuOrbit(slot,section=slot){
 if(!slot||slot.dataset.ndOrbitMounted)return;slot.dataset.ndOrbitMounted='';
 const stage=document.createElement('span');stage.className='nd-orbit-stage';stage.setAttribute('aria-hidden','true');
 const actors=[cube(),cube()];stage.append(...actors.map(x=>x.mover));document.body.append(stage);
 const phone=matchMedia('(pointer:coarse) and (max-height:950px)');
 if(!atlas){atlas=new Image();atlas.decoding='async';atlas.src=new URL('./menu-posters/menu-logo-gold-orbit.webp?v=495',import.meta.url).href;}
 let pair,raf=0,timer=0,last=0,bank=0,unit=0,width=2,height=1,vis=true,arrival=null,spin=0,lastArt=-1;
 let landscape=false,originX=0,originY=0,lane=.5,blocks=[],lastMap=-Infinity,spinKick=0;
 const safe=document.createElement('span');safe.className='nd-orbit-insets';stage.append(safe);
 const layer=section.closest('.lab-entry');
 function mapObstacles(){
  if(!landscape||!layer){blocks=[];return;}
  const toBlock=(r,mask)=>({l:(r.left-originX)/unit,t:(r.top-originY)/unit,r:(r.right-originX)/unit,z:(r.bottom-originY)/unit,mask});
  const add=element=>{const a=element.getBoundingClientRect();if(a.width>1&&a.height>1&&getComputedStyle(element).visibility==='visible')blocks.push(toBlock(a));};
  blocks=[];
  const card=section.querySelector('.lab-entry-card');
  if(card){const modes=section.querySelector('.lab-entry-modes');add(modes??card);}
  for(const el of layer.querySelectorAll('.lab-entry-tools button,.lab-entry-tools a,[role="dialog"][open]'))add(el);
  const logo=layer.querySelector('.lab-menu-brand');
  if(logo){const shape=logoSilhouette(logo);if(shape)blocks.push(toBlock(shape.rect,shape.mask));else add(logo);}
  // iOS exposes edge insets, not the sensor's exact contour. Preserve a
  // centered obstacle on each side for which it reports an unsafe inset.
  const cs=getComputedStyle(safe),l=parseFloat(cs.paddingLeft)||0,r=parseFloat(cs.paddingRight)||0;
  const band=Math.min(height*.68,124/unit),y=(height-band)*.5;
  if(l>0)blocks.push({l:-1,r:l/unit,t:y,z:y+band});
  if(r>0)blocks.push({l:width-r/unit,r:width+1,t:y,z:y+band});
 }
 const root=document.documentElement;
 const ok=()=>slot.isConnected&&vis&&!slot.hidden&&!section.hidden&&!document.hidden&&!reduced?.matches&&root.dataset.labAnimations!=='off'&&!root.hasAttribute('data-nd-intro')&&unit>0;
 function fit(){
  const r=slot.getBoundingClientRect();
  if(!r.height){unit=0;return;}
  const viewport=window.visualViewport;
  const mobile=phone.matches;
  const left=mobile?(viewport?.offsetLeft??0):r.left;
  const xSpan=mobile?(viewport?.width??innerWidth):r.width;
  const bottom=mobile?((viewport?.offsetTop??0)+(viewport?.height??innerHeight)-2):r.bottom;
  const wide=mobile&&(viewport?.width??innerWidth)>(viewport?.height??innerHeight);
  const top=wide?(viewport?.offsetTop??0):r.top;
  const nextUnit=Math.min(r.height,Math.max(0,bottom-r.top));
  if(nextUnit<8){unit=0;return;}
  const w=Math.max(1.6,xSpan/nextUnit),h=Math.max(1,(bottom-top)/nextUnit);
  if(pair&&(Math.abs(w-width)>.02||Math.abs(h-height)>.02)){
   for(const d of pair){d.x*=w/width;d.y*=h/height;if(!arrival)contain(d,w,h);}
  }
  if(landscape!==wide&&pair){
   const change=wide?4:.25;
   for(const d of pair){d.vx*=change;d.vy*=change;}
  }
  landscape=wide;width=w;height=h;unit=nextUnit;originX=left;originY=top;
  lane=(r.top-top+nextUnit*.5)/nextUnit;lastMap=-Infinity;
  stage.style.cssText='left:'+left+'px;top:'+top+'px;width:'+xSpan+'px;height:'+(bottom-top)+'px;--nd-orbit-edge:'+(unit*.47)+'px;--nd-orbit-render:'+(unit*.70)+'px';
 }
 function begin(){
  const offset=Math.min(radius*(.40+Math.random()*.21),(height-2*radius)*.43)*(Math.random()<.5?-1:1);
  const center=Math.min(height-radius-Math.abs(offset),Math.max(radius+Math.abs(offset),landscape?lane:height*.48));
  const half=Math.sqrt(radius*radius-offset*offset)*.999995;
  const ys=[center-offset,center+offset];
  const begins=[-radius,width+radius];
  pair=newOrbitPair(width);
  pair.forEach((d,i)=>{d.x=begins[i];d.y=ys[i];d.vx=(i?-speed:speed)*(landscape?4:1);d.vy=0;});
  arrival={t:0,duration:Math.min(5.4,Math.max(2.1,width*.75))*(landscape?.5:1),offset,half};
 }
 function stop(){clearTimeout(timer);cancelAnimationFrame(raf);timer=raf=0;last=bank=0;delete slot.dataset.ndOrbitRunning;delete stage.dataset.running;}
 function dispose(){
  stop();stage.remove();visibleWatch?.disconnect();boxWatch?.disconnect();stateWatch.disconnect();
  document.removeEventListener('visibilitychange',refresh);window.removeEventListener('pagehide',stop);
  window.removeEventListener('pageshow',refresh);window.removeEventListener('nardino-menu-revealed',refresh);
  window.removeEventListener('resize',refresh);window.visualViewport?.removeEventListener('resize',refresh);
  window.removeEventListener('scroll',refresh,true);reduced?.removeEventListener?.('change',refresh);
 }
 function refresh(){
  if(!slot.isConnected){dispose();return;}
  fit();
  if(!ok()){stop();return;}
  if(raf||timer)return;
  const wait=Number(section.dataset.ndDiceReadyAt||0)-performance.now();
  if(wait>10){timer=setTimeout(()=>{timer=0;refresh();},wait);return;}
  if(!pair)begin();
  last=0;raf=requestAnimationFrame(draw);
 }
 function renderGold(actor,phase){
  if(!actor.ctx||!atlas.complete||!atlas.naturalWidth)return;
  const size=atlas.naturalWidth/12,n=actor.canvas.width,index=Math.floor(phase)%96,f=phase%1;
  const draw=(k,a)=>{actor.ctx.globalAlpha=a;actor.ctx.drawImage(atlas,k%12*size,Math.floor(k/12)*size,size,size,0,0,n,n);};
  actor.ctx.globalCompositeOperation='source-over';actor.ctx.globalAlpha=1;actor.ctx.clearRect(0,0,n,n);draw(index,1-f);
  actor.ctx.globalCompositeOperation='lighter';draw((index+1)%96,f);
  actor.mover.classList.add('nd-logo-gold-rendered');
 }
 function draw(now){
  raf=0;if(!ok()){stop();return;}
  const elapsed=last?Math.min(.05,(now-last)/1000):0;last=now;if(now-lastMap>230){lastMap=now;mapObstacles();}
  if(arrival){
   const a=arrival;a.t+=elapsed;const t=Math.min(1,a.t/a.duration);
   // A straight approach with a soft ease into the first contact.
   const u=landscape?t*(.72+.28*t):t*t*(3-2*t);
   pair[0].x=-radius+(width*.5-a.half+radius)*u;
   pair[1].x=width+radius-(width*.5-a.half+radius)*u;
   if(t===1){
    if(advanceOrbitPair(pair,width,0,height)&&landscape)spinKick=.36;
    arrival=null;
   }
  }else{
   bank+=elapsed;while(bank>=dt){if(advanceOrbitPair(pair,width,dt,height,blocks)&&landscape)spinKick=.29;bank-=dt;}
  }
  const turnElapsed=elapsed*(1+(landscape?spinKick:0));
  spin+=turnElapsed;spinKick*=Math.exp(-elapsed*3.6);
  const artwork=now-lastArt>30;if(artwork)lastArt=now;
  pair.forEach((d,i)=>{
   const n=i?-1:1;
   d.rx=(d.rx+turnElapsed*8*n)%360;d.ry=(d.ry+turnElapsed*(i?10:11)*n)%360;d.rz=(d.rz+turnElapsed*4*n)%360;
   const actor=actors[i],{mover,die}=actor;
   mover.style.transform='translate3d('+(d.x*unit).toFixed(2)+'px,'+(d.y*unit).toFixed(2)+'px,0)';
   die.style.transform='translate(-50%,-50%) rotateX('+d.rx.toFixed(2)+'deg) rotateY('+d.ry.toFixed(2)+'deg) rotateZ('+d.rz.toFixed(2)+'deg)';
   if(artwork)renderGold(actor,(96+(i?58:20)+spin*(i?-2.9:3.2)%96)%96);
  });
  if(!slot.hasAttribute('data-nd-orbit-running'))slot.dataset.ndOrbitRunning='';
  if(!stage.hasAttribute('data-running'))stage.dataset.running='';
  raf=requestAnimationFrame(draw);
 }
 const stateWatch=new MutationObserver(refresh);
 stateWatch.observe(root,{attributes:true,attributeFilter:['data-nd-intro','data-lab-animations']});
 stateWatch.observe(section,{attributes:true,attributeFilter:['hidden']});
 if(slot!==section)stateWatch.observe(slot,{attributes:true,attributeFilter:['hidden']});
 const visibleWatch=typeof IntersectionObserver==='function'?new IntersectionObserver(([entry])=>{vis=entry.isIntersecting;refresh();}):null;
 visibleWatch?.observe(slot);
 const boxWatch=typeof ResizeObserver==='function'?new ResizeObserver(refresh):null;boxWatch?.observe(slot);
 document.addEventListener('visibilitychange',refresh);window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',refresh);window.addEventListener('nardino-menu-revealed',refresh);
 window.addEventListener('resize',refresh,{passive:true});window.visualViewport?.addEventListener('resize',refresh,{passive:true});
 window.addEventListener('scroll',refresh,{passive:true,capture:true});
 reduced?.addEventListener?.('change',refresh);refresh();
}
