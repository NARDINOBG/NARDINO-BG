import {verifiedSession} from './portal-session.mjs';
import {origin,key} from './nardino-auth-config.mjs';

let photoRequest;
async function readPhoto(){
 const session=await verifiedSession();
 if(!session)return null;
 const response=await fetch(origin+'/rest/v1/nardino_card_player_profiles?select=avatar_url&user_id=eq.'+
  encodeURIComponent(session.user.id),{headers:{apikey:key,Authorization:'Bearer '+session.token}});
 if(!response.ok)return null;
 const [profile]=await response.json();
 return profile?.avatar_url?.startsWith('https://')?profile.avatar_url:null;
}

export function playerSeatPhoto(node){
 photoRequest??=readPhoto().catch(()=>null);
 void photoRequest.then(url=>{
  if(!url||!node?.isConnected)return;
  if(node.tagName==='IMG'){node.src=url;return;}
  const image=document.createElement('img');image.alt='';image.referrerPolicy='no-referrer';
  image.className='saved-seat-photo';image.onerror=()=>image.remove();image.src=url;
  node.classList.add('has-saved-photo');node.append(image);
 });
 return node;
}
