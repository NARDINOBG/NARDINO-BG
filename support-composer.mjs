import {origin,key} from './nardino-auth-config.mjs';
import {accountURL,verifiedSession} from './portal-session.mjs';
import {supportTopics,supportText,supportLocale,validSupportTopic,validSupportMessage,supportHasPrivateText,safeSupportContext,isSupportStaging} from './support-categories.mjs?v=1';
const n=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
const b=(text,run)=>{const x=n('button',text);x.type='button';x.onclick=run;return x;};
const CSS=new URL('./support-composer.css?v=1',import.meta.url).href;
function style(){if(!document.querySelector('link[data-support-composer]')){const link=n('link');link.rel='stylesheet';link.href=CSS;link.dataset.supportComposer='';document.head.append(link);}}
export const MAX_SUPPORT_ATTACHMENT=262144;
const bytesToBase64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
async function jpeg(canvas){
 let surface=canvas;
 for(const [scale,quality] of [[1,.8],[1,.65],[.8,.72],[.65,.65],[.48,.55],[.35,.5]]){
  if(scale!==1){surface=n('canvas');surface.width=Math.max(1,Math.round(canvas.width*scale));surface.height=Math.max(1,Math.round(canvas.height*scale));const c=surface.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,surface.width,surface.height);c.drawImage(canvas,0,0,surface.width,surface.height);}
  const blob=await new Promise((resolve,reject)=>surface.toBlob(v=>v?resolve(v):reject(Error('Image encode failed')),'image/jpeg',quality));
  if(blob.size<=MAX_SUPPORT_ATTACHMENT)return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
 }
 throw Error('Image exceeds attachment limit');
}
async function decodePhoto(file){
 if(typeof createImageBitmap==='function')try{return await createImageBitmap(file,{imageOrientation:'from-image'});}catch{}
 const url=URL.createObjectURL(file);
 try{return await new Promise((resolve,reject)=>{const img=new Image(),timer=setTimeout(()=>reject(Error('Image decode timeout')),12000);img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);reject(Error('Image decode failed'));};img.src=url;});}finally{URL.revokeObjectURL(url);}
}
export async function submitCategorizedSupport(payload,{verify=verifiedSession,request=fetch,url=new URL(location.href)}={}){
 if(!isSupportStaging(url)||!validSupportTopic(payload?.p_type,payload?.p_topic)||!validSupportMessage(payload?.p_message))throw Error('Invalid support message');
 const account=await verify();if(!account)return {state:'signin'};
 const response=await request(origin+'/rest/v1/rpc/nardino_support_submit_stage',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+account.token,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(30000)});
 if(!response.ok){const failure=await response.json().catch(()=>({}));if(failure.code==='P0001')return{state:'quota'};if(response.status===401||response.status===403)return{state:'signin'};throw Error('Support submission failed');}
 const result=await response.json();
 if(result!==payload.p_id)throw Error('Support submission not confirmed');
 return {state:'sent',id:result};
}
export function renderCategorizedSupport(root,{context=()=> 'contact',previewOnly=false,onLayout=()=>{}}={}){
 style();let mode=null,topic='',busy=false,photoBusy=false,bitmap=null,strokes=[],active=false,photoLoad=0,attempt=null,draftSeed='';
 const tx=k=>supportText(supportLocale(),k);
 const box=n('section','','support-composer');root.replaceChildren(box);
 const top=n('div','','support-choices'),report=b('',()=>chooseMode('report')),suggestion=b('',()=>chooseMode('suggestion'));top.append(report,suggestion);
 const categoryLabel=n('label','','support-category'),categoryName=n('span'),select=n('select');select.required=true;categoryLabel.append(categoryName,select);categoryLabel.hidden=true;
 const form=n('form','','support-detail'),field=n('label'),messageName=n('span'),message=n('textarea');message.rows=4;message.maxLength=3000;message.required=true;message.dir='auto';field.append(messageName,message);
 const photo=n('section','','support-photo'),photoTitle=n('span'),photoRow=n('div','','support-photo-row'),file=n('input'),fileName=n('span'),photoNotice=n('p','','support-status'),canvas=n('canvas'),photoActions=n('div','','support-photo-actions');
 file.type='file';file.accept='image/*';file.hidden=true;const choose=b('',()=>file.click()),undo=b('',()=>{strokes.pop();redraw();}),clear=b('',()=>{strokes=[];redraw();}),remove=b('',resetPhoto);canvas.hidden=true;canvas.setAttribute('aria-label','');photoActions.hidden=true;photoActions.append(undo,clear,remove);photoRow.append(file,choose,fileName);photoNotice.setAttribute('role','status');photo.append(photoTitle,photoRow,photoNotice,canvas,photoActions);
 const send=n('button','','support-send');send.type='submit';form.append(field,photo,send);form.hidden=true;
 const status=n('p','','support-status');status.setAttribute('role','status');
 const sign=n('a');sign.target='_blank';sign.rel='noopener noreferrer';sign.href=accountURL(location.pathname);sign.hidden=true;
 box.append(top,categoryLabel,form,status,sign);
 const ctx=canvas.getContext('2d');
 function redraw(){if(!bitmap||!ctx)return;ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);ctx.strokeStyle='#ff2846';ctx.lineWidth=Math.max(4,canvas.width/170);ctx.lineCap='round';ctx.lineJoin='round';for(const stroke of strokes){if(!stroke.length)continue;ctx.beginPath();ctx.moveTo(...stroke[0]);for(const point of stroke.slice(1))ctx.lineTo(...point);if(stroke.length===1)ctx.lineTo(stroke[0][0]+1,stroke[0][1]+1);ctx.stroke();}}
 function point(e){const r=canvas.getBoundingClientRect();return[(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];}
 canvas.onpointerdown=e=>{if(busy||!bitmap)return;active=true;canvas.setPointerCapture(e.pointerId);strokes.push([point(e)]);redraw();};
 canvas.onpointermove=e=>{if(active&&!busy){strokes.at(-1).push(point(e));redraw();}};canvas.onpointerup=canvas.onpointercancel=()=>{active=false;};
 function resetPhoto(){photoLoad++;photoBusy=false;file.value='';bitmap?.close?.();bitmap=null;strokes=[];active=false;canvas.hidden=photoActions.hidden=true;photoNotice.textContent='';fileName.textContent=tx('no_photo');syncBusy();onLayout();}
 file.onchange=async()=>{const f=file.files?.[0];if(!f)return;const load=++photoLoad;bitmap?.close?.();bitmap=null;strokes=[];active=false;canvas.hidden=photoActions.hidden=true;
  const allowed=/^image\/(?:jpeg|jpg|pjpeg|png|x-png|webp|avif|heic|heif|heic-sequence|heif-sequence|gif|bmp|x-ms-bmp|tiff|x-tiff)$/.test((f.type||'').toLowerCase())||(!f.type&&/\.(?:jpe?g|png|webp|avif|heic|heif|gif|bmp|tiff?)$/i.test(f.name));
  if(f.size>24*1024*1024||!allowed){resetPhoto();photoNotice.textContent=tx('bad_photo');return;}
  photoBusy=true;syncBusy();fileName.textContent=f.name;
  try{const decoded=await decodePhoto(f);if(load!==photoLoad){decoded.close?.();return;}const w=decoded.naturalWidth||decoded.width,h=decoded.naturalHeight||decoded.height;if(!w||!h)throw Error('Empty image');bitmap=decoded;const scale=Math.min(1,1600/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));canvas.hidden=photoActions.hidden=false;redraw();photoNotice.textContent=tx('drawing');onLayout();requestAnimationFrame(()=>{if(!canvas.hidden)canvas.scrollIntoView({block:'nearest',behavior:'smooth'});});}
  catch{if(load===photoLoad){resetPhoto();photoNotice.textContent=tx('bad_photo');}}
  finally{if(load===photoLoad){photoBusy=false;syncBusy();}}
 };
 function syncBusy(){const blocked=busy||photoBusy;report.disabled=suggestion.disabled=select.disabled=message.disabled=choose.disabled=undo.disabled=clear.disabled=remove.disabled=send.disabled=blocked;}
 function options(){select.replaceChildren();const blank=n('option',tx('choose'));blank.value='';blank.disabled=true;select.append(blank);if(mode)for(const k of supportTopics[mode]){const o=n('option',tx(k));o.value=k;select.append(o);}select.value=topic;}
 function chooseMode(next){if(busy)return;mode=next;topic='';categoryLabel.hidden=false;form.hidden=true;status.textContent='';sign.hidden=true;render();select.focus();onLayout();}
 select.onchange=()=>{topic=select.value;form.hidden=!validSupportTopic(mode,topic);if(!form.hidden){if(draftSeed&&!message.value){message.value=draftSeed;draftSeed='';}message.focus();}status.textContent='';sign.hidden=true;onLayout();};
 function render(){report.textContent=tx('report');suggestion.textContent=tx('suggestion');report.setAttribute('aria-pressed',String(mode==='report'));suggestion.setAttribute('aria-pressed',String(mode==='suggestion'));categoryName.textContent=tx('choose');options();messageName.textContent=tx('message');message.placeholder=tx('message');photoTitle.textContent=tx('photo');choose.textContent=tx('choose_photo');fileName.textContent=file.files?.[0]?.name||tx('no_photo');undo.textContent=tx('undo');clear.textContent=tx('clear');remove.textContent=tx('remove');canvas.setAttribute('aria-label',tx('drawing'));send.textContent=tx('send');sign.textContent=tx('sign_in');}
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||photoBusy||!validSupportTopic(mode,topic))return;const value=message.value.trim();
  if(!validSupportMessage(value)){status.textContent=tx(supportHasPrivateText(value)?'private':'not_sent');message.focus();return;}
  if(previewOnly||!isSupportStaging(new URL(location.href))){status.textContent=tx('preview');return;}
  busy=true;syncBusy();sign.hidden=true;status.textContent=tx('sending');
  try{
   const attachment=bitmap?await jpeg(canvas):null;
   const content={p_type:mode,p_topic:topic,p_message:value,p_context:safeSupportContext(context()),p_attachment:attachment};
   const signature=JSON.stringify(content);if(!attempt||attempt.signature!==signature)attempt={signature,id:crypto.randomUUID()};
   const result=await submitCategorizedSupport({p_id:attempt.id,...content});
   if(result.state==='signin'){status.textContent=tx('sign_in_first');sign.hidden=false;}
   else if(result.state==='quota')status.textContent=tx('quota');
   else if(result.state==='sent'){message.value='';attempt=null;resetPhoto();status.textContent=tx('sent')+' · ND-'+result.id.slice(0,8).toUpperCase();}
   else status.textContent=tx('not_sent');
  }catch{status.textContent=tx('not_sent');}
  finally{busy=false;syncBusy();}
 };
 render();return {render,focus:()=>report.focus(),seed:value=>{draftSeed=String(value||'').slice(0,3000)},isBusy:()=>busy||photoBusy};
}
