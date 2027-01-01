import {isAdminRoute} from './admin-back.mjs?v=2';
const prefix=location.pathname.startsWith('/NARDINO-BG/')?'/NARDINO-BG/':'/';
const key='nardino-logical-back-v1';
const menuRoutes=new Set(['index.html','board-preview-menu.html','backgammon.html','backgammon-board-lab.html']);
const interiorRoutes=new Set(['account.html','contacts.html','contact.html','feedback.html','legal.html','library.html','news.html','backgammon-history.html']);
function route(value){
 if(!value)return null;
 try{
  const u=new URL(value,location.href);
  if(u.origin!==location.origin)return null;
  const page=u.pathname.replace(/^\/(?:NARDINO-BG\/)?/,'')||'index.html';
  if(!menuRoutes.has(page)&&!interiorRoutes.has(page))return null;
  const name=menuRoutes.has(page)&&page!=='backgammon.html'?'backgammon-board-lab.html':page;
  const out=new URL(prefix+name,location.origin);
  if(name==='backgammon-board-lab.html'){
   out.searchParams.set('entry','1');out.searchParams.set('menu','1');
   const panel=u.searchParams.get('panel');if(['ai','friend'].includes(panel))out.searchParams.set('panel',panel);
  }else if(name==='backgammon.html')out.searchParams.set('menu','1');
  const safeKeys=name==='library.html'?['section','group','lang']:name==='news.html'?['category','lang']:name==='contacts.html'?['view','lang']:['lang'];
  for(const k of safeKeys){const v=u.searchParams.get(k);if(v&&/^[a-zA-Z0-9_-]{1,40}$/.test(v))out.searchParams.set(k,v);}
  return out;
 }catch{return null;}
}
const current=route(location.href),ref=route(document.referrer);
const previousEntry=(()=>{try{return JSON.parse(sessionStorage.getItem(key)||'null');}catch{return null;}})();
const storedTrail=(Array.isArray(previousEntry?.trail)?previousEntry.trail:[]).map(route).filter(Boolean).slice(-12);
const refIsParent=ref&&ref.pathname!==current?.pathname;
let trail=[];
if(previousEntry?.returningTo===current?.pathname)trail=storedTrail;
else if(refIsParent)trail=previousEntry?.path===ref.pathname?[...storedTrail,ref].slice(-12):[ref];
else if(previousEntry?.path===current?.pathname)trail=storedTrail;
else if(current?.pathname.endsWith('/account.html')){
 const explicit=route(new URL(location.href).searchParams.get('return'));
 if(explicit&&explicit.pathname!==current.pathname)trail=[explicit];
}
const save=(path,items,returningTo=null)=>{
 try{sessionStorage.setItem(key,JSON.stringify({path,trail:items.map(item=>item.href),returningTo}));}catch{}
};
if(current&&!isAdminRoute())save(current.pathname,trail);
document.addEventListener('nardino:back',event=>{
 if(!current||event.defaultPrevented||isAdminRoute())return;
 const inPerson=current.pathname.endsWith('/news.html')&&current.searchParams.get('category')==='in_person';
 const fallback=route(inPerson?prefix+'backgammon.html':prefix+'backgammon-board-lab.html');
 const parent=trail.pop()??fallback;
 if(!parent.searchParams.has('lang')&&current.searchParams.has('lang'))parent.searchParams.set('lang',current.searchParams.get('lang'));
 save(parent.pathname,trail,parent.pathname);
 event.preventDefault();location.replace(parent.href);
});
