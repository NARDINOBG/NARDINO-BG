(()=>{
 if(!document.documentElement.hasAttribute('data-plain-launch'))return;
 const root=document.documentElement,scene=document.querySelector('.intro-sky'),gate=document.querySelector('#awaken');
 const mobile=matchMedia('(orientation:portrait) and (max-width:600px) and (pointer:coarse)');
 const still=matchMedia('(prefers-reduced-motion:reduce)');
 const scenes={
  wide:{file:'backgammon.webp',clean:'backgammon-five.webp',w:900,h:391,px:.59,box:[.856,.378,.109,.239]},
  tall:{file:'backgammon-portrait.webp',clean:'backgammon-portrait-five.webp',w:860,h:1528,px:.50,box:[.791,.324,.150,.084]}
 };
 function load(file){const i=new Image();i.src='assets/'+file;return i;}
 // Decode the replacement early so the original die is never covered by an unfinished download.
 for(const a of Object.values(scenes)){a.original=load(a.file);a.after=load(a.clean);}
 const layout=()=>{
  const a=mobile.matches?scenes.tall:scenes.wide;
  const p=mobile.matches?.50:(innerHeight>innerWidth?.62:a.px);
  const s=Math.max(innerWidth/a.w,innerHeight/a.h),w=a.w*s,h=a.h*s;
  return {a,w,h,x:(innerWidth-w)*p,y:(innerHeight-h)/2};
 };
 let lifted=false,reveal,shadow;
 window.ndCoverFx={
  source(){
   const d=layout(),[u,v,bw,bh]=d.a.box;
   return {x:d.x+(u+bw/2)*d.w,y:d.y+(v+bh/2)*d.h,floor:d.y+(v+bh*.93)*d.h,d:Math.max(bw*d.w,bh*d.h)};
  },
  ready(){const a=layout().a;return !still.matches&&a.after.complete&&a.after.naturalWidth>0;},
  wakeAt(blend,rise){
   const d=layout(),s=this.source();
   if(!lifted&&blend>0){
    if(!reveal){
     reveal=document.createElement('span');reveal.className='nd-lift-reveal';scene.append(reveal);
    }
    reveal.style.setProperty('--nd-lift-image','url(assets/'+d.a.clean+')');
    reveal.style.opacity=String(blend);
    if(blend>=1){
     lifted=true;root.classList.add('nd-die-lifted');reveal.remove();
     try{parent.__nardinoLogoDock?.lift(window)}catch{}
    }
   }
   if(blend>0&&rise<1){
    if(!shadow){shadow=document.createElement('span');shadow.className='nd-lift-shadow';scene.append(shadow);}
    shadow.style.cssText='left:'+s.x+'px;top:'+s.floor+'px;width:'+(s.d*(.69+.48*rise))+'px;height:'+(s.d*(.15+.14*rise))+'px;opacity:'+(blend*.69*(1-rise)**1.6);
   }else if(shadow){shadow.remove();shadow=null;}
  }
 };
 if(still.matches||!scene||!gate)return;
 // optional WebGL must never block the first paint or the real input gate.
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
   uniform float time,reach,amp,px;
   uniform sampler2D pic;
   void main(){
    vec2 point=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y)/px;
    vec2 ray=point-center;
    float r=length(ray), bend=0.0;
    for(int i=0;i<6;i++){
     float q=fract(time/7.2+.1014+float(i)/6.);
     float ridge=reach*(.023+.977*q);
     float k=(r-ridge)/12.0;
     bend+=3.5*k*exp(-k*k*.54)*sin(q*3.14159);
    }
    vec2 xy=(point+ray/max(r,1.)*bend*amp-offset)/photo;
    gl_FragColor=texture2D(pic,clamp(xy,vec2(.001),vec2(.999)));
   }`));
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return;
  gl.useProgram(p);
 }catch{return;}
 const slot=Object.fromEntries(['view','center','offset','photo','time','reach','amp','px'].map(k=>[k,gl.getUniformLocation(p,k)]));
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const a=gl.getAttribLocation(p,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
 for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
 const ring=gate.querySelector('.awaken-archive');let textureSource,raf=0,last=0,stopped=false,geom;
 const fit=()=>{
  const d=layout(),r=ring.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  const scale=Math.min(1,960/Math.max(innerWidth,innerHeight));
  canvas.width=Math.max(1,Math.round(innerWidth*scale));canvas.height=Math.max(1,Math.round(innerHeight*scale));
  geom={d,x,y,scale,reach:Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))*1.07};
 };
 function stop(){stopped=true;cancelAnimationFrame(raf);canvas.remove();removeEventListener('resize',fit);gl.getExtension('WEBGL_lose_context')?.loseContext();}
 function draw(now){
  if(stopped)return;raf=requestAnimationFrame(draw);
  if(now-last<23||document.hidden)return;last=now;
  const {d,x,y,scale,reach}=geom;
  if(!d.a.original.complete||!d.a.original.naturalWidth)return;
  if(textureSource!==d.a.original){textureSource=d.a.original;gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,textureSource);}
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.uniform2f(slot.view,canvas.width,canvas.height);gl.uniform2f(slot.center,x,y);
  gl.uniform2f(slot.offset,d.x,d.y);gl.uniform2f(slot.photo,d.w,d.h);
  gl.uniform1f(slot.time,(now/1000)%7.2);gl.uniform1f(slot.reach,reach);gl.uniform1f(slot.amp,1);gl.uniform1f(slot.px,scale);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);canvas.dataset.ready='';
 }
 scene.append(canvas);fit();addEventListener('resize',fit,{passive:true});raf=requestAnimationFrame(draw);
 gate.addEventListener('click',stop,{once:true});addEventListener('pagehide',stop,{once:true});
 canvas.addEventListener('webglcontextlost',()=>{if(!stopped){stopped=true;cancelAnimationFrame(raf);canvas.remove();removeEventListener('resize',fit);}});
 }
 requestAnimationFrame(()=>setTimeout(startWaves,160));
})();
