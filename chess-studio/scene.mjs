import * as T from './vendor/three.mjs';

const xy = sq=>[sq.charCodeAt(0)-97-3.5,4.5-Number(sq[1])];
const box=(x,y,z)=>new T.BoxGeometry(x,y,z);
const cyl=(a,b,h,n=32)=>new T.CylinderGeometry(a,b,h,n);
const ball=(r,n=24)=>new T.SphereGeometry(r,n,16);
const profile=p=>new T.LatheGeometry(p.map(([r,h])=>new T.Vector2(r,h)),36);
const clip=(v,l,h)=>Math.min(h,Math.max(l,v));
function shapeHead(){
  const s=new T.Shape();
  s.moveTo(-.205,.13);s.bezierCurveTo(-.11,.27,-.115,.38,-.124,.54);
  s.lineTo(-.158,.67);s.quadraticCurveTo(-.117,.711,-.087,.633);s.lineTo(-.03,.622);
  s.lineTo(-.018,.715);s.quadraticCurveTo(.04,.728,.073,.603);
  s.quadraticCurveTo(.128,.565,.142,.504);s.lineTo(.252,.405);
  s.quadraticCurveTo(.279,.324,.224,.304);s.lineTo(.161,.299);
  s.lineTo(.136,.344);s.quadraticCurveTo(.064,.337,.049,.203);s.lineTo(.109,.132);
  s.quadraticCurveTo(-.06,.12,-.205,.13);
  const geo=new T.ExtrudeGeometry(s,{depth:.115,bevelEnabled:true,bevelThickness:.023,bevelSize:.024,bevelSegments:3,curveSegments:13});
  geo.translate(-.025,.08,-.0575); return geo;
}
function pieceShape(type,light,base,trim,tint){
  const g=new T.Group();
  const add=(geo,mat=base, y=0,x=0,z=0)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;};
  const h={p:.66,b:1.10,n:1.03,r:.83,q:1.20,k:1.34}[type];
  const crownR=type==='p'?.16:type==='r'?.226:.206;
  const w=type==='p'?.252:type==='n'?.302:.313;
  add(profile([[0,0],[w-.028,0],[w,.036],[w,.069],[w-.013,.103],[w-.065,.128],[w-.087,.171],[w-.102,.19],[w-.126,.211],[w-.133,.244],[w-.152,.291],[w-.177,h*.56],[w-.178,h*.62],[w-.135,h*.64],[w-.118,h*.675],[w-.124,h*.7],[0,h*.71]]));
  add(cyl(w-.005,w-.005,.015),trim,.055);
  add(cyl(w-.113,w-.113,.014),trim,.202);
  if(type==='p'){
    add(cyl(.135,.106,.035),base,.449);add(ball(.151),base,.56);
  }else if(type==='r'){
    add(cyl(crownR,crownR-.047,.145,36),base,.638);
    add(cyl(crownR+.008,crownR+.008,.015),trim,.701);
    const recess=add(cyl(.148,.148,.008),tint,.712);recess.receiveShadow=true;
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3, notch=add(box(.105,.121,.085),base,.764,Math.sin(a)*.168,Math.cos(a)*.168);
      notch.rotation.y=a;
    }
  }else if(type==='n'){
    // Horse silhouette is a genuinely bevelled solid, facing along the files.
    g.children[0].geometry.dispose();
    g.children[0].geometry=profile([[0,0],[.276,0],[.30,.035],[.30,.077],[.278,.113],[.238,.151],[.205,.20],[.17,.24],[.171,.298],[0,.3]]);
    const horse=add(shapeHead(),base,.048);
    horse.rotation.y=light?Math.PI:0;
    const eyes=[.084,-.084];eyes.forEach(z=>{const eye=add(ball(.026,14),trim,.64,light?.08:-.08,z);});
  }else if(type==='b'){
    add(cyl(.154,.143,.028),trim,.758);
    const cap=add(profile([[0,0],[.108,0],[.157,.040],[.152,.094],[.12,.175],[.062,.228],[0,.253]]),base,.773);
    add(ball(.047),trim,1.053);
    const dash=add(box(.113,.014,.013),tint,.892,.019,light?.153:-.153);
    dash.rotation.z=light?-.61:.61;
  }else if(type==='q'){
    add(profile([[.13,0],[.132,.049],[.166,.095],[.200,.147],[.199,.180],[.156,.191],[.10,.123],[.095,.066],[.11,.035],[.13,0]]),base,.823);
    add(cyl(.173,.173,.019),trim,.94);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,l=i%2===0;
      const tip=add(cyl(.017,.042,l?.144:.109,12),base,1.007+(l?.025:0),Math.sin(a)*.169,Math.cos(a)*.169);
      tip.rotation.z=-Math.sin(a)*.23;tip.rotation.x=Math.cos(a)*.23;
      add(ball(.031,14),trim,l?1.11:1.075,Math.sin(a)*.192,Math.cos(a)*.192);
    } add(ball(.075),base,1.001);
  }else if(type==='k'){
    add(profile([[.13,0],[.13,.059],[.182,.106],[.19,.158],[.171,.19],[.092,.223],[.09,.24],[0,.25]]),base,.913);
    add(cyl(.178,.178,.022),trim,1.047);
    add(box(.061,.202,.061),base,1.227);add(box(.203,.054,.061),base,1.242);
    add(box(.059,.041,.063),trim,1.325);
  }
  return g;
}
function markTexture(text,size=92,color='#d8bc8d'){
  const c=document.createElement('canvas');c.width=256;c.height=128;const ctx=c.getContext('2d');ctx.font=size+'px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(text,128,63);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}
function stone(light){
  const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');const g=ctx.createLinearGradient(5,3,120,120);g.addColorStop(0,light?'#b69b75':'#243d34');g.addColorStop(.55,light?'#cdb087':'#344d40');g.addColorStop(1,light?'#a88a66':'#273f36');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  let seed=light?43:11;const rnd=()=>((seed=Math.imul(16807,seed)>>>0)/4294967296);
  for(let i=0;i<1270;i++){const px=rnd()*128,py=rnd()*128,sz=.4+rnd()*2.4;ctx.fillStyle=i%3?'rgba(245,228,198,.05)':'rgba(9,17,13,.075)';ctx.fillRect(px,py,sz,.42+rnd()*.7);}
  for(let i=0;i<8;i++){ctx.beginPath();const y=rnd()*145;ctx.moveTo(-3,y);ctx.bezierCurveTo(29,y-13,72,y+6,130,y-35);ctx.strokeStyle=i%2?'rgba(15,18,15,.11)':'rgba(241,222,180,.1)';ctx.lineWidth=.45+rnd()*1;ctx.stroke();}
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
export function buildScene(canvas,stage,{onSquare,onUnavailable}){
  let renderer;
  try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});}catch(err){onUnavailable();return null;}
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.setClearColor(0x111911,0);
  renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.29;
  const scene=new T.Scene(),camera=new T.OrthographicCamera();
  const hemi=new T.HemisphereLight(0xf4e3cc,0x768f82,2.05);scene.add(hemi);
  const key=new T.DirectionalLight(0xffe7bc,2.9);key.position.set(-5,9,6);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:28});
  const ss=matchMedia('(max-width:650px)').matches?1024:2048;key.shadow.mapSize.set(ss,ss);key.shadow.bias=-.0002;key.shadow.normalBias=.017;key.shadow.radius=2.25;scene.add(key);
  const rim=new T.DirectionalLight(0xb4dbc8,1.1);rim.position.set(5,4,-8);scene.add(rim);
  const bounce=new T.DirectionalLight(0xe3dac1,.44);bounce.position.set(0,3,9);scene.add(bounce);
  const mt=(color,roughness=.5,metalness=.1)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const gold=mt(0xb99565,.39,.52),dark=mt(0x202722,.38,.26),ebony=mt(0x131a17,.58,.19);
  const pale=mt(0xf1d1a2,.35,.12),whiteTrim=mt(0x7c5636,.43,.31),black=mt(0x202c27,.36,.31),blackTrim=mt(0xca9d68,.42,.43),recess=mt(0x0c120f,.59,.02);
  const make=(geo,material,x=0,y=0,z=0)=>{const mesh=new T.Mesh(geo,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);return mesh;};
  const floor=new T.Mesh(new T.PlaneGeometry(180,180),new T.ShadowMaterial({opacity:.34}));floor.rotation.x=-Math.PI/2;floor.position.y=-.48;floor.receiveShadow=true;scene.add(floor);
  make(box(8.79,.12,8.79),ebony,0,-.387);
  make(box(8.93,.045,8.93),gold,0,-.302);
  make(box(9.03,.249,9.03),dark,0,-.162);
  make(box(8.95,.025,8.95),gold,0,-.025);
  make(box(8.89,.054,8.89),ebony,0,-.002);
  const steps=[-4.446,4.446];steps.forEach(a=>steps.forEach(b=>{make(cyl(.084,.084,.045,16),gold,Math.sign(a)*4.25,.035,Math.sign(b)*4.25);make(cyl(.035,.035,.012,16),ebony,Math.sign(a)*4.25,.062,Math.sign(b)*4.25);}));
  const panel=make(box(1.65,.135,.029),mt(0x8f704e,.53,.48),0,-.168,4.533);
  function label(text,x,z,rotate=0){
    const m=new T.Mesh(new T.PlaneGeometry(.49,.25),new T.MeshBasicMaterial({map:markTexture(text),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-5}));
    m.position.set(x,.031,z);m.rotation.set(-Math.PI/2,0,rotate);scene.add(m);
  }
  function plate(){
    const m=new T.Mesh(new T.PlaneGeometry(1.34,.10),new T.MeshBasicMaterial({map:markTexture('N A R D I N O',30,'#f5d499'),transparent:true,depthWrite:false}));
    m.position.set(0,-.168,4.549);scene.add(m);
  }plate();
  const bases=[new T.MeshStandardMaterial({map:stone(true),roughness:.69,metalness:.05}),new T.MeshStandardMaterial({map:stone(false),roughness:.56,metalness:.13})];
  const tileGeo=box(.991,.05,.991),tiles=[];
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){const sq='abcdefgh'[f]+(8-r);const m=make(tileGeo,bases[(r+f)%2],f-3.5,.018,r-3.5);m.userData.square=sq;tiles.push(m);}
  for(let a=0;a<8;a++){label('ABCDEFGH'[a],a-3.5,4.228);label('ABCDEFGH'[a],a-3.5,-4.228,Math.PI);label(String(8-a),-4.229,a-3.5,Math.PI/2);label(String(8-a),4.229,a-3.5,-Math.PI/2);}
  const library={};for(const side of ['w','b'])for(const kind of 'kqrbnp'){const w=side==='w';library[side+kind]=pieceShape(kind,w,w?pale:black,w?whiteTrim:blackTrim,recess);}
  const pieces=new T.Group(),hints=new T.Group();scene.add(pieces,hints);
  const hintMat=new T.MeshBasicMaterial({color:0xf6d98d,transparent:true,opacity:.91,depthWrite:false});
  const glowMat=new T.MeshBasicMaterial({color:0xc9efae,transparent:true,opacity:.25,depthWrite:false});
  const lastMat=new T.MeshBasicMaterial({color:0xe0a84b,transparent:true,opacity:.24,depthWrite:false});
  const checkMat=new T.MeshBasicMaterial({color:0xf06b4d,transparent:true,opacity:.52,depthWrite:false});
  const ray=new T.Raycaster(),zv=new T.Vector2(),reduced=matchMedia('(prefers-reduced-motion:reduce)');
  let theta=.17,elev=.83,goalTheta=theta,goalElev=elev,locked=false,flip=false,frame=0,anim=[],drag,aspect=1,lastSpan=0;
  const angleReset=()=>{goalTheta=flip?Math.PI+.17:.17;goalElev=.83;schedule();};
  const selectAt=(x,y)=>{
    const rect=canvas.getBoundingClientRect();if(!rect.width)return;
    zv.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1);
    ray.setFromCamera(zv,camera);
    const hits=ray.intersectObjects([...pieces.children,...tiles],true);
    for(const h of hits){let o=h.object;while(o&&!o.userData.square)o=o.parent;if(o?.userData.square){onSquare(o.userData.square);return;}}
  };
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,id:e.pointerId,h:false};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.h && Math.hypot(dx,dy)<7)return;
    drag.h=true;drag.x=e.clientX;drag.y=e.clientY;
    goalTheta-=dx*.008;goalElev=clip(goalElev+dy*.006,.40,1.40);schedule();
  });
  canvas.addEventListener('pointerup',e=>{if(drag?.id!==e.pointerId)return;if(!drag.h)selectAt(e.clientX,e.clientY);drag=null;});
  canvas.addEventListener('pointercancel',()=>drag=null);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();onUnavailable();});
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight;if(w<2||h<2)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setSize(w,h,false);
    aspect=w/h;lastSpan=0;schedule();
  }
  new ResizeObserver(resize).observe(stage);resize();
  function loop(now){
    frame=0;if(locked)return;
    const speed=reduced.matches?1:.17;
    theta+=(goalTheta-theta)*speed;elev+=(goalElev-elev)*speed;
    const coverage=9.05*(Math.abs(Math.sin(theta))+Math.abs(Math.cos(theta)));
    const span=Math.max(10.55,coverage+.72,aspect*(coverage*Math.sin(elev)+1.25));
    if(Math.abs(lastSpan-span)>.005){lastSpan=span;camera.left=-span/2;camera.right=span/2;camera.top=span/2/aspect;camera.bottom=-span/2/aspect;camera.near=.05;camera.far=60;camera.updateProjectionMatrix();}
    const r=13.7,hor=Math.cos(elev)*r;
    camera.position.set(hor*Math.sin(theta),Math.sin(elev)*r,hor*Math.cos(theta));camera.lookAt(0,.21,0);
    anim=anim.filter(({o,x,z,from,begin})=>{
      const t=Math.min((now-begin)/285,1),s=1-(1-t)**3;
      o.position.set(from[0]+(x-from[0])*s,.045+Math.sin(Math.PI*t)*.255,from[1]+(z-from[1])*s);
      return t<1;
    });
    renderer.render(scene,camera);
    if(anim.length||Math.abs(goalTheta-theta)>.002||Math.abs(goalElev-elev)>.002)schedule();
  }
  function schedule(){if(!frame&&!locked)frame=requestAnimationFrame(loop);}
  function sync(board,lastMove,animate){
    pieces.clear();anim=[];
    for(const row of board)for(const p of row)if(p){
      const o=library[p.color+p.type].clone();o.userData={square:p.square};const [x,z]=xy(p.square);
      o.position.set(x,.045,z);pieces.add(o);
      if(animate&&!reduced.matches&&p.square===lastMove?.to){const from=xy(lastMove.from);anim.push({o,x,z,from,begin:performance.now()});}
    }
    schedule();
  }
  function paint({selected,moves,check,last}){
    for(const c of [...hints.children]){c.geometry.dispose();hints.remove(c);}
    const hint=(sq,shape,mat)=>{const [x,z]=xy(sq),o=new T.Mesh(shape,mat);o.rotation.x=-Math.PI/2;o.position.set(x,.051,z);hints.add(o);};
    if(last)for(const s of [last.from,last.to])hint(s,new T.PlaneGeometry(.99,.99),lastMat);
    if(check)hint(check,new T.PlaneGeometry(.99,.99),checkMat);
    if(selected){hint(selected,new T.PlaneGeometry(.97,.97),glowMat);hint(selected,new T.RingGeometry(.346,.378,30),hintMat);}
    for(const m of moves){const cap=m.flags?.includes('c')||m.flags?.includes('e');hint(m.to,cap?new T.RingGeometry(.415,.452,36):new T.CircleGeometry(.096,20),hintMat);}
    schedule();
  }
  return {sync,paint,angleReset,show(yes){locked=!yes;if(yes){resize();schedule();}},flip(){flip=!flip;goalTheta+=Math.PI;schedule();}};
}
