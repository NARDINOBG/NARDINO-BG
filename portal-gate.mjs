import {accountURL,verifiedUser} from './portal-session.mjs';
async function verifyAccess(){
 // Temporary guest practice on the owner-only test site. Remove before opening access to the public.
 const params=new URLSearchParams(location.search);
 const daily=location.pathname==='/NARDINO-BG/backgammon-board.html'&&params.has('computer')&&params.get('daily')==='1';
 if(daily||location.origin==='https://nardino-hokm-test.pointysnow65.chatgpt.site'){
  document.documentElement.dataset.access='allowed';
  return;
 }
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
