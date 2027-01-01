// Explicit editor hierarchy; never return to a stale menu trail.
export function adminBackURL(loc=location){
 const u=new URL(loc.href),p=u.searchParams,lang=document.documentElement.lang||p.get('lang')||'en';
 const page=u.pathname.split('/').pop();const q=new URLSearchParams({lang});
 if(page==='admin.html')return './account.html?'+q;
 if(page==='library.html'&&p.get('section')==='learning'&&p.get('format')){
  q.set('section','learning');q.set('group','backgammon');q.set('admin','1');return './library.html?'+q;
 }
 return './admin.html?'+q+'#editor';
}
export function installAdminBack(label='Back'){
 const link=document.querySelector('.portal-home');if(link){link.href=adminBackURL();link.textContent=label;link.removeAttribute('data-fa');link.removeAttribute('data-en');}
 document.addEventListener('nardino:back',e=>{e.preventDefault();e.stopImmediatePropagation();location.assign(adminBackURL());},{capture:true});
}
