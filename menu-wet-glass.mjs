const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const compactLandscape=matchMedia('(orientation:landscape) and (max-height:540px)');
const frameLogo=document.getElementById('logoFrame');
const compactLogo=document.getElementById('landscapeMenuLogo');
const storm=document.querySelector('.storm-loop');
const landscapeArts=[document.getElementById('backgammonArt'),document.getElementById('cardsArt')];
const clamp=(n)=>Math.max(0,Math.min(n,1));
const between=(min,max)=>min+(max-min)*Math.random();

const clearHoldSeconds=15;
const fogReturnSeconds=20;

class WetGlass{
 constructor(name,dropInterval){
  this.layer=document.createElement('canvas');
  this.layer.className='menu-wet-glass';
  this.layer.dataset.surface=name;
  this.layer.setAttribute('aria-hidden','true');
  this.layer.hidden=true;
  document.body.append(this.layer);
  this.context=this.layer.getContext('2d');
  this.coat=document.createElement('canvas');
  this.dropInterval=dropInterval;
  this.nextDrop=between(.05,.4);
  this.drops=[];
 }

 paint(image,seconds,light,host=document.body){
  if(!this.context)return true;
  if(!image?.naturalWidth){
   this.layer.hidden=true;
   return false;
  }
  const box=image.getBoundingClientRect();
  if(box.width<=0||box.height<=0){
   this.layer.hidden=true;
   return false;
  }
  const width=image.clientWidth,height=image.clientHeight;
  const density=Math.min(devicePixelRatio||1,1.25);
  if(width<=0||height<=0)return false;

  const logoLayer=host!==document.body;
  const moved=this.layer.parentNode!==host;
  if(moved){
   this.layer.style.cssText=logoLayer?'position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none;contain:paint':'';
   host.append(this.layer);
   this.screenWidth=this.screenHeight=0;
  }
  if(this.image!==image||this.width!==width||this.height!==height||this.density!==density){
   this.prepare(image,width,height,density);
  }
  if(!logoLayer){
   this.layer.style.transform=`translate3d(${box.left}px,${box.top}px,0)`;
   if(this.screenWidth!==box.width||this.screenHeight!==box.height){
    this.screenWidth=box.width;
    this.screenHeight=box.height;
    this.layer.style.width=box.width+'px';
    this.layer.style.height=box.height+'px';
   }
  }
  this.layer.hidden=false;
  if(moved&&logoLayer&&!reducedMotion.matches){
   this.layer.animate([{opacity:0},{opacity:1}],{duration:820,easing:'ease'});
  }

  const ctx=this.context;
  ctx.clearRect(0,0,width,height);
  ctx.drawImage(this.coat,0,0,width,height);
  if(!reducedMotion.matches){
   if(seconds>=this.nextDrop){
    this.drops.push(this.makeDrop(seconds));
    this.nextDrop=seconds+this.dropInterval*between(.45,1.65);
   }
   this.drops=this.drops.filter(drop=>seconds-drop.birth<drop.fall+clearHoldSeconds+fogReturnSeconds);
   ctx.save();
   ctx.globalCompositeOperation='destination-out';
   ctx.lineCap='round';
   ctx.lineJoin='round';
   for(const drop of this.drops)this.clearTrail(ctx,drop,seconds,width,height);
   ctx.restore();
   for(const drop of this.drops){
    if(seconds-drop.birth<=drop.fall)this.drawDrop(ctx,drop,seconds,width,height,light);
   }
  }
  ctx.globalCompositeOperation='destination-in';
  ctx.drawImage(image,...this.imageBox);
  ctx.globalCompositeOperation='source-over';
  return true;
 }

