// Route-aware logical Back. Used by the real floating toolbar AND header/editor Back.
const backWords={en:'Back',fa:'بازگشت',ar:'رجوع',tr:'Geri',de:'Zurück',fr:'Retour',es:'Atrás',it:'Indietro',ru:'Назад',zh:'返回',pt:'Voltar'};
export function isAdminRoute(loc=location){
 const u=new URL(loc.href),page=u.pathname.split('/').pop();
 return ['admin.html','admin-menus.html','legal-admin.html','tournament-program-admin.html'].includes(page)||(['library.html','news.html','shop.html'].includes(page)&&u.searchParams.get('admin')==='1');
}
const dashboardHashes=new Set(['admin-analytics','messages','ratings','editor','administrators']);
export function adminDashboardSection(loc=location){const hash=new URL(loc.href).hash.slice(1);return dashboardHashes.has(hash)?hash:'home';}
export function adminBackLabel(lang=document.documentElement.lang){return backWords[lang]??backWords.en;}
export function adminBackURL(loc=location,preferredLang){
 const u=new URL(loc.href),p=u.searchParams,lang=preferredLang||p.get('lang')||globalThis.document?.documentElement.lang||'en';
 const prefix=u.pathname.startsWith('/NARDINO-BG/')?'/NARDINO-BG/':'/';
 const page=u.pathname.split('/').pop();const q=new URLSearchParams({lang});
 if(page==='admin.html')return prefix+(adminDashboardSection(loc)==='home'?'account.html?':'admin.html?')+q;
 if(page==='tournament-program-admin.html')return prefix+'admin.html?'+q;
 if(page==='library.html'&&p.get('section')==='learning'&&p.get('format')){
  q.set('section','learning');q.set('group','backgammon');q.set('admin','1');return prefix+'library.html?'+q;
 }
 return prefix+'admin.html?'+q+'#editor';
}
let installed=false;
export function installAdminBack(label=adminBackLabel()){
 if(!isAdminRoute())return;
 for(const link of document.querySelectorAll('.portal-home,.bg-back,[data-admin-back]')){link.href=adminBackURL();link.textContent=label;link.removeAttribute('data-fa');link.removeAttribute('data-en');link.dataset.adminBack='1';}
 if(installed)return;installed=true;
 if(new URL(location.href).pathname.endsWith('/admin.html'))window.addEventListener('hashchange',()=>installAdminBack(label));
 document.addEventListener('nardino:back',e=>{e.preventDefault();e.stopImmediatePropagation();location.assign(adminBackURL());},{capture:true});
 document.addEventListener('click',e=>{
  const target=e.target instanceof Element?e.target.closest('[data-admin-back],.site-back-button,.portal-home,.bg-back'):null;
  if(!target||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();e.stopImmediatePropagation();location.assign(adminBackURL());
 },{capture:true});
}
