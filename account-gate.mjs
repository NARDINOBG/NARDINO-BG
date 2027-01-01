import {origin,key} from './nardino-auth-config.mjs';
import {storedSession,verifiedSession,verifiedAdminSession,refreshStoredSession,clearAdminUnlock,currentPlayerIdentity,sessionKey,adminSessionKey} from './portal-session.mjs?v=admin-identity-790';

import {watchAdminAccess} from './admin-access-watch.mjs?v=790';
const root=document.documentElement;
const inPersian=()=>{
 try{return (localStorage.getItem('nardino-language')||root.lang)==='fa';}catch{return root.lang==='fa';}
};
export function signInURL(destination){
 const account=new URL('./account.html',import.meta.url);
 const requested=new URL(destination,location.href);
 if(requested.origin!==location.origin)return account;
 const sensitive=/^(?:access_token|refresh_token|token|token_hash|code|state|session|error)$/i;
 for(const key of Array.from(requested.searchParams.keys()))if(sensitive.test(key))requested.searchParams.delete(key);
 if(Array.from(new URLSearchParams(requested.hash.slice(1)).keys()).some(k=>sensitive.test(k)))requested.hash='';
 account.searchParams.set('return',requested.pathname+requested.search+requested.hash);
 if(inPersian())account.searchParams.set('lang','fa');
 return account;
}
function cover(message,{retry=false}={}){
 const render=()=>{
  if(['granted','redirecting'].includes(root.dataset.nardinoAccess))return;
  let box=document.getElementById('nd-access-cover');
  if(!box){box=document.createElement('section');box.id='nd-access-cover';box.setAttribute('role','status');
   box.style.cssText='position:fixed;inset:0;display:grid;place-content:center;text-align:center;gap:12px;padding:24px;background:#251b2b;color:#fff0cb;font:500 16px system-ui;z-index:2147483647';document.body.append(box);}
  const title=document.createElement('strong');title.textContent='NARDINO';
  const status=document.createElement('span');status.textContent=message;
  box.replaceChildren(title,status);
  if(retry){const button=document.createElement('button');button.type='button';button.textContent=inPersian()?'تلاش دوباره':'Try again';
   button.addEventListener('click',()=>location.reload());box.append(button);}
 };
 if(document.body)render();else document.addEventListener('DOMContentLoaded',render,{once:true});
}
export function boundedVerification(scope=sessionKey){
 let timer;
 return Promise.race([(scope===adminSessionKey?verifiedAdminSession():verifiedSession(scope)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('verification timeout')),8500);})]).finally(()=>clearTimeout(timer));
}
export function adminPageScope(url=location.href){
 const u=new URL(url,location.href),page=u.pathname.split('/').pop(),p=u.searchParams;
 if(page==='tournament-program-admin.html')return 'tournament';
 if(page==='admin-menus.html')return 'menus';
 if(page==='legal-admin.html')return 'legal';
 if(p.get('admin')!=='1')return null;
 if(page==='news.html')return 'news';
 if(page==='shop.html')return 'shop';
 if(page==='library.html')return p.get('section')==='articles'?'articles':p.get('section')==='learning'?'learning':null;
 return null;
}
async function readAdminScope(token){
 const response=await fetch(origin+'/rest/v1/rpc/nardino_admin_scope_snapshot',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',cache:'no-store'});
 if(response.status===401||response.status===403)return false;
 const data=await response.json().catch(()=>null);
 if(!response.ok||!Array.isArray(data?.sections))throw Error('Admin authorization unavailable');
 if(data.main_admin!==true&&data.ready!==true)return false;
 return {main_admin:data.main_admin===true,ready:data.ready===true,sections:[...data.sections].sort()};
}
export async function permittedAdminPage(destination,session){
 const data=await readAdminScope(session.token);
 if(!data)return false;
 const section=adminPageScope(destination);
 const allowed=data.main_admin===true||(data.ready===true&&(!section||data.sections.includes(section)));
 if(allowed&&section&&new URL(destination,location.href).href===location.href){if(!root.dataset.nardinoAccess)root.dataset.nardinoAccess='granted';watchAdminPage(session,data);}
 return allowed;
}
function closeAdmin(){
 root.dataset.nardinoAccess='redirecting';clearAdminUnlock();location.replace(new URL('./account.html',import.meta.url).href);
}
let adminWatcher=null;
function watchAdminPage(verified,scope){
 if(adminWatcher)return;
 const initialPlayer=currentPlayerIdentity();
 adminWatcher=watchAdminAccess({userId:verified.user.id,initial:scope,
  readToken:async()=>{const player=currentPlayerIdentity();if((initialPlayer&&player!==initialPlayer)||(player&&player!==verified.user.id))return null;const saved=await refreshStoredSession(null,adminSessionKey);return saved?.access_token||null;},
  check:readAdminScope,
  onChange:value=>{root.dataset.nardinoAccess='redirecting';if(!value)return closeAdmin();location.replace(new URL('./admin.html',import.meta.url).href);},
  onUnavailable:()=>{if(root.dataset.nardinoAccess==='granted'){root.dataset.nardinoAccess='checking';cover(inPersian()?'در حال بررسی دسترسی مدیریت…':'Checking administrator access…');}},
  onVerified:()=>{if(root.dataset.nardinoAccess==='checking'){root.dataset.nardinoAccess='granted';document.getElementById('nd-access-cover')?.remove();}}
 });
}
let access;
export function requireAccount(destination=location.href,scope=sessionKey){
 return access??=(async()=>{
  root.dataset.nardinoAccess='checking';
  const redirect=()=>{
   root.dataset.nardinoAccess='redirecting';
   const url=signInURL(destination);if(scope===adminSessionKey)url.searchParams.set('admin','1');location.replace(url.href);return false;
  };
  if(!storedSession(scope))return redirect();
  const fa=inPersian();cover(fa?'در حال بررسی حساب…':'Checking your account…');
  try{
   const verified=await boundedVerification(scope);
   if(!verified)return redirect();
   if(scope===adminSessionKey){
    const current=await readAdminScope(verified.token);
    if(!current){closeAdmin();return false;}
    const required=adminPageScope(destination);
    if(required&&!current.main_admin&&!current.sections.includes(required)){
     root.dataset.nardinoAccess='redirecting';location.replace(new URL('./admin.html',import.meta.url).href);return false;
    }
    watchAdminPage(verified,current);
   }
   root.dataset.nardinoAccess='granted';
   document.getElementById('nd-access-cover')?.remove();
   const bounced=()=>{if(!storedSession(scope))redirect();};
   window.addEventListener('pageshow',bounced);
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)bounced();});
   return true;
  }catch{
   root.dataset.nardinoAccess='offline';
   cover(fa?'بررسی ورود ممکن نشد. اینترنت رو چک کن.':'Couldn’t verify your sign-in. Check your connection.',{retry:true});
   return false;
  }
 })();
}
export function documentScope(url=location.href,gateAdmin=false){
 const u=new URL(url),page=u.pathname.split('/').pop(),p=u.searchParams;
 if(page==='tournament-program-admin.html'&&p.get('delegate')==='1')return sessionKey;
 const admin=gateAdmin||['admin.html','admin-menus.html','legal-admin.html','tournament-program-admin.html'].includes(page)||(['library.html','news.html','shop.html'].includes(page)&&p.get('admin')==='1');
 return admin?adminSessionKey:sessionKey;
}
const gateParams=new URL(import.meta.url).searchParams;if(gateParams.has('document'))void requireAccount(location.href,documentScope(location.href,gateParams.has('admin')));
