export function mountWebInstall(anchor,fa){
 const state=window.nardinoWebInstall;
 if(!state)return;
 const standalone=matchMedia('(display-mode: standalone), (display-mode: fullscreen)');
 const button=document.createElement('button');
 button.type='button';button.className='lab-launcher-install';
 button.setAttribute('aria-label',fa?'نصب ناردینو':'Install NARDINO');button.title=button.getAttribute('aria-label');
 button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M12 6v8m-3-3 3 3 3-3m-4 4.5h2"/></svg><span></span>';
 button.lastElementChild.textContent=fa?'نصب':'Install';
 function sync(){
  let installed=false;try{installed=localStorage.getItem('nardino-android-webapp-installed')==='1';}catch{}
  const hidden=navigator.standalone===true||standalone.matches||state.installed||(state.kind==='android'&&!state.event&&installed);
  if(button.hidden!==hidden){
   button.hidden=hidden;document.dispatchEvent(new Event('nardino-orbit-obstacles'));
  }
 }
 function showGuide(){
  const dialog=document.createElement('dialog');
  dialog.className='lab-install-guide';dialog.dir=fa?'rtl':'ltr';dialog.setAttribute('aria-labelledby','nd-install-guide-title');
  const h=document.createElement('h2');h.id='nd-install-guide-title';h.textContent=fa?'نصب ناردینو':'Install NARDINO';
  const p=document.createElement('p');
  const guide={
   android:fa?'این صفحه را در Chrome باز کن. از منوی سه‌نقطه «Install app» یا «Add to Home screen» را بزن.':'Open this page in Chrome. From the three-dot menu, choose Install app or Add to Home screen.',
   mac:fa?'این صفحه را در Safari باز کن. از نوار بالای مک File → Add to Dock را بزن، بعد Add را انتخاب کن.':'Open this page in Safari. In the Mac menu bar, choose File → Add to Dock, then click Add.',
   ios:fa?'این صفحه را در Safari باز کن. از Share گزینهٔ Add to Home Screen را بزن. اگر Open as Web App را دیدی، روشنش کن؛ بعد Add را بزن.':'Open this page in Safari. From Share, choose Add to Home Screen. If you see Open as Web App, turn it on, then tap Add.'
  };
  p.textContent=guide[state.kind];
  const close=document.createElement('button');close.type='button';close.textContent=fa?'بستن':'Close';close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();button.focus({preventScroll:true});},{once:true});
  if(typeof dialog.showModal!=='function'){window.alert(p.textContent);return;}
  dialog.append(h,p,close);document.body.append(dialog);dialog.showModal();close.focus();
 }
 button.onclick=async()=>{
  const event=state.event;
  if(!event){showGuide();return;}
  state.event=null;button.disabled=true;
  try{const result=await event.prompt();const choice=result?.outcome?result:await event.userChoice;
   if(choice?.outcome==='accepted'){state.installed=true;try{localStorage.setItem('nardino-android-webapp-installed','1');}catch{}}
  }catch{showGuide();}
  finally{button.disabled=false;sync();}
 };
 window.addEventListener('nardino-install-change',sync);
 standalone.addEventListener?.('change',sync);
 sync();anchor.after(button);
}
