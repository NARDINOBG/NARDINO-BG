export function enableBrandDice(root){
 for(const die of root.querySelectorAll('.brand .dice')){
  const cube=die.querySelector('.cube');
  const shell=die.ownerDocument.createElement('div');
  shell.className='nd-directional-shell';
  cube.before(shell);
  shell.append(cube);

  const view=die.ownerDocument.defaultView;
  const reducedMotion=view.matchMedia('(prefers-reduced-motion: reduce)');
  const idleSpeed=.032;
  let pointer=null,lastX=0,lastY=0,lastMove=0,angleX=0,angleY=0;
  let frame=0,previousFrame=0,spin=null,swipe=null;
  die.setAttribute('role','button');
  die.tabIndex=0;
  die.setAttribute('aria-label',die.classList.contains('left')
   ?'تاس چپ، لمس و چرخاندن در چهار جهت':'تاس راست، لمس و چرخاندن در چهار جهت');

  function holdPose(){
   cube.style.setProperty('animation-play-state','paused','important');
  }
  function turn(dx,dy){
   angleY=(angleY+dx)%360;
   angleX=(angleX-dy)%360;
   shell.style.transform=`rotateX(${angleX.toFixed(3)}deg) rotateY(${angleY.toFixed(3)}deg)`;
  }
  function stopFrame(){
   view.cancelAnimationFrame(frame);
   frame=0;
  }
  function coast(now){
   frame=0;
   if(reducedMotion.matches)return;
   const elapsed=Math.min(32,now-previousFrame);
   previousFrame=now;
   const fade=Math.exp(-elapsed/540);
   const extra=spin.speed-idleSpeed;
   const distance=idleSpeed*elapsed+extra*540*(1-fade);
   turn(spin.x*distance,spin.y*distance);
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
  function release(){
   if(pointer===null)return;
   pointer=null;
   die.classList.remove('nd-dragging');
   if(swipe){
    const age=view.performance.now()-lastMove;
    spin={...swipe,speed:Math.max(idleSpeed,swipe.speed*Math.exp(-age/135))};
   }
   resume();
  }

  die.addEventListener('pointerdown',event=>{
   if(pointer!==null||(event.pointerType==='mouse'&&event.button!==0))return;
   event.preventDefault();
   pointer=event.pointerId;
   lastX=event.clientX;
   lastY=event.clientY;
   lastMove=view.performance.now();
   swipe=null;
   stopFrame();
   holdPose();
   die.classList.add('nd-dragging');
   die.setPointerCapture(pointer);
  });
  die.addEventListener('pointermove',event=>{
   if(pointer!==event.pointerId)return;
   const dx=(event.clientX-lastX)*.9,dy=(event.clientY-lastY)*.9;
   const distance=Math.hypot(dx,dy);
   if(!distance)return;
   const now=view.performance.now();
   const duration=Math.max(5,now-lastMove);
   swipe={x:dx/distance,y:dy/distance,speed:Math.min(.85,distance/duration)};
   lastMove=now;
   turn(dx,dy);
   lastX=event.clientX;
   lastY=event.clientY;
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
   die.addEventListener(type,event=>{if(pointer===event.pointerId)release();});
  }
  die.addEventListener('blur',release);
  reducedMotion.addEventListener('change',()=>{
   if(reducedMotion.matches)stopFrame();
   else if(pointer===null)resume();
  });

  const arrowTurns={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
  die.addEventListener('keydown',event=>{
   if(!Object.hasOwn(arrowTurns,event.key))return;
   event.preventDefault();
   const [dx,dy]=arrowTurns[event.key];
   stopFrame();
   holdPose();
   turn(dx,dy);
   spin={x:dx/12,y:dy/12,speed:idleSpeed};
   resume();
  });
 }
}
