import {l,element,row,action} from './practice-ui.mjs';

export function entryControls({amount,deadline,skips,affordable},choose,allowWatch=true){
 const timer=element('output','','poker-control-clock');
 const bar=row('poker-turn poker-entry',element('strong',l('Hand entry ','ورودی دست ')+amount),timer,
  action(l('Call to enter','کالِ ورودی'),()=>choose('accept'),!affordable));
 if(allowWatch&&skips<3)bar.append(action(l('Watch','تماشا'),()=>choose('watch')));
 bar.append(action(l('Leave Table','ترک میز'),()=>choose('leave')));
 function update(){
  const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
  timer.textContent=seconds+'s';
  if(!seconds)for(const button of bar.querySelectorAll('button'))button.disabled=true;
 }
 update();
 const id=setInterval(()=>{if(bar.isConnected)update();else clearInterval(id);},200);
 return bar;
}
