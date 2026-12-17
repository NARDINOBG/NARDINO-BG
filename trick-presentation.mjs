export function collectTrick(cards,target){
 const duration=440,stagger=85;
 if(target&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const stack=target.getBoundingClientRect();
  cards.forEach((card,index)=>{
   const box=card.getBoundingClientRect();
   const x=stack.left+stack.width/2-box.left-box.width/2;
   const y=stack.top+stack.height/2-box.top-box.height/2;
   card.animate([
    {transform:'none'},
    {transform:'translate('+x*.72+'px,'+y*.72+'px) scale(.6) rotateY(90deg)',offset:.7},
    {transform:'translate('+x+'px,'+y+'px) scale(.28) rotateY(180deg)',opacity:0}
   ],{duration,delay:index*stagger,fill:'forwards',easing:'ease-in-out'});
  });
 }
 return duration+Math.max(0,cards.length-1)*stagger+60;
}

// Display-only: the game continues to own scores, winners and turn clocks.
export function presentHandScore(stacks,targets,sides){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return 0;
 const winning=new Set(sides),surfaces=[];
 for(const [side,pile] of stacks.entries()){
  const to=targets[side]?.getBoundingClientRect();
  if(!to)continue;
  const won=winning.has(side);
  for(const [i,source] of [...pile].entries()){
   const box=source.getBoundingClientRect();
   if(!box.width||!box.height)continue;
   const card=source.cloneNode(true),css=getComputedStyle(source);
   card.removeAttribute('id');card.removeAttribute('style');card.classList.remove('empty');
   card.setAttribute('aria-hidden','true');
   Object.assign(card.style,{position:'fixed',zIndex:'9990',left:box.left+'px',top:box.top+'px',width:box.width+'px',
    height:box.height+'px',display:'grid',placeItems:'center',visibility:'visible',pointerEvents:'none',
    background:css.backgroundColor||'#382826',backgroundImage:css.backgroundImage,border:css.border,
    borderRadius:css.borderRadius,color:css.color,fontSize:css.fontSize,margin:'0',transformOrigin:'center'});
   document.body.append(card);surfaces.push(card);source.style.visibility='hidden';
   const x=to.left+to.width*.5-box.left-box.width*.5,y=to.top+to.height*.55-box.top-box.height*.5;
   const effect=won?[
    {transform:'none',opacity:1},
    {transform:'translate3d('+x*.22+'px,'+(y*.22-17)+'px,0) rotate(-13deg) scale(1.15)',opacity:1,offset:.33},
    {transform:'translate3d('+x+'px,'+y+'px,0) scale(.16)',opacity:0}
   ]:[
    {opacity:1,transform:'none',filter:'blur(0px)'},
    {opacity:.58,transform:'translateY(-7px) scale(.86) rotate(-8deg)',filter:'blur(1px)',offset:.42},
    {opacity:0,transform:'translateY(-24px) scale(.14) rotate(23deg)',filter:'blur(4px)'}
   ];
   card.animate(effect,{duration:won?500:390,delay:Math.min(i,6)*34,fill:'both',easing:'ease-in-out'}).onfinish=()=>card.remove();
   if(!won){
    for(let j=0;j<5;j++){
     const speck=document.createElement('i');speck.setAttribute('aria-hidden','true');
     Object.assign(speck.style,{position:'fixed',zIndex:'9989',left:box.left+box.width*.5+'px',top:box.top+box.height*.5+'px',
      width:(1+j%2)+'px',height:(1+j%2)+'px',borderRadius:'50%',background:'#e5bc83',pointerEvents:'none'});
     document.body.append(speck);surfaces.push(speck);
     speck.animate([{opacity:0},{opacity:.8,offset:.18},{opacity:0,transform:'translate('+((j-2)*8+(i%3)*2)+'px,'+(-13-j%3*10)+'px)'}],
       {duration:365,delay:100+Math.min(i,6)*34,fill:'both'}).onfinish=()=>speck.remove();
    }
   }
  }
 }
 if(!surfaces.length)return 0;
 setTimeout(()=>surfaces.forEach(node=>node.remove()),800);
 return 735;
}
