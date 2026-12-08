import {verifiedSession,sessionKey} from './portal-session.mjs';
import {friendRPC} from './player-friends.mjs';

let completedAt=0,account=null,pending;
export function reportSitePresence(session){
 if(!session||document.hidden)return Promise.resolve();
 const user=session.user.id;
 if(account===user&&pending)return pending;
 if(account===user&&Date.now()-completedAt<8000)return Promise.resolve();
 account=user;completedAt=0;
 const request=friendRPC(session,'nardino_site_heartbeat').then(()=>{
  if(account===user)completedAt=Date.now();
 }).finally(()=>{if(pending===request)pending=null;});
 pending=request;
 return request;
}

let checking=false;
async function check(){
 if(checking||document.hidden||!(localStorage.getItem(sessionKey)||sessionStorage.getItem(sessionKey)))return;
 checking=true;
 try{await reportSitePresence(await verifiedSession());}
 catch{}
 finally{checking=false;}
}
addEventListener('focus',check);
addEventListener('pageshow',check);
addEventListener('storage',event=>{if(event.key===sessionKey)void check();});
document.addEventListener('visibilitychange',check);
setInterval(check,10000);
void check();
