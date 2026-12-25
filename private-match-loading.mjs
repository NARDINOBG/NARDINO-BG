const selector='private-match-preparing';
export function showPrivateMatchLoading(fa,existing=null){
 if(!document.getElementById(selector+'-style')){
  const style=document.createElement('style');style.id=selector+'-style';
  style.textContent=`dialog.private-match-preparing[open]{position:fixed;inset:0;margin:0;border:0;border-radius:0;padding:0;max-width:none;max-height:none;width:100vw;height:100dvh;box-sizing:border-box;display:grid;place-items:center;background:radial-gradient(ellipse at center,#172944,#07111f 74%);color:#efd090;animation:none;box-shadow:none} .private-match-preparing[open]>:not(.private-match-preparing-meter){display:none!important}.private-match-preparing-meter{width:min(66vw,750px);text-align:center}.private-match-preparing-meter>progress{width:100%;height:8px;accent-color:#e9b759}.private-match-preparing-meter>span{display:block;margin-top:5px;font:600 16px/1.3 system-ui}`;
  document.head.append(style);
 }
 const dialog=existing||document.createElement('dialog');
 if(!existing){dialog.setAttribute('aria-label',fa?'بارگذاری بازی':'Match loading');dialog.addEventListener('cancel',event=>event.preventDefault());document.body.append(dialog);}
 dialog.classList.add(selector);
 const meter=document.createElement('div');meter.className='private-match-preparing-meter';
 const progress=document.createElement('progress');progress.max=100;progress.value=0;progress.setAttribute('aria-label',fa?'بارگذاری بازی':'Match loading');
 const percent=document.createElement('span');percent.setAttribute('aria-hidden','true');percent.textContent='0%';
 meter.append(progress,percent);dialog.append(meter);
 if(!dialog.open)dialog.showModal();
 return {close(){if(!existing){if(dialog.open)dialog.close();dialog.remove();}else{meter.remove();dialog.classList.remove(selector);}}};
}
