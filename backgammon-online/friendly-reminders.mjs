import {friendlySession,invitationURL} from './friendly-api.mjs';
import {sessionKey} from '../portal-session.mjs';
const appBase=new URL('../',import.meta.url);
let api,running=false;
async function check(){
 if(document.hidden||running)return;
 if(!(localStorage.getItem(sessionKey)||sessionStorage.getItem(sessionKey)))return;
 running=true;
 try{
  api??=await friendlySession();
  if(!api)return;
  const items=await api.rpc('invitations',{p_booking:null});
  const updates=[];
  for(const item of items){
   if(item.expired||item.finished||item.room)continue;
   const type=item.reminder?'reminder':item.role!=='host'?'invitation':null;
   if(!type||(type==='invitation'&&document.body.dataset.friendlyInvitations==='bell'))continue;
   const key='friendly-'+type+':'+api.user.id+':'+item.id;
   if(localStorage.getItem(key))continue;
   if(type==='reminder')localStorage.setItem('friendly-invitation:'+api.user.id+':'+item.id,'1');
   updates.push({item,type,key});
  }
  if(!updates.length)return;
  const alert=document.createElement('aside');alert.className='friendly-reminders';alert.setAttribute('role','status');
  const fa=document.documentElement.lang==='fa';
  for(const {item,type,key} of updates.slice(0,5)){
   localStorage.setItem(key,'1');
   const link=document.createElement('a');link.href=new URL(invitationURL(item.id).replace(/^\/+/,''),appBase).href;
   const intro=type==='reminder'?(fa?'تا سه دقیقه دیگر · ':'Starts in up to 3 minutes · '):(fa?'دعوت‌نامهٔ جدید · ':'New invitation · ');
   link.textContent=intro+item.host+' / '+item.opponent;
   alert.append(link);
  }
  const close=document.createElement('button');close.textContent=fa?'بستن':'Close';
  close.onclick=()=>alert.remove();alert.append(close);document.body.append(alert);
  setTimeout(()=>alert.remove(),15000);
 }catch{api=null;}finally{running=false;}
}
void check();
setInterval(check,12000);
document.addEventListener('visibilitychange',check);
addEventListener('focus',check);
