import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createPlayerSessionGuard,clearMatchingPlayerStorage,jwtSessionId,isPlayerReplacement} from '../player-session-guard.mjs';
const source=await readFile(new URL('../portal-session.mjs',import.meta.url),'utf8');
const makeStorage=()=>{const m=new Map;return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
function scopeFixture(){
 const localStorage=makeStorage(),sessionStorage=makeStorage(),calls=[];
 const navigator={locks:{request:async(name,fn)=>{calls.push(name);return fn()}}};
 const fetch=async(url,opts)=>({ok:true,status:200,json:async()=>url.includes('nardino_player_session_status')?{status:'unclaimed'}:url.includes('/token')?{access_token:'new-admin',refresh_token:'new-refresh',expires_at:Date.now()/1000+3600}:{id:opts.headers.Authorization,email_confirmed_at:'yes'}});
 const api=new Function('localStorage','sessionStorage','navigator','fetch','createPlayerSessionGuard','clearMatchingPlayerStorage','jwtSessionId','isPlayerReplacement','const origin="https://fixture.invalid",key="fixture";\n'+source.replace(/^import .*\n/gm,'').replace(/^export \{.*?\};\n/gm,'').replace(/^export /gm,'')+'\nreturn {sessionKey,adminSessionKey,storedSession,refreshStoredSession,verifiedSession,verifiedAdminSession,clearAdminUnlock,currentPlayerIdentity}')(localStorage,sessionStorage,navigator,fetch,createPlayerSessionGuard,clearMatchingPlayerStorage,jwtSessionId,isPlayerReplacement);
 return {api,localStorage,sessionStorage,calls};
}
test('normal retained independently of admin and other tabs',async()=>{
 const {api,localStorage,sessionStorage}=scopeFixture();
 localStorage.setItem(api.sessionKey,JSON.stringify({access_token:'player',expires_at:Date.now()/1000+3600}));
 sessionStorage.setItem(api.adminSessionKey,JSON.stringify({access_token:'admin',expires_at:Date.now()/1000+3600}));
 assert.equal((await api.verifiedSession()).token,'player');
 assert.equal((await api.verifiedAdminSession()).token,'admin');
 sessionStorage.removeItem(api.adminSessionKey);
 assert.equal((await api.verifiedSession()).token,'player');
 assert.equal(await api.verifiedAdminSession(),null);
});
test('admin refresh uses its storage and lock, preserves player',async()=>{
 const {api,localStorage,sessionStorage,calls}=scopeFixture();
 localStorage.setItem(api.sessionKey,JSON.stringify({access_token:'player',expires_at:Date.now()/1000+3600}));
 sessionStorage.setItem(api.adminSessionKey,JSON.stringify({access_token:'admin',refresh_token:'old-refresh',expires_at:1}));
 assert.equal((await api.verifiedAdminSession()).token,'new-admin');
 assert.equal(api.storedSession().session.access_token,'player');
 assert.ok(calls.includes(api.adminSessionKey+'-refresh'));
});

test('a stale main-admin login cannot be reused by a different active player',async()=>{const {api,localStorage,sessionStorage}=scopeFixture();localStorage.setItem(api.sessionKey,JSON.stringify({access_token:'player',user:{id:'secondary'},expires_at:Date.now()/1000+3600}));sessionStorage.setItem(api.adminSessionKey,JSON.stringify({access_token:'main',expires_at:Date.now()/1000+3600}));sessionStorage.setItem('nardino-admin-unlock','main');assert.equal(await api.verifiedAdminSession(),null);assert.equal(sessionStorage.getItem(api.adminSessionKey),null);assert.equal(sessionStorage.getItem('nardino-admin-unlock'),null);assert.ok(localStorage.getItem(api.sessionKey));});
