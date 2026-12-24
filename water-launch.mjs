// Orthographic water height field, lit from the upper left. No audio or assets.
const cycleLength=3.45, contact=.68, cap=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const bell=(x,w)=>Math.exp(-((x/w)**2));
function wave(age,r,span){
 if(age<0||age>5.4)return 0;
 const u=(r-span*age/2.65)/(.10+age*.043);
 return Math.cos(u*2.35)*bell(u,2.4)*.047*Math.exp(-age*.54)*Math.min(1,age*13)
  -.12*bell(age-.095,.105)*bell(r,.16)
  +.16*bell(age-.33,.18)*bell(r,.115)-.065*bell(age-.60,.16)*bell(r,.16);
}
export function mountLaunchWater(canvas){
 const ctx=canvas?.getContext('2d',{alpha:true});if(!ctx)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,stamp=0,epoch,grid;
 function prepare(){
  const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return null;
  const large=Math.max(box.width,box.height),w=Math.max(64,Math.round(210*box.width/large)),h=Math.max(64,Math.round(210*box.height/large));
  if(grid?.w===w&&grid.h===h)return grid;
  canvas.width=w;canvas.height=h;
  const k=Math.min(w,h)*.31,cx=w*.5,cy=h*.47,n=w*h;
  const radii=new Float32Array(n),light=new Float32Array(n),edge=new Float32Array(n);
  let span=0;
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   const p=1+(y-cy)/h*.34,px=(x-cx)/(k*p),py=(y-cy)/(k*.57*p);
   const r=Math.hypot(px,py);radii[i]=r;span=Math.max(span,r);
   light[i]=(-px*.56-py*.83)/(r||1);edge[i]=(.57+.43*bell(r,2.5))*(.76+.24*y/h);
  }
  return grid={w,h,k,cx,cy,span,radii,light,edge,image:ctx.createImageData(w,h)};
 }
 function drop(g,q){
  if(q>=contact||q<.07)return;
  const {k,cx,cy}=g,t=cap((q-.07)/(contact-.07)),a=cap((q-.07)*15);
  const y=cy-k*(.92*(1-t*t)+.052),r=k*.112,s=1+t*.29;
  ctx.save();ctx.translate(cx,cy);ctx.scale(1,.46);
  const rr=r*(2.5-t),shadow=ctx.createRadialGradient(0,0,0,0,0,rr);
  shadow.addColorStop(0,'rgba(6,18,36,'+(.25+.30*t)*a+')');shadow.addColorStop(1,'rgba(6,18,36,0)');
  ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,rr,0,Math.PI*2);ctx.fill();ctx.restore();
  ctx.save();ctx.globalAlpha=a;ctx.translate(cx,y);ctx.scale(1/s,s);
  const sheen=ctx.createRadialGradient(-r*.38,-r*.48,r*.04,0,0,r);
  sheen.addColorStop(0,'#adcddd');sheen.addColorStop(.25,'#6493b1');sheen.addColorStop(.61,'#355a79');sheen.addColorStop(.86,'#172e4b');sheen.addColorStop(1,'#5b7c98');
  ctx.fillStyle=sheen;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 function rebound(g,height){
  if(height<.018)return;
  const {k,cx,cy}=g, rise=k*height*2.75, base=k*(.10+height*.46);
  const top=cy-rise, radius=base*.40;
  ctx.save();ctx.globalAlpha=cap(height*5.5);
  const color=ctx.createLinearGradient(cx-base,cy,cx+base,top);
  color.addColorStop(0,'#192e50');color.addColorStop(.32,'#416989');
  color.addColorStop(.52,'#7ca2be');color.addColorStop(.72,'#365773');color.addColorStop(1,'#1b3655');
  ctx.fillStyle=color;ctx.beginPath();
  ctx.moveTo(cx-base,cy+base*.15);
  ctx.bezierCurveTo(cx-base*.38,cy-base*.22,cx-radius,top+radius,cx-radius,top+radius*.3);
  ctx.quadraticCurveTo(cx-radius,top-radius*.7,cx,top-radius*.7);
  ctx.quadraticCurveTo(cx+radius,top-radius*.7,cx+radius,top+radius*.3);
  ctx.bezierCurveTo(cx+radius,top+radius,cx+base*.45,cy-base*.22,cx+base,cy+base*.15);
  ctx.quadraticCurveTo(cx,cy+base*.63,cx-base,cy+base*.15);
  ctx.fill();ctx.restore();
 }
 const heights=new Float32Array(402),slope=new Float32Array(402);
 function paint(q){
  const g=prepare();if(!g)return;
  const {span,radii,light,edge,image}=g,d=(span+.1)/400,a=q-contact,p=image.data;
  for(let j=0;j<heights.length;j++)heights[j]=wave(a,j*d,span)+wave(a+cycleLength,j*d,span);
  for(let j=1;j<heights.length-1;j++)slope[j]=(heights[j+1]-heights[j-1])/(d*2);
  for(let i=0,k=0;i<radii.length;i++,k+=4){
   const j=Math.min(400,Math.round(radii[i]/d)),s=slope[j],z=heights[j];
   const bump=cap(s*light[i]*.65+z*.37,-1,1),spec=cap(bump)**2;
   p[k]=36+48*bump+52*spec;p[k+1]=71+68*bump+53*spec;p[k+2]=109+82*bump+52*spec;
   p[k+3]=Math.min(190,(14+cap(Math.abs(s)*.59)*170+Math.abs(z)*215)*edge[i]);
  }
  ctx.putImageData(image,0,0);
  if(a>.14&&a<.57)rebound(g,heights[0]);
  drop(g,q);
 }
 function loop(t){
  frame=0;
  if(!canvas.isConnected||canvas.closest('[hidden]')||document.hidden||reduced.matches)return;
  if(epoch===undefined)epoch=t;
  if(t-stamp>=32){paint(((t-epoch)/1000+.12)%cycleLength);stamp=t;}
  frame=requestAnimationFrame(loop);
 }
 function resume(){
  if(frame){cancelAnimationFrame(frame);frame=0;}
  if(!canvas.isConnected||canvas.closest('[hidden]')||document.hidden)return;
  if(reduced.matches){paint(1.30);return;}
  frame=requestAnimationFrame(loop);
 }
 document.addEventListener('visibilitychange',resume);
 reduced.addEventListener?.('change',resume);
 window.addEventListener('resize',()=>{if(reduced.matches&&canvas.isConnected)paint(1.30);},{passive:true});
 resume();
}
