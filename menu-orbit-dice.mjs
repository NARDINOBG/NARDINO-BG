import {createLogoDiePainter,logoPhasePose,turnLogoDie,logoDragGain,logoFlick} from './brand-laurel/dice.mjs?v=533';
// The two decorative menu dice live in their existing slot, measured in
// slot-height units. This simulation never touches the logo die or game dice.
const radius=.335, dt=1/120, speed=.155;
export const DECORATIVE_SPEED_CAP=65;
export const DECORATIVE_CRUISE_SPEED=38;
export const approachProgress=t=>t*(.46+.54*t);
export const impactSpeedFactor=(distance,duration,drift)=>Math.max(1,distance*1.54/(duration*drift));
// Restitution here applies only to extra speed from the staged entrance.
export const afterImpactSurplus=extra=>extra*.64<.09?0:extra*.64;
// A small bounded shift may open the corridor below a fully visible Create Room.
export function roomOrbitLift(gap,dieDiameter,headroom){
 return Math.max(0,Math.min(14,Math.floor(headroom),Math.ceil(dieDiameter+3-gap)));
}
// iOS reports safe insets but not the exact physical cutout. Approximate the
// rounded cutout, not the full protected rectangular inset.
export function roomIslandSize(inset,viewportHeight){
 return {width:inset>0?Math.min(42,Math.max(27,inset*.72)):38,height:Math.min(viewportHeight*.75,126)};
}
const orbitKey='nd-decorative-orbit-session';
let sharedPose=null,orbitOwner=null;
try{
 if(new URLSearchParams(globalThis.location?.search??'').get('intro')==='1')sessionStorage.removeItem(orbitKey);
 else{
  const saved=JSON.parse(sessionStorage.getItem(orbitKey)||'null');
  const finite=d=>['x','y','vx','vy','rx','ry','rz'].every(k=>Number.isFinite(d?.[k]));
  if(saved?.pair?.length===2&&saved.pair.every(finite)&&Number.isFinite(saved.unit)&&saved.unit>0&&Number.isFinite(saved.spin))sharedPose=saved;
 }
}catch{}
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
let atlas;
const Matrix=globalThis.DOMMatrixReadOnly??globalThis.WebKitCSSMatrix;
const pips=[[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
export function newOrbitPair(w,random=Math.random){
 const turn=(random()-.5)*.23;
 return [{x:radius+.008,y:.45,vx:speed,vy:turn,rx:22,ry:-31,rz:5},
         {x:w-radius-.008,y:.55,vx:-speed*.93,vy:-turn*.35,rx:-17,ry:34,rz:-8}];
}
// Measure the die's own box, not the changing room layout or the rotating faces.
export function orbitLogoEdge(measured,logoWidth,logoHeight){
 if(Number.isFinite(measured)&&measured>1)return measured;
 return Math.min(logoWidth*.96,logoHeight*1.06,760)*.267;
}
// Project the same rounded gold mesh as the renderer; ignore the transparent canvas.
const dieHulls=new WeakMap();
const meshTips=[];
for(let axis=0;axis<3;axis++)for(const sign of [-1,1])for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
 const p=[0,0,0];p[axis]=sign*.5;p[(axis+1)%3]=i/6;p[(axis+2)%3]=j/6;
 const scale=.5/Math.pow(p.reduce((a,v)=>a+v**6,0),1/6);
 meshTips.push(p.map(v=>v*scale));
}
function visibleDieHull(pose,scale){
 const pts=meshTips.map(([x,y,z])=>{
  const depth=1-(x*pose.m13+y*pose.m23+z*pose.m33)/8.64;
  return [(x*pose.m11+y*pose.m21+z*pose.m31)*scale/depth,
          (x*pose.m12+y*pose.m22+z*pose.m32)*scale/depth];
 });
 return hullFootprint(pts);
}
function hullFootprint(pts){
 pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const edge=list=>{const out=[];for(const p of list){while(out.length>1&&cross(out.at(-2),out.at(-1),p)<=0)out.pop();out.push(p);}out.pop();return out;};
 const hull=edge(pts).concat(edge(pts.slice().reverse()));
 const max=(x,y)=>Math.max(...hull.map(p=>p[0]*x+p[1]*y));
 return {hull,left:max(-1,0),right:max(1,0),top:max(0,-1),bottom:max(0,1),reach:Math.max(...hull.map(([x,y])=>Math.hypot(x,y)))};
}
const footprint=(d,R)=>dieHulls.get(d)??{left:R,right:R,top:R,bottom:R,reach:R};
function hullExit(a,b,dx,dy,nx,ny){
 const A=dieHulls.get(a)?.hull,B=dieHulls.get(b)?.hull;
 if(!A||!B)return null;
 let lo=-Infinity,hi=Infinity;
 for(const points of [A,B])for(let i=0;i<points.length;i++){
  const p=points[i],q=points[(i+1)%points.length], x=p[1]-q[1],y=q[0]-p[0];
  let amin=Infinity,amax=-Infinity,bmin=Infinity,bmax=-Infinity;
  for(const point of A){const v=point[0]*x+point[1]*y;amin=Math.min(amin,v);amax=Math.max(amax,v);}
  for(const point of B){const v=point[0]*x+point[1]*y;bmin=Math.min(bmin,v);bmax=Math.max(bmax,v);}
  const rate=nx*x+ny*y,offset=dx*x+dy*y,l=amin-bmax-offset,r=amax-bmin-offset;
  if(Math.abs(rate)<1e-9){if(l>0||r<0)return 0;continue;}
  lo=Math.max(lo,Math.min(l/rate,r/rate));hi=Math.min(hi,Math.max(l/rate,r/rate));
  if(hi<lo)return 0;
 }
 return Math.max(0,hi);
}
function contain(d,w,h=1,R=radius){
 const f=footprint(d,R),left=f.left,right=w-f.right,top=f.top,bottom=h-f.bottom;
 const hit=d.x<left||d.x>right||d.y<top||d.y>bottom;
 if(d.x<left){d.x=left+(left-d.x);d.vx=Math.abs(d.vx);}
 if(d.x>right){d.x=right-(d.x-right);d.vx=-Math.abs(d.vx);}
 if(d.y<top){d.y=top+(top-d.y);d.vy=Math.abs(d.vy);}
 if(d.y>bottom){d.y=bottom-(d.y-bottom);d.vy=-Math.abs(d.vy);}
 d.x=Math.min(right,Math.max(left,d.x));
 d.y=Math.min(bottom,Math.max(top,d.y));
 return hit;
}
export function advanceOrbitPair(pair,w,elapsed,h=1,obstacles=[],R=radius,onBarrier,settingsPushes=null){
 const [a,b]=pair;
 for(const d of pair){
  if(settingsPushes?.has(d))continue;
  const previous={x:d.x,y:d.y};
  const step=elapsed*(d.impactFactor??1);
  d.x+=d.vx*step;d.y+=d.vy*step;
  let hit=contain(d,w,h,R);
  for(const block of obstacles){
   if(block.settings ? settingsNormalContact(d,block,w,h,R,previous)===1 : block.strictText ? strictTextBounce(d,block,w,h,Math.max(footprint(d,R).reach,block.clearance))===1 : block.picker ? keepOutsidePicker(d,block,w,h,R)===1 : bounceOrbitObstacle(d,block,R))hit=true;
  }
  if(contain(d,w,h,R))hit=true;
  if(hit)onBarrier?.(d);
 }
 if(settingsPushes?.has(a)||settingsPushes?.has(b))return false;
 let nx=b.x-a.x,ny=b.y-a.y,dist=Math.hypot(nx,ny);
 if(dist>=footprint(a,R).reach+footprint(b,R).reach)return false;
 if(dist<1e-7){nx=1;ny=0;dist=1e-7;}else{nx/=dist;ny/=dist;}
 const touch=hullExit(a,b,0,0,nx,ny)??R*2;
 if(dist>=touch)return false;
 const separation=touch-dist+2e-5;
 // Separate along the contact normal without reflecting a wall merely
 // because the separation correction touched it.
 const room=(d,x,y)=>{const f=footprint(d,R);return Math.max(0,Math.min(
  x>0?(w-f.right-d.x)/x:x<0?(f.left-d.x)/x:Infinity,
  y>0?(h-f.bottom-d.y)/y:y<0?(f.top-d.y)/y:Infinity
 ));};
 const aa=room(a,-nx,-ny),bb=room(b,nx,ny);
 const sa=Math.min(aa,Math.max(separation*.5,separation-bb));
 const sb=Math.min(bb,separation-sa);
 a.x-=nx*sa;a.y-=ny*sa;b.x+=nx*sb;b.y+=ny*sb;
 const v=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
 if(v>0){a.vx-=v*nx;a.vy-=v*ny;b.vx+=v*nx;b.vy+=v*ny;}
 return v>0;
}
export function bounceOrbitObstacle(d,b,R=radius){
 const {l,t,r,z}=b,f=footprint(d,R);
 if(d.x<l-f.right||d.x>r+f.left||d.y<t-f.bottom||d.y>z+f.top)return false;
 const reach=(x,y)=>f.hull?Math.max(...f.hull.map(p=>p[0]*x+p[1]*y)):R;
 let nx,ny,over;
 if(b.mask){
  const {cells,n}=b.mask,gx=n/(r-l),gy=n/(z-t);
  const ix=Math.min(n-1,Math.max(0,Math.floor((d.x-l)*gx))),iy=Math.min(n-1,Math.max(0,Math.floor((d.y-t)*gy)));
  const inRect=d.x>=l&&d.x<=r&&d.y>=t&&d.y<=z,inside=inRect&&cells[iy*n+ix];
  const scan=inside?Math.ceil(f.reach*Math.max(gx,gy))*2+3:Math.ceil(f.reach*Math.max(gx,gy))+2;
  let best=Infinity,ox=0,oy=0;
  for(let y=Math.max(0,iy-scan);y<=Math.min(n-1,iy+scan);y++){
   const row=y*n,dy=d.y-(t+(y+.5)/gy);
   for(let x=Math.max(0,ix-scan);x<=Math.min(n-1,ix+scan);x++){
    if(Boolean(cells[row+x])===Boolean(inside))continue;
    const dx=d.x-(l+(x+.5)/gx),ds=dx*dx+dy*dy;
    if(ds<best){best=ds;ox=dx;oy=dy;}
   }
  }
  if(best===Infinity)return false;
  const len=Math.sqrt(best),margin=.5*Math.hypot(1/gx,1/gy);
  if(len<1e-7){nx=d.vx>0?-1:1;ny=0;}else{nx=(inside?-1:1)*ox/len;ny=(inside?-1:1)*oy/len;}
  const contact=reach(-nx,-ny)+margin;
  if(!inside&&len>=contact)return false;
  over=contact+(inside?len:-len);
 }else{
  const x=Math.max(l,Math.min(r,d.x)),y=Math.max(t,Math.min(z,d.y));
  const dx=d.x-x,dy=d.y-y,q=Math.hypot(dx,dy);
  if(q>1e-7){nx=dx/q;ny=dy/q;over=reach(-nx,-ny)-q;if(over<=0)return false;}
  else{
   const edges=[[d.x-l,-1,0],[r-d.x,1,0],[d.y-t,0,-1],[z-d.y,0,1]].sort((a,b)=>a[0]-b[0]);
   nx=edges[0][1];ny=edges[0][2];over=reach(-nx,-ny)+edges[0][0];
  }
 }
 d.x+=nx*(over+1e-5);d.y+=ny*(over+1e-5);
 const vn=d.vx*nx+d.vy*ny;
 if(vn<0){d.vx-=2*vn*nx;d.vy-=2*vn*ny;return true;}
 return false;
}
// Rectangular picker clearance with viewport-aware escape routes, including narrow phones.
export function keepOutsidePicker(d,b,w,h,R){
 const f=footprint(d,R),p=b.padding??0;
 const l=b.l-f.right-p,r=b.r+f.left+p,t=b.t-f.bottom-p,z=b.z+f.top+p;
 if(d.x<=l||d.x>=r||d.y<=t||d.y>=z)return 0;
 const choices=[];
 if(l>=f.left)choices.push([d.x-l,'x',l,-1]);
 if(r<=w-f.right)choices.push([r-d.x,'x',r,1]);
 if(t>=f.top)choices.push([d.y-t,'y',t,-1]);
 if(z<=h-f.bottom)choices.push([z-d.y,'y',z,1]);
 if(!choices.length)return -1; // No visible corridor wide enough for a whole die.
 const [,axis,edge,sign]=choices.sort((a,b)=>a[0]-b[0])[0];
 d[axis]=edge;const velocity=axis==='x'?'vx':'vy';
 const hit=d[velocity]*sign<0;d[velocity]=Math.abs(d[velocity])*sign;
 return hit?1:0;
}

// History uses a conservative circular envelope for the visible cube (including
// its turning corners). Normalize into measured stage coordinates, not a guessed slot.
export function strictTextOverlap(d,b,R){
 const x=Math.max(b.l,Math.min(b.r,d.x)),y=Math.max(b.t,Math.min(b.z,d.y));
 return Math.hypot(d.x-x,d.y-y)<R-1e-6;
}
export function strictTextBounce(d,b,w,h,R){
 const qx=Math.max(b.l,Math.min(b.r,d.x)),qy=Math.max(b.t,Math.min(b.z,d.y));
 const dx=d.x-qx,dy=d.y-qy,distance=Math.hypot(dx,dy);
 if(distance>=R-1e-6)return 0;
 if(distance>1e-7){
  const nx=dx/distance,ny=dy/distance,push=R-distance+1e-5,x=d.x+nx*push,y=d.y+ny*push;
  if(x>=R&&x<=w-R&&y>=R&&y<=h-R){
   d.x=x;d.y=y;const vn=d.vx*nx+d.vy*ny;
   if(vn<0){d.vx-=2*vn*nx;d.vy-=2*vn*ny;return 1;}return 0;
  }
 }
 const l=b.l-R,r=b.r+R,t=b.t-R,z=b.z+R;
 const exits=[[Math.abs(d.x-l),'x',l,-1,l>=R],[Math.abs(r-d.x),'x',r,1,r<=w-R],[Math.abs(d.y-t),'y',t,-1,t>=R],[Math.abs(z-d.y),'y',z,1,z<=h-R]].filter(e=>e[4]).sort((a,b)=>a[0]-b[0]);
 if(!exits.length)return -1;
 const [,axis,value,sign]=exits[0],velocity=axis==='x'?'vx':'vy';
 d[axis]=value+sign*1e-5;const hit=d[velocity]*sign<0;d[velocity]=Math.abs(d[velocity])*sign;return hit?1:0;
}


// Settings opens downward as one solid panel, never as a pile of separate button walls.
// An engulfed die gets a short accelerating push to the nearest *available* bottom exit.
// In a short viewport use the side corridor instead; ordinary contacts still bounce.
export const settingsSweepMs=560,settingsFlipMs=200,settingsMotionMs=settingsSweepMs+settingsFlipMs;
export function settingsRowDelay(offset,height){
 return Math.round(Math.max(0,Math.min(1,offset/Math.max(1,height)))*settingsSweepMs);
}
export function settingsMotionSeek(progress){
 return Math.round(settingsMotionMs*(1-Math.max(0,Math.min(1,progress))));
}
export function settingsVisibleProgress(progress,closing=false){
 const p=Math.max(0,Math.min(1,progress));
 return Math.max(0,Math.min(1,((closing?1-p:p)*settingsMotionMs)/settingsSweepMs));
}
export function layoutSettingsRows(menu){
 const h=menu.clientHeight;
 if(h>0)for(const row of menu.children)row.style.setProperty('--nd-settings-row-delay',settingsRowDelay(row.offsetTop-menu.scrollTop,h)+'ms');
}
export function prepareSettingsMotion(menu,opening){
 // Do this before toggling hidden/data-closing: reverse from the current timeline, not an endpoint.
 const opposite=opening?'nd-settings-rollup':'nd-settings-unfold';
 const animation=menu?.getAnimations?.().find(a=>a.animationName===opposite);
 const progress=animation?.effect?.getComputedTiming?.().progress;
 const seek=animation?.playState==='running'&&typeof progress==='number'?settingsMotionSeek(progress):0;
 menu.style.setProperty('--nd-settings-seek',(-seek)+'ms');
 layoutSettingsRows(menu);
 return settingsMotionMs-seek;
}
export function settingsRevealRect(rect,progress=1){
 const p=Math.max(0,Math.min(1,progress));
 return {...rect,z:rect.t+(rect.z-rect.t)*p};
}
export function settingsPanelClip(b,w,h,unit){
 const l=Math.max(0,Math.min(w,b.l))*unit,r=Math.max(0,Math.min(w,b.r))*unit,t=Math.max(0,Math.min(h,b.t))*unit,z=Math.max(0,Math.min(h,b.z))*unit;
 if(r<=l||z<=t)return '';
 const p=(x,y)=>x.toFixed(2)+'px '+y.toFixed(2)+'px';
 // Trace the rectangular outer boundary and an even-odd hole over the panel.
 // The bridge is retraced, therefore it has no area.
 return 'polygon(evenodd,'+[p(0,0),p(w*unit,0),p(w*unit,h*unit),p(0,h*unit),p(0,0),p(l,t),p(r,t),p(r,z),p(l,z),p(l,t),p(0,0)].join(',')+')';
}
// Expanded by the current projected die hull: no first-frame physical overlap.
function settingsBounds(d,b,R){
 const f=footprint(d,R),p=b.padding??0;
 return {f,l:b.l-f.right-p,r:b.r+f.left+p,t:b.t-f.bottom-p,z:b.z+f.top+p};
}
export function settingsSweepContact(d,previous,current,w,h,R=radius){
 if(current.z<=current.t||!previous||current.z<=previous.z)return null;
 const a=settingsBounds(d,previous,R),b=settingsBounds(d,current,R);
 if(d.x<=b.l||d.x>=b.r||d.y<b.t||d.y>b.z||d.y<a.z-1e-5)return null;
 // At a corner prefer the actual side when only the outer die fringe is in the sweep.
 if(d.x<current.l&&d.x<=a.l+1e-5||d.x>current.r&&d.x>=a.r-1e-5)return null;
 if(b.z<=h-b.f.bottom){d.y=b.z+1e-5;d.vy=Math.max(Math.abs(d.vy),Math.hypot(d.vx,d.vy)*.5);return 'bottom';}
 // The bottom no longer fits in landscape; choose a real side opening immediately.
 const choices=[];
 if(b.l>=b.f.left)choices.push([d.x-b.l,b.l,-1]);
 if(b.r<=w-b.f.right)choices.push([b.r-d.x,b.r,1]);
 if(!choices.length)return null;
 const [,x,sign]=choices.sort((u,v)=>u[0]-v[0])[0];d.x=x+sign*1e-5;d.vx=Math.abs(d.vx)*sign;return 'side';
}
export function settingsNormalContact(d,b,w,h,R=radius,previous=d){
 const q=settingsBounds(d,b,R),dx=d.x-previous.x,dy=d.y-previous.y;
 const inside=(x,y)=>x>q.l&&x<q.r&&y>q.t&&y<q.z;
 if(inside(previous.x,previous.y))return keepOutsidePicker(d,b,w,h,R);
 // Swept entry slab times: distinguish lateral and vertical strikes even at corners.
 const interval=(p,v,lo,hi)=>v===0?(p>=lo&&p<=hi?[-Infinity,Infinity]:[Infinity,-Infinity]):[(lo-p)/v,(hi-p)/v].sort((a,b)=>a-b);
 const [xl,xh]=interval(previous.x,dx,q.l,q.r),[yl,yh]=interval(previous.y,dy,q.t,q.z);
 const enter=Math.max(xl,yl),leave=Math.min(xh,yh);
 if(enter<0||enter>1||leave<enter||leave<0)return 0;
 const axis=xl>=yl?'x':'y',sign=axis==='x'?(dx>0?-1:1):(dy>0?-1:1),edge=axis==='x'?(sign<0?q.l:q.r):(sign<0?q.t:q.z);
 if(axis==='x'&&(edge<q.f.left||edge>w-q.f.right)||axis==='y'&&(edge<q.f.top||edge>h-q.f.bottom))return keepOutsidePicker(d,b,w,h,R);
 d[axis]=axis==='x'?Math.max(q.f.left,Math.min(w-q.f.right,edge+sign*1e-5)):Math.max(q.f.top,Math.min(h-q.f.bottom,edge+sign*1e-5));const key=axis==='x'?'vx':'vy';d[key]=Math.abs(d[key])*sign;return 1;
}
export function settingsExit(d,b,w,h,R=radius){
 if(b.z<=b.t)return null;
 const f=footprint(d,R),p=b.padding??0,l=b.l-f.right-p,r=b.r+f.left+p,t=b.t-f.bottom-p,z=b.z+f.top+p;
 if(d.x<=l||d.x>=r||d.y<=t||d.y>=z)return null;
 if(z<=h-f.bottom)return {axis:'y',edge:z,sign:1};
 const choices=[];
 if(l>=f.left)choices.push([d.x-l,'x',l,-1]);
 if(r<=w-f.right)choices.push([r-d.x,'x',r,1]);
 if(t>=f.top)choices.push([d.y-t,'y',t,-1]);
 if(!choices.length)return {blocked:true};
 const [,axis,edge,sign]=choices.sort((a,b)=>a[0]-b[0])[0];
 return {axis,edge,sign};
}
export function advanceSettingsPush(d,b,w,h,R,elapsed,drift,state={}){
 const exit=settingsExit(d,b,w,h,R);
 if(!exit)return false;
 if(exit.blocked)return true;
 const {axis,edge,sign}=exit;
 // Work in real frame time: the opening push is visible on slow-motion Mac too.
 const age=Math.min(.45,(state.age??0)+elapsed);state.age=age;
 const remaining=Math.abs(edge-d[axis]);
 const v=Math.max(drift,Math.hypot(d.vx,d.vy));
 if(state.axis!==axis||state.sign!==sign){state.axis=axis;state.sign=sign;state.pushSpeed=0;state.travel=remaining;}
 state.travel=Math.max(state.travel??0,remaining);
 const acceleration=2*Math.max(state.travel,.04)/(.38*.38);
 const previous=state.pushSpeed??0;state.pushSpeed=previous+acceleration*elapsed;
 const step=(previous+state.pushSpeed)*.5*elapsed;
 d[axis]+=sign*Math.min(remaining+1e-5,step);
 if(step>=remaining){d[axis]=edge+sign*1e-5;const along=axis==='x'?'vx':'vy',across=axis==='x'?'vy':'vx';d[across]=Math.max(-v*.45,Math.min(v*.45,d[across]));d[along]=sign*Math.sqrt(Math.max(0,v*v-d[across]*d[across]));return false;}
 return true;
}

// The dice must keep moving when a logo corner and a wall trap their current path.
function releasePinnedOrbit(d,w,h,blocks,R,drift){
 let best=null,max=-Infinity;
 for(let i=0;i<16;i++){
  const angle=Math.PI*i/8,cx=Math.cos(angle),cy=Math.sin(angle);
  const probe={x:d.x,y:d.y,vx:cx*drift,vy:cy*drift};
  if(dieHulls.has(d))dieHulls.set(probe,dieHulls.get(d));
  for(let j=0;j<12;j++){
   probe.x+=probe.vx/22;probe.y+=probe.vy/22;
   contain(probe,w,h,R);
   for(const b of blocks)if(b.picker)keepOutsidePicker(probe,b,w,h,R);else bounceOrbitObstacle(probe,b,R);
  }
  const travel=Math.hypot(probe.x-d.x,probe.y-d.y);
  if(travel>max){max=travel;best=[cx,cy];}
 }
 const v=Math.max(drift,Math.hypot(d.vx,d.vy));
 d.vx=best[0]*v;d.vy=best[1]*v;
}
// Re-fit the contact path when the logo finishes sizing after the entrance starts.
export function arrivalClearance(height,R,laneFloor=0){
 const floor=Math.max(0,Math.min(laneFloor,height-2*R));
 return {floor,room:Math.max(0,height-floor-2*R)};
}
export function fitMacArrivalContact(pair,arrival,R,height,laneFloor=0){
 const {floor,room}=arrivalClearance(height,R,laneFloor);
 const offset=Math.sign(arrival.offset||1)*Math.min(Math.abs(arrival.offset),R*.62,room*.5);
 const center=Math.min(height-R-Math.abs(offset),Math.max(floor+R+Math.abs(offset),(pair[0].y+pair[1].y)/2));
 pair[0].y=center-offset;pair[1].y=center+offset;
 const touch=hullExit(pair[0],pair[1],0,offset*2,1,0);
 arrival.half=(touch?touch*.5:Math.sqrt(R*R-offset*offset))*.9995;
 return arrival.half;
}
export function kickMacArrival(pair,w,h,R,travel,duration,drift,portraitPhone=false){
 // Both dice are still arriving; use the current scale, not the prior lane's velocity.
 pair[0].vx=drift;pair[0].vy=0;pair[1].vx=-drift;pair[1].vy=0;
 const bounced=advanceOrbitPair(pair,w,0,h,[],R);
 if(!bounced){
  // Bounds can shift on the exact frame of impact; don't lose the visible launch.
  pair[0].vx=-drift;pair[1].vx=drift;
 }
 // Use a viewport-relative launch floor on portrait phones so the kick
 // remains visible in their narrower orbit; impacts use the usual decay.
 const portraitFloor=portraitPhone?Math.max(.64*w,travel*1.54/duration*1.75)/drift:0;
 const factor=Math.max(1.8,impactSpeedFactor(travel,duration,drift)*1.22,portraitFloor);
 for(const d of pair){d.extraTarget=d.extraSpeed=factor-1;d.impactFactor=factor;d.lastWall=-99;}
 return factor-1;
}
const logoCache=new WeakMap();
function logoSilhouette(host,includeDecorativeDie=true){
 const brand=host.shadowRoot?.querySelector('.brand');
 if(!brand)return null;
 const r=brand.getBoundingClientRect(),art=[...brand.querySelectorAll('.art')];
 if(r.width<2||r.height<2||!art.length||art.some(img=>!img.complete||!img.naturalWidth))return null;
 const n=96;
 const sizes=art.map(img=>img.getBoundingClientRect());
 const b=includeDecorativeDie?brand.querySelector('.dice')?.getBoundingClientRect():null;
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
const crownMasks=new WeakMap();
export function logoCollisionParts(host,includeDecorativeDie=true,allowBodyMask=true){
 if(!host||getComputedStyle(host).visibility!=='visible')return [];
 const parts=[],crown=host.shadowRoot?.querySelector('.reference-crown');
 if(crown?.complete&&crown.naturalWidth){
  const rect=crown.getBoundingClientRect();
  const opacity=getComputedStyle(crown.parentElement).opacity;
  if(rect.width>=2&&rect.height>=2&&Number(opacity)>.15){
   try{
    let mask=crownMasks.get(crown);
    if(!mask){
     const n=48,canvas=document.createElement('canvas');canvas.width=canvas.height=n;
     const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(crown,0,0,n,n);
     const data=ctx.getImageData(0,0,n,n).data,cells=new Uint8Array(n*n);
     for(let i=0;i<cells.length;i++)cells[i]=data[4*i+3]>60?1:0;
     mask={n,cells};crownMasks.set(crown,mask);
    }
    parts.push({rect,mask});
   }catch{}
  }
 }
 if(allowBodyMask)try{const body=logoSilhouette(host,includeDecorativeDie);if(body)parts.push(body);}catch{}
 return parts;
}
const spriteHullCache=new WeakMap();
export function setOrbitSpriteFootprint(d,atlas,frame,size){
 if(!atlas?.complete||!atlas.naturalWidth||!size)return;
 if(d.orbitHullFrame===frame&&d.orbitHullSize===size)return;
 d.orbitHullFrame=frame;d.orbitHullSize=size;
 try{
  let cache=spriteHullCache.get(atlas);
  if(!cache){
   const canvas=document.createElement('canvas');canvas.width=atlas.naturalWidth;canvas.height=atlas.naturalHeight;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(atlas,0,0);
   cache={ctx,w:canvas.width/12,h:canvas.height/8,frames:new Map()};spriteHullCache.set(atlas,cache);
  }
  let hull=cache.frames.get(frame);
  if(!hull){
   const {w,h,ctx}=cache,data=ctx.getImageData((frame%12)*w,Math.floor(frame/12)*h,w,h).data;
   const pts=[];
   for(let y=0;y<h;y+=2){
    let lo=w,hi=-1;
    for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>95){lo=Math.min(lo,x);hi=x;}
    if(hi>=lo){pts.push([(lo/w-.5),(y/h-.5)],[(hi/w-.5),(y/h-.5)]);}
   }
   if(pts.length<4)return;
   hull=hullFootprint(pts).hull;cache.frames.set(frame,hull);
  }
  dieHulls.set(d,hullFootprint(hull.map(([x,y])=>[x*size,y*size])));
 }catch{}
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
 const metal=document.createElement('canvas');metal.className='nd-orbit-metal';metal.hidden=true;
 const hit=document.createElement('span');hit.className='nd-orbit-grab';
 mover.append(canvas,metal,hit);
 return {mover,die,canvas,ctx,metal,hit,pose:Matrix?new Matrix():null,visualSpin:null,vxSpin:0,vySpin:0,held:null};
}
const launcherMaskCache=new WeakMap();
export function roundedLauncherMask(w,h,radii){
 const n=56,cells=new Uint8Array(n*n);
 const radiiXY=radii.map(r=>r.trim().split(/\s+/)).map(([a,b=a])=>{
  const size=(v,length)=>Math.max(0,(parseFloat(v)||0)*(v.endsWith('%')?length/100:1));
  return [size(a,w),size(b,h)];
 });
 const [[lx,ly],[rx,ry],[bx,by],[ax,ay]]=radiiXY;
 const scale=Math.min(1,w/(lx+rx||w),w/(ax+bx||w),h/(ly+ay||h),h/(ry+by||h));
 const corners=radiiXY.map(([x,y])=>[x*scale,y*scale]);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=(i+.5)*w/n,y=(j+.5)*h/n;
  const dx=x<w/2?x:w-x,dy=y<h/2?y:h-y;
  const [cx,cy]=corners[y<h/2?(x<w/2?0:1):(x<w/2?3:2)];
  cells[j*n+i]=!(dx<cx&&dy<cy&&((dx-cx)/cx)**2+((dy-cy)/cy)**2>1);
 }
 return {n,cells};
}
function visibleLauncherOutline(element,rect,cs){
 const radii=[cs.borderTopLeftRadius,cs.borderTopRightRadius,cs.borderBottomRightRadius,cs.borderBottomLeftRadius];
 if(!radii.some(r=>parseFloat(r)>0))return;
 const key=[rect.width,rect.height,...radii].join(':');let item=launcherMaskCache.get(element);
 if(item?.key!==key){item={key,mask:roundedLauncherMask(rect.width,rect.height,radii)};launcherMaskCache.set(element,item);}
 return item.mask;
}
export function mountMenuOrbit(routes,{bounded=false,calm=false,documentAnchored=false,portalObstacles=null,portalSeed=null,strictPortalText=false}={}){
 const first=routes[0];
 if(!first||first.slot.hasAttribute('data-nd-orbit-mounted'))return;
 for(const route of routes)route.slot.dataset.ndOrbitMounted='';
 let {slot,section,isMain}=first;
 const activeRoute=()=>routes.find(r=>r.slot.isConnected&&!r.slot.hidden&&!r.section.hidden);
 const stage=document.createElement('span');stage.className='nd-orbit-stage';stage.setAttribute('aria-hidden','true');
 const actors=[cube(),cube()];stage.append(...actors.map(x=>x.mover));document.body.append(stage);
 const phone=matchMedia('(pointer:coarse) and (max-height:950px)');
 const desktopMac=!bounded&&document.documentElement.hasAttribute('data-nardino-desktop-mac');
 const iphone=!bounded&&(document.documentElement.hasAttribute('data-nardino-iphone')||/iPhone|iPod/i.test(navigator.userAgent));
 const protectFirstImpact=desktopMac||iphone;
 const identity={};
 if(!atlas){atlas=new Image();atlas.decoding='async';atlas.src=new URL('./menu-posters/menu-logo-gold-orbit.webp?v=495',import.meta.url).href;}
 let pair,raf=0,frameBackup=0,frameQueuedAt=0,timer=0,last=0,bank=0,unit=0,width=2,height=1,arrival=null,spin=0,lastArt=-1;
 let landscape=false,portraitLane=false,orientationTimer=0,visualEdge=0,originX=0,originY=0,lane=.5,laneTop=0,bodyRadius=radius,blocks=[],lastMap=-Infinity,spinKick=0,scatter=0,burstAge=0;
 const safe=document.createElement('span');safe.className='nd-orbit-insets';stage.append(safe);
 const logoGauge=document.createElement('span');
 logoGauge.style.cssText='position:fixed;top:0;left:0;width:var(--nd-fixed-logo-width,0px);height:var(--nd-fixed-logo-height,0px);visibility:hidden;pointer-events:none';
 logoGauge.setAttribute('aria-hidden','true');document.body.append(logoGauge);
 const layer=bounded?section:section.closest('.lab-entry');
 let pickerBlock=null,fullBoardPreview=false,arenaExpanded=false,logoViewport='',cachedLogoEdge=0;
 const mainEdges=new Map();
 const stallSamples=new WeakMap();
 let omitLogoMask=false,lastFrameRecovery=-Infinity;
 // Mobile pinch zoom changes the *visual* viewport, not the page layout.
 // Keep decorative actors in document CSS pixels so pinching/panning cannot
 // relocate their arena. A genuine orientation/layout change still refits it.
 let unzoomedOrbitViewport=null;
 function orbitViewport(){
  const v=window.visualViewport;
  if(!v||bounded||!phone.matches)return v;
  const layoutWidth=document.documentElement.clientWidth||innerWidth;
  const orientation=screen.orientation?.type??String(window.orientation??'');
  const key=layoutWidth+':'+orientation;
  if(Math.abs((v.scale||1)-1)>.015){
   if(unzoomedOrbitViewport?.key===key)return unzoomedOrbitViewport;
   return {width:layoutWidth,height:document.documentElement.clientHeight||innerHeight,offsetLeft:0,offsetTop:0,key};
  }
  return unzoomedOrbitViewport={width:v.width,height:v.height,offsetLeft:v.offsetLeft,offsetTop:v.offsetTop,key};
 }

 const activePickerSurface=()=>{
  const picker=layer?.querySelector('.lab-cosmetics-picker[open]');
  if(!picker)return null;
  return picker.hasAttribute('data-main-cosmetics-picker')?(picker.querySelector('.lab-cosmetics-grid')??picker):picker;
 };
 const isRoom=()=>section.matches('.lab-invite-setup:not(.lab-invite-confirm)');
 const isComingSoon=()=>section.matches('.lab-tournament-placeholder');
 let roomBlock=null,settingsBlock=null,settingsFull=null,settingsShape='',settingsOpening=false,settingsDirection='',previousSettings=null;
 const settingsPushes=new Map();
 const settingsMenu=layer?.querySelector('#lab-entry-tools-menu');
 // The panel curtain moves down in sync with each existing row physically unfolding.
 // Row delays use actual visible layout (not an arbitrary row count), including scrollable landscape.
 if(settingsMenu&&!document.getElementById('nd-settings-orbit-unfold')){
  const style=document.createElement('style');style.id='nd-settings-orbit-unfold';
  style.textContent=`
html.board-lab-page #lab-entry-tools-menu:not([hidden]):not([data-closing]){animation:nd-settings-unfold ${settingsMotionMs}ms linear var(--nd-settings-seek,0ms) both;transform-origin:top}
html.board-lab-page #lab-entry-tools-menu:not([hidden])[data-closing]{animation:nd-settings-rollup ${settingsMotionMs}ms linear var(--nd-settings-seek,0ms) both;transform-origin:top;pointer-events:none}
html.board-lab-page #lab-entry-tools-menu:not([hidden])>:not([hidden]){transform-origin:50% 0;backface-visibility:hidden}
html.board-lab-page #lab-entry-tools-menu:not([hidden]):not([data-closing])>:not([hidden]){animation:nd-settings-row-unroll ${settingsFlipMs}ms cubic-bezier(.18,.70,.30,1) calc(var(--nd-settings-row-delay,0ms) + var(--nd-settings-seek,0ms)) both}
html.board-lab-page #lab-entry-tools-menu:not([hidden])[data-closing]>:not([hidden]){animation:nd-settings-row-rollup ${settingsFlipMs}ms cubic-bezier(.70,0,.82,.30) calc(${settingsSweepMs}ms - var(--nd-settings-row-delay,0ms) + var(--nd-settings-seek,0ms)) both;pointer-events:none}
@keyframes nd-settings-unfold{0%{clip-path:inset(0 0 100% 0)}${settingsSweepMs/settingsMotionMs*100}%,100%{clip-path:inset(0)}}
@keyframes nd-settings-rollup{0%,${settingsFlipMs/settingsMotionMs*100}%{clip-path:inset(0)}100%{clip-path:inset(0 0 100% 0)}}
@keyframes nd-settings-row-unroll{0%{transform:perspective(500px) rotateX(-88deg);opacity:0;pointer-events:none}24%{opacity:1;pointer-events:none}99%{pointer-events:none}100%{transform:none;opacity:1;pointer-events:auto}}
@keyframes nd-settings-row-rollup{0%{transform:none;opacity:1;pointer-events:none}76%{opacity:1;pointer-events:none}100%{transform:perspective(500px) rotateX(-88deg);opacity:0;pointer-events:none}}
@media(prefers-reduced-motion:reduce){html.board-lab-page #lab-entry-tools-menu:not([hidden]):not([data-closing]),html.board-lab-page #lab-entry-tools-menu:not([hidden])[data-closing],html.board-lab-page #lab-entry-tools-menu:not([hidden])>:not([hidden]){animation:none}}
`;
  document.head.append(style);
 }
 function settingsProgress(){
  const closing=settingsMenu?.hasAttribute('data-closing'),name=closing?'nd-settings-rollup':'nd-settings-unfold';
  const animation=settingsMenu?.getAnimations?.().find(a=>a.animationName===name);
  const p=animation?.effect?.getComputedTiming?.().progress;
  const moving=animation?.playState==='running';
  if(moving&&settingsDirection!==name){
   const h=settingsMenu.clientHeight;
   for(const row of settingsMenu.children)row.style.setProperty('--nd-settings-row-delay',settingsRowDelay(row.offsetTop-settingsMenu.scrollTop,h)+'ms');
  }
  settingsDirection=name;settingsOpening=moving;
  return typeof p==='number'?settingsVisibleProgress(p,closing):closing?0:1;
 }
 const islandMasks=new Map();
 function updateLogoSize(){
  const brand=layer?.querySelector(bounded?'nardino-logo':':scope > .lab-menu-brand')||(bounded?document.querySelector('body > nardino-logo.nd-portal-logo'):null),live=brand?.getBoundingClientRect();
  const die=(isMain||bounded)?brand?.shadowRoot?.querySelector('.brand .dice')?.getBoundingClientRect():null;
  const frame=logoGauge.getBoundingClientRect();
  const viewport=orbitViewport();
  const viewportKey=[Math.round(viewport?.width??innerWidth),Math.round(viewport?.height??innerHeight)].join('x');
  if(logoViewport!==viewportKey){logoViewport=viewportKey;cachedLogoEdge=0;}
  const expected=orbitLogoEdge(undefined,frame.width||live?.width||0,frame.height||live?.height||0);
  // The shadow DOM may briefly contain a natural-size unstyled mark.
  if((isMain||bounded)&&die?.width>expected*.65&&die.width<expected*1.35)cachedLogoEdge=die.width;
  const edge=cachedLogoEdge||expected;
  if(edge>1){
   // Very short Safari viewports can leave less than one die's height below the original menu.
   // Fit the dice to that available strip rather than shifting the approved menu/logo.
   const strip=((isMain&&(landscape||portraitLane))||(isRoom()&&portraitLane))&&unit>0?Math.max(0,(height-laneTop)*unit):Infinity;
   // Resize only the two decorative launcher dice on phones, not the logo die or desktop.
   const launcherScale=!bounded&&isMain&&phone.matches?(landscape?1.18:.82):1;
   const priorEdge=Math.min(edge*launcherScale,Math.max(14,(strip-3)*.69));
   if(!bounded&&isMain&&phone.matches){
    if(landscape){
     // On a wide phone the two side corridors are also available; don't
     // unnecessarily cap the enlarged dice to the thin strip under the menu.
     const menuBox=section.querySelector('.lab-entry-modes')?.getBoundingClientRect();
     const side=menuBox&&unit>0?Math.max(0,menuBox.left-originX,originX+width*unit-menuBox.right):0;
     const safeStrip=Math.max(strip,side);
     visualEdge=Math.min(priorEdge*1.30,Math.max(14,(safeStrip-3)*.69));
    }else visualEdge=priorEdge*.80;
   }else visualEdge=priorEdge;
   // One decorative pair, one size per viewport. Keep Coming Soon unchanged in
   // portrait, while all landscape routes share the launcher size.
   if(!bounded&&isMain&&unit>0&&visualEdge>1){
    mainEdges.set(viewportKey,visualEdge);
   }else if(!bounded&&!isMain&&(landscape||(phone.matches&&!isComingSoon()))){
    const mainEdge=mainEdges.get(viewportKey);
    // Direct submenu entry has no measured launcher yet: use its normal
    // proportions until the actual launcher has been shown.
    visualEdge=mainEdge??(phone.matches?(landscape?edge*1.18*1.30:edge*.82*.80):edge);
   }
  }
  if(unit>0&&visualEdge>1){
   bodyRadius=(bounded?.84:radius/.47)*visualEdge/unit;
   stage.style.setProperty('--nd-orbit-edge',visualEdge+'px');
   // The logo's own WebGL canvas is twice its die box; the floating renderer applies 1.44.
   stage.style.setProperty('--nd-orbit-render',(visualEdge*2/1.44)+'px');
  }
 }
 function mapObstacles(){
  updateLogoSize();
  const toBlock=(r,mask)=>({l:(r.left-originX)/unit,t:(r.top-originY)/unit,r:(r.right-originX)/unit,z:(r.bottom-originY)/unit,mask});
  const add=(element,outline=false)=>{
   const a=element.getBoundingClientRect(),cs=getComputedStyle(element);
   if(a.width>1&&a.height>1&&cs.visibility==='visible')blocks.push(toBlock(a,outline?visibleLauncherOutline(element,a,cs):undefined));
  };
  blocks=[];pickerBlock=null;roomBlock=null;settingsBlock=null;settingsFull=null;
  const helpPanel=document.querySelector('#nardino-help-panel[open]');if(helpPanel&&unit>0){for(const pane of helpPanel.querySelectorAll('.nardino-help-frame')){const rect=pane.getBoundingClientRect();const clip=helpPanel.getBoundingClientRect();const r={left:Math.max(rect.left,clip.left),top:Math.max(rect.top,clip.top),right:Math.min(rect.right,clip.right),bottom:Math.min(rect.bottom,clip.bottom)};if(r.right>r.left&&r.bottom>r.top)blocks.push(toBlock(r));}}
  const picker=activePickerSurface();
  if(picker&&unit>0){
   const rect=picker.getBoundingClientRect();
   if(rect.width>1&&rect.height>1){
    pickerBlock={...toBlock(rect),picker:true,padding:.5/unit};
    blocks.push(pickerBlock);
   }
  }
  const logo=bounded?(section.querySelector('nardino-logo')||document.querySelector('body > nardino-logo.nd-portal-logo')):layer?.querySelector('.lab-menu-brand');
  if(logo&&unit>0){
   const parts=logoCollisionParts(logo,true,!omitLogoMask);
   for(const part of parts)blocks.push(toBlock(part.rect,part.mask));
   if(!parts.some(part=>part.mask.n===96))add(logo);
  }
  if(bounded&&portalObstacles&&unit>0){
   const actual=strictPortalText?stage.getBoundingClientRect():null;
   const sx=actual?.width>0?actual.width/width:unit,sy=actual?.height>0?actual.height/height:unit;
   const ax=actual?.width>0?actual.left:originX,ay=actual?.height>0?actual.top:originY;
   for(const rect of portalObstacles()){
    if(rect.right<=ax||rect.left>=ax+width*sx||rect.bottom<=ay||rect.top>=ay+height*sy)continue;
    if(strictPortalText)blocks.push({l:(rect.left-ax)/sx,r:(rect.right-ax)/sx,t:(rect.top-ay)/sy,z:(rect.bottom-ay)/sy,strictText:true,clearance:visualEdge*.62/unit+2/unit,portal:true});
    else blocks.push({...toBlock(rect),picker:true,padding:.5/unit,portal:true});
   }
  }
  if(bounded||!layer)return;
  // Treat an open menu (including its scrolling contents and gaps) as a single obstacle.
  if(settingsMenu&&!settingsMenu.hidden&&unit>0){
   const rect=settingsMenu.getBoundingClientRect();
   if(rect.width>1&&rect.height>1){
    settingsFull={...toBlock(rect),picker:true,settings:true,padding:.5/unit};
    settingsBlock=settingsRevealRect(settingsFull,settingsProgress());
    if(settingsBlock.z>settingsBlock.t+1e-6)blocks.push(settingsBlock);
    stage.style.clipPath=settingsPanelClip(settingsBlock,width,height,unit);
    if(settingsMenu.hasAttribute('data-closing'))settingsPushes.clear();
    const shape=[settingsBlock.l,settingsBlock.r,settingsBlock.t,settingsBlock.z].map(x=>x.toFixed(3)).join(':');
    if(shape!==settingsShape&&pair&&!settingsMenu.hasAttribute('data-closing')){
     const before=previousSettings??{...settingsBlock,z:settingsBlock.t};
     for(const d of pair){
      // The advancing visible lower edge is the only source of a downward shove.
      const contact=settingsSweepContact(d,before,settingsBlock,width,height,bodyRadius);
      if(contact==='bottom'){
       if(!settingsPushes.has(d))settingsPushes.set(d,{age:0});
      }else if(contact==='side'){settingsPushes.delete(d);}
      else if(settingsExit(d,settingsBlock,width,height,bodyRadius)&&!settingsPushes.has(d))keepOutsidePicker(d,settingsBlock,width,height,bodyRadius);
     }
    }
    previousSettings=settingsBlock;settingsShape=shape;
   }
  }else{settingsShape='';settingsDirection='';previousSettings=null;settingsPushes.clear();stage.style.clipPath='';}
  if(!settingsBlock){settingsOpening=false;settingsShape='';settingsDirection='';previousSettings=null;settingsPushes.clear();stage.style.clipPath='';}

  if(isMain){
   // Each control owns its visible rounded border; gaps and the grid are not walls.
   for(const button of section.querySelectorAll('.lab-entry-modes button,.lab-entry-modes a,.lab-launcher-shop,.lab-launcher-install'))add(button,true);
  }
  const card=section.querySelector('.lab-entry-card');
  if(isRoom()&&card){
   const form=card.querySelector('.lab-friend-create')??card;
   let rect=form.getBoundingClientRect();
   if(iphone&&landscape&&section.hasAttribute('data-room-fit-lock')&&unit>0){
    const prior=parseFloat(section.style.getPropertyValue('--nd-room-orbit-lift'))||0;
    const brand=layer.querySelector('.lab-menu-brand')?.getBoundingClientRect();
    const overlaps=brand&&rect.left<brand.right&&rect.right>brand.left;
    const topLimit=overlaps?Math.max(originY+4,brand.bottom+2):originY+4;
    const gap=originY+height*unit-rect.bottom-prior;
    const headroom=rect.top+prior-topLimit;
    const lift=roomOrbitLift(gap,2*bodyRadius*unit,headroom);
    if(lift!==prior){section.style.setProperty('--nd-room-orbit-lift',lift+'px');rect=form.getBoundingClientRect();}
   }else if(section.style.getPropertyValue('--nd-room-orbit-lift')){section.style.removeProperty('--nd-room-orbit-lift');rect=form.getBoundingClientRect();}
   if(rect.width>1&&rect.height>1){roomBlock={...toBlock(rect),picker:true,padding:.5/unit};blocks.push(roomBlock);}
  }
  if(isComingSoon())add(section);
  if(!isMain&&!landscape&&!isRoom()&&!isComingSoon()&&!arenaExpanded)return;
  if(card&&!isMain&&!isRoom()){
   // Setup form cards retain their existing bounds; only the launcher has separate controls.
   add(card);
   for(const row of card.children)if(!row.hidden&&getComputedStyle(row).display!=='none')add(row);
  }
  for(const el of layer.querySelectorAll('.lab-entry-tools button,.lab-entry-tools a,[role="dialog"][open]')){
   if(settingsMenu?.contains(el))continue;
   add(el,isMain&&el.matches('button,a'));
  }
  // iOS exposes edge insets, not the sensor's exact contour. Preserve a
  // centered obstacle on each side for which it reports an unsafe inset.
  const cs=getComputedStyle(safe),ios=/iPhone/.test(navigator.userAgent);
  const insetL=parseFloat(cs.paddingLeft)||0,insetR=parseFloat(cs.paddingRight)||0;
  if(iphone&&landscape&&isRoom()){
   // Keep the genuine cutout as a rounded collision obstacle; release the
   // surrounding invisible safety halo only for the decorative room dice.
   const putIsland=(inset,leftSide)=>{
    const size=roomIslandSize(inset,height*unit),w=size.width/unit,h=size.height/unit;
    const key=size.width+':'+size.height;
    if(!islandMasks.has(key))islandMasks.set(key,roundedLauncherMask(size.width,size.height,Array(4).fill((size.width/2)+'px')));
    blocks.push({l:leftSide?0:width-w,r:leftSide?w:width,t:(height-h)/2,z:(height+h)/2,mask:islandMasks.get(key)});
   };
   if(insetL>0||!insetR)putIsland(insetL,true);
   if(insetR>0||!insetL)putIsland(insetR,false);
   return;
  }
  const fallback=ios&&!isMain?68:0;
  const left=isMain?(landscape&&!iphone?insetL:0):Math.max(insetL,insetL>0||!insetR?fallback:0);
  const right=isMain?(landscape&&!iphone?insetR:0):Math.max(insetR,insetR>0||!insetL?fallback:0);
  const band=Math.min(height*.75,148/unit),y=(height-band)*.5;
  if(left>0)blocks.push({l:-1,r:left/unit,t:y,z:y+band});
  if(right>0)blocks.push({l:width-right/unit,r:width+1,t:y,z:y+band});
 }
 const root=document.documentElement;
 // WebKit can end a touch without releasing a captured pointer. On touch
 // screens use native touch IDs, like the logo; mouse and pen use pointers.
 const dragEvents=new AbortController();
 // Match the logo die's angular gain, flick limits, and damping.
 const dragFriction=.430, logoIdle=.032, logoMax=2;
 function rotateGrab(a,dx,dy){
  if(a.pose)a.pose=turnLogoDie(Matrix,a.pose,dx,dy);
 }
 function prepMetal(a){
  if(!a.mover.isConnected||a.triedMetal||!Matrix)return;
  a.triedMetal=true;
  try{a.paintMetal=createLogoDiePainter(a.metal);}catch{}
 }
 function scheduleMetal(){
  if(actors[0].queuedMetal)return;actors[0].queuedMetal=true;
  for(const [i,a] of actors.entries())setTimeout(()=>{
   if(window.requestIdleCallback)requestIdleCallback(()=>prepMetal(a),{timeout:1500});
   else prepMetal(a);
  },i?620:220);
 }
 const capture={capture:true,signal:dragEvents.signal};
 const touchOptions={...capture,passive:false};
 function release(a,id,keepMomentum){
  if(a.held?.id!==id)return;
  const held=a.held,last=held.samples.at(-1),now=performance.now();
  const carrySpeed=Math.hypot(held.carryX,held.carryY);
  const carry=carrySpeed?{x:held.carryX/carrySpeed,y:held.carryY/carrySpeed,speed:carrySpeed+logoIdle}:null;
  const flick=keepMomentum?logoFlick(held.samples,now,held.gain,carry,held.start,logoIdle,logoMax):null;
  if(flick){
   a.vxSpin=flick.x*(flick.speed-logoIdle)*1000;
   a.vySpin=flick.y*(flick.speed-logoIdle)*1000;
  }else if(keepMomentum&&held.samples.length===1&&held.id.startsWith?.('touch:')&&now-held.start<320){
   rotateGrab(a,16,-7);a.touched=true;
   a.vxSpin=98;a.vySpin=-34.3;
  }
  a.mouseCoast=held.kind==='mouse'&&!!flick;
  a.held=null;delete a.hit.dataset.grabbing;
 }
 function beginGrab(a,id,x,y,kind){
  if(!ok()||!stage.hasAttribute('data-running'))return false;
  if(a.held||actors.some(actor=>actor.held?.id===id))return false;
  const at=performance.now();
  a.held={id,x,y,kind,start:at,gain:logoDragGain(kind==='mouse'?a.hit.getBoundingClientRect().width:unit*.47),samples:[{x,y,time:at}],
   carryX:a.vxSpin/1000,carryY:a.vySpin/1000};
  a.vxSpin=a.vySpin=0;
  a.hit.dataset.grabbing='';
  return true;
 }
 function moveGrab(a,x,y,stamp){
  const held=a.held,dx=x-held.x,dy=y-held.y;
  if(Math.hypot(dx,dy)<(held.samples.length===1?2:held.kind==='mouse'?.01:.35))return;
  const now=performance.now(),previous=held.samples.at(-1).time;
  const time=Number.isFinite(stamp)&&stamp>0&&stamp<=now+2?Math.max(previous,stamp):now;
  held.samples.push({x,y,time});
  while(held.samples.length>2&&held.samples[1].time<time-82)held.samples.shift();
  rotateGrab(a,dx*held.gain,dy*held.gain);a.touched=true;
  held.x=x;held.y=y;
  lastArt=-Infinity;
 }
 const touchId=t=>'touch:'+t.identifier;
 const clearGrips=()=>{for(const a of actors)if(a.held)release(a,a.held.id,false);};
 window.addEventListener('blur',clearGrips,capture);
 window.addEventListener('touchstart',e=>{
  const active=new Set(Array.from(e.touches,touchId));
  for(const a of actors){
   const id=a.held?.id;
   if(typeof id==='string'&&(!active.has(id)||e.touches.length===1))release(a,id,false);
  }
 },touchOptions);
 for(const a of actors){
  a.hit.addEventListener('touchstart',e=>{
   if(e.touches.length!==1)return;
   const t=e.changedTouches[0];
   if(t&&beginGrab(a,touchId(t),t.clientX,t.clientY,'touch')&&e.cancelable)e.preventDefault();
  },{passive:false});
  a.hit.addEventListener('pointerdown',e=>{
   if(e.pointerType==='touch'||e.button!==0||!beginGrab(a,e.pointerId,e.clientX,e.clientY,e.pointerType||'mouse'))return;
   try{a.hit.setPointerCapture(e.pointerId);}catch{/* Window listeners also track the drag. */}
   e.preventDefault();
  });
  // A mouse grip follows window events even if WebKit drops capture.
  a.hit.addEventListener('lostpointercapture',e=>{if(a.held?.kind!=='mouse')release(a,e.pointerId,false);});
 }
 window.addEventListener('touchmove',e=>{
  for(const t of e.changedTouches){
   const a=actors.find(a=>a.held?.id===touchId(t));if(!a)continue;
   if(e.cancelable)e.preventDefault();
   moveGrab(a,t.clientX,t.clientY);
  }
 },touchOptions);
 for(const name of ['touchend','touchcancel'])window.addEventListener(name,e=>{
  for(const a of actors)if(typeof a.held?.id==='string'){
   const ended=Array.from(e.changedTouches).find(t=>touchId(t)===a.held.id);
   if(ended||!Array.from(e.touches).some(t=>touchId(t)===a.held.id)){
    if(name==='touchend'&&ended)moveGrab(a,ended.clientX,ended.clientY);
    release(a,a.held.id,name==='touchend');
   }
  }
 },capture);
 function mouseRelease(a,e){
  if(a.held?.id===undefined)return;
  if(Number.isFinite(e.clientX)&&Number.isFinite(e.clientY))moveGrab(a,e.clientX,e.clientY,e.timeStamp);
  release(a,a.held.id,true);
 }
 window.addEventListener('pointermove',e=>{
  const a=actors.find(a=>a.held?.id===e.pointerId);if(!a)return;
  if(a.held.kind==='mouse'&&e.buttons===0){release(a,e.pointerId,true);return;}
  const samples=e.getCoalescedEvents?.()||[];
  for(const p of samples)moveGrab(a,p.clientX,p.clientY,p.timeStamp);
  moveGrab(a,e.clientX,e.clientY,e.timeStamp);
 },capture);
 window.addEventListener('pointerup',e=>{
  const a=actors.find(a=>a.held?.id===e.pointerId);if(a)mouseRelease(a,e);
 },capture);
 window.addEventListener('pointercancel',e=>{
  const a=actors.find(a=>a.held?.id===e.pointerId);if(a)release(a,e.pointerId,a.held.kind==='mouse');
 },capture);
 window.addEventListener('mouseup',e=>{
  if(e.button!==0)return;
  const a=actors.find(a=>a.held?.kind==='mouse');if(a)mouseRelease(a,e);
 },capture);


 const ok=()=>!fullBoardPreview&&slot.isConnected&&!layer?.hidden&&!slot.hidden&&!section.hidden&&!document.hidden&&!reduced?.matches&&!root.hasAttribute('data-nd-intro')&&unit>0;
 function fit(preserveScreen=false){
  const r=slot.getBoundingClientRect();
  if(!r.height){unit=0;return;}
  const viewport=orbitViewport();
  const vw=viewport?.width??innerWidth,vh=viewport?.height??innerHeight;
  const mobile=!bounded&&phone.matches;
  // Mac menu artwork had been supplying the small desktop die-slot as the
  // entire playable area. Use the same viewport and collision map as landscape iPhone.
  const comingSoon=isComingSoon();
  const wide=(mobile||desktopMac||comingSoon)&&vw>vh;
  const room=isRoom()&&(mobile||desktopMac);
  const viewportArena=mobile||desktopMac||comingSoon;
  const rails=iphone&&isMain&&wide?getComputedStyle(safe):null;
  const reportedLeft=rails?(parseFloat(rails.paddingLeft)||0):0,reportedRight=rails?(parseFloat(rails.paddingRight)||0):0;
  // The upper and lower gaps beside the sensor are not playable corridors.
  // Constrain the whole horizontal arena, including on an old restored pose.
  const fallbackRail=rails&&!reportedLeft&&!reportedRight?36:0;
  const leftRail=Math.min(vw*.15,reportedLeft||fallbackRail);
  const rightRail=Math.min(vw*.15,reportedRight||fallbackRail);
  const left=viewportArena?(viewport?.offsetLeft??0)+leftRail:r.left;
  const xSpan=viewportArena?vw-leftRail-rightRail:r.width;
  const bottom=viewportArena?(viewport?.offsetTop??0)+vh-2:r.bottom;
  let top=(wide||room||comingSoon||(isMain&&viewportArena))?(viewport?.offsetTop??0):r.top;
  const panels=section.querySelector('.lab-entry-modes')??section.querySelector('.lab-entry-card');
  const panelEnd=panels?.getBoundingClientRect().bottom??top;
  const lowerPortrait=mobile&&!wide&&((iphone&&isMain)||room); // portrait Create Room dice stay below its form on iPhone and Android
  if(lowerPortrait)top=Math.max(top,panelEnd+5);
  // On small portrait screens the search card can grow after loading player
  // information. Keep the complete die and its touch area below that card.
  const quick=mobile&&!wide?section.querySelector('.lab-quick-panel:not([hidden])'):null;
  if(quick){const panel=quick.getBoundingClientRect();if(panel.height>0)top=Math.max(top,panel.bottom+8);}
  arenaExpanded=viewportArena&&!wide&&!room&&visualEdge>1&&bottom-top<visualEdge*1.65;
  if(arenaExpanded&&!lowerPortrait)top=viewport?.offsetTop??0;
  const nextUnit=Math.min(r.height,Math.max(0,bottom-((room||lowerPortrait)?top:Math.max(r.top,top))));
  if(nextUnit<8){unit=0;return;}
  const w=bounded?xSpan/nextUnit:Math.max(1.6,xSpan/nextUnit),h=Math.max(1,(bottom-top)/nextUnit);
  if(!(visualEdge>1))visualEdge=nextUnit*.47*(wide?1.5:1);
  bodyRadius=(bounded?.84:radius/.47)*visualEdge/nextUnit;
  if(pair&&(portraitLane!==lowerPortrait||landscape!==wide||Math.abs(unit-nextUnit)>.02))for(const d of pair)dieHulls.delete(d);
  if(pair&&preserveScreen&&unit>0&&portraitLane===lowerPortrait){
   const factor=unit/nextUnit;
   for(const d of pair){
    d.x=(originX+d.x*unit-left)/nextUnit;
    d.y=(originY+d.y*unit-top)/nextUnit;
    d.vx*=factor;d.vy*=factor;
    if(!arrival)contain(d,w,h,bodyRadius);
   }
   if(arrival){arrival.offset*=factor;arrival.half*=factor;}
  }else if(pair&&(Math.abs(w-width)>.02||Math.abs(h-height)>.02)){
   for(const d of pair){d.x*=w/width;d.y*=h/height;if(!arrival)contain(d,w,h,bodyRadius);}
  }
  if(landscape!==wide&&pair){
   const change=wide?4:.25;
   for(const d of pair){d.vx*=change;d.vy*=change;}
  }
  landscape=wide;portraitLane=lowerPortrait;width=w;height=h;unit=nextUnit;originX=left;originY=top;
  lane=(r.top-top+nextUnit*.5)/nextUnit;
  const brand=isMain&&wide?layer?.querySelector('.lab-menu-brand'):null;
  const brandEnd=brand?.getBoundingClientRect().bottom??top;
  const shopEnd=isMain?section.querySelector('.lab-launcher-shop')?.getBoundingClientRect().bottom??top:top;
  laneTop=wide||isMain?Math.max(0,(Math.max(panelEnd,brandEnd,shopEnd)-top+(isMain?4:0))/unit):0;
  lastMap=-Infinity;
  const dimensions=[left,top,xSpan,bottom-top,unit,wide].join(':');
  if(stage.dataset.orbitBounds!==dimensions){
   stage.dataset.orbitBounds=dimensions;
   stage.style.cssText='left:'+left+'px;top:'+top+'px;width:'+xSpan+'px;height:'+(bottom-top)+'px';
  }
  updateLogoSize();
  if((portraitLane||rails)&&pair&&!arrival)for(const d of pair)contain(d,width,height,bodyRadius);
 }
 function begin(){
  const {floor,room}=arrivalClearance(height,bodyRadius,landscape||isMain?laneTop:0);
  const offset=Math.min(bodyRadius*(.40+Math.random()*.21),room*.43)*(Math.random()<.5?-1:1);
  const target=isMain?(height+floor)/2:landscape?lane:height*.48;
  const center=Math.min(height-bodyRadius-Math.abs(offset),Math.max(floor+bodyRadius+Math.abs(offset),target));
  const half=Math.sqrt(bodyRadius*bodyRadius-offset*offset)*.999995;
  const ys=[center-offset,center+offset];
  const begins=[-bodyRadius,width+bodyRadius];
  pair=newOrbitPair(width);
  pair.forEach((d,i)=>{d.x=begins[i];d.y=ys[i];d.vx=(i?-speed:speed)*(landscape?4:1);d.vy=0;});
  const baseDuration=Math.min(5.4,Math.max(2.1,width*.75));
  const timing=landscape?.5:iphone?.72:1;
  arrival={t:0,duration:baseDuration*timing,offset,half};
 }
 function record(){
  if(orbitOwner!==identity||!pair||!unit)return;
  sharedPose={pair:pair.map(d=>({...d})),unit,x:originX,y:originY,landscape,spin,spinKick,scatter,burstAge};
 }
 function takePose(){
  const old=sharedPose;
  if(!old?.pair)return false;
  const ratio=landscape===old.landscape?1:landscape?4:.25;
  const bound=(v,hi)=>Math.max(bodyRadius,Math.min(hi-bodyRadius,v));
  pair=old.pair.map(d=>({...d,x:bound((old.x+d.x*old.unit-originX)/unit,width),
   y:bound((old.y+d.y*old.unit-originY)/unit,height),vx:d.vx*ratio,vy:d.vy*ratio}));
  spin=old.spin;spinKick=old.spinKick||0;scatter=old.scatter||0;burstAge=old.burstAge??0;arrival=null;
  for(const d of pair){
   for(const block of blocks)if(!block.picker)bounceOrbitObstacle(d,block,bodyRadius);
   contain(d,width,height,bodyRadius);
   if(pickerBlock)keepOutsidePicker(d,pickerBlock,width,height,bodyRadius);
  }
  return true;
 }
 function persist(){
  record();try{if(sharedPose)sessionStorage.setItem(orbitKey,JSON.stringify(sharedPose));}catch{}
  stop();
 }
 function stop(){for(const a of actors)if(a.held){const id=a.held.id;release(a,id,false);if(a.hit.hasPointerCapture(id))a.hit.releasePointerCapture(id);}clearTimeout(timer);clearTimeout(frameBackup);cancelAnimationFrame(raf);frameBackup=timer=raf=0;last=bank=0;delete slot.dataset.ndOrbitRunning;delete stage.dataset.running;if(orbitOwner===identity)orbitOwner=null;}
 function dispose(){
  clearInterval(watchdog);clearTimeout(orientationTimer);dragEvents.abort();stop();stage.remove();logoGauge.remove();boxWatch?.disconnect();stateWatch.disconnect();
  document.removeEventListener('nardino-orbit-obstacles',refresh);
  document.removeEventListener('visibilitychange',refresh);window.removeEventListener('pagehide',persist);
  window.removeEventListener('pageshow',refresh);window.removeEventListener('nardino-menu-revealed',refresh);
  window.removeEventListener('resize',refresh);window.visualViewport?.removeEventListener('resize',refresh);
  window.removeEventListener('scroll',refresh,true);reduced?.removeEventListener?.('change',refresh);
 }
 function refresh(){
  if(!layer?.isConnected){dispose();return;}
  const route=activeRoute();
  fullBoardPreview=Boolean(document.querySelector('.lab-board-detail[open]'));
  if(!route||fullBoardPreview){stop();return;}
  const switched=route.slot!==slot;
  if(switched){
   delete slot.dataset.ndOrbitRunning;
   clearTimeout(timer);timer=0;
   ({slot,section,isMain}=route);
  }
  if(switched&&arrival){
   const a=arrival,drift=impactSpeedFactor(width*.5-a.half+bodyRadius,a.duration,speed*(landscape?4:1));
   for(const d of pair){d.extraSpeed=d.extraTarget=Math.max(0,drift*.48-1);d.lastWall=-99;}
   arrival=null;burstAge=0;
  }
  fit(switched||(bounded&&!documentAnchored));
  if(!ok()){stop();return;}
  if(activePickerSurface()){mapObstacles();arrival=null;}
  if(raf){
   if(switched&&stage.hasAttribute('data-running'))slot.dataset.ndOrbitRunning='';
   return;
  }
  if(timer)return;
  const wait=Number(section.dataset.ndDiceReadyAt||0)-performance.now();
  if(!sharedPose&&isMain&&wait>10){timer=setTimeout(()=>{timer=0;refresh();},wait);return;}
  if(orbitOwner!==identity){
   orbitOwner=identity;mapObstacles();
   const continuing=documentAnchored?Boolean(pair):takePose();
   stage.toggleAttribute('data-orbit-continuing',continuing);
   lastArt=-Infinity;
   if(!continuing){
    begin();
    if(!isMain){
     // A direct link to a submenu never queues the staged entrance.
     pair.forEach((d,i)=>{d.x=width*(isComingSoon()?(i?.72:.28):(i?.69:.31));d.y=Math.max(bodyRadius,Math.min(height-bodyRadius,isComingSoon()?height*(i?.75:.25):lane+(i?.07:-.07)));contain(d,width,height,bodyRadius);});
     if(documentAnchored&&portalSeed){
      const seed=portalSeed();if(seed){const vertical=seed.height>seed.width;pair.forEach((d,i)=>{d.x=((seed.positions?.[i]?.x??(seed.left+seed.width*(vertical ? .5 : i ? .69 : .31)))-originX)/unit;d.y=((seed.positions?.[i]?.y??(seed.top+seed.height*(vertical ? (i ? .69 : .31) : .5)))-originY)/unit;d.vx=(i?-1:1)*speed*.7;d.vy=(i?1:-1)*speed*.7;contain(d,width,height,bodyRadius);});}
     }
     arrival=null;
    }
   }
  }
  scheduleMetal();last=0;queueDraw();
 }
 function renderGold(actor,phase){
  if(!actor.ctx||!atlas.complete||!atlas.naturalWidth)return false;
  const size=atlas.naturalWidth/12,n=actor.canvas.width,index=Math.floor(phase)%96,f=phase%1;
  const draw=(k,a)=>{actor.ctx.globalAlpha=a;actor.ctx.drawImage(atlas,k%12*size,Math.floor(k/12)*size,size,size,0,0,n,n);};
  actor.ctx.globalCompositeOperation='source-over';actor.ctx.globalAlpha=1;actor.ctx.clearRect(0,0,n,n);draw(index,1-f);
  actor.ctx.globalCompositeOperation='lighter';draw((index+1)%96,f);
  actor.mover.classList.add('nd-logo-gold-rendered');
  return true;
 }
 function queueDraw(){
  frameQueuedAt=performance.now();
  raf=requestAnimationFrame(desktopMac?paintScheduledMac:draw);
  if(desktopMac)frameBackup=setTimeout(()=>{
   if(!raf)return;
   cancelAnimationFrame(raf);paintScheduledMac(performance.now());
  },125);
 }
 function paintScheduledMac(now){clearTimeout(frameBackup);frameBackup=0;drawMacFrame(now);}
 function drawMacFrame(now){
  try{draw(now);}catch(error){
   if(now-lastFrameRecovery<180){console.warn('Menu dice frame failed',error);return;}
   lastFrameRecovery=now;omitLogoMask=true;lastMap=-Infinity;
   if(pair)for(const d of pair)dieHulls.delete(d);
   for(const actor of actors)actor.paintMetal=null;
   if(ok()&&orbitOwner===identity&&!raf)queueDraw();
  }
 }
 function draw(now){
  raf=0;if(!ok()||orbitOwner!==identity){stop();return;}
  const desktopMenu=(!bounded||calm)&&(desktopMac||(!phone.matches&&matchMedia('(pointer:fine)').matches));
  const speedLimited=true; // All decorative pairs share a real pixel-speed ceiling.
  const tempo=desktopMenu ? .28 : calm ? .65 : 1;
  const realElapsed=last?Math.max(0,Math.min(.05,(now-last)/1000)):0;
  const elapsed=realElapsed*tempo;last=now;if(now-lastMap>230||settingsOpening||((settingsMenu&&!settingsMenu.hidden)&&now-lastMap>40)){lastMap=now;mapObstacles();}
  if((pickerBlock||settingsBlock)&&arrival)arrival=null;
  if(settingsBlock)for(const [d,state] of settingsPushes){if(!pair.includes(d)||!advanceSettingsPush(d,settingsFull??settingsBlock,width,height,bodyRadius,realElapsed,speed*(landscape?4:1),state))settingsPushes.delete(d);}
  if(arrival){
   const a=arrival;
   // Limit the visible approach in real screen pixels on desktop only.
   const approachStep=desktopMenu?Math.min(elapsed,((elapsed/tempo)*230*a.duration)/(Math.max(1,(width*.5-a.half+bodyRadius)*unit)*1.54)):elapsed;
   a.t+=approachStep;const t=Math.min(1,a.t/a.duration);
   if(protectFirstImpact||pair.every(d=>dieHulls.has(d)))fitMacArrivalContact(pair,a,bodyRadius,height,isMain?laneTop:0);
   // Accelerate without a braking segment before first contact.
   const u=approachProgress(t);
   pair[0].x=-bodyRadius+(width*.5-a.half+bodyRadius)*u;
   pair[1].x=width+bodyRadius-(width*.5-a.half+bodyRadius)*u;
   if(t===1){
    if(protectFirstImpact){
     const travel=width*.5-a.half+bodyRadius,drift=speed*(landscape?4:1);
     const portraitPhone=iphone&&!landscape;
     scatter=kickMacArrival(pair,width,height,bodyRadius,travel,a.duration,drift,portraitPhone);
     burstAge=0;spinKick=portraitPhone?2.1:1.24;
    }else if(advanceOrbitPair(pair,width,0,height,[],bodyRadius)){
     // Reflect the approach speed at contact before easing into cruising
     // speed; it must not visibly brake at the moment the dice touch.
     const travel=width*.5-a.half+bodyRadius,drift=speed*(landscape?4:1);
     scatter=Math.max(.8,impactSpeedFactor(travel,a.duration,drift)*1.22-1);
     burstAge=0;
     for(const d of pair){d.extraTarget=d.extraSpeed=scatter;d.lastWall=-99;}
     spinKick=1.24;
    }
    arrival=null;
   }
  }else{
   burstAge+=elapsed;scatter=0;
   for(const d of pair){
    const x=d.extraSpeed??0;
    d.extraSpeed=x+((d.extraTarget??0)-x)*Math.min(1,elapsed*7);
    if(d.extraSpeed<.004)d.extraSpeed=0;
    d.impactFactor=1+d.extraSpeed;
    if(d.extraSpeed<.004&&!settingsPushes.has(d)&&unit>0){
     const n=Math.hypot(d.vx,d.vy),target=DECORATIVE_CRUISE_SPEED/(unit*tempo);
     if(n>1e-6){d.vx*=target/n;d.vy*=target/n;}
    }
    scatter=Math.max(scatter,d.extraSpeed);
   }
   const contact=d=>{
    if(!(d.extraTarget>0)||burstAge-(d.lastWall??-99)<.15)return;
    d.lastWall=burstAge;d.extraTarget=afterImpactSurplus(d.extraTarget);
   };
   bank+=elapsed;
   for(let limit=0;bank>=dt&&(!desktopMac||limit<6);limit++){
    const steps=desktopMac?Math.min(12,Math.ceil(1+scatter)):Math.ceil(1+scatter);
    for(let i=0;i<steps;i++){
     // A restored pose or collision may carry a large impact multiplier.
     // Cap the actual screen-space velocity, without changing the stored pose.
     const fastest=speedLimited?Math.max(...pair.map(d=>Math.hypot(d.vx,d.vy)*(d.impactFactor??1)*unit*tempo)):0;
     const movementScale=speedLimited?Math.min(1,DECORATIVE_SPEED_CAP/Math.max(1,fastest)):1;
     if(advanceOrbitPair(pair,width,dt/steps*movementScale,height,blocks,bodyRadius,contact,settingsPushes)){
     pair.forEach(contact);
     if(landscape)spinKick=Math.max(spinKick,.38);
     }
    }
    bank-=dt;
   }
   if(desktopMac)bank=Math.min(bank,dt);
  }
  if((desktopMac||(iphone&&isMain&&landscape))&&!arrival&&burstAge>.45){
   pair.forEach((d,i)=>{
    if(actors[i].held||settingsPushes.has(d)){stallSamples.delete(d);return;}
    const mark=stallSamples.get(d),threshold=Math.max(2/unit,bodyRadius*.10);
    if(!mark||Math.hypot(d.x-mark.x,d.y-mark.y)>threshold){stallSamples.set(d,{x:d.x,y:d.y,at:now});return;}
    if(now-mark.at>850){releasePinnedOrbit(d,width,height,blocks,bodyRadius,speed*(landscape?4:1));stallSamples.set(d,{x:d.x,y:d.y,at:now});}
   });
  }
  const turnElapsed=elapsed*(landscape?2:1)*(1+(speedLimited?Math.min(spinKick,.35):spinKick));
  spin+=turnElapsed;spinKick*=Math.exp(-elapsed*2.7);
  const artwork=now-lastArt>30;if(artwork)lastArt=now;
  pair.forEach((d,i)=>{
   const n=i?-1:1;
   d.rx=(d.rx+turnElapsed*8*n)%360;d.ry=(d.ry+turnElapsed*(i?10:11)*n)%360;d.rz=(d.rz+turnElapsed*4*n)%360;
   const actor=actors[i],{mover,die,metal}=actor;
   // A die/die collision can move a body back into the panel after the wall step.
   const blocked=pickerBlock??roomBlock;
   const overlappingSettings=settingsBlock&&settingsExit(d,settingsBlock,width,height,bodyRadius);
   if(overlappingSettings&&!settingsPushes.has(d))keepOutsidePicker(d,settingsBlock,width,height,bodyRadius);
   let covered=false;
   if(strictPortalText){
    const textBlocks=blocks.filter(b=>b.strictText);
    const actualRadius=footprint(d,bodyRadius).reach;
    for(let pass=0;pass<3;pass++)for(const b of textBlocks)strictTextBounce(d,b,width,height,Math.max(actualRadius,b.clearance));
    covered=textBlocks.some(b=>strictTextOverlap(d,b,Math.max(actualRadius,b.clearance)));
   }else if(portalObstacles)covered=blocks.some(b=>b.portal&&keepOutsidePicker(d,b,width,height,bodyRadius)===-1);
   mover.style.visibility=covered||(blocked&&keepOutsidePicker(d,blocked,width,height,bodyRadius)===-1)||(settingsBlock&&!stage.style.clipPath&&settingsExit(d,settingsBlock,width,height,bodyRadius))?'hidden':'';
   // Holding a die freezes its automatic rotation, never its travel.
   // Advance the same visual phase after release so there is no catch-up jump.
   if(actor.visualSpin===null)actor.visualSpin=spin;
   else if(!actor.held)actor.visualSpin+=turnElapsed;
   const coasting=Math.abs(actor.vxSpin)>.04||Math.abs(actor.vySpin)>.04;
   if(!actor.held&&coasting){
    const decay=Math.exp(-elapsed/dragFriction),distance=(1-decay)*dragFriction;
    rotateGrab(actor,actor.vxSpin*distance,actor.vySpin*distance);
    actor.vxSpin*=decay;actor.vySpin*=decay;
   }
   mover.style.transform='translate3d('+(d.x*unit).toFixed(2)+'px,'+(d.y*unit).toFixed(2)+'px,0)';
   if(artwork||actor.held||(coasting&&(Math.abs(actor.vxSpin)+Math.abs(actor.vySpin)>(actor.mouseCoast?45:220)))){
    const phase=(((i?58:20)+actor.visualSpin*(i?-2.9:3.2))%96+96)%96;
    const pose=actor.pose?.multiply(logoPhasePose(Matrix,phase/96*Math.PI*2));
    if(pose&&unit>0&&visualEdge>0)try{dieHulls.set(d,visibleDieHull(pose,visualEdge/unit));}catch{dieHulls.delete(d);}
    let painted=false;
    try{painted=!!(pose&&actor.paintMetal?.(pose,visualEdge*2/1.44));}
    catch{actor.paintMetal=null;}
    if(metal.hidden===painted){metal.hidden=!painted;mover.classList.toggle('nd-orbit-metal-ready',painted);}
    if(!painted){
     let atlasPainted=false;
     try{atlasPainted=!actor.touched&&renderGold(actor,phase);}catch{}
     if(!atlasPainted){
      mover.classList.remove('nd-logo-gold-rendered');
      die.style.transform='translate(-50%,-50%) '+(pose?.toString()??'');
     }
    }
   }
  });
  if(!slot.hasAttribute('data-nd-orbit-running'))slot.dataset.ndOrbitRunning='';
  if(!stage.hasAttribute('data-running'))stage.dataset.running='';
  if(arrival)stage.dataset.arriving='';else delete stage.dataset.arriving;
  record();
  queueDraw();
 }
 // Pane changes reuse the same canvas layers, clock, and pending animation
 // frame. Read the new bounds once without reconstructing either die.
 const stateWatch=new MutationObserver(refresh);
 stateWatch.observe(root,{attributes:true,attributeFilter:['data-nd-intro']});
 stateWatch.observe(layer,{attributes:true,attributeFilter:['hidden']});
 if(settingsMenu)stateWatch.observe(settingsMenu,{attributes:true,attributeFilter:['hidden','data-closing']});
 const boxWatch=typeof ResizeObserver==='function'?new ResizeObserver(refresh):null;
 for(const route of routes){
  stateWatch.observe(route.section,{attributes:true,attributeFilter:['hidden']});
  stateWatch.observe(route.slot,{attributes:true,attributeFilter:['hidden']});
  boxWatch?.observe(route.slot);
  const card=route.section.querySelector('.lab-entry-card');if(card)boxWatch?.observe(card);
 }
 const watchdog=setInterval(()=>{
  if(document.hidden)return;
  if(raf&&performance.now()-frameQueuedAt>1250){clearTimeout(frameBackup);frameBackup=0;cancelAnimationFrame(raf);raf=0;last=0;}
  if(!raf&&!timer)refresh();
 },1300);
 window.addEventListener('focus',refresh,{signal:dragEvents.signal});
 document.addEventListener('nardino-orbit-obstacles',refresh);
 document.addEventListener('visibilitychange',refresh);window.addEventListener('pagehide',persist);
 window.addEventListener('pageshow',refresh);window.addEventListener('nardino-menu-revealed',refresh);
 window.addEventListener('resize',refresh,{passive:true});window.visualViewport?.addEventListener('resize',refresh,{passive:true});
 if(iphone)window.addEventListener('orientationchange',()=>{
  clearTimeout(orientationTimer);
  // On iOS the orientation event can precede the updated viewport and menu box.
  orientationTimer=setTimeout(refresh,180);
 },{passive:true,signal:dragEvents.signal});
 window.addEventListener('scroll',refresh,{passive:true,capture:true});
 reduced?.addEventListener?.('change',refresh);refresh();
}