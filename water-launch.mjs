// Orthographic water height field, lit from the upper left. No audio or assets.
const cycleLength=4.95, cap=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const bell=(x,w)=>Math.exp(-((x/w)**2));
function center(age){
 if(age<0||age>2.65)return 0;
 return -.31*Math.sin(age*(Math.PI*2/.78))*Math.exp(-age*1.22)*cap((2.65-age)/.40);
}
function swell(age,r,span,strength){
 if(age<0||age>7.1)return 0;
 const radius=span*(1-Math.exp(-age/4.4))*1.62;
 const u=(r-radius)/(.21+age*.067);
 const front=bell(u,.90)-.57*bell(u+1.07,1.12);
 return strength*front*Math.exp(-age*.48)*Math.min(1,age*8);
}
function wave(age,r,span){
 if(age<0||age>7.1)return 0;
 const fine=swell(age-.40,r,span,.037)+swell(age-.82,r,span,.023)+swell(age-1.25,r,span,.014);
 return swell(age,r,span,.16)+fine+center(age)*bell(r,.21);
}
export function mountLaunchWater(canvas){
 const ctx=canvas?.getContext('2d',{alpha:true});if(!ctx)return;
 canvas.dataset.waterRender='286';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0,stamp=0,epoch,grid;
 function prepare(){
  const box=canvas.getBoundingClientRect();if(!box.width||!box.height)return null;
  const large=Math.max(box.width,box.height),w=Math.max(64,Math.round(210*box.width/large)),h=Math.max(64,Math.round(210*box.height/large));
  if(grid?.w===w&&grid.h===h)return grid;
  canvas.width=w;canvas.height=h;
  const k=Math.min(w,h)*.31,cx=w*.5,cy=h*.50,n=w*h;
  const radii=new Float32Array(n),light=new Float32Array(n),edge=new Float32Array(n),reflection=new Float32Array(n),grain=new Float32Array(n);
  let span=0;
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
   const p=1+(y-cy)/h*.58,px=(x-cx)/(k*p),py=(y-cy)/(k*.47*p);
   const theta=Math.atan2(py,px),r=Math.hypot(px,py);
   const warped=r*(1+.032*Math.sin(theta*3+.7)+.022*Math.sin(theta*5+1.2))+.022*Math.sin(py*7+px*4)*cap(r);
   radii[i]=warped;span=Math.max(span,warped);
   light[i]=(-px*.78-py*.58)/(r||1);
   edge[i]=(.40+.60*bell(r,2.45))*(.74+.26*y/h);
   reflection[i]=bell(px+.40+py*.39, .75+.13*cap(r))*(.67+.33*Math.sin(py*1.45+.3));
   grain[i]=Math.sin(x*.53+y*.37)*Math.sin(y*.89-x*.21);
  }
  return grid={w,h,k,cx,cy,span,radii,light,edge,reflection,grain,image:ctx.createImageData(w,h)};
 }
 function splashCrown(g,age){
  if(age<.015||age>.33)return;
  const {k,cx,cy}=g,q=cap(age/.33),w=k*(.11+q*.44);
  const lift=k*(.10+.11*Math.sin(q*Math.PI))*(1-q);
  ctx.save();ctx.globalAlpha=cap(Math.sin(q*Math.PI)*.85);
  const color=ctx.createLinearGradient(cx-w,cy,cx+w,cy-lift);
  color.addColorStop(0,'#222222');color.addColorStop(.34,'#494949');color.addColorStop(.56,'#333333');color.addColorStop(1,'#1a1a1a');
  ctx.fillStyle=color;ctx.beginPath();
  ctx.moveTo(cx-w,cy);
  for(let j=0;j<=30;j++){
   const t=j/30, ridge=Math.sin(t*Math.PI)*(.49+.27*Math.sin(t*14*Math.PI+.3)+.10*Math.sin(t*25*Math.PI));
   ctx.lineTo(cx-w+2*w*t,cy-lift*ridge+Math.sin(t*Math.PI)*w*.06);
  }
  ctx.ellipse(cx,cy,w,w*.19,0,0,Math.PI);
  ctx.fill();ctx.restore();
 }
 function rebound(g,height){
  if(height<.018)return;
  const {k,cx,cy}=g, rise=k*height*3.1, base=k*(.105+height*.62);
  const top=cy-rise, radius=base*.40;
  ctx.save();ctx.globalAlpha=cap(height*5.5);
  const color=ctx.createLinearGradient(cx-base,cy,cx+base,top);
  color.addColorStop(0,'#191919');color.addColorStop(.32,'#393939');
  color.addColorStop(.52,'#585858');color.addColorStop(.72,'#2c2c2c');color.addColorStop(1,'#151515');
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
  const {span,radii,light,edge,reflection,grain,image}=g,d=(span+.1)/400,a=q,p=image.data;
  for(let j=0;j<heights.length;j++)heights[j]=wave(a,j*d,span)+wave(a+cycleLength,j*d,span);
  for(let j=1;j<heights.length-1;j++)slope[j]=(heights[j+1]-heights[j-1])/(d*2);
  for(let i=0,k=0;i<radii.length;i++,k+=4){
   const j=Math.min(400,Math.round(radii[i]/d)),s=slope[j],z=heights[j];
   const glint=reflection[i],bump=cap(s*light[i]*.74+z*.23,-.85,.95);
   const spec=cap(bump)**2*(.18+.82*glint),dark=cap(-bump),g=grain[i]*1.9;
   // A neutral lighting pass blended into the real backdrop, never colored water.
   const tone=cap(33+bump*89+spec*33-dark*6+g,3,118);
   p[k]=p[k+1]=p[k+2]=tone;
   p[k+3]=Math.min(152,(cap(Math.abs(s)*.81)*175+Math.abs(z)*285)*edge[i]);
  }
  ctx.putImageData(image,0,0);
  splashCrown(g,a);
  rebound(g,center(a));
 }
 function loop(t){
  frame=0;
  if(!canvas.isConnected||canvas.closest('[hidden]')||document.hidden||reduced.matches)return;
  if(epoch===undefined)epoch=t;
  if(t-stamp>=32){paint(((t-epoch)/1000+.01)%cycleLength);stamp=t;}
  frame=requestAnimationFrame(loop);
 }
 function resume(){
  if(frame){cancelAnimationFrame(frame);frame=0;}
  if(!canvas.isConnected||canvas.closest('[hidden]')||document.hidden)return;
  if(reduced.matches){paint(.68);return;}
  frame=requestAnimationFrame(loop);
 }
 document.addEventListener('visibilitychange',resume);
 reduced.addEventListener?.('change',resume);
 window.addEventListener('resize',()=>{if(reduced.matches&&canvas.isConnected)paint(.68);},{passive:true});
 resume();
}
