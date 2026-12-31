(()=>{
 if(!document.documentElement.hasAttribute('data-plain-launch'))return;
 const root=document.documentElement,scene=document.querySelector('.intro-sky'),gate=document.querySelector('#awaken');
 const mobile=matchMedia('(orientation:portrait) and (max-width:600px) and (pointer:coarse)');
 const still=matchMedia('(prefers-reduced-motion:reduce)');
 const scenes={
  wide:{file:'backgammon.webp',clean:'backgammon-logo-gold.webp',w:900,h:391,px:.59,ground:[.882,.599,.101,.226]},
  tall:{clean:'backgammon-portrait-five.webp',w:860,h:1528,px:.50,ground:[.788,.384,.1265,.0703]}
 };
 function load(file,priority){const i=new Image();i.fetchPriority=priority;i.decoding='async';i.src='assets/'+file;return i;}
 // Fetch the visible orientation first; the alternate remains ready for rotation.
 const initialScene=mobile.matches?scenes.tall:scenes.wide;
 initialScene.after=load(initialScene.clean,'high');
 for(const a of Object.values(scenes))if(a!==initialScene)a.after=load(a.clean,'low');
 const layout=()=>{
  const a=mobile.matches?scenes.tall:scenes.wide;
  const p=mobile.matches?.50:(innerHeight>innerWidth?.62:a.px);
  const s=Math.max(innerWidth/a.w,innerHeight/a.h),w=a.w*s,h=a.h*s;
  return {a,w,h,x:(innerWidth-w)*p,y:(innerHeight-h)/2};
 };
 let lifted=false,shadow;
 function groundShadow(rise=0){
  if(rise>=1){shadow?.remove();shadow=null;return;}
  const s=window.ndCoverFx.source();
  if(!shadow){shadow=document.createElement('span');shadow.className='nd-lift-shadow';scene.append(shadow);}
  shadow.style.cssText='left:'+s.floorX+'px;top:'+s.floor+'px;width:'+(s.size*(.72+.25*rise))+'px;height:'+(s.size*(.33+.06*rise))+'px;opacity:'+(1-rise)**1.6;
 }
 window.ndCoverFx={
  source(){
   // Board-photo coordinates, independent of the moving logo's layout.
   const d=layout(),[u,v,bw,bh]=d.a.ground;
   const x=d.x+u*d.w,y=d.y+v*d.h,footprint=Math.max(bw*d.w,bh*d.h);
   const logo=Math.min(.85*innerWidth,.78*innerHeight,680)*.267;
   const size=2*Math.min(.72*logo,Math.max(.32*logo,footprint/1.19));
   return {x,y,d:footprint,size,floorX:x+size*.047,floor:y+size*.33};
  },
  ready(){const a=layout().a;return !still.matches&&a.after.complete&&a.after.naturalWidth>0;},
  groundShadow,
  wakeAt(_blend,rise){
   if(!lifted){lifted=true;root.classList.add('nd-die-lifted');}
   groundShadow(rise);
  }
 };
 // Experimental true cloth mesh. No animated water sheet or fragment
 // displacement texture is used. The whole photograph is the moving surface.
 const rawSource=window.ndCoverFx.source;
 let settled=0,released=false,stopped=false,raf=0,last=0,steadySince=0,readySent=false,firstFrame=null,releaseAmp=0;
 const markReady=now=>{
  if(readySent)return;
  if(!steadySince)steadySince=now;
  if(now-steadySince<800)return;
  readySent=true;window.__ndRefractionReady=true;window.__ndWaveStable=true;
  parent.postMessage('nardino-intro-wave-stable',location.origin);
 };
 const smooth=x=>x*x*(3-2*x);
 window.ndCoverFx.settle=value=>{settled=Math.max(settled,Math.min(1,Math.max(0,value)));};
 const incoming=now=>{
  if(firstFrame===null)return 0;
  const u=Math.min(1,Math.max(0,(now-firstFrame)/850));
  return 1-(1-u)*(1-u);
 };
 const amplitude=now=>released?releaseAmp*(1-smooth(settled)):incoming(now);
 // Start near the zero crossing at the centre, so the first rise develops naturally.
 const phaseTime=now=>(now-(firstFrame??now))*.001-Math.PI/(2*.82);
 gate?.addEventListener('click',()=>{releaseAmp=incoming(performance.now());released=true;},{once:true});
 if(still.matches||root.hasAttribute('data-nd-still-wave')||!scene||!gate){
  window.__ndRefractionReady=true;window.__ndWaveStable=true;
  parent.postMessage('nardino-intro-wave-stable',location.origin);return;
 }
 // Low-cost fallback if GPU rendering is unavailable; preserve the full tap target.
 function fallback(){
  root.dataset.ndClothFallback='';
  function paint(now){
   if(stopped||root.classList.contains('entry-docking')){scene.style.transform='';return;}
   if(firstFrame===null)firstFrame=now;
   const a=amplitude(now),t=phaseTime(now);
   scene.style.transform='scale('+(1+.025*a)+') skew('+(.8*a*Math.sin(t*.64))+'deg,'+(.6*a*Math.cos(t*.47))+'deg)';
   if(window.ndCoverFx.ready())markReady(now);raf=requestAnimationFrame(paint);
  }
  raf=requestAnimationFrame(paint);
  addEventListener('pagehide',()=>{stopped=true;cancelAnimationFrame(raf);},{once:true});
 }
 const canvas=document.createElement('canvas');canvas.className='nd-wave-canvas nd-cloth-mesh';canvas.setAttribute('aria-hidden','true');
 let gl;
 try{gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});}catch{}
 if(!gl){fallback();return;}
 const bootDie=document.querySelector('.nd-boot-three'),diePhoto=new Image();
 const dieSource=bootDie&&getComputedStyle(bootDie).backgroundImage.match(/url\(["']?(data:image\/webp;base64,[^"')]+)/);
 if(dieSource)diePhoto.src=dieSource[1];
 function shader(type,src){const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
 // Each vertex moves on a continuous, gently sprung membrane. A slow
 // centre-origin depth pulse travels outward in every direction, with
 // slight asymmetric cloth movement rather than painted wave artwork.
 const vertex=`
 precision mediump float;
 attribute vec2 a;
 uniform vec2 view;
 uniform float time,amp,px;
 varying vec2 original;
 varying float lighting;
 void main(){
  vec2 uv=vec2(a.x*.5+.5,.5-a.y*.5);
  vec2 screen=view/px;
  vec2 q=(uv-.5)*screen/min(screen.x,screen.y);
  float r=length(q);
  float phase=r*7.6-time*.82+.18*sin(time*.29);
  float depth=cos(phase)*exp(-.42*r);
  float flutter=.18*sin(q.x*3.1+q.y*2.7+time*.43)+.11*cos(q.x*4.2-q.y*2.2-time*.36);
  float z=depth+flutter;
  vec2 dir=q/max(.16,r);
  vec2 radial=dir*(.046*sin(phase)*exp(-.38*r));
  vec2 shift=vec2(radial.x,-radial.y)+vec2(.016*sin(q.y*4.2+time*.46),.013*cos(q.x*3.8-time*.38));
  float perspective=1.-.070*z*amp;
  gl_Position=vec4(a+shift*amp,0.,perspective);
  original=uv*screen;
  lighting=1.+amp*(.046*depth+.023*flutter-.025*sin(phase));
 }`;
 const fragment=`
 precision mediump float;
 uniform vec2 offset,photo;
 uniform sampler2D pic,three;
 uniform vec4 dieRect;
 uniform float showDie;
 uniform vec2 dieFloor;
 varying vec2 original;
 varying float lighting;
 void main(){
  vec2 xy=(original-offset)/photo;
  vec4 board=texture2D(pic,clamp(xy,vec2(.001),vec2(.999)));
  if(showDie>.5){
   vec2 feet=original-dieFloor;
   vec2 contact=feet/(dieRect.zw*vec2(.27,.046));
   vec2 softShade=(feet-vec2(dieRect.z*.039,dieRect.w*.057))/(dieRect.zw*vec2(.35,.114));
   float shade=.86*exp(-dot(contact,contact)*1.8)+.56*exp(-dot(softShade,softShade)*1.65);
   board.rgb*=1.-min(.968,shade);
   vec2 uv=(original-dieRect.xy)/dieRect.zw;
   if(uv.x>=0.&&uv.x<=1.&&uv.y>=0.&&uv.y<=1.){
     vec4 die=texture2D(three,uv);board.rgb=mix(board.rgb,die.rgb,die.a);
   }
  }
  gl_FragColor=vec4(clamp(board.rgb*lighting,0.,1.),1.);
 }`;
 let program;
 try{program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 }catch{fallback();return;}
 const slot=Object.fromEntries(['view','time','amp','px','offset','photo','pic','three','dieRect','showDie','dieFloor'].map(k=>[k,gl.getUniformLocation(program,k)]));
 // Extra cloth beyond the frame allows the four edges to flex without gaps.
 const cols=40,rows=28,overscan=1.18,verts=[];
 const at=(x,y)=>[(2*x/cols-1)*overscan,(2*y/rows-1)*overscan];
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){verts.push(...at(x,y),...at(x+1,y),...at(x,y+1),...at(x,y+1),...at(x+1,y),...at(x+1,y+1));}
 const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
 const attribute=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,2,gl.FLOAT,false,0,0);
 function texture(unit){const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));return t;}
 const photoTex=texture(0),dieTex=texture(1);gl.uniform1i(slot.pic,0);gl.uniform1i(slot.three,1);
 let geom,photoSource=null,dieLoaded=false;
 const fit=()=>{
  const d=layout(),scale=Math.min(1,(matchMedia('(pointer:coarse)').matches?540:960)/Math.max(innerWidth,innerHeight));
  canvas.width=Math.max(1,Math.round(innerWidth*scale));canvas.height=Math.max(1,Math.round(innerHeight*scale));
  geom={d,scale,die:bootDie?.getBoundingClientRect(),ground:rawSource()};
 };
 const stop=()=>{stopped=true;cancelAnimationFrame(raf);canvas.remove();removeEventListener('resize',fit);gl.getExtension('WEBGL_lose_context')?.loseContext();};
 // Project the grounded dice origin with the same geometry when it lifts.
 let meshTime=0,meshAmp=1;
 window.ndCoverFx.source=()=>{
  const s=rawSource(),sx=innerWidth,sy=innerHeight;
  if(!canvas.hasAttribute('data-ready'))return s;
  const qx=(s.x/sx-.5)*sx/Math.min(sx,sy),qy=(s.y/sy-.5)*sy/Math.min(sx,sy),r=Math.hypot(qx,qy),t=meshTime;
  const phase=r*7.6-t*.82+.18*Math.sin(t*.29),depth=Math.cos(phase)*Math.exp(-.42*r),fl=.18*Math.sin(qx*3.1+qy*2.7+t*.43)+.11*Math.cos(qx*4.2-qy*2.2-t*.36),persp=1-.070*(depth+fl)*meshAmp;
  const radial=.046*Math.sin(phase)*Math.exp(-.38*r)/Math.max(.16,r);
  const x=((2*s.x/sx-1+(qx*radial+.016*Math.sin(qy*4.2+t*.46))*meshAmp)/persp+1)*sx*.5;
  const y=(1-(1-2*s.y/sy+(-qy*radial+.013*Math.cos(qx*3.8-t*.38))*meshAmp)/persp)*sy*.5;
  return {...s,x,y,floorX:s.floorX+x-s.x,floor:s.floor+y-s.y};
 };
 function draw(now){
  if(stopped)return;
  if(root.classList.contains('entry-docking')){stop();return;}
  raf=requestAnimationFrame(draw);
  if(document.hidden||now-last<40)return;
  if(now-last>140)steadySince=now;
  last=now;
  const {d,scale,die,ground}=geom;
  if(!d.a.after.complete||!d.a.after.naturalWidth){steadySince=0;return;}
  if(photoSource!==d.a.after){photoSource=d.a.after;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,photoTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photoSource);}
  if(!dieLoaded&&diePhoto.complete&&diePhoto.naturalWidth){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,dieTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,diePhoto);dieLoaded=true;}
  const includeDie=!lifted&&dieLoaded&&die?.width>0;
  gl.uniform1f(slot.showDie,includeDie?1:0);
  if(includeDie){gl.uniform4f(slot.dieRect,die.x,die.y,die.width,die.height);gl.uniform2f(slot.dieFloor,ground.floorX,ground.floor);}
  if(firstFrame===null)firstFrame=now;
  meshTime=phaseTime(now);meshAmp=amplitude(now);
  gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(slot.view,canvas.width,canvas.height);
  gl.uniform1f(slot.px,scale);gl.uniform1f(slot.time,meshTime);gl.uniform1f(slot.amp,meshAmp);
  gl.uniform2f(slot.offset,d.x,d.y);gl.uniform2f(slot.photo,d.w,d.h);
  gl.drawArrays(gl.TRIANGLES,0,verts.length/2);canvas.dataset.ready='';
  if(includeDie)canvas.dataset.groundRefracted='';else delete canvas.dataset.groundRefracted;
  markReady(now);
 }
 scene.append(canvas);fit();addEventListener('resize',fit,{passive:true});raf=requestAnimationFrame(draw);
 addEventListener('pagehide',stop,{once:true});
 canvas.addEventListener('webglcontextlost',event=>{if(!stopped){event.preventDefault();stopped=true;cancelAnimationFrame(raf);canvas.remove();removeEventListener('resize',fit);stopped=false;window.ndCoverFx.source=rawSource;fallback();}});
})();