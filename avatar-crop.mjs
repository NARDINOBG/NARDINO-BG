// Circular preview, square cropped image for reuse by all existing avatar consumers.
export function cropPhoto(file, t){
 return new Promise((resolve,reject)=>{
  const dialog=document.createElement('dialog');dialog.className='avatar-dialog';
  let url=URL.createObjectURL(file),image=new Image(),pendingUrl=null,closed=false;
  const close=(value,error)=>{if(closed)return;closed=true;URL.revokeObjectURL(url);if(pendingUrl)URL.revokeObjectURL(pendingUrl);dialog.close();dialog.remove();error?reject(error):resolve(value);};
  image.onerror=()=>close(null,new Error(t('Cannot open this photo. Try JPG, PNG or WebP.','عکس باز نشد. JPG، PNG یا WebP را امتحان کن.')));
  image.onload=()=>{
   const node=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt||'';return n;};
   const title=node('h2',t('Edit Profile Photo','ویرایش عکس پروفایل'));title.id='nardino-avatar-editor-title';dialog.setAttribute('aria-labelledby',title.id);
   const canvas=node('canvas');canvas.width=canvas.height=512;canvas.className='avatar-canvas';canvas.setAttribute('aria-label',t('Circular photo crop preview','پیش‌نمایش برش دایره‌ای عکس'));
   const ctx=canvas.getContext('2d');let zoom=1,x=0,y=0,angle=0;
   const slider=node('input');slider.type='range';slider.min=1;slider.max=4;slider.step=.01;slider.value=1;
   const label=node('label',t('Zoom','بزرگ‌نمایی'));label.append(slider);
   const draw=()=>{const rotated=angle%180!==0,w=rotated?image.naturalHeight:image.naturalWidth,h=rotated?image.naturalWidth:image.naturalHeight,s=512/Math.min(w,h)*zoom; x=Math.max(-(w*s-512)/2,Math.min((w*s-512)/2,x));y=Math.max(-(h*s-512)/2,Math.min((h*s-512)/2,y));ctx.fillStyle='#fff';ctx.fillRect(0,0,512,512);ctx.save();ctx.translate(256+x,256+y);ctx.rotate(angle*Math.PI/180);ctx.drawImage(image,-image.naturalWidth*s/2,-image.naturalHeight*s/2,image.naturalWidth*s,image.naturalHeight*s);ctx.restore();};
   const setZoom=v=>{zoom=Math.max(1,Math.min(4,v));slider.value=zoom;draw();};slider.oninput=()=>setZoom(+slider.value);
   const pointers=new Map();const distance=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);};
   canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});};
   canvas.onpointermove=e=>{if(!pointers.has(e.pointerId))return;const prev=pointers.get(e.pointerId),old=pointers.size===2?distance():0;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2&&old>0)setZoom(zoom*distance()/old);else if(pointers.size===1){const s=512/canvas.getBoundingClientRect().width;x+=(e.clientX-prev.x)*s;y+=(e.clientY-prev.y)*s;draw();}};
   canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
   canvas.tabIndex=0;canvas.onkeydown=e=>{const d={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];if(d){e.preventDefault();x+=d[0];y+=d[1];draw();}};
   const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b;};
   const rotate=button(t('Rotate 90°','چرخش ۹۰°'),()=>{angle=(angle+90)%360;x=y=0;draw();});
   const reset=button(t('Reset','بازنشانی'),()=>{angle=x=y=0;setZoom(1);});
   const closeButton=button('×',()=>close(null));closeButton.className='avatar-editor-close';
   closeButton.setAttribute('aria-label',t('Close photo editor','بستن ویرایش عکس'));closeButton.autofocus=true;
   const picker=node('input');picker.type='file';picker.accept='image/*';picker.hidden=true;
   const edit=button(t('Edit','ویرایش'),()=>picker.click());
   const status=node('p');status.className='avatar-editor-status';status.setAttribute('role','status');
   const save=button(t('Save Profile Photo','ذخیره عکس پروفایل'),()=>{save.disabled=true;edit.disabled=true;canvas.toBlob(blob=>blob?close(blob):close(null,new Error('Photo encoding failed.')),'image/jpeg',.9);});save.className='primary';
   picker.addEventListener('change',()=>{
    const replacement=picker.files?.[0];picker.value='';if(!replacement||closed)return;
    if(pendingUrl)URL.revokeObjectURL(pendingUrl);
    const nextUrl=URL.createObjectURL(replacement),next=new Image();pendingUrl=nextUrl;
    status.textContent='';save.disabled=true;
    next.onload=()=>{
     if(closed||pendingUrl!==nextUrl)return;
     URL.revokeObjectURL(url);url=nextUrl;pendingUrl=null;image=next;
     pointers.clear();angle=x=y=0;setZoom(1);save.disabled=false;
    };
    next.onerror=()=>{
     if(closed||pendingUrl!==nextUrl)return;
     URL.revokeObjectURL(nextUrl);pendingUrl=null;save.disabled=false;
     status.textContent=t('Cannot open this photo. Try JPG, PNG or WebP.','عکس باز نشد. JPG، PNG یا WebP را امتحان کن.');
    };
    next.src=nextUrl;
   });
   const controls=node('div');controls.className='avatar-controls';controls.append(rotate,reset,edit,save);
   dialog.append(closeButton,title,node('p',t('Drag to position. Pinch or use the slider to zoom.','عکس را بکش و جابه‌جا کن. با دو انگشت یا نوار بزرگ‌نمایی اندازه را تنظیم کن.')),canvas,label,controls,picker,status);
   document.body.append(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();close(null);});dialog.showModal();draw();
  };image.src=url;
 });
}
