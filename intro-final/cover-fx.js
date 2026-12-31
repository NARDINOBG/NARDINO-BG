(()=>{
 if(!document.documentElement.hasAttribute('data-plain-launch'))return;
 const root=document.documentElement,scene=document.querySelector('.intro-sky'),gate=document.querySelector('#awaken');
 const mobile=matchMedia('(orientation:portrait) and (max-width:600px) and (pointer:coarse)');
 const still=matchMedia('(prefers-reduced-motion:reduce)');
 const scenes={
  wide:{file:'backgammon.webp',clean:'backgammon-logo-gold.webp',w:900,h:391,px:.59,ground:[.882,.599,.101,.226]},
  tall:{clean:'backgammon-portrait-five.webp',w:860,h:1528,px:.50,ground:[.788,.384,.1265,.0703]}
 };
 function load(file){const i=new Image();i.src='assets/'+file;return i;}
 // Decode the replacement early so the original die is never covered by an unfinished download.
 for(const a of Object.values(scenes)){a.after=load(a.clean);}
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
 if(still.matches||root.hasAttribute('data-nd-still-wave')||!scene||!gate)return;
 // optional WebGL must never block the first paint or the real input gate.
 const bootDie=document.querySelector('.nd-boot-three');
 const diePhoto=new Image();
 const dieSource=bootDie&&getComputedStyle(bootDie).backgroundImage.match(/url\(["']?(data:image\/webp;base64,[^"')]+)/);
 if(dieSource)diePhoto.src=dieSource[1];
 function startWaves(){
 if(!gate.isConnected||gate.disabled)return;
 const canvas=document.createElement('canvas');canvas.className='nd-wave-canvas';canvas.setAttribute('aria-hidden','true');
 let gl;
 try{gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});}catch{}
 if(!gl){window.__ndRefractionReady=true;return;}
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 let p;
 try{
  p=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
  gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`
   precision mediump float;
   uniform vec2 view,center,offset,photo;
   uniform float time,reach,amp,px,releasePhase;
   uniform sampler2D pic, three, canva;
   uniform vec2 waveSize;
   uniform float waveFrame;
   vec4 water(vec2 at){
    if(any(lessThan(at,vec2(0.)))||any(greaterThan(at,vec2(1.))))return vec4(0.);
    vec2 tile=vec2(mod(waveFrame,9.),floor(waveFrame/9.));
    return texture2D(canva,(tile+clamp(at,.004,.996))/vec2(9.,5.));
   }
   float relief(vec2 uv){vec4 t=water(uv);return (2.*smoothstep(.16,.88,t.r)-1.)*t.a;}
   uniform vec4 dieRect;
   uniform float showDie;
   uniform vec2 dieFloor;
   void main(){
    vec2 point=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y)/px;
    vec2 ray=point-center;
    float travel=max(0.,releasePhase);
    vec2 uvWave=.5+ray/(waveSize*(1.+travel*2.85));
    float fade=releasePhase<0.?1.:pow(max(0.,1.-travel),1.25);
    vec2 slope=vec2(relief(uvWave+vec2(.012,0.))-relief(uvWave-vec2(.012,0.)),
                    relief(uvWave+vec2(0.,.012))-relief(uvWave-vec2(0.,.012)));
    // Dreamlike, spatially irregular lens drift: no repeating parallel
    // wavefronts. Slowly changing phase makes separate regions breathe.
    vec2 screen=point/(view/px);
    float a=2.7*screen.x+3.4*screen.y+time*.37+.80*sin(time*.19+2.5*screen.y);
    float b=3.7*screen.x-2.2*screen.y-time*.31+.65*cos(time*.27+3.0*screen.x);
    float c=2.1*screen.x+5.0*screen.y+time*.21+.72*sin(time*.16-3.1*screen.x);
    float edge=smoothstep(0.,.05,screen.x)*smoothstep(0.,.05,1.-screen.x)*
               smoothstep(0.,.05,screen.y)*smoothstep(0.,.05,1.-screen.y);
    float strength=clamp(min(view.x,view.y)/px*.021,6.5,13.);
    vec2 drift=strength*vec2(.75*sin(a)+.42*cos(b)+.21*sin(c),
                              .62*cos(b)+.39*sin(c)-.24*sin(a));
    vec2 bent=point+(drift*edge+slope*(releasePhase<0.?2.0:3.5))*fade;
    vec2 xy=(bent-offset)/photo;
    vec4 board=texture2D(pic,clamp(xy,vec2(.001),vec2(.999)));
    if(showDie>.5){
      vec2 feet=bent-dieFloor;
      // A tight contact core and a softer cast shadow on the wood.
      feet=vec2(feet.x,feet.y+.12*feet.x);
      vec2 contact=feet/(dieRect.zw*vec2(.27,.046));
      vec2 softShade=(feet-dieRect.zw*vec2(.039,.057))/(dieRect.zw*vec2(.35,.114));
      float shade=.86*exp(-dot(contact,contact)*1.8)+.56*exp(-dot(softShade,softShade)*1.65);
      board.rgb*=1.-min(.968,shade);
      vec2 reflectedFoot=(feet-dieRect.zw*vec2(.032,.10))/(dieRect.zw*vec2(.103,.12));
      board.rgb+=vec3(.052,.020,.004)*exp(-dot(reflectedFoot,reflectedFoot)*1.9);
      vec2 uv=(bent-dieRect.xy)/dieRect.zw;
      if(uv.x>=0.&&uv.x<=1.&&uv.y>=0.&&uv.y<=1.){
        vec4 die=texture2D(three,uv);
        board.rgb=mix(board.rgb,die.rgb,die.a);
      }
    }
    if(releasePhase>=0.){
      vec4 waterLight=water(uvWave);
      board.rgb=mix(board.rgb,waterLight.rgb,waterLight.a*fade*.16);
    }
    gl_FragColor=board;
   }`));
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS)){window.__ndRefractionReady=true;return;}
  gl.useProgram(p);
 }catch{window.__ndRefractionReady=true;return;}
 const slot=Object.fromEntries(['view','center','offset','photo','time','reach','amp','px','pic','three','dieRect','showDie','dieFloor','releasePhase','canva','waveSize','waveFrame'].map(k=>[k,gl.getUniformLocation(p,k)]));
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(p,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 function makeTexture(unit){
  gl.activeTexture(gl.TEXTURE0+unit);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));return t;
 }
 const texture=makeTexture(0),dieTex=makeTexture(1),waterTex=makeTexture(2);let dieLoaded=false,waterLoaded=false;
 gl.uniform1i(slot.pic,0);gl.uniform1i(slot.three,1);gl.uniform1i(slot.canva,2);
 const ring=gate.querySelector('.awaken-archive'),waterLayer=ring.querySelector('.nd-canva-water');let textureSource,raf=0,last=0,stopped=false,released=null,geom,releaseFrame=0,lastFrame=0,warmFrames=0,warmLast=0;
 const fit=()=>{
  const d=layout(),r=ring.getBoundingClientRect(),x=r.width?r.left+r.width/2:(geom?.x??innerWidth*.5),y=r.height?r.top+r.height/2:(geom?.y??innerHeight*.46);
  const scale=Math.min(1,(matchMedia("(pointer:coarse)").matches?540:960)/Math.max(innerWidth,innerHeight));
  canvas.width=Math.max(1,Math.round(innerWidth*scale));canvas.height=Math.max(1,Math.round(innerHeight*scale));
  const die=bootDie?.getBoundingClientRect();
  const ground=window.ndCoverFx.source();
  const w=waterLayer.getBoundingClientRect();
  geom={d,x,y,scale,die,ground,waterWidth:w.width,waterHeight:w.height,reach:Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))*1.07};
 };
 function stop(){stopped=true;cancelAnimationFrame(raf);canvas.remove();removeEventListener('resize',fit);gl.getExtension('WEBGL_lose_context')?.loseContext();}
 function draw(now){
  if(stopped)return;
  if(released!==null&&now-released>=930){stop();return;}
  raf=requestAnimationFrame(draw);
  if(now-last<(released===null?40:23)||document.hidden)return;last=now;
  const {d,x,y,scale,reach,die,ground,waterWidth,waterHeight}=geom;
  const atlas=window.ndCanvaAtlas;
  if(!waterLoaded){
    if(!atlas?.complete||!atlas.naturalWidth||!waterLayer.hasAttribute('data-atlas-ready'))return;
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,waterTex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
    waterLoaded=true;
  }
  const ms=window.ndCanvaClock?.()??waterLayer.getAnimations()[0]?.currentTime;
  lastFrame=typeof ms==='number'?Math.floor((Math.max(0,ms)%3750)/(3750/45)):lastFrame;
  gl.uniform1f(slot.waveFrame,released===null?lastFrame:releaseFrame);
  gl.uniform1f(slot.time,now*.001);
  gl.uniform2f(slot.waveSize,Math.max(1,waterWidth),Math.max(1,waterHeight));
  if(!d.a.after.complete||!d.a.after.naturalWidth)return;
  if(textureSource!==d.a.after){textureSource=d.a.after;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,textureSource);}
  if(!dieLoaded&&diePhoto.complete&&diePhoto.naturalWidth){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,dieTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,diePhoto);dieLoaded=true;}
  const includeDie=!lifted&&dieLoaded&&die?.width>0;
  gl.uniform1f(slot.showDie,includeDie?1:0);
  if(includeDie){gl.uniform4f(slot.dieRect,die.x,die.y,die.width,die.height);gl.uniform2f(slot.dieFloor,ground.floorX,ground.floor);}
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.uniform2f(slot.view,canvas.width,canvas.height);gl.uniform2f(slot.center,x,y);
  gl.uniform2f(slot.offset,d.x,d.y);gl.uniform2f(slot.photo,d.w,d.h);
  gl.uniform1f(slot.releasePhase,released===null?-1:Math.max(0,(now-released)/930));
  gl.uniform1f(slot.reach,reach);gl.uniform1f(slot.amp,1);gl.uniform1f(slot.px,scale);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);canvas.dataset.ready='';warmFrames=now-warmLast>130?1:warmFrames+1;warmLast=now;if(warmFrames>=8)window.__ndRefractionReady=true;if(includeDie)canvas.dataset.groundRefracted='';else delete canvas.dataset.groundRefracted;
 }
 scene.append(canvas);fit();addEventListener('resize',fit,{passive:true});raf=requestAnimationFrame(draw);
 gate.addEventListener('click',()=>{if(canvas.hasAttribute('data-ready')){releaseFrame=lastFrame;released=performance.now();canvas.dataset.release='';}else stop();},{once:true});addEventListener('pagehide',stop,{once:true});
 canvas.addEventListener('webglcontextlost',()=>{if(!stopped){stopped=true;cancelAnimationFrame(raf);canvas.remove();removeEventListener('resize',fit);window.__ndRefractionReady=true;}});
 }
 let queued=false;
 function queue(){if(queued)return;queued=true;
  const work=()=>{if(!gate.isConnected||gate.disabled)return;startWaves();};
  requestAnimationFrame(()=>{if("requestIdleCallback" in window)requestIdleCallback(work,{timeout:450});else setTimeout(work,90);});
 }
 window.addEventListener('nd-canva-first-motion',queue,{once:true});
})();
