import {l,element,row} from './practice-ui.mjs';
export const placeSeat=(node,index,count)=>{
 const angle=index===0?0:(Math.PI*2)*(index+(index>=count/2?1:0))/(count+1);
 node.style.left=50-43*Math.sin(angle)+'%';
 node.style.top=50+40*Math.cos(angle)+'%';
};
export function portrait(index,name,url){
 const img=element('img');img.className='poker-portrait';img.alt='';
 img.src=url||'./poker-avatar-'+index+'.webp';
 img.referrerPolicy='no-referrer';
 img.onerror=()=>{img.onerror=null;img.src='./nardino-logo.png';};
 return img;
}
const dealers=[['Leila','لیلا'],['Arman','آرمان']];
export function dealerView(index){
 return row('poker-dealer',portrait(index),element('strong',l('Dealer','دیلر')+' · '+l(...dealers[index])));
}
export function flyChips(felt,awards,onDeposit){
 if(!awards.length)return 0;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const flightDuration=reduced?0:3680,fadeDuration=reduced?0:350;
 const box=felt.getBoundingClientRect();
 const origin=felt.querySelector('.poker-pot')?.getBoundingClientRect();
 const width=box.width,height=box.height;
 for(const {node,amount} of awards){
  const target=node.getBoundingClientRect();
  const x=(target.left+target.width/2-box.left)/width*100;
  const y=(target.top+target.height/2-box.top)/height*100;
  const initialX=origin?(origin.left+origin.width/2-box.left)/width*100:50;
  const initialY=origin?(origin.top+origin.height/2-box.top)/height*100:50;
  const chip=element('span','+'+amount,'poker-flight');
  chip.style.left=x+'%';chip.style.top=y+'%';felt.append(chip);
  if(!reduced)chip.animate([
   {transform:'translate(-50%,-50%) translate('+((initialX-x)*width/100)+'px,'+((initialY-y)*height/100)+'px) scale(.7)'},
   {transform:'translate(-50%,-50%)'}
  ],{duration:680,easing:'ease-out'});
  setTimeout(()=>{
   if(!chip.isConnected)return;
   if(!reduced)chip.animate([{opacity:1,transform:'translate(-50%,-50%)'},{opacity:0,transform:'translate(-50%,-100%) scale(.45)'}],{duration:350});
   setTimeout(()=>{if(chip.isConnected){chip.remove();onDeposit?.(node);}},fadeDuration);
  },flightDuration);
 }
 return flightDuration+fadeDuration;
}
export function profileClock(avatar,deadline,duration=10000){
 if(!deadline)return avatar;
 const frame=row('poker-profile-clock',avatar);
 const count=element('span','','poker-clock-count');
 count.setAttribute('aria-hidden','true');frame.append(count);
 function paint(){
  if(!frame.isConnected)return;
  const remaining=Math.max(0,deadline-Date.now());
  frame.style.setProperty('--clock-sweep',Math.min(1,remaining/duration)*360+'deg');
  count.textContent=Math.ceil(remaining/1000);
  if(remaining)requestAnimationFrame(paint);
 }
 requestAnimationFrame(paint);
 return frame;
}
