export function setGoldSwitch(button,on){
 button.classList.add('lab-gold-switch');
 button.setAttribute('aria-checked',String(on));
 if(!button.firstElementChild){
  for(const name of ['Off','On']){
   const label=document.createElement('span');label.textContent=name;
   label.setAttribute('aria-hidden','true');button.append(label);
  }
 }
}
