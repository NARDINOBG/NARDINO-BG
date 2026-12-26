/* Screen-space routing only; the same native gold die supplies every rotating face. */
(() => {
 const travel=3.82,settle=.92,total=travel+settle;
 const clamp=(a,lo=0,hi=1)=>Math.max(lo,Math.min(hi,a));
 const mix=(a,b,t)=>a+(b-a)*t;
 const curve=(a,b,c,d,t)=>{const j=1-t;return j*j*j*a+3*j*j*t*b+3*j*t*t*c+t*t*t*d;};
 const stops=[0,.86,1.99,3.02,travel];
 const squash=[.86,1.99,3.02];
 const hits=[.15,.38,.62];
 window.ndIntroDieFlight={
  total,travel,
  pose(t,screen,start,target){
   const {w,h}=screen;const side=Math.min(w*.15,Math.max(24,target.d*.56)),top=Math.min(h*.19,Math.max(20,target.d*.50));
   const clipped=(x,y)=>[clamp(x,side,w-side),clamp(y,top,h-top)];
   const end=[target.x,target.y];
   const source=clipped(start.x,start.y),r=clipped(w*.97,h*.185),l=clipped(w*.035,h*.31),r2=clipped(w*.97,h*.66);
   const legs=[
    [source,clipped(source[0]-.07*w,source[1]-.12*h),clipped(r[0]-.135*w,r[1]-.047*h),r],
    [r,clipped(r[0]-.20*w,r[1]-.13*h),clipped(l[0]+.20*w,l[1]-.18*h),l],
    [l,clipped(l[0]+.16*w,l[1]+.19*h),clipped(r2[0]-.20*w,r2[1]+.13*h),r2],
    [r2,clipped(r2[0]-.17*w,r2[1]+.03*h),clipped(end[0]+.115*w,end[1]+.195*h),end]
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
    base=mix(clamp(start.d/(target.d*.78),.44,1.03),1,Math.min(1,t/1.25));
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
