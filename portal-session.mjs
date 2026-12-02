import {origin,key} from './nardino-auth-config.mjs';
export const sessionKey='nardino-staging-account';

async function request(path,token,body){
 const headers={apikey:key};
 if(token)headers.Authorization='Bearer '+token;
 if(body)headers['Content-Type']='application/json';
 return fetch(origin+path,{headers,method:body?'POST':'GET',body:body&&JSON.stringify(body)});
}
export async function verifiedSession(){
 const storage=localStorage.getItem(sessionKey)?localStorage:sessionStorage;
 let session;
 try{session=JSON.parse(storage.getItem(sessionKey));}catch{return null;}
 if(!session?.access_token)return null;
 if(session.expires_at<=Date.now()/1000+30&&session.refresh_token){
  const refresh=await request('/auth/v1/token?grant_type=refresh_token',null,{refresh_token:session.refresh_token});
  if(!refresh.ok)return null;
  session=await refresh.json();
  storage.setItem(sessionKey,JSON.stringify(session));
 }
 const response=await request('/auth/v1/user',session.access_token);
 if(!response.ok)return null;
 const user=await response.json();
 return user.email_confirmed_at&&!user.is_anonymous?{user,token:session.access_token,session}:null;
}
export async function verifiedUser(){
 return (await verifiedSession())?.user??null;
}
export async function sendSupport(category,subject,message){
 const session=await verifiedSession();
 if(!session)return false;
 const response=await request('/rest/v1/nardino_support_messages',session.token,{category,subject,message});
 if(!response.ok)throw new Error('Support message could not be sent.');
 return true;
}
export function accountURL(destination){
 return '/account.html?return='+encodeURIComponent(destination);
}
export const contactsKey=id=>'nardino-invite-contacts:'+id;
