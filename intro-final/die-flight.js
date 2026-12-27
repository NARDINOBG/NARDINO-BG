/* One quiet lift for the same gold die; no rebounds on the way to the logo. */
(() => {
 const rise=.83,travel=6.56,settle=.88,total=travel+settle;
 const clamp=(u,lo=0,hi=1)=>Math.max(lo,Math.min(hi,u));
 const mix=(a,b,u)=>a+(b-a)*u;
 const smooth=u=>u*u*u*(10+u*(-15+6*u));
 window.ndIntroDieFlight={
  total,travel,rise,
  pose(t,screen,start,target){
   const u=clamp(t/travel),v=smooth(u);
   const initial=clamp(start.d/(target.d*1.19),.32,.72);
   const bend=Math.min(14,screen.w*.022);
   const direction=start.x>target.x?1:-1;
   const x=mix(start.x,target.x,v)+direction*bend*4*v*(1-v);
   const y=mix(start.y,target.y,v);
   const scale=1/mix(1/initial,1,v);
   return {x,y,sx:scale,sy:scale,phase:u===1?'settled':t<rise?'rise':'flight'};
  }
 };
})();
