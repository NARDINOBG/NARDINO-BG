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
  dialog.className='lab-install-guide';dialog.dir=fa?'rtl':'ltr';dialog.dataset.platform=state.kind;dialog.setAttribute('aria-labelledby','nd-install-guide-title');
  const h=document.createElement('h2');h.id='nd-install-guide-title';h.textContent=fa?'نصب ناردینو':'Install NARDINO';
  const close=document.createElement('button');close.type='button';close.className='lab-install-guide-close';close.textContent=fa?'بستن':'Close';close.onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{dialog.remove();button.focus({preventScroll:true});},{once:true});
  if(typeof dialog.showModal!=='function'){window.alert(fa?'از منوی مرورگر گزینهٔ نصب را انتخاب کن.':'Choose the install option from your browser menu.');return;}
  dialog.append(h);
  if(state.kind==='android'){
   const p=document.createElement('p');p.textContent=fa?'از منوی سه‌نقطهٔ Chrome، «Install app» یا «Add to Home screen» را بزن.':'In Chrome, open the three-dot menu and choose Install app or Add to Home screen.';
   dialog.append(p);
  }else{
   const ua=navigator.userAgent;
   const safari=/Version\/[\d.]+.*Safari\//i.test(ua)&&!/(CriOS|Chrome|FxiOS|Firefox|Edg|OPiOS|DuckDuckGo|GSA|Brave)/i.test(ua);
   const glyphs={
    share:'<path d="M12 15V2m-4 4 4-4 4 4M8 9H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-2"/>',
    plus:'<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
    file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
    dock:'<rect x="2.5" y="13" width="19" height="7" rx="3.5"/><path d="m9 8 3 3 3-3m-3-5v8M7 16.5h.1m4.9 0h.1m4.9 0h.1"/>',
    check:'<path d="m5 12 4 4L19 6"/>'
   };
   const icon=kind=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[kind]+'</svg>';
   const steps=state.kind==='ios'?[
    ['share','Share',fa?'آیکون اشتراک‌گذاری را بزن.':'Tap the Share icon.'],
    ['plus','Add to Home Screen',fa?'توی فهرست گزینه‌ها پایین برو و این گزینه را بزن.':'Scroll down the list and choose this option.'],
    ['check','Add',fa?'اگر Open as Web App را دیدی، روشنش کن؛ بعد Add را بزن.':'If you see Open as Web App, leave it on, then tap Add.']
   ]:[
    ['share','Share',fa?'آیکون Share در نوار خودِ Safari را بزن.':'Click Share in the Safari toolbar.'],
    ['dock','Add to Dock…',fa?'این گزینه را بزن؛ از منوی File هم می‌شود.':'Choose Add to Dock. It’s also in the File menu.'],
    ['check','Add',fa?'روی Add بزن.':'Click Add.']
   ];
   if(!safari){
    const notice=document.createElement('p');notice.className='lab-install-guide-note';
    notice.textContent=state.kind==='mac'?(fa?'اول همین لینک را در Safari باز کن.':'First, open this link in Safari.'):(fa?'اگر گزینهٔ Add to Home Screen را ندیدی، لینک را در Safari باز کن.':'If Add to Home Screen is missing, open the link in Safari.');
    dialog.append(notice);
   }
   const list=document.createElement('ol');list.className='lab-install-steps';
   for(const [i,[symbol,label,detail]] of steps.entries()){
    const row=document.createElement('li');
    const step=document.createElement('span');step.className='lab-install-step-number';step.textContent=String(i+1);
    if(state.kind==='mac'&&i===0){
     row.className='lab-install-branch';
     const body=document.createElement('span');body.className='lab-install-step-content';
     const paths=document.createElement('span');paths.className='lab-install-paths';
     const choice=(symbol,label)=>{
      const option=document.createElement('span');option.className='lab-install-path';option.innerHTML=icon(symbol);
      const name=document.createElement('span');name.textContent=label;option.append(name);return option;
     };
     const or=document.createElement('span');or.className='lab-install-or';or.textContent=fa?'یا':'or';
     paths.append(choice('share','Share'),or,choice('file','File'));
     const hint=document.createElement('span');hint.textContent=fa?'Share در نوار Safari، یا File در منوی بالای مک.':'Share in the Safari toolbar, or File in the Mac menu bar.';
     body.append(paths,hint);row.append(step,body);list.append(row);continue;
    }
    if(state.kind==='mac'&&i===1){
     row.className='lab-install-dock-step';
     const target=document.createElement('span');target.className='lab-install-dock-target';
     const pointer=document.createElement('span');pointer.className='lab-install-point';pointer.setAttribute('aria-hidden','true');pointer.textContent='→';
     const name=document.createElement('strong');name.textContent=label;
     target.append(pointer,name);row.append(step,target);list.append(row);continue;
    }
    const image=document.createElement('span');image.className='lab-install-step-icon';image.innerHTML=icon(symbol);
    const body=document.createElement('span');body.className='lab-install-step-content';
    const title=document.createElement('strong');title.dir='ltr';title.textContent=label;
    const caption=document.createElement('span');caption.textContent=detail;body.append(title,caption);
    row.append(step,image,body);list.append(row);
   }
   dialog.append(list);
  }
  dialog.append(close);document.body.append(dialog);dialog.showModal();close.focus();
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
