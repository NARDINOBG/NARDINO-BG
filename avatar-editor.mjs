import {l,element,action,row} from './practice-ui.mjs';

const diameter=384;
const bound=(value,min,max)=>Math.min(max,Math.max(min,value));

export function cropPosition(width,height,zoom,angle,x,y){
 const scale=diameter/Math.min(width,height)*zoom;
 const radians=angle*Math.PI/180;
 const cosine=Math.cos(radians),sine=Math.sin(radians);
 const limitX=Math.max(0,(width*scale-diameter)/2);
 const limitY=Math.max(0,(height*scale-diameter)/2);
 const localX=bound(cosine*x+sine*y,-limitX,limitX);
 const localY=bound(-sine*x+cosine*y,-limitY,limitY);
 return {scale,radians,x:cosine*localX-sine*localY,y:sine*localX+cosine*localY};
}

function range(label,min,max,step,initial,unit,change){
 const input=element('input');
 input.type='range';input.min=min;input.max=max;input.step=step;input.value=initial;input.dir='ltr';
 const value=element('output',initial+unit);
 value.dir='ltr';
 input.addEventListener('input',()=>{
  value.textContent=input.value+unit;
  change(Number(input.value));
 });
 return row('account-crop-range',row('account-crop-range-name',element('span',label),value),input);
}

export function avatarEditor({url,save}){
 const title=element('h3',l('Crop profile photo','برش عکس پروفایل'));
 title.id='profile-crop-title';title.tabIndex=-1;
 const picker=element('input');
 picker.type='file';picker.accept='image/*';picker.hidden=true;
 const choose=action(l('Select photo','انتخاب عکس'),()=>picker.click());
 choose.className='account-secondary';
 const canvas=element('canvas');
 canvas.width=canvas.height=diameter;
 canvas.className='account-crop-canvas';canvas.tabIndex=0;
 canvas.setAttribute('aria-label',l('Circular crop. Drag the photo or use the arrow keys to position it.','برش دایره‌ای. عکس را بکش یا با کلیدهای جهت‌دار جابه‌جا کن.'));
 const hint=element('p',l('Drag to position the photo inside the circle.','عکس را بکش تا در دایره جای بگیرد.'),'account-hint');
 const issue=element('p','','account-form-error');issue.setAttribute('role','alert');
 let image,zoom=1,angle=0,x=0,y=0,pointer=null,disposed=false,busy=false,loadNumber=0,exported;
 const section=row('account-crop-editor',title,picker,choose);
 section.setAttribute('role','region');section.setAttribute('aria-labelledby',title.id);
 const context=canvas.getContext('2d');
 function paint(){
  if(!image||!context)return;
  const crop=cropPosition(image.naturalWidth,image.naturalHeight,zoom,angle,x,y);
  x=crop.x;y=crop.y;exported=null;
  context.clearRect(0,0,diameter,diameter);
  context.save();
  context.beginPath();context.arc(diameter/2,diameter/2,diameter/2,0,Math.PI*2);context.clip();
  context.translate(diameter/2+x,diameter/2+y);
  context.rotate(crop.radians);
  context.scale(crop.scale,crop.scale);
  context.drawImage(image,-image.naturalWidth/2,-image.naturalHeight/2);
  context.restore();
 }
 const zoomControl=range(l('Zoom','بزرگ‌نمایی'),100,400,1,100,'%',value=>{zoom=value/100;paint();});
 const rotationControl=range(l('Rotation','چرخش'),-180,180,1,0,'°',value=>{angle=value;paint();});
 for(const control of [zoomControl,rotationControl]){
  const input=control.querySelector('input');
  input.setAttribute('aria-label',control.querySelector('span').textContent);
 }
 const controls=row('account-crop-controls',canvas,hint,zoomControl,rotationControl);
 controls.hidden=true;
 const cancel=action(l('Cancel','انصراف'),()=>{
  disposed=true;section.remove();section.dispatchEvent(new Event('crop-cancel'));
 });
 cancel.className='account-secondary';
 const apply=action(l('Save photo','ذخیرهٔ عکس'),async()=>{
  if(!image||busy)return;
  busy=true;choose.disabled=cancel.disabled=apply.disabled=true;
  zoomControl.querySelector('input').disabled=rotationControl.querySelector('input').disabled=true;
  issue.textContent='';
  try{
   exported??=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!exported)throw new Error(l('This photo could not be cropped.','برش این عکس ممکن نشد.'));
   await save(exported);
  }catch(error){
   issue.textContent=error.message;
  }finally{
   busy=false;choose.disabled=cancel.disabled=apply.disabled=false;
   zoomControl.querySelector('input').disabled=rotationControl.querySelector('input').disabled=false;
  }
 });
 apply.className='primary';apply.disabled=true;
 section.append(controls,issue,row('account-crop-actions',cancel,apply));

 async function load(source,local=false){
  issue.textContent='';
  const requested=++loadNumber;
  apply.disabled=true;
  const next=new Image();
  if(!local)next.crossOrigin='anonymous';
  next.src=source;
  try{
   await next.decode();
   if(disposed||requested!==loadNumber)return;
   if(!next.naturalWidth||!next.naturalHeight||!context)throw new Error();
   image=next;zoom=1;angle=x=y=0;
   for(const control of [zoomControl,rotationControl]){
    const input=control.querySelector('input');
    input.value=input.defaultValue|| (control===zoomControl?'100':'0');
    input.dispatchEvent(new Event('input'));
   }
   controls.hidden=false;apply.disabled=false;
   choose.textContent=l('Replace photo','تعویض عکس');
   paint();
  }catch{
   if(!disposed&&requested===loadNumber){
    apply.disabled=!image;
    issue.textContent=l('This image could not be opened. Select a JPG, PNG or WebP photo.','این تصویر باز نشد. یک عکس JPG، PNG یا WebP انتخاب کن.');
   }
  }finally{if(local)URL.revokeObjectURL(source);}
 }
 picker.addEventListener('change',()=>{
  const file=picker.files[0];picker.value='';
  if(file)void load(URL.createObjectURL(file),true);
 });
 canvas.addEventListener('pointerdown',event=>{
  if(busy||pointer||event.button!==0)return;
  pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
  canvas.setPointerCapture(event.pointerId);
 });
 canvas.addEventListener('pointermove',event=>{
  if(busy||pointer?.id!==event.pointerId)return;
  const scale=diameter/canvas.getBoundingClientRect().width;
  x+=(event.clientX-pointer.x)*scale;
  y+=(event.clientY-pointer.y)*scale;
  pointer={id:event.pointerId,x:event.clientX,y:event.clientY};
  paint();
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture']){
  canvas.addEventListener(type,event=>{if(pointer?.id===event.pointerId)pointer=null;});
 }
 canvas.addEventListener('keydown',event=>{
  const shift={ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5]}[event.key];
  if(busy||!shift)return;
  event.preventDefault();x+=shift[0];y+=shift[1];paint();
 });
 if(url)void load(url);
 return {section,select:()=>picker.click(),focus:()=>title.focus()};
}
