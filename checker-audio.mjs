export function checkerSoundKeys(before,after){
 const keys=[];
 if(after.barW>before.barW||after.barB>before.barB)keys.push('checkerHit');
 if(after.offW>before.offW||after.offB>before.offB)keys.push('checkerBearOff');
 return keys.length?keys:['checker'];
}
export function checkerFoley(context,key){
 const hit=key==='checkerHit';
 const strikes=hit?[[0,1],[.028,.42]]:[[0,1],[.044,.46],[.092,.26]];
 const resonances=hit?[[250,.20,62],[510,.22,112],[1020,.15,165],[1690,.09,186]]:
                       [[320,.26,33],[710,.20,48],[1119,.12,64],[1592,.075,87],[2250,.05,105]];
 const rate=context.sampleRate,buffer=context.createBuffer(1,Math.round(rate*(hit ? .17 : .42)),rate);
 const out=buffer.getChannelData(0);
 let noise=943,low=0;
 for(const [offset,weight] of strikes){
  const start=Math.round(offset*rate);
  for(let i=start;i<out.length;i++){
   const t=(i-start)/rate;
   noise=(Math.imul(noise,1664525)+1013904223)>>>0;
   const raw=noise/2147483648-1;
   low+=(raw-low)*.37;
   let x=low*.63*Math.exp(-235*t);
   for(const [hz,level,damping] of resonances)x+=level*Math.exp(-t*damping)*Math.sin(2*Math.PI*hz*t);
   // Tiny attack, soft tail and conservative gain avoid a harsh peak in headphones.
   const env=Math.min(1,t/.0008,(out.length-i)/(rate*.018));
   out[i]+=x*weight*.45*env;
  }
 }
 let peak=0;
 for(const n of out)peak=Math.max(peak,Math.abs(n));
 if(peak>0)for(let i=0;i<out.length;i++)out[i]*=.52/peak;
 return buffer;
}
