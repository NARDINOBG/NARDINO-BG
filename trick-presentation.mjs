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
