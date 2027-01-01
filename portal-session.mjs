import {origin,key} from './nardino-auth-config.mjs';
import './site-analytics.mjs?v=admin-analytics-test-v2';
export const sessionKey='nardino-staging-account';
export const adminSessionKey=sessionKey+'-admin';

async function request(path,token,body){
 const headers={apikey:key};
 if(token)headers.Authorization='Bearer '+token;
 if(body)headers['Content-Type']='application/json';
 return fetch(origin+path,{headers,method:body?'POST':'GET',body:body&&JSON.stringify(body)});
}
export function sessionExpiry(session){
 const expiry=Number(session?.expires_at);
 if(Number.isFinite(expiry)&&expiry>0)return expiry;
 try{
  const payload=session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
  return Number(JSON.parse(atob(payload)).exp)||0;
 }catch{return 0;}
}
export function storedSession(scope=sessionKey){
 for(const storage of scope===adminSessionKey?[sessionStorage]:[localStorage,sessionStorage]){
  try{
   const raw=storage.getItem(scope);
   const session=JSON.parse(raw);
   if(session?.access_token)return {storage,raw,session};
  }catch{}
 }
 return null;
}
export async function refreshStoredSession(expiredToken=null,scope=sessionKey){
 const renew=async()=>{
  const saved=storedSession(scope);
  if(!saved)return null;
  const {storage,raw,session}=saved;
  const force=expiredToken===session.access_token;
  if(!force&&sessionExpiry(session)>Date.now()/1000+30)return session;
  if(!session.refresh_token)return null;
  const response=await request('/auth/v1/token?grant_type=refresh_token',null,{refresh_token:session.refresh_token});
  if(!response.ok){
   const latest=storedSession(scope);
   if(latest?.raw!==raw)return latest?.session??null;
   if(response.status===400||response.status===401||response.status===403)return null;
   throw new Error('Account session could not be renewed');
  }
  const next=await response.json();
  if(!next?.access_token)throw new Error('Account renewal did not return a session');
  if(storage.getItem(scope)!==raw)return storedSession(scope)?.session??null;
  const expiresAt=sessionExpiry(next)||Math.floor(Date.now()/1000)+Number(next.expires_in||0);
  storage.setItem(scope,JSON.stringify({...session,...next,expires_at:expiresAt}));
  return storedSession(scope)?.session??null;
 };
 return navigator.locks?.request?navigator.locks.request(scope+'-refresh',renew):renew();
}
const verification=new Map();
export function verifiedSession(scope=sessionKey){
 if(!verification.has(scope))verification.set(scope,readVerifiedSession(scope).finally(()=>verification.delete(scope)));
 return verification.get(scope);
}
export const verifiedAdminSession=()=>verifiedSession(adminSessionKey);
async function readVerifiedSession(scope){
 let session=await refreshStoredSession(null,scope);
 if(!session)return null;
 let response=await request('/auth/v1/user',session.access_token);
 if(response.status===401){
  session=await refreshStoredSession(session.access_token,scope);
  if(!session)return null;
  response=await request('/auth/v1/user',session.access_token);
 }
 if(response.status===401||response.status===403)return null;
 if(!response.ok)throw new Error('Account session could not be verified');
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
 return '/NARDINO-BG/account.html?return='+encodeURIComponent(destination);
}
export const contactsKey=id=>'nardino-invite-contacts:'+id;
