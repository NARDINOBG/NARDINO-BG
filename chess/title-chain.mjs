const cycle=3000;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=document.createElement('canvas').getContext('2d');
const origins=[];
const art={
 knight:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 3 36 42" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g transform="translate(48 0) scale(-1 1)" stroke-linejoin="round"><path d="M14 36c1-7 4-12 9-17l-4 1-7 8-5-3 2-6 8-8 3-1 1-5 5 4c8 0 13 10 12 21l-.7 7H14Z M15 36h18q3 0 3.5 2.7l1.5 4H10l1.5-4Q12 36 15 36Z" fill="#fff4dc" stroke="#d7ad62" stroke-width="1.45"/><path d="M24 12c7 2 10 10 10 18m-21-9 2 1m2-6h1M14 40h20" fill="none" stroke="#8d6b43" stroke-width="1.35" stroke-linecap="round"/></g></svg>',
 rook:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="8 8 32 37" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g stroke-linejoin="round"><path d="M11 10h6v5h4v-5h6v5h4v-5h6v11l-6 5 .7 9 4 3H12l4-3 .8-9-5.8-5Z M15 36h18q3 0 3.5 2.7l1.5 4H10l1.5-4Q12 36 15 36Z" fill="#1a202b" stroke="#e9c47a" stroke-width="1.65"/><path d="M15 20h18m-15 5h12M14 40h20" fill="none" stroke="#b17f49" stroke-width="1.25" stroke-linecap="round"/></g></svg>'
};
const cap=(x,a,b)=>Math.min(b,Math.max(a,x));
const n=x=>Math.abs(x)<.00005?0:+x.toFixed(4);
const matrix=(x=0,y=0,r=0,sx=1,sy=1)=>`translate3d(${n(x)}px,${n(y)}px,0) rotate(${n(r)}deg) scale3d(${n(sx)},${n(sy)},1)`;

