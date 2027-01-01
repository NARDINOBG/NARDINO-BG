import {origin,key} from '/NARDINO-BG/nardino-auth-config.mjs';
import {verifiedSession} from '/NARDINO-BG/portal-session.mjs?v=admin-identity-790';

export async function friendlySession(){
 const session=await verifiedSession();
 if(!session)return null;
 async function request(path,body,{signal}={}){
  const response=await fetch(origin+'/rest/v1/'+path,{
   signal,
   headers:{apikey:key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},
   method:body===undefined?'GET':'POST',
   body:body===undefined?undefined:JSON.stringify(body)
  });
  const content=await response.text();
  const value=content?JSON.parse(content):null;
  if(!response.ok){
   const error=new Error(value?.message||'The room service is unavailable.');
   if(error.message==='NARDINO_PRIVATE_INVITE_COOLDOWN'&&/^\d{1,3}$/.test(String(value?.details||''))){
    const seconds=Number(value.details);if(seconds>=1&&seconds<=900)error.retryAfterSeconds=seconds;
   }
   throw error;
  }
  return value;
 }
 return {user:session.user,request,rpc:(name,body)=>request('rpc/nardino_friendly_'+name,body)};
}
export const invitationURL=(id)=>'/board-preview-menu.html?menu=1&gameInvite='+encodeURIComponent(id);
