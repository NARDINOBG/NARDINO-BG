// Signals are only hints. Every authorization decision comes from the authenticated server.
import {origin,key} from './nardino-auth-config.mjs';
let sdkPromise;
function sdk(){
 if(window.supabase?.createClient)return Promise.resolve(window.supabase);
 return sdkPromise??=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=new URL('./vendor/supabase-js-2.57.0.js',import.meta.url).href;
  script.onload=()=>window.supabase?.createClient?resolve(window.supabase):reject(Error('Realtime unavailable'));
  script.onerror=reject;document.head.append(script);
 });
}
export function watchAdminAccess({userId,readToken,check,onChange,onUnavailable=()=>{},onVerified=()=>{},initial,interval=3000}){
 let stopped=false,busy=false,pending=false,client,channel,timer,baseline=initial===undefined?undefined:JSON.stringify(initial),ready=initial!==undefined;
 const signature=data=>JSON.stringify(data);
 async function refresh(){
  if(stopped||document.hidden)return;
  if(busy){pending=true;return;}
  busy=true;
  try{
   const token=await readToken();if(stopped)return;
   if(!token){stop();onChange(false);return;}
   const value=await check(token);if(stopped)return;
   if(value===false){stop();onChange(false);return;}
   onVerified(value);const next=signature(value);
   if(!ready){baseline=next;ready=true;}else if(next!==baseline){baseline=next;onChange(value);}
  }catch{if(!stopped)onUnavailable();}
  finally{busy=false;if(pending){pending=false;void refresh();}}
 }
 function stop(){if(stopped)return;stopped=true;clearInterval(timer);window.removeEventListener('focus',refresh);window.removeEventListener('online',refresh);window.removeEventListener('storage',refresh);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('pagehide',stop);if(channel)void client.removeChannel(channel);}
 window.addEventListener('focus',refresh);window.addEventListener('online',refresh);window.addEventListener('storage',refresh);document.addEventListener('visibilitychange',refresh);
 window.addEventListener('pagehide',stop,{once:true});timer=setInterval(()=>void refresh(),interval);
 void refresh();
 void sdk().then(async lib=>{
  if(stopped)return;
  const token=await readToken();if(!token||stopped)return;
  client=lib.createClient(origin,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},accessToken:readToken});
  await client.realtime.setAuth(token);if(stopped)return;
  channel=client.channel('nd-admin-access:'+userId).on('postgres_changes',{event:'INSERT',schema:'public',table:'nardino_admin_access_signals',filter:'user_id=eq.'+userId},()=>void refresh()).on('postgres_changes',{event:'UPDATE',schema:'public',table:'nardino_admin_access_signals',filter:'user_id=eq.'+userId},()=>void refresh()).subscribe(()=>void refresh());
 }).catch(()=>{});
 return stop;
}
