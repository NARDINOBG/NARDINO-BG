// NARDINO player-session arbitration. No global Supabase logout and no admin token access.
export function jwtSessionId(token){
 try{const raw=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');const sid=JSON.parse(atob(raw)).session_id;return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(sid||'')?sid:null;}catch{return null;}
}
export const isPlayerReplacement=error=>String(error?.message||error||'').includes('NARDINO_PLAYER_SESSION_REPLACED');
const missing=x=>x?.code==='PGRST202'||x?.code==='42883';
export function createPlayerSessionGuard({rpc,clear=()=>{},onReplace=()=>{},now=()=>Date.now()}){
 let cached=null,inflight=null;
 const replaced=token=>{if(clear(token)!==false)onReplace(token);return false;};
 async function claim(token){
  const reply=await rpc('nardino_player_session_claim',token);
  if(missing(reply.error)){cached={token,until:now()+10000};return true;} // migration not enabled yet
  if(reply.error)throw Error(reply.error.message||'Could not claim player session');
  if(reply.data?.status==='replaced')return replaced(token);
  if(reply.data?.status!=='active')return false;
  cached={token,until:now()+10000};return true;
 }
 async function check(token,{force=false,claimUnclaimed=false}={}){
  if(!token)return false;
  if(!force&&cached?.token===token&&now()<cached.until)return true;
  if(inflight?.token===token)return inflight.promise;
  const marker={token};
  marker.promise=(async()=>{
   const reply=await rpc('nardino_player_session_status',token);
   if(missing(reply.error)){cached={token,until:now()+10000};return true;}
   if(reply.error)throw Error(reply.error.message||'Could not verify player session');
   if(reply.data?.status==='replaced')return replaced(token);
   if(reply.data?.status==='unclaimed'&&claimUnclaimed)return claim(token);
   if(!['active','unclaimed'].includes(reply.data?.status))return false;
   cached={token,until:now()+10000};return true;
  })().finally(()=>{if(inflight===marker)inflight=null;});
  inflight=marker;return marker.promise;
 }
 return {claim,check,replaced};
}
export function clearMatchingPlayerStorage(token,storages,sessionKey='nardino-staging-account'){
 const sid=jwtSessionId(token);let removed=false;
 for(const storage of storages)try{
  const keys=[sessionKey,...Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>k==='nardino_staging_lobby_auth_v70'||k?.startsWith('nardino_staging_lobby_auth_v70:'))];
  for(const k of new Set(keys)){const raw=storage.getItem(k);if(!raw)continue;const s=JSON.parse(raw);if(s?.access_token&&(s.access_token===token||sid&&jwtSessionId(s.access_token)===sid)){storage.removeItem(k);removed=true;}}
 }catch{}
 return removed;
}