// Piecewise cubic with specified tangent at each beat; no easing reset inside a collision.
function value(path,t){
  for(let i=1;i<path.length;i++){
    const [end,y1,v1]=path[i];
    if(t>end)continue;
    const [start,y0,v0]=path[i-1],d=end-start,p=cap((t-start)/d,0,1),p2=p*p,p3=p2*p;
    return (2*p3-3*p2+1)*y0+(p3-2*p2+p)*d*v0+(-2*p3+3*p2)*y1+(p3-p2)*d*v1;
  }
  return path.at(-1)[1];
}
function geometry(title,knight,rook){
  const box=title.getBoundingClientRect(),k=knight.getBoundingClientRect(),r=rook.getBoundingClientRect();
  const css=getComputedStyle(title);
  let left=0,right=box.width;
  if(canvas && box.width){
    canvas.font=[css.fontStyle,css.fontWeight,css.fontSize,css.fontFamily].join(' ');
    canvas.direction=css.direction;canvas.textAlign='left';
    if('letterSpacing' in canvas)canvas.letterSpacing=css.letterSpacing==='normal'?'0px':css.letterSpacing;
    const m=canvas.measureText(title.textContent.trim());
    if(m.width && Number.isFinite(m.actualBoundingBoxRight)){
      const ratio=box.width/m.width;
      if(ratio>.85&&ratio<1.15){left=cap(-m.actualBoundingBoxLeft*ratio,-3,6);right=cap(m.actualBoundingBoxRight*ratio,box.width-6,box.width+3);}
    }
  }
  // Insets are from the visible outline in the two SVG viewboxes, not their flex boxes.
  const rtl=getComputedStyle(title.parentElement).direction==='rtl';
  const rookGap=rtl?box.left+left-(r.right-r.width*.04):(r.left+r.width*.028)-(box.left+right);
  const titleGap=rtl?(k.left+k.width*.01)-(box.left+right):box.left+left-(k.right-k.width*.01);
  const together=title.parentElement.hasAttribute('data-invitation-countdown');
  return {rookGap:cap(rookGap,2,40),titleGap:together?cap(rookGap*.55,3,8):cap(titleGap,2,40),height:k.height,sign:rtl?-1:1};
}
function tracks({rookGap:r,titleGap:w,height:h,sign}){
  const k=r*.10+1.5,j=w*.065+.85,hop1=h*.34,hop2=h*.23;
  const rx=[[0,0,0],[.10,0,0],[.43,-r,-Math.min(56,r*4)],[.59,-r-k,0],[1.12,0,0]];
  const tx=[[0,0,0],[.43,0,0],[.76,-w,-Math.min(52,w*3.6)],[.93,-w-j,0],[1.47,0,0]];
  const kx=[[0,0,0],[.76,0,0],[1.00,-h*.11,0],[1.24,0,0],[1.46,h*.13,0],[1.72,0,0]];
  const ky=[[0,0,0],[.76,0,0],[.98,-hop1,0],[1.22,0,0],[1.44,-hop2,0],[1.72,0,0]];
  const ka=[[0,0,0],[.80,0,0],[1.06,180,0],[1.25,180,0],[1.57,360,0],[1.72,360,0]];
  const kr=[[0,0,0],[.76,0,0],[.98,-8,0],[1.22,0,0],[1.44,7,0],[1.72,0,0]];
  const keys=[...new Set([...Array.from({length:105},(_,i)=>Math.min(1.74,i/60)),.10,.43,.59,.76,.93,.98,1.06,1.12,1.22,1.25,1.44,1.47,1.57,1.72,1.75,3])].sort((a,b)=>a-b);
  return [
    keys.map(t=>({offset:t*1000/cycle,transform:matrix(sign*value(kx,t),value(ky,t),sign*value(kr,t),Math.cos(value(ka,t)*Math.PI/180)*(1-value(ky,t)/h*.13),1-value(ky,t)/h*.13)})),
    keys.map(t=>({offset:t*1000/cycle,transform:matrix(sign*value(tx,t))})),
    keys.map(t=>({offset:t*1000/cycle,transform:matrix(sign*value(rx,t))}))
  ];
}
function bind(head){
  const knight=head.querySelector(':scope > .chess-chain-knight'),title=head.querySelector(':scope > .chess-chain-title'),rook=head.querySelector(':scope > .chess-chain-rook');
  if(!knight||!title||!rook)return;
  knight.innerHTML=art.knight;rook.innerHTML=art.rook;
  let queued=0,animations=[],last='',force=false;
  function sync(reset=false){
    force=force||reset;
    if(queued)return;
    queued=requestAnimationFrame(()=>{
      queued=0;
      const base=[title.offsetWidth,knight.offsetHeight,getComputedStyle(head).gap,getComputedStyle(head).direction,title.textContent].join('|');
      const rebuild=force||base!==last||!animations.length;
      force=false;
      if(motion.matches||!head.getClientRects().length){
        animations.forEach(a=>a.cancel());animations=[];delete head.dataset.chainActive;return;
      }
      if(!rebuild)return;
      animations.forEach(a=>a.cancel());animations=[];last=base;
      const g=geometry(title,knight,rook);
      if(!g.height)return;
      head.dataset.chainActive='';
      const frames=tracks(g);
      const start=document.timeline.currentTime;
      animations=[knight,title,rook].map((el,i)=>{
        const a=el.animate(frames[i],{duration:cycle,iterations:Infinity,easing:'linear'});
        if(start!==null)a.startTime=start;
        if(document.hidden)a.pause();
        return a;
      });
    });
  }
  new MutationObserver(()=>sync()).observe(title,{childList:true,characterData:true,subtree:true});
  if('ResizeObserver' in window){const ro=new ResizeObserver(()=>sync());[head,title,knight].forEach(e=>ro.observe(e));}
  else window.addEventListener('resize',()=>sync());
  origins.push({sync,pause:()=>animations.forEach(a=>a.pause()),resume:()=>{
    const t=animations[0]?.currentTime;
    animations.forEach(a=>{if(t!=null)a.currentTime=t;a.play();});
  }});
  sync();
}
if(typeof Element.prototype.animate==='function'&&document.timeline){
  document.querySelectorAll('.chess-chain-heading').forEach(bind);
  motion.addEventListener?.('change',()=>origins.forEach(o=>o.sync(true)));
  document.fonts?.ready.then(()=>origins.forEach(o=>o.sync(true)));
  document.addEventListener('visibilitychange',()=>origins.forEach(o=>document.hidden?o.pause():o.resume()));
}
