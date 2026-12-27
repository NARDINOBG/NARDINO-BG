/* Perspective routing for the same native gold die from take-off through logo docking. */
(() => {
 const rise=.83,travel=6.56,settle=.88,total=travel+settle;
 const clamp=(a,lo=0,hi=1)=>Math.max(lo,Math.min(hi,a));
 const mix=(a,b,t)=>a+(b-a)*t;
 const curve=(a,b,c,d,t)=>{const j=1-t;return j*j*j*a+3*j*j*t*b+3*j*t*t*c+t*t*t*d;};
 const stops=[rise,1.95,3.69,5.55,travel];
 const squash=stops.slice(1,-1);
 const hits=[.15,.38,.62];
 window.ndIntroDieFlight={
  total,travel,rise,
  pose(t,screen,start,target){
   const {w,h}=screen;const side=Math.min(w*.15,Math.max(24,target.d*.56)),top=Math.min(h*.19,Math.max(20,target.d*.50));
   const clipped=(x,y)=>[clamp(x,side,w-side),clamp(y,top,h-top)];
   const end=[target.x,target.y];
   // The native mesh overhangs its layout box; match its visible footprint to the die in the photograph.
   const initial=clamp(start.d/(target.d*1.19),.32,.72);
   const up=Math.min(32,Math.max(14,start.d*.37));
   const source=[start.x,start.y-up];
   if(t<rise){
    const v=clamp((t-.10)/(rise-.10)),e=v*v*(3-2*v);
    return {x:start.x,y:start.y-up*e,sx:initial*(1+.10*e),sy:initial*(1+.10*e),phase:'rise'};
   }
   const swing=(x,y)=>clipped(mix(target.x,x,.74),mix(target.y,y,.74));
   const r=swing(w*.97,h*.30),l=swing(w*.035,h*.61),r2=swing(w*.97,h*.025);
   const legs=[
    [source,clipped(source[0]-.055*w,source[1]-.035*h),clipped(r[0]-.14*w,r[1]+.095*h),r],
    [r,clipped(r[0]-.20*w,r[1]+.14*h),clipped(l[0]+.19*w,l[1]+.05*h),l],
    [l,clipped(l[0]+.15*w,l[1]-.12*h),clipped(r2[0]-.18*w,r2[1]+.13*h),r2],
    [r2,clipped(r2[0]-.02*w,r2[1]+.12*h),clipped(end[0]+.16*w,end[1]-.08*h),end]
   ];
   let x=target.x,y=target.y,base=1,press=0,pulse=0,phase='seat';
   if(t<travel){
    phase='flight';
    const i=t<stops[1]?0:t<stops[2]?1:t<stops[3]?2:3;
    let u=clamp((t-stops[i])/(stops[i+1]-stops[i]));
    if(i===0)u=u*u*(2-u);
    if(i===3)u=1-Math.pow(1-u,1.55);
    const [a,b,c,d]=legs[i];
    x=curve(a[0],b[0],c[0],d[0],u);y=curve(a[1],b[1],c[1],d[1],u);
    // Project one virtual depth axis. Negative depth moves toward the camera.
    const depths=[1/(initial*1.10)-1,-.205,.33,.89,0];
    const du=clamp((t-stops[i])/(stops[i+1]-stops[i]));
    const z=mix(depths[i],depths[i+1],du*du*(3-2*du));
    base=1/(1+z);
    x=clamp(x,side*base,w-side*base);y=clamp(y,top*base,h-top*base);
    press=Math.max(...squash.map(s=>.07*Math.exp(-Math.pow((t-s)/.073,2))));
   }else{
    phase=t<total?'pulse':'settled';
    const age=t-travel;
    for(let i=0;i<hits.length;i++){
     const delta=age-hits[i];
     if(Math.abs(delta)<.115)pulse+=[.125,.078,.044][i]*Math.cos(delta/.115*Math.PI/2)**2;
    }
    y-=pulse*Math.min(48,target.d*.44);
   }
   return {x,y,sx:base*(1-press+pulse),sy:base*(1+press*.48+pulse*.76),phase};
  }
 };
})();
