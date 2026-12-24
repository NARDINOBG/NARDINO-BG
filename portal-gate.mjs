import {accountURL,verifiedUser} from './portal-session.mjs';
async function verifyAccess(){
 document.documentElement.dataset.access='pending';
 try{
  const user=await verifiedUser();
  if(user)document.documentElement.dataset.access='allowed';
  else location.replace(accountURL(location.pathname+location.search+location.hash));
 }catch{
  document.documentElement.dataset.access='error';
 }
}
addEventListener('pageshow',event=>{if(event.persisted)verifyAccess();});
await verifyAccess();
