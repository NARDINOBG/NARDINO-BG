/* Document-scoped presence protocol. No persistent identity or account settings. */
(function(root){
'use strict';
const missing=error=>error?.code==='PGRST202'||error?.code==='42883';
const newDeviceId=()=>{
 const c=root.crypto;
 if(typeof c?.randomUUID==='function')return c.randomUUID();
 if(typeof c?.getRandomValues!=='function')return null;
 const b=c.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
};
function create(roomId,device=newDeviceId()){
 let seq=0,generation=0,mode=device?'unknown':'unsupported',fast=true;
 const stale=()=>({stale:true});
 function invalidate(){generation++;}
 function ticket(){return {generation,seq:++seq};}
 const current=t=>generation===t.generation&&seq===t.seq;
 async function transmit(call,{background=false,departed=false,opening=false,keepalive=false}={}){
  const t=ticket();
  if(mode==='unsupported')return {data:null,error:{code:'DEVICE_ID_UNAVAILABLE'}};
  const legacyArgs={p_room_id:roomId,p_background:background,p_departed:departed};
  const args=force=>({...legacyArgs,p_device:device,p_seq:t.seq,p_opening:opening,p_force_authoritative:force});
  if(mode!=='legacy'){
   const reply=await call('nardino_web_match_presence_v4',args(false));
   if(!current(t))return stale();
   if(!missing(reply.error)){
    if(reply.error)return reply;
    mode='v4';
    if(reply.data?.staleDeviceEvent)return stale();
    if(reply.data?.retryAuthoritative&&!departed&&!keepalive){
     const retry=ticket(),retryReply=await call('nardino_web_match_presence_v4',{...args(true),p_seq:retry.seq});
     if(!current(retry)||retryReply.data?.staleDeviceEvent)return stale();
     return retryReply;
    }
    return reply;
   }
   // Fallback is permitted only after a confirmed undefined-function error.
   mode='legacy';
  }
  let method=keepalive||departed||!fast?'nardino_web_match_presence_v2':opening?'nardino_web_opening_presence_preview':'nardino_web_match_presence_v3_preview';
  let reply=await call(method,legacyArgs);
  if(!current(t))return stale();
  if(method==='nardino_web_opening_presence_preview'&&missing(reply.error)){
   method='nardino_web_match_presence_v3_preview';reply=await call(method,legacyArgs);
   if(!current(t))return stale();
  }
  if(method!=='nardino_web_match_presence_v2'&&missing(reply.error)){
   fast=false;reply=await call('nardino_web_match_presence_v2',legacyArgs);
  }else if(reply.data?.retryAuthoritative&&!departed&&!keepalive){
   reply=await call('nardino_web_match_presence_v2',legacyArgs);
  }
  return current(t)?reply:stale();
 }
 return {transmit,invalidate,mode:()=>mode,fast:()=>mode!=='legacy'||fast};
}
root.NardinoDevicePresence=Object.freeze({create,missing});
})(globalThis);
