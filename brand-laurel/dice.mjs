const inRange=(min,max)=>min+Math.random()*(max-min);
const clockKey='nardino-laurel-dice-epoch';
const liveShellPoses=new WeakMap();
const clockNow=view=>view.performance.timeOrigin+view.performance.now();

// The same tab owns both the menu iframe and the headers on later pages.
function logoEpoch(view){
 const now=clockNow(view);
 const valid=value=>Number.isFinite(value)&&value>0&&value<=now;
 let owner=view;
 try{if(view.parent.location.origin===view.location.origin)owner=view.parent;}catch{}
 let saved;
 try{saved=Number(view.sessionStorage.getItem(clockKey));}catch{}
 const epoch=valid(saved)?saved:
   valid(owner.__nardinoDiceSessionEpoch)?owner.__nardinoDiceSessionEpoch:
   valid(owner.__nardinoDiceEpoch)?owner.__nardinoDiceEpoch:now;
 owner.__nardinoDiceSessionEpoch=epoch;
 if(saved!==epoch){try{view.sessionStorage.setItem(clockKey,String(epoch));}catch{}}
 return epoch;
}

function logoPose(Matrix,age,reduced){
 const approach=Math.min(3,age);
 const shared=1000*(age+1.5*(approach-approach*approach/6));
 const phase=(reduced?0:shared%11200)/11200*Math.PI*2;
 return logoPhasePose(Matrix,phase);
}

export function logoPhasePose(Matrix,phase){
 return new Matrix().rotateAxisAngle(1,0,0,-17+34*Math.sin(phase)+13*(1-Math.cos(phase)))
   .rotateAxisAngle(0,1,0,-20+phase*180/Math.PI)
   .rotateAxisAngle(0,0,1,-7+12*Math.sin(phase));
}

// The same screen-space arcball is used for the logo and floating dice.
export function turnLogoDie(Matrix,pose,dx,dy){
 const degrees=Math.hypot(dx,dy);
 return degrees?new Matrix().rotateAxisAngle(-dy/degrees,dx/degrees,0,degrees).multiply(pose):pose;
}

export const logoDragGain=width=>Math.min(1.35,115/Math.max(70,width));
export function logoFlick(samples,now,gain,carry,grabbedAt,idleSpeed=.032,maxSpeed=2){
 if(samples.length<2)return null;
 const last=samples.at(-1);
 const recent=samples.find(sample=>sample.time>=last.time-35&&sample!==last)||samples.at(-2);
 const earlier=samples.find(sample=>sample.time>=last.time-82&&sample!==last)||recent;
 const latestX=last.x-recent.x,latestY=last.y-recent.y;
 const reversing=Math.hypot(latestX,latestY)>=3&&
  (last.x-earlier.x)*latestX+(last.y-earlier.y)*latestY<=0;
 const first=reversing?recent:earlier;
 const dx=last.x-first.x,dy=last.y-first.y,distance=Math.hypot(dx,dy);
 if(!distance)return null;
 const x=dx/distance,y=dy/distance,heldStill=Math.max(0,now-last.time-34);
 const speed=distance*gain/Math.max(12,last.time-first.time);
 const aligned=carry?Math.max(0,carry.x*x+carry.y*y):0;
 const boost=aligned*Math.max(0,(carry?.speed||0)-idleSpeed)*.40*Math.exp(-(now-grabbedAt)/125);
 return {x,y,speed:Math.max(idleSpeed,Math.min(maxSpeed,(speed*1.32+boost)*Math.exp(-heldStill/76)))};
}