 prepare(image,width,height,density){
  this.image=image;
  this.width=width;
  this.height=height;
  this.density=density;
  const pixelWidth=Math.ceil(width*density),pixelHeight=Math.ceil(height*density);
  this.coat.width=this.layer.width=pixelWidth;
  this.coat.height=this.layer.height=pixelHeight;
  this.context.setTransform(pixelWidth/width,0,0,pixelHeight/height,0,0);

  const style=image.ownerDocument.defaultView.getComputedStyle(image);
  const scaleForFit=style.objectFit==='cover'?Math.max:Math.min;
  const scale=scaleForFit(width/image.naturalWidth,height/image.naturalHeight);
  const drawWidth=style.objectFit==='fill'?width:image.naturalWidth*scale;
  const drawHeight=style.objectFit==='fill'?height:image.naturalHeight*scale;
  this.imageBox=[(width-drawWidth)/2,(height-drawHeight)/2,drawWidth,drawHeight];
  this.layer.style.clipPath=style.clipPath;
  this.layer.style.maskImage=style.maskImage||'none';
  this.layer.style.maskComposite=style.maskComposite||'intersect';
  this.layer.style.webkitMaskImage=style.webkitMaskImage||style.maskImage||'none';
  this.layer.style.webkitMaskComposite='source-in';

  const ctx=this.coat.getContext('2d');
  ctx.setTransform(pixelWidth/width,0,0,pixelHeight/height,0,0);
  // The original art is below this diffused layer and shows through the wet channels.
  ctx.globalAlpha=.63;
  ctx.filter='blur(2.8px) saturate(.73)';
  ctx.drawImage(image,...this.imageBox);
  ctx.filter='none';
  ctx.globalAlpha=1;

  const vapor=ctx.createLinearGradient(0,0,width*.28,height);
  vapor.addColorStop(0,'rgba(223,220,239,.57)');
  vapor.addColorStop(.37,'rgba(192,192,224,.45)');
  vapor.addColorStop(.73,'rgba(197,186,214,.34)');
  vapor.addColorStop(1,'rgba(181,168,204,.21)');
  ctx.fillStyle=vapor;
  ctx.fillRect(0,0,width,height);
  for(let i=0;i<26;i++){
   const x=between(0,width),y=between(0,height),radius=between(.07,.24)*Math.min(width,height);
   const p=ctx.createRadialGradient(x,y,0,x,y,radius);
   p.addColorStop(0,`rgba(239,238,252,${between(.055,.19)})`);
   p.addColorStop(1,'rgba(239,238,252,0)');
   ctx.fillStyle=p;
   ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  const beadCount=Math.min(390,Math.round(width*height/240));
  for(let i=0;i<beadCount;i++){
   const x=between(0,width),y=between(0,height);
   const radius=between(.44,1.46);
   ctx.fillStyle=`rgba(64,47,83,${between(.12,.34)})`;
   ctx.beginPath();
   ctx.ellipse(x,y,radius,radius*1.24,0,0,Math.PI*2);
   ctx.fill();
   ctx.fillStyle=`rgba(248,239,255,${between(.18,.53)})`;
   ctx.fillRect(x-radius*.53,y-radius*.64,radius*.63,Math.max(.48,radius*.49));
  }
 }

 makeDrop(birth){
  const start=between(-.12,.14), end=between(.58,1.12);
  const x=between(.055,.945), drift=between(-.11,.11);
  const bend=between(0,Math.PI*2), width=between(.74,1.65);
  const fall=between(1.5,3.45);
  const path=Array.from({length:23},(_,i)=>{
   const p=i/22;
   return {
    x:x+drift*p+.017*(Math.sin(p*8+bend)-Math.sin(bend))+.003*Math.sin(p*28),
    y:start+(end-start)*p,
    passedAt:birth+fall*p**.67
   };
  });
  return {birth,fall,width,path};
 }

 radius(drop,height){
  return Math.max(3.1,Math.min(11,height*.041))*drop.width;
 }

 clearTrail(ctx,drop,seconds,width,height){
  const radius=this.radius(drop,height);
  const age=seconds-drop.birth;
  if(age>=drop.fall&&age<=clearHoldSeconds){
   // Batch completed trails during the long hold, when they share one opacity.
   const [first,...rest]=drop.path;
   ctx.beginPath();
   ctx.moveTo(first.x*width,first.y*height);
   for(const point of rest)ctx.lineTo(point.x*width,point.y*height);
   ctx.lineWidth=radius*1.34;
   ctx.globalAlpha=.34;
   ctx.stroke();
   ctx.lineWidth=radius*.85;
   ctx.globalAlpha=.96;
   ctx.stroke();
   return;
  }
  for(let i=1;i<drop.path.length;i++){
   const from=drop.path[i-1],to=drop.path[i];
   if(seconds<=from.passedAt)break;
   const progress=clamp((seconds-from.passedAt)/(to.passedAt-from.passedAt));
   // Every part of the trail stays clear for 15 seconds from the moment it got wet.
   const recovery=clamp((seconds-to.passedAt-clearHoldSeconds)/fogReturnSeconds);
   const clear=1-recovery*recovery*(3-2*recovery);
   if(clear<=0)continue;
   ctx.beginPath();
   ctx.moveTo(from.x*width,from.y*height);
   ctx.lineTo((from.x+(to.x-from.x)*progress)*width,(from.y+(to.y-from.y)*progress)*height);
   const spread=.76+.20*Math.sin(i*.45+drop.width)**2;
   ctx.lineWidth=radius*spread*1.58;
   ctx.globalAlpha=clear*.34;
   ctx.stroke();
   ctx.lineWidth=radius*spread;
   ctx.globalAlpha=clear*.96;
   ctx.stroke();
  }
 }

 drawDrop(ctx,drop,seconds,width,height,light){
  const i=drop.path.findIndex(point=>point.passedAt>seconds);
  if(i<1)return;
  const from=drop.path[i-1],to=drop.path[i];
  const progress=clamp((seconds-from.passedAt)/(to.passedAt-from.passedAt));
  const x=(from.x+(to.x-from.x)*progress)*width;
  const y=(from.y+(to.y-from.y)*progress)*height;
  const radius=this.radius(drop,height)*.50;
  const water=ctx.createRadialGradient(x-radius*.28,y-radius*.62,0,x,y,radius*1.52);
  water.addColorStop(0,`rgba(255,249,255,${.91+.07*light})`);
  water.addColorStop(.27,'rgba(220,221,244,.40)');
  water.addColorStop(.73,'rgba(83,71,105,.26)');
  water.addColorStop(.90,'rgba(255,228,248,.64)');
  water.addColorStop(1,'rgba(218,199,228,.10)');
  ctx.fillStyle=water;
  ctx.beginPath();
  ctx.ellipse(x,y,radius,radius*1.59,-.13,0,Math.PI*2);
  ctx.fill();
 }
}

const surfaces=[new WetGlass('logo',.79),new WetGlass('backgammon',1.18),new WetGlass('cards',1.05)];
let start,previous=0,menuReadyAt=0,frame=0;
function tick(now){
 frame=0;
 if(document.hidden||!document.body.classList.contains('games-visible'))return;
 if(!start)start=now;
 if(!reducedMotion.matches&&now-previous<32){
  frame=requestAnimationFrame(tick);
  return;
 }
 previous=now;
 const seconds=reducedMotion.matches?2.6:(now-start)/1000;
 const videoTime=storm.currentTime;
 const light=Math.max(
  1-clamp(Math.abs(videoTime-3.38)/.54),
  1-clamp(Math.abs(videoTime-7.62)/.56),
  .6*(1-clamp(Math.abs(videoTime-10.25)/.42))
 );
 const isCompact=compactLandscape.matches&&compactLogo.classList.contains('brand-ready');
 const logoArt=isCompact
  ?compactLogo.shadowRoot?.querySelector('.brand img.base,.logo-frame>img')
  :frameLogo.contentDocument?.querySelector('.brand img.base');
 // Keep the fogged copy of the flat artwork inside the logo, below its 3D dice.
 let ready=surfaces[0].paint(logoArt,seconds,light,logoArt?.closest('.brand'));
 if(now>=menuReadyAt||reducedMotion.matches){
  landscapeArts.forEach((art,index)=>{
   if(art)ready=surfaces[index+1].paint(art,seconds,light)&&ready;
  });
 }
 if(!reducedMotion.matches||!ready)frame=requestAnimationFrame(tick);
}

function refresh(){
 if(!document.body.classList.contains('games-visible')||document.hidden||frame)return;
 frame=requestAnimationFrame(tick);
}
function startMenuEffect(){
 if(!document.body.classList.contains('games-visible'))return;
 menuReadyAt=performance.now()+(document.documentElement.classList.contains('menu-only')?0:1620);
 refresh();
 observer.disconnect();
}

const observer=new MutationObserver(startMenuEffect);
observer.observe(document.body,{attributes:true,attributeFilter:['class']});
startMenuEffect();
reducedMotion.addEventListener('change',refresh);
compactLandscape.addEventListener('change',refresh);
document.addEventListener('visibilitychange',refresh);
window.addEventListener('resize',refresh,{passive:true});
