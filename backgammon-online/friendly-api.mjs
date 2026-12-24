import {origin,key} from '/NARDINO-BG/nardino-auth-config.mjs';
import {verifiedSession} from '/NARDINO-BG/portal-session.mjs';

export async function friendlySession(){
 const session=await verifiedSession();
 if(!session)return null;
 async function request(path,body){
  const response=await fetch(origin+'/rest/v1/'+path,{
   headers:{apikey:key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},
   method:body===undefined?'GET':'POST',
   body:body===undefined?undefined:JSON.stringify(body)
  });
  const content=await response.text();
  const value=content?JSON.parse(content):null;
  if(!response.ok)throw new Error(value?.message||'The room service is unavailable.');
  return value;
 }
 return {user:session.user,request,rpc:(name,body)=>request('rpc/nardino_friendly_'+name,body)};
}
export const invitationURL=(id)=>'/backgammon-online/friendly-invitations.html?booking='+encodeURIComponent(id);