// Interpolate rigid orientations without shearing the rounded gold mesh.
function blendDiePose(Matrix,a,b,t){
 if(t<=0)return a;if(t>=1)return b;
 const read=m=>{
  let x,y,z,w;const r=m.m11+m.m22+m.m33;
  if(r>0){const s=2*Math.sqrt(r+1);w=s/4;x=(m.m23-m.m32)/s;y=(m.m31-m.m13)/s;z=(m.m12-m.m21)/s;}
  else if(m.m11>m.m22&&m.m11>m.m33){const s=2*Math.sqrt(1+m.m11-m.m22-m.m33);w=(m.m23-m.m32)/s;x=s/4;y=(m.m21+m.m12)/s;z=(m.m31+m.m13)/s;}
  else if(m.m22>m.m33){const s=2*Math.sqrt(1+m.m22-m.m11-m.m33);w=(m.m31-m.m13)/s;x=(m.m21+m.m12)/s;y=s/4;z=(m.m32+m.m23)/s;}
  else{const s=2*Math.sqrt(1+m.m33-m.m11-m.m22);w=(m.m12-m.m21)/s;x=(m.m31+m.m13)/s;y=(m.m32+m.m23)/s;z=s/4;}
  return [x,y,z,w];
 };
 const p=read(a),q=read(b);
 if(p.reduce((dot,v,j)=>dot+v*q[j],0)<0)for(let j=0;j<4;j++)q[j]=-q[j];
 const lerped=p.map((v,j)=>v+(q[j]-v)*t),norm=Math.hypot(...lerped);
 const [x,y,z,w]=lerped.map(v=>v/norm),u=Math.hypot(x,y,z);
 return u<1e-6?new Matrix():new Matrix().rotateAxisAngle(x/u,y/u,z/u,Math.atan2(u,w)*360/Math.PI);
}
function enablePhaseFallback(die,ageAt,monitor=null){
 const view=die.ownerDocument.defaultView;
 const Matrix=view.DOMMatrix || view.WebKitCSSMatrix;
 if(!Matrix){die.querySelector('.die-fallback')?.removeAttribute('hidden');return;}
 const cube=die.querySelector('.cube');
 const reduced=view.matchMedia('(prefers-reduced-motion: reduce)');
 let frame=0;
 function draw(now){
  frame=0;
  if(!die.isConnected||die.classList.contains('metal-rendered')||(monitor&&!monitor.visible()))return;
  if(!die.ownerDocument.hidden && cube.style.animationPlayState!=='paused'){
   cube.style.transform=logoPose(Matrix,ageAt(now),reduced.matches).toString();
  }
  frame=view.requestAnimationFrame(draw);
 }
 monitor?.listen(visible=>{
  if(!visible&&frame){view.cancelAnimationFrame(frame);frame=0;}
  else if(visible&&!frame)frame=view.requestAnimationFrame(draw);
 });
 cube.style.animationName='none';
 draw(view.performance.now());
 die.classList.add('legacy-die-drag');
 sparkleFallback(die);
}
// Independent short reflections. No extra render loop or ambient blinking.
function sparkleRuby(root){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const independent=(selector,first,repeat,duration)=>{
  const jewel=root.querySelector(selector);if(!jewel)return;
  let timer=0,ending=0;
  const clear=()=>{clearTimeout(timer);clearTimeout(ending);jewel.classList.remove('glinting');};
  function queue(range){
   timer=setTimeout(()=>{
    if(!jewel.isConnected||reduced.matches)return;
    if(!document.hidden){
     jewel.classList.add('glinting');
     ending=setTimeout(()=>jewel.classList.remove('glinting'),duration);
    }
    queue(repeat);
   },inRange(...range));
  }
  const motion=()=>{clear();if(jewel.isConnected&&!reduced.matches)queue(first);};
  if(reduced.addEventListener)reduced.addEventListener('change',motion);
  else reduced.addListener(motion);
  motion();
 };
 independent('.crown-ruby',[2050,4150],[7300,15200],860);
 independent('.ruby-light',[4550,7350],[6500,11700],1160);
}

// The pre-rendered fallback already contains the red pip. Briefly tint only those
// pixels, so the effect follows face one even without a WebGL context.
function sparkleFallback(die){
 if(die.dataset.fallbackSparkle)return;
 die.dataset.fallbackSparkle='1';
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function queue(first){
  setTimeout(()=>{
   if(!die.isConnected)return;
   if(!reduced.matches&&!document.hidden&&!die.classList.contains('metal-rendered')){
    die.classList.add('fallback-ruby-window');
    setTimeout(()=>die.classList.remove('fallback-ruby-window'),3450);
   }
   queue(false);
  },first?inRange(3950,7200):inRange(9400,17500));
 }
 queue(true);
}

