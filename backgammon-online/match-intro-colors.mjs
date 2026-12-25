export const MATCH_INTRO_COLORS=Object.freeze({white:[219,169,75],black:[219,88,150]});
const toRgb=color=>'rgb('+color.map(x=>Math.round(x)).join(',')+')';
export function setMatchIntroColors(panel,host,guest){
 panel.style.setProperty('--intro-host',toRgb(host));
 panel.style.setProperty('--intro-guest',toRgb(guest));
}
export async function avatarColor(source,fallback){
 if(!source)return fallback;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),700);
 try{
  const u=new URL(source);if(u.protocol!=='https:')return fallback;
  const r=await fetch(u.href,{signal:controller.signal,credentials:'omit',mode:'cors',referrerPolicy:'no-referrer'});
  if(!r.ok)return fallback;
  const image=await createImageBitmap(await r.blob(),{resizeWidth:24,resizeHeight:24,resizeQuality:'high'});
  const c=document.createElement('canvas');c.width=c.height=24;const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);image.close();
  const p=ctx.getImageData(0,0,24,24).data,bins=new Map();
  for(let i=0;i<p.length;i+=4){
   const x=(i/4)%24-11.5,y=Math.floor(i/96)-11.5;if(x*x+y*y>132||p[i+3]<180)continue;
   const rgb=[p[i],p[i+1],p[i+2]],max=Math.max(...rgb),min=Math.min(...rgb);
   if(max<30||min>230||max-min<17)continue;
   const k=rgb.map(n=>Math.floor(n/48)).join(':'),weight=(.35+(max-min)/175)*(max<69?.6:1);
   let b=bins.get(k);if(!b){b={weight:0,c:[0,0,0]};bins.set(k,b);}
   b.weight+=weight;for(let j=0;j<3;j++)b.c[j]+=rgb[j]*weight;
  }
  const best=[...bins.values()].sort((a,b)=>b.weight-a.weight)[0];
  return best?best.c.map(v=>v/best.weight):fallback;
 }catch{return fallback;}finally{clearTimeout(timer);}
}
