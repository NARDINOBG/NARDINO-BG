(()=>{
 if(!document.documentElement.hasAttribute('data-plain-launch'))return;
 const root=document.documentElement,scene=document.querySelector('.intro-sky'),gate=document.querySelector('#awaken');
 const mobile=matchMedia('(orientation:portrait) and (max-width:600px) and (pointer:coarse)');
 const still=matchMedia('(prefers-reduced-motion:reduce)');
 const scenes={
  wide:{file:'backgammon.webp',clean:'backgammon-logo-gold.webp',w:900,h:391,px:.59,ground:[.882,.599,.101,.226]},
  tall:{file:'backgammon-portrait.webp',clean:'backgammon-portrait-logo-gold.webp',w:860,h:1528,px:.50,ground:[.788,.384,.1265,.0703]}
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
 if(still.matches||!scene||!gate)return;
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
 if(!gl)return;
 function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
 let p;
 try{
  p=gl.createProgram();
  gl.attachShader(p,shader(gl.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
  gl.attachShader(p,shader(gl.FRAGMENT_SHADER,`
   precision mediump float;
   uniform vec2 view,center,offset,photo;
   uniform float time,reach,amp,px,releasePhase;
   uniform sampler2D pic, three;
   uniform vec4 dieRect;
   uniform float showDie;
   uniform vec2 dieFloor;
   void main(){
    vec2 point=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y)/px;
    vec2 ray=point-center;
    float r=length(ray), bend=0.0, crest=0.0, trough=0.0;
    vec2 radial=ray/max(r,1.);
    // Gold-water reflections are strongest on the light-facing edge of a crest.
    float lightDir=.46+.54*pow(max(0.,dot(radial,vec2(-.52,-.85))),2.);
    for(int i=0;i<6;i++){
     float delay = i==0?.73:i==1?1.24:i==2?1.91:i==3?3.79:i==4?4.32:5.10;
     float height = i==0?1.:i==1?.75:i==2?.56:i==3?.93:i==4?.69:.50;
     float q=fract((time+delay)/7.2);
     // A circular front: angle affects reflected light, never the radius.
     float ridge=reach*(.023+.977*q);
     float k=(r-ridge)/17.0;
     // The ring grows radially while its visible/physical height decays.
     float envelope=height*1.27*smoothstep(0.,.145,q)*pow(1.-q,1.46);
     bend+=7.4*k*exp(-k*k*.54)*envelope;
     

    }
    // One broader crest leaves the Tap center as the intro begins.
    if(releasePhase>=0.){
     float p=clamp(releasePhase,0.,1.);
     float k=(r-reach*(.025+.975*pow(p,.82)))/(13.+9.*p);
     float fade=pow(1.-p,1.35);
     bend+=11.2*k*exp(-k*k*.66)*fade;
     float rim=(k-.30)/.37, well=(k+.45)/.54;
     crest+=1.75*exp(-rim*rim)*fade;
     trough+=.92*exp(-well*well)*fade;
    }
    // Refract both dice with the same displaced surface coordinates.
    vec2 bent=point+ray/max(r,1.)*bend*amp;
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
    // Shade the board and both dice together; gold is a reflection, not a fill.
    float shadowDepth=clamp(trough*.32,0.,.49);
    float goldLight=clamp(crest*(.25+.36*lightDir),0.,.60);
    board.rgb*=1.-shadowDepth;
    board.rgb=mix(board.rgb,vec3(1.,.80,.42),goldLight);
    gl_FragColor=board;
   }`));
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return;
  gl.useProgram(p);
 }catch{return;}
 const slot=Object.fromEntries(['view','center','offset','photo','time','reach','amp','px','pic','three','dieRect','showDie','dieFloor','releasePhase'].map(k=>[k,gl.getUniformLocation(p,k)]));
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(p,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 function makeTexture(unit){
  gl.activeTexture(gl.TEXTURE0+unit);const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));return t;
 }
 const texture=makeTexture(0),dieTex=makeTexture(1);let dieLoaded=false;
 gl.uniform1i(slot.pic,0);gl.uniform1i(slot.three,1);
 const ring=gate.querySelector('.awaken-archive');let textureSource,raf=0,last=0,stopped=false,released=null,geom,lastRingTime=0,lastRingSample=performance.now();
 const fit=()=>{
  const d=layout(),r=ring.getBoundingClientRect(),x=r.width?r.left+r.width/2:(geom?.x??innerWidth*.5),y=r.height?r.top+r.height/2:(geom?.y??innerHeight*.46);
  const scale=Math.min(1,960/Math.max(innerWidth,innerHeight));
  canvas.width=Math.max(1,Math.round(innerWidth*scale));canvas.height=Math.max(1,Math.round(innerHeight*scale));
  const die=bootDie?.getBoundingClientRect();
  const ground=window.ndCoverFx.source();
  geom={d,x,y,scale,die,ground,reach:Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))*1.07};
 };
 function stop(){stopped=true;cancelAnimationFrame(raf);canvas.remove();removeEventListener('resize',fit);gl.getExtension('WEBGL_lose_context')?.loseContext();}
 function draw(now){
  if(stopped)return;
  if(released!==null&&now-released>=930){stop();return;}
  raf=requestAnimationFrame(draw);
  if(now-last<23||document.hidden)return;last=now;
  const {d,x,y,scale,reach,die,ground}=geom;
  const ringTime=ring.querySelector('i')?.getAnimations?.()[0]?.currentTime;
  if(typeof ringTime==='number'){lastRingTime=ringTime;lastRingSample=now;}
  const ringClock=(lastRingTime+Math.max(0,now-lastRingSample))/1000;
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
  gl.uniform1f(slot.time,ringClock%7.2);gl.uniform1f(slot.reach,reach);gl.uniform1f(slot.amp,1);gl.uniform1f(slot.px,scale);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);canvas.dataset.ready='';if(includeDie)canvas.dataset.groundRefracted='';else delete canvas.dataset.groundRefracted;
 }
 scene.append(canvas);fit();addEventListener('resize',fit,{passive:true});raf=requestAnimationFrame(draw);
 gate.addEventListener('click',()=>{if(canvas.hasAttribute('data-ready')){released=performance.now();canvas.dataset.release='';}else stop();},{once:true});addEventListener('pagehide',stop,{once:true});
 canvas.addEventListener('webglcontextlost',()=>{if(!stopped){stopped=true;cancelAnimationFrame(raf);canvas.remove();removeEventListener('resize',fit);}});
 }
 requestAnimationFrame(()=>setTimeout(startWaves,90));
})();