function enableBrandDice(root,onTap){
 for(const die of root.querySelectorAll('.brand .dice')){
  const cube=die.querySelector('.cube');
  const shell=die.ownerDocument.createElement('div');
  shell.className='nd-directional-shell';
  cube.before(shell);
  shell.append(cube);

  const view=die.ownerDocument.defaultView;
  const reducedMotion=view.matchMedia('(prefers-reduced-motion: reduce)');
  const idleSpeed=.032;
  const maxSpeed=2;
  const friction=430;
  const tapSlop=7;
  const Matrix=view.DOMMatrix || view.WebKitCSSMatrix;
  if(!Matrix)return;
  let pose=new Matrix();
  liveShellPoses.set(shell,pose);
  let pointer=null,lastX=0,lastY=0,grabbedAt=0,touchGesture=false,dragged=false;
  let gripSize=1, samples=[], carry=null;
  let frame=0,previousFrame=0,spin=null;
  die.setAttribute('role','button');
  die.tabIndex=0;
  die.setAttribute('aria-label',onTap?'NARDINO home — drag to spin the die':'Spin the NARDINO die');

  function holdPose(){
   cube.style.setProperty('animation-play-state','paused','important');
  }
  function turn(dx,dy){
   if(!dx&&!dy)return;
   pose=turnLogoDie(Matrix,pose,dx,dy);
   liveShellPoses.set(shell,pose);
   shell.style.transform=pose.toString();
  }
  function stopFrame(){
   view.cancelAnimationFrame(frame);
   frame=0;
  }
  function coast(now){
   frame=0;
   if(reducedMotion.matches||!die.isConnected)return;
   const elapsed=Math.min(40,now-previousFrame);
   previousFrame=now;
   const fade=Math.exp(-elapsed/friction);
   const extra=spin.speed-idleSpeed;
   turn(spin.x*(idleSpeed*elapsed+extra*friction*(1-fade)),
        spin.y*(idleSpeed*elapsed+extra*friction*(1-fade)));
   spin.speed=idleSpeed+extra*fade;
   frame=view.requestAnimationFrame(coast);
  }
  function resume(){
   if(reducedMotion.matches)return;
   if(!spin){
    cube.style.removeProperty('animation-play-state');
    return;
   }
   previousFrame=view.performance.now();
   if(!frame)frame=view.requestAnimationFrame(coast);
  }
  function launch(now){
   spin=logoFlick(samples,now,logoDragGain(gripSize),carry,grabbedAt,idleSpeed,maxSpeed);
  }
  function release(allowTap=false){
   if(pointer===null)return;
   pointer=null;
   die.classList.remove('nd-dragging');
   const now=view.performance.now();
   if(dragged){
    spin=null;
    launch(now);
   } else if(allowTap&&now-grabbedAt<320&&onTap){
    onTap();
   } else if(allowTap&&now-grabbedAt<320&&touchGesture){
    turn(16,-7);
    spin={x:1,y:-.35,speed:.13};
   } else if(spin){
    spin={...spin,speed:idleSpeed};
   }
   touchGesture=false;
   resume();
  }
  function beginDrag(id,x,y,isTouch){
   touchGesture=isTouch;
   if(!die.classList.contains('metal-rendered'))die.classList.add('legacy-die-drag');
   pointer=id;
   lastX=x;
   lastY=y;
   grabbedAt=view.performance.now();
   gripSize=Math.max(70,die.clientWidth);
   samples=[{x,y,time:grabbedAt}];
   carry=spin;
   dragged=false;
   stopFrame();
   holdPose();
   die.classList.add('nd-dragging');
  }
  function dragTo(x,y){
   const dx=x-lastX,dy=y-lastY;
   const distance=Math.hypot(dx,dy);
   if(!distance||(!dragged&&distance<(onTap?tapSlop:2)))return;
   dragged=true;
   const time=view.performance.now();
   samples.push({x,y,time});
   while(samples.length>2&&samples[1].time<time-82)samples.shift();
   const gain=logoDragGain(gripSize);
   turn(dx*gain,dy*gain);
   lastX=x;
   lastY=y;
  }
  die.addEventListener('pointerdown',event=>{
   if(pointer!==null||(event.pointerType==='mouse'&&event.button!==0))return;
   event.preventDefault();
   beginDrag(event.pointerId,event.clientX,event.clientY,event.pointerType==='touch');
   try { die.setPointerCapture(event.pointerId); } catch { /* Window events also track the drag. */ }
  });
  view.addEventListener('pointermove',event=>{
   if(pointer===event.pointerId)dragTo(event.clientX,event.clientY);
  });
  for(const type of ['pointerup','pointercancel']){
   view.addEventListener(type,event=>{
    if(pointer!==event.pointerId)return;
    if(type==='pointerup'&&!dragged)dragTo(event.clientX,event.clientY);
    release(type==='pointerup');
   });
  }
  die.addEventListener('lostpointercapture',event=>{if(pointer===event.pointerId)release();});

  // WebKit touch events work even when the viewer cannot capture touch pointers.
  const touchId=touch=>`touch:${touch.identifier}`;
  const activeTouch=touches=>Array.from(touches).find(touch=>touchId(touch)===pointer);
  die.addEventListener('touchstart',event=>{
   if(event.touches.length!==1)return;
   if(pointer!==null){
    if(touchGesture&&event.cancelable)event.preventDefault();
    return;
   }
   const touch=event.changedTouches[0];
   if(!touch)return;
   if(event.cancelable)event.preventDefault();
   beginDrag(touchId(touch),touch.clientX,touch.clientY,true);
  },{passive:false});
  view.addEventListener('touchmove',event=>{
   const touch=activeTouch(event.changedTouches);
   if(!touch)return;
   if(event.cancelable)event.preventDefault();
   dragTo(touch.clientX,touch.clientY);
  },{passive:false});
  for(const type of ['touchend','touchcancel']){
   view.addEventListener(type,event=>{
    const touch=activeTouch(event.changedTouches);
    if(!touch)return;
    if(type==='touchend'&&!dragged)dragTo(touch.clientX,touch.clientY);
    release(type==='touchend');
   });
  }
  die.addEventListener('blur',()=>release());
  const onMotionPreference=()=>{
   if(reducedMotion.matches)stopFrame();
   else if(pointer===null)resume();
  };
  if(reducedMotion.addEventListener)reducedMotion.addEventListener('change',onMotionPreference);
  else reducedMotion.addListener(onMotionPreference);

  const arrowTurns={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
  die.addEventListener('keydown',event=>{
   if(onTap&&(event.key==='Enter'||event.key===' ')){
    event.preventDefault();
    onTap();
    return;
   }
   if(!Object.hasOwn(arrowTurns,event.key))return;
   event.preventDefault();
   if (!die.classList.contains('metal-rendered')) die.classList.add('legacy-die-drag');
   const [dx,dy]=arrowTurns[event.key];
   stopFrame();
   holdPose();
   turn(dx,dy);
   spin={x:dx/12,y:dy/12,speed:idleSpeed};
   resume();
  });
 }
}




function enableLegacyLighting(root,monitor=null){
  const cube = root.querySelector('.cube');
  if(!cube)return;
const shell = cube.parentElement;
const Matrix = window.DOMMatrixReadOnly || window.WebKitCSSMatrix;
if (!Matrix) return;
const matrixFor = element => new Matrix(getComputedStyle(element).transform === 'none'
  ? undefined : getComputedStyle(element).transform);
const faces = [...cube.querySelectorAll('.face')].map(element => [element, matrixFor(element)]);
const light = [-.43,-.68,.59];
if(!faces.length)return;
let frame=0;
function paintRims() {
  frame=0;
  if (!cube.isConnected||(monitor&&!monitor.visible())) return;
  if (!document.hidden && shell.parentElement.classList.contains('legacy-die-drag')) {
    const orientation = matrixFor(shell).multiply(matrixFor(cube));
    for (const [face, local] of faces) {
      const pose = orientation.multiply(local);
      const x = light[0]*pose.m11 + light[1]*pose.m12 + light[2]*pose.m13;
      const y = light[0]*pose.m21 + light[1]*pose.m22 + light[2]*pose.m23;
      const angle = Math.atan2(x,-y)*180/Math.PI - 86;
      face.style.setProperty('--rim-angle',angle.toFixed(2)+'deg');
    }
  }
  frame=requestAnimationFrame(paintRims);
}
monitor?.listen(visible=>{
 if(!visible&&frame){cancelAnimationFrame(frame);frame=0;}
 else if(visible&&!frame)frame=requestAnimationFrame(paintRims);
});
frame=requestAnimationFrame(paintRims);
}

const cachedMenuMeshes=new Map();
function menuMesh(samples=53){
 if(cachedMenuMeshes.has(samples))return cachedMenuMeshes.get(samples);
  // Identical rounded geometry, with fewer subdivisions for small desktop Mac logos.
  const across = Array.from({length:samples}, (_,index) => index / (samples-1) - .5);
  const sides = [
    [1,(u,v)=>[u,v,.5]], [6,(u,v)=>[-u,v,-.5]],
    [2,(u,v)=>[.5,v,-u]], [5,(u,v)=>[-.5,v,u]],
    [3,(u,v)=>[u,-.5,v]], [4,(u,v)=>[u,.5,-v]],
  ];
  const vertices = [];
  const indices = [];
  const row = across.length;
  for (const [number, map] of sides) {
    const start = vertices.length / 9;
    for (const v of across) {
      for (const u of across) {
        const point = map(u,v);
        const distance = Math.pow(point.reduce((sum,c) => sum + c ** 6, 0), 1 / 6);
        const surface = point.map(c => c * .5 / distance);
        const gradient = point.map(c => c ** 5);
        const length = Math.hypot(...gradient);
        vertices.push(...surface, ...gradient.map(c => c / length), u, v, number);
      }
    }
    for (let y=0; y<row-1; y++) {
      for (let x=0; x<row-1; x++) {
        const a=start+y*row+x, b=a+1, c=a+row, d=c+1;
        indices.push(a,b,c,b,d,c);
      }
    }
  }

 const mesh={vertices:new Float32Array(vertices),indices:new Uint16Array(indices)};
 cachedMenuMeshes.set(samples,mesh);
 return mesh;
}
function menuVisibility(die){
 const view=die.ownerDocument.defaultView,doc=die.ownerDocument;
 const target=die.getRootNode().host??die, callbacks=new Set();
 let intersects=true,shown=!doc.hidden;
 function update(){
  const next=intersects&&!doc.hidden&&target.isConnected;
  if(next!==shown){shown=next;for(const cb of callbacks)cb(next);}
 }
 if(typeof view.IntersectionObserver==='function'){
  const observer=new view.IntersectionObserver(([entry])=>{intersects=entry.isIntersecting;update();});
  observer.observe(target);
 }
 doc.addEventListener('visibilitychange',update);
 return {visible:()=>shown,listen:fn=>callbacks.add(fn)};
}
function logoBufferSize(width,dpr,zoom,desktopMac){
 const density=Math.max(1.6,Math.min((dpr||1)*1.22,2.65));
 // Match the phone's small draw area on desktop Macs without altering CSS size.
 const limit=desktopMac?448:1152;
 return Math.max(64,Math.ceil(Math.min(limit,width*2*density*zoom)/64)*64);
}
function steadyMacClock(){
 let prev,phase,pace;
 return age=>{
  if(prev===undefined||age<prev-.001||age-prev>.30){prev=phase=age;pace=undefined;return phase;}
  const elapsed=age-prev;
  if(elapsed<.003)return phase;
  prev=age;
  const observed=Math.max(.007,Math.min(.043,elapsed));
  pace=pace===undefined?observed:pace+(observed-pace)*(elapsed>pace*1.52?.095:.24);
  const correction=(age-phase-pace)*.08;
  phase+=Math.max(pace*.76,Math.min(pace*1.23,pace+correction));
  return phase;
 };
}
function enableMetalDice(root,ageAt,{allowsMotion=()=>true,minFrameMs=0,monitor=null,poseBonus=()=>0,poseTilt=()=>null,poseStart=()=>1,groundRoll=()=>0,groundLook=()=>0,flightTone=()=>0,externalCanvas=null}={}) {
  const die=root?.querySelector('.dice');
  if(!die&&!externalCanvas)return;
  const shell=die?.querySelector('.cube')?.parentElement;
  const device=(die??externalCanvas).ownerDocument.defaultView.navigator;
  const desktopMac=/Macintosh|MacIntel/.test(device.userAgent+' '+device.platform)&&device.maxTouchPoints<2;
  const canvas=externalCanvas??document.createElement('canvas');
  if(!externalCanvas)canvas.className='die-metal';
  canvas.setAttribute('aria-hidden', 'true');
  // The logo is already oversampled on Mac; avoid a second multisample resolve each frame.
  const gl = canvas.getContext('webgl', {antialias:!externalCanvas&&!desktopMac, alpha:true});
  const Matrix = window.DOMMatrixReadOnly || window.WebKitCSSMatrix;
  if (!gl || !Matrix) return;

  const vertexSource = `
    attribute vec3 point, normal;
    attribute vec2 markPosition;
    attribute float faceNumber;
    uniform mat4 orientation;
    uniform float lift;
    varying vec3 surface, position;
    varying vec2 mark;
    varying float number;
    void main() {
      position = (orientation * vec4(point, 1.)).xyz;
      surface = (orientation * vec4(normal, 0.)).xyz;
      mark = markPosition;
      number = faceNumber;
      float depth = 1. - position.z / 8.64;
      gl_Position = vec4(position.x, -position.y + lift * depth, -position.z * .7, depth);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    uniform float gemSpark, groundedLook, flightTone;
    varying vec3 surface, position;
    varying vec2 mark;
    varying float number;

    float pip(vec2 center) {
      return 1. - smoothstep(.073, .086, distance(mark, center));
    }
    float band(float value, float center, float width) {
      float offset = (value - center) / width;
      return exp(-offset * offset);
    }
    void main() {
      vec3 n = normalize(surface);
      vec3 reflected = reflect(-normalize(vec3(0.,0.,8.64) - position), n);
      float light = dot(reflected, normalize(vec3(-.55,-.73,.68)));
      float strip = reflected.x * .75 + reflected.y * .51 + position.y * .74;
      float brightPanel = band(strip, -.36, .29);
      float shine = band(strip, -.48, .070);
      float fill = band(reflected.x - .31 * reflected.y, .69, .22);
      float darkPanel = band(reflected.y + reflected.x * .25, .67, .25);
      float darkSeam = band(reflected.x - reflected.y * .69, -.87, .15);
      vec3 base = mix(vec3(.42,.27,.10), vec3(.98,.76,.39),
                      clamp(.61 + .20 * light + .16 * brightPanel,0.,1.));
      float darkReflection = clamp(.83 * darkPanel + .44 * darkSeam,0.,.93);
      vec3 gold = mix(base,vec3(.068,.044,.027),darkReflection);
      gold = mix(gold,vec3(1.,.956,.79), clamp(.68 * brightPanel + .43 * shine + .25 * fill,0.,.98));
      float value = floor(number + .5);
      float ink = 0.;
      if (value == 1. || value == 3. || value == 5.) ink = pip(vec2(0.));
      if (value > 1.) ink = max(ink, max(pip(vec2(-.204)), pip(vec2(.204))));
      if (value >= 4.) ink = max(ink, max(pip(vec2(.204,-.204)), pip(vec2(-.204,.204))));
      if (value == 6.) ink = max(ink, max(pip(vec2(-.204,0.)), pip(vec2(.204,0.))));
      float gemAngle = atan(mark.y,mark.x);
      float facets = .5 + .5 * cos(gemAngle * 6. + .33);
      float gemLight = .15 + .36 * facets + .16 * shine;
      float gemFlash = band(mark.x + mark.y * .54, -.021, .014) * (.35 + .60 * shine);
      vec3 ruby = mix(vec3(.24,.007,.030),vec3(.81,.031,.113),gemLight);
      ruby = mix(ruby, vec3(1.,.48,.51), .30 * gemFlash);
      float gemGlint = band(mark.x + mark.y*.7,-.016,.021)
        * band(mark.y,-.023,.037) * smoothstep(.38,.90,n.z);
      ruby = mix(ruby, vec3(1.,.71,.67), .43 * gemSpark * gemGlint);
      vec3 pigment = value == 1. ? ruby
                                : vec3(.039,.023,.014) + vec3(.12,.09,.06) * (.45 * shine + .204 * fill);
      // While resting on the photographed wood, use its warmer reflected light
      // and recessed dark pips. The standard logo finish returns during lift.
      // Use the reference die's sampled upper and vertical face tones, not the logo's yellow gold.
      float upper = smoothstep(.11,.64,-n.y);
      vec3 upperBrass = vec3(.894,.635,.312);
      vec3 verticalBrass = vec3(.502,.212,.018);
      float edge = band(n.y,-.20,.22) * smoothstep(.28,.73,n.z);
      float reflection = .22 * shine + .18 * fill + .12 * brightPanel;
      float falloff = .24 * darkReflection + .13 * (1.-max(0.,n.z));
      vec3 warmGold = mix(verticalBrass,upperBrass,upper)
        * (1.02 + reflection - falloff)
        + vec3(.27,.18,.075)*edge + vec3(.012,.004,.002);
      // Temper airborne reflections with brown-gold; neither the resting frame nor the logo finish changes.
      vec3 bronze = warmGold * vec3(.925,.765,.75) + vec3(.016,.005,.007);
      warmGold = mix(warmGold,bronze,flightTone);
      vec3 warmPip = vec3(.055,.030,.012) + vec3(.11,.062,.025) * shine;
      gl_FragColor = vec4(mix(mix(gold, warmGold, groundedLook),
                             mix(pigment, warmPip, groundedLook), ink), 1.);
    }
  `;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const {vertices,indices}=menuMesh(externalCanvas?19:desktopMac?29:53);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  for (const [name, size, offset] of [['point',3,0],['normal',3,3],['markPosition',2,6],['faceNumber',1,8]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 36, offset*4);
  }
  const rotation = gl.getUniformLocation(program, 'orientation');
  const lift = gl.getUniformLocation(program, 'lift');
  const gemSparkUniform = gl.getUniformLocation(program, 'gemSpark');
  const groundedLook = gl.getUniformLocation(program, 'groundedLook');
  const flightToneUniform = gl.getUniformLocation(program, 'flightTone');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const fields = ['m11','m12','m13','m14','m21','m22','m23','m24',
                  'm31','m32','m33','m34','m41','m42','m43','m44'];
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0,0,0,0);
  if(externalCanvas){
   let size=0;
   const sample=new Float32Array(16);
   return (matrix,cssWidth)=>{
    if(gl.isContextLost())return false;
    const next=Math.max(96,Math.min(192,Math.ceil(cssWidth*Math.min(2,window.devicePixelRatio||1)/32)*32));
    if(size!==next){size=next;canvas.width=canvas.height=size;gl.viewport(0,0,size,size);}
    for(let i=0;i<fields.length;i++)sample[i]=matrix[fields[i]];
    gl.uniformMatrix4fv(rotation,false,sample);
    gl.uniform1f(lift,0);gl.uniform1f(gemSparkUniform,0);gl.uniform1f(groundedLook,0);gl.uniform1f(flightToneUniform,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    return true;
   };
  }
  die.append(canvas);
  const transformOf = element => {
    const value = getComputedStyle(element).transform;
    return value === 'none' ? new Matrix() : new Matrix(value);
  };
  const persistentMenu=die.getRootNode().host?.classList.contains('lab-menu-brand');
  let pixelSize=0,lastPose=null,lastReduced=false;
  let width=die.clientWidth,zoom=window.visualViewport?.scale||1;
  const samples=new Float32Array(16);
  const fit=()=>{width=die.clientWidth;zoom=window.visualViewport?.scale||1;};
  const sizing=typeof ResizeObserver==='function';
  if(sizing){
   const sizeWatch=new ResizeObserver(([box])=>{width=box.contentRect.width;});
   sizeWatch.observe(die);
   window.visualViewport?.addEventListener('resize',fit,{passive:true});
   window.addEventListener('resize',fit,{passive:true});
  }
  let nextGlint = performance.now()+inRange(5300,10100), glintAt=-Infinity, glintMs=500;
  canvas.addEventListener('webglcontextlost', () => {
    canvas.hidden=true;
    canvas.style.display='none';
    die.classList.remove('metal-rendered');
    if(die.querySelector('.face')){
      enablePhaseFallback(die,ageAt,monitor);
      if(monitor)enableLegacyLighting(root,monitor);
    }else sparkleFallback(die);
  });
  let lastDraw=-Infinity,frame=0,frameOwner=window;
  const steadyAge=desktopMac?steadyMacClock():null;
  let trace=null;
  try{trace=window.parent.__nardinoSpinTrace??window.__nardinoSpinTrace??null;}catch{}
  function queueFrame(){
    frameOwner=window;
    if(desktopMac&&window.parent!==window){
      try{if(window.parent.location.origin===window.location.origin)frameOwner=window.parent;}catch{}
    }
    const offset=frameOwner.performance.timeOrigin-window.performance.timeOrigin;
    frame=frameOwner.requestAnimationFrame(t=>draw(t+offset));
  }
  function draw(now) {
    frame=0;
    if (!die.isConnected||gl.isContextLost()||(monitor&&!monitor.visible())) return;
    if (now-lastDraw<minFrameMs){queueFrame();return;}
    lastDraw=now;
    if(!sizing)fit();
    if (!document.hidden && width > 0 && !gl.isContextLost()) {
      const reduced = reducedMotion.matches||!allowsMotion();
      const realAge=ageAt(now);
      const age=steadyAge?steadyAge(realAge):realAge;
      // The touch handler already knows the pose; do not force computed style on every frame.
      const manual=liveShellPoses.get(shell)??transformOf(shell);
      let pose=logoPose(Matrix,age+poseBonus(realAge),reduced);
      const tilt=reduced?null:poseTilt(realAge);
      if(tilt)pose=pose.rotateAxisAngle(1,0,0,tilt[0]).rotateAxisAngle(0,0,1,tilt[1]);
      const blend=reduced?1:poseStart(realAge);
      if(blend<1){
       const grounded=new Matrix().rotateAxisAngle(1,0,0,-39).rotateAxisAngle(0,1,0,19+groundRoll(realAge)).rotateAxisAngle(0,0,1,3+groundRoll(realAge)*.21);
       pose=blendDiePose(Matrix,grounded,pose,blend);
      }
      const matrix=manual.multiply(pose);
      const hover = reduced ? 0 : .025 * Math.sin(age*1000 / 810);
      if(!reduced&&now>=nextGlint&&matrix.m33>.68&&!die.classList.contains('nd-dragging')){
        glintAt=now;glintMs=inRange(380,605);nextGlint=now+inRange(8400,19300);
      }
      const glintPhase=(now-glintAt)/glintMs;
      const glint=!reduced&&glintPhase<1?Math.sin(Math.PI*glintPhase)**2:0;
      const requestedSize=logoBufferSize(width,window.devicePixelRatio,zoom,desktopMac);
      const cls=die.ownerDocument.documentElement.classList;
      // Keep the warmed framebuffer when the continuing intro is reduced into its dock.
      // It can still grow with a larger viewport or a deliberate zoom.
      const size=(persistentMenu||cls.contains('entry-docking')||cls.contains('entry-docked'))
        ? Math.max(pixelSize,requestedSize) : requestedSize;
      const resized = size !== pixelSize;
      if (size && (resized || !reduced || reduced!==lastReduced || manual!==lastPose)) {
        if (resized) {
          pixelSize = size;
          canvas.width = canvas.height = size;
          gl.viewport(0,0,size,size);
        }
        lastPose=manual;lastReduced=reduced;
        for(let i=0;i<fields.length;i++)samples[i]=matrix[fields[i]];
        gl.uniformMatrix4fv(rotation,false,samples);
        gl.uniform1f(lift,hover);
        gl.uniform1f(gemSparkUniform,glint);
        gl.uniform1f(groundedLook,groundLook(realAge));
        gl.uniform1f(flightToneUniform,flightTone(realAge));
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
        trace?.onFrame?.(performance.timeOrigin+now);
        die.classList.add('metal-rendered');
      }
    }
    queueFrame();
  }
  monitor?.listen(visible=>{
    if(!visible&&frame){frameOwner.cancelAnimationFrame(frame);frame=0;}
    else if(visible&&!frame){lastDraw=-Infinity;queueFrame();}
  });
  draw(performance.now());
  return true;
}
 
export function mountLaurelDice(root,onTap,{menu=false}={}){
  const die=root.querySelector('.dice');
  if(!die || die.querySelector('.nd-directional-shell'))return;
  sparkleRuby(root);
  enableBrandDice(root,onTap);
  const view=die.ownerDocument.defaultView;
  const isHeader=Boolean(die.querySelector('.face'));
  // The separate intro has its own entrance and must not seed the tab clock.
  const epoch=isHeader?logoEpoch(view):clockNow(view);
  const ageAt=now=>{
   let start=isHeader&&Number.isFinite(view.__nardinoDiceSessionEpoch)?view.__nardinoDiceSessionEpoch:epoch;
   if(!isHeader){try{start=view.parent.__nardinoDiceEpoch??epoch;}catch{}}
   return Math.max(0,(view.performance.timeOrigin+now-start)/1000-.6);
  };
  const monitor=menu?menuVisibility(die):null;
  const live=enableMetalDice(root,ageAt,{monitor,poseBonus:isHeader?()=>0:age=>view.ndIntroDiceBonus?.(age)??0,poseTilt:isHeader?()=>null:age=>view.ndIntroDiceTilt?.(age)??null,poseStart:isHeader?()=>1:age=>view.ndIntroDiceStart?.(age)??1,groundLook:isHeader?()=>0:age=>view.ndIntroGroundLook?.(age)??0,flightTone:isHeader?()=>0:age=>view.ndIntroFlightTint?.(age)??0,groundRoll:isHeader?()=>0:age=>view.ndIntroGroundRoll?.(age)??0});
  if(!live){
   if(isHeader)enablePhaseFallback(die,ageAt,monitor);
   else sparkleFallback(die);
  }
  if(!live||!menu)enableLegacyLighting(root,monitor);
}

// Keep the legacy two-die header artwork and its original CSS keyframes.
// Game dice and the decorative dice outside logos are not selected here.
export function mountCompactLogoDice(root=document){
 const cubes=[...root.querySelectorAll('.nardino-compact-logo .dice .cube')];
 if(!cubes.length)return;
 const view=cubes[0].ownerDocument.defaultView;
 const epoch=logoEpoch(view);
 function sync(){
  const elapsed=Math.max(0,clockNow(view)-epoch);
  for(const cube of cubes){
   const duration=parseFloat(view.getComputedStyle(cube).animationDuration)*1000;
   if(duration>0)cube.style.setProperty('animation-delay',`-${elapsed%duration}ms`,'important');
  }
 }
 sync();
 const reduced=view.matchMedia('(prefers-reduced-motion: reduce)');
 if(reduced.addEventListener)reduced.addEventListener('change',sync);
 else reduced.addListener(sync);
}

// Reuse the NARDINO logo mesh and gold material without adding another touch target.
export function mountDecorativeLogoDie(root,allowsMotion,{menu=false}={}){
 const start=performance.now();
 try{enableMetalDice(root,now=>Math.max(0,(now-start)/1320),{allowsMotion,minFrameMs:30,monitor:menu?menuVisibility(root.querySelector('.dice')??root):null});}
 catch{/* Keep the CSS die if the device has no WebGL. */}
}

// A menu die uses the logo's mesh/material but shares the menu's frame loop.
export const createLogoDiePainter=canvas=>enableMetalDice(null,null,{externalCanvas:canvas});
