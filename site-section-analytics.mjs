import {origin,key} from './nardino-auth-config.mjs';
// Only an allowlisted category is sent. No URL, personal ID, IP or session is stored.
export function siteSection(path,search=''){
 const name=path.split('/').at(-1)||'index.html',p=new URLSearchParams(search);
 if(p.get('admin')==='1'||/(?:^|[-])admin(?:[-.]|$)/i.test(name)||name==='offline.html')return null;
 if(name==='backgammon-board-lab.html'){
  const panel=p.get('panel');
  return {ai:'play_now',quick:'play_online',friend:'private_match',tournament:'tournament',shop:'shop'}[panel]??({ai:'play_now',online:'game_board'}[p.get('stage')]??'main_menu');
 }
 if(name==='library.html')return {articles:'articles',learning:'learning'}[p.get('section')]??'library';
 if(path.includes('/backgammon-online/')){
  if(name.includes('tournament'))return 'tournament';
  if(name==='match.html'||name==='watch.html')return 'game_board';
  if(name.includes('friendly')||name==='join-pending.html')return 'private_match';
  if(name==='play.html')return 'play_online';
 }
 return {'account.html':'account','contacts.html':'friends','news.html':'news','legal.html':'legal','feedback.html':'feedback','contact.html':'contact','shop.html':'shop','shop-showcase.html':'shop','backgammon-history.html':'match_history','backgammon.html':'main_menu','backgammon-board.html':'game_board','in-person-tournaments.html':'tournament'}[name]??null;
}
export function canCountSection(host,storage,optedOut=false){
 try{return host==='nardinobg.github.io'&&!optedOut&&storage.getItem('nardino-stat-consent-v1')==='allow';}catch{return false;}
}
const stateKey=Symbol.for('nardino.section.analytics.v1');
if(typeof window!=='undefined'&&typeof document!=='undefined'&&window.top===window&&location.hostname==='nardinobg.github.io'&&!window[stateKey]){
 window[stateKey]=true;let previous=null,pending=false,unavailable=false;
 const tick=async()=>{
  if(unavailable||pending||document.hidden||document.visibilityState!=='visible'||document.documentElement.hasAttribute('data-nd-intro'))return;
  if(!canCountSection(location.hostname,window.localStorage,navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')){previous=null;return;}
  const category=siteSection(location.pathname,location.search);
  if(!category)return;
  const active=document.querySelector('#nardino-help-panel[open]')?'help':category;
  if(previous===active)return;previous=active;pending=true;
  try{const response=await fetch(origin+'/rest/v1/rpc/nardino_analytics_section_view',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_section:active}),signal:AbortSignal.timeout(7000)});if(response.status===404)unavailable=true;}catch{}finally{pending=false;}
 };
 const updateDisclosure=()=>{
  const p=document.querySelector('#nd-analytics-privacy p');if(!p||p.dataset.sectionDisclosure)return;
  p.dataset.sectionDisclosure='true';
  p.textContent+=' '+(document.documentElement.lang==='fa'?'نام کلی بخش‌های بازدیدشده، بدون آدرس یا شناسه شخصی، به‌صورت تجمیعی تا دو سال نگه‌داری می‌شود.':'Aggregate section counts, without URLs or personal IDs, are retained for up to two years.');
 };
 let n=0;const noticeTimer=setInterval(()=>{updateDisclosure();if(++n>=20||document.querySelector('#nd-analytics-privacy p[data-section-disclosure]'))clearInterval(noticeTimer);},250);
 setTimeout(tick,500);setInterval(tick,1000);addEventListener('popstate',tick);addEventListener('pageshow',tick);addEventListener('nardino-analytics-consent',tick);document.addEventListener('visibilitychange',tick);
}
