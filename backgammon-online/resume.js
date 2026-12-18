(() => {
 const key='nardino-active-backgammon';
 const idMatch=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
 const read=()=>{try{
  const value=JSON.parse(localStorage.getItem(key));
  return idMatch.test(value?.room||'')&&typeof value.path==='string'?value:null;
 }catch{return null}};
 const write=value=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
 const script=document.currentScript,base=new URL('../',script.src);
 const boardPath=base.pathname+'backgammon-online/match.html';
 function roomFor(url){
  if(url.origin!==location.origin)return null;
  if(base.pathname!=='/'&&/^\/(backgammon-online\/match\.html|backgammon-board\.html)$/.test(url.pathname))url.pathname=base.pathname+url.pathname.slice(1);
  if(url.pathname===boardPath)return url.searchParams.get('room');
  if(url.pathname===base.pathname+'backgammon-board.html'&&/^[012]$/.test(url.searchParams.get('computer')||''))return url.searchParams.get('computerMatch');
  return null;
 }
 const routeFor=saved=>{try{
  const url=new URL(saved.path,location.origin);
  return roomFor(url)===saved.room?url:null;
 }catch{return null}};
 const releaseTab=room=>{try{localStorage.removeItem('nardino_match_tab:'+room)}catch{}};
 window.nardinoMatchResume={
  current:read,
  remember(url,userId){
   const route=new URL(url,location.href),room=roomFor(route);
   if(!idMatch.test(room||''))return;
   try{sessionStorage.removeItem('nardino-resume-dismissed')}catch{}
   write({room,path:route.pathname+route.search,userId:userId||null,mode:'board'});
  },
  leave(room){
   const saved=read();
   if(saved?.room!==room)return;
   if(saved.mode!=='menu')write({...saved,mode:'menu',leftAt:Date.now()});
   releaseTab(room);
   try{sessionStorage.setItem('nardino-resume-dismissed',room)}catch{}
  },
  clear(room){try{if(read()?.room===room)localStorage.removeItem(key)}catch{}}
 };
 if(!script.hasAttribute('data-restore-match'))return;
 const home=new URL(location.href);
 // Explicit navigation into the menu never auto-enters a game.
 const browserBack=performance.getEntriesByType('navigation')[0]?.type==='back_forward';
 const intentionalEntry=home.searchParams.get('menu')==='1'||browserBack;
 let link,labels,checking=false,again=false,validated=null;
 function render(){
  if(!link)return;
  const saved=read(),route=saved&&routeFor(saved);
  if(!validated||saved?.room!==validated.room||!route){link.hidden=true;return}
  const fa=document.documentElement.lang==='fa';
  link.href=route.href;
  labels[0].textContent=validated.finished?(fa?'نتیجهٔ بازی تخته‌نرد':'Backgammon match result'):(fa?'برگشت به بازی تخته‌نرد':'Resume Backgammon');
  const seconds=Math.max(0,Math.ceil(((saved.leftAt||0)+180000-Date.now())/1000));
  labels[1].textContent=validated.finished?'':saved.mode==='menu'&&saved.leftAt&&seconds
   ?(fa?'فرصت تقریبی اتصال مجدد: ':'Approx. reconnect window: ')+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
   :(fa?'بازی هنوز فعاله':'Match still active');
  link.hidden=false;
 }
 async function check(){
  if(!link||document.hidden||navigator.onLine===false)return;
  if(checking){again=true;return}
  const saved=read(),route=saved&&routeFor(saved);
  if(saved&&!route){validated=null;render();return}
  if(route&&route.pathname!==boardPath){
   let dismissed=false;
   try{dismissed=sessionStorage.getItem('nardino-resume-dismissed')===saved.room}catch{}
   if(!intentionalEntry&&!dismissed&&saved.mode!=='menu')location.replace(route.href);
   return;
  }
  checking=true;
  try{
   const {verifiedSession}=await import(new URL('portal-session.mjs',base));
   const {origin,key:anon}=await import(new URL('nardino-auth-config.mjs',base));
   const auth=await verifiedSession();
   if(!auth||saved?.userId&&saved.userId!==auth.user.id){validated=null;render();return}
   const query=new URLSearchParams({select:'id,host_id,guest_id,status',limit:'1'});
   if(saved)query.set('id','eq.'+saved.room);
   else{
    if(!idMatch.test(auth.user.id))return;
    query.set('or','(host_id.eq.'+auth.user.id+',guest_id.eq.'+auth.user.id+')');
    query.set('status','eq.active');
    query.set('guest_id','not.is.null');
   }
   const response=await fetch(origin+'/rest/v1/nardino_lobby_rooms?'+query,{headers:{apikey:anon,Authorization:'Bearer '+auth.token},cache:'no-store'});
   if(!response.ok)return;
   const [room]=await response.json(),current=read();
   if(current?.room!==saved?.room)return;
   if(!saved){
    if(room?.status==='active'&&idMatch.test(room.id)&&[room.host_id,room.guest_id].includes(auth.user.id)){
     const match=new URL(boardPath,location.origin);
     match.searchParams.set('room',room.id);
     // A server-only recovery cannot tell why you left. Offer a link rather
     // than taking over the menu, until you resume the board yourself.
     write({room:room.id,path:match.pathname+match.search,userId:auth.user.id,mode:'menu'});
     validated={room:room.id,finished:false};render();
    }
    return;
   }
   if(!room||![room.host_id,room.guest_id].includes(auth.user.id)){validated=null;render();return}
   if(room.status!=='active'&&room.status!=='finished'){validated=null;render();return}
   validated={room:saved.room,finished:room.status==='finished'};
   let openElsewhere=false;
   try{openElsewhere=Date.now()-Number(localStorage.getItem('nardino_match_tab:'+saved.room))<15000}catch{}
   if(!validated.finished&&!browserBack&&current.mode!=='menu'&&!openElsewhere&&(!intentionalEntry||current.mode==='board')){
    location.replace(route.href);return;
   }
   render();
  }catch{}finally{checking=false;if(again){again=false;void check()}}
 }
 function install(){
  const linkStyle=document.createElement('style');
  linkStyle.textContent='#nardino-resume-match{position:fixed;z-index:110;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 120px);padding:.5rem .85rem;border-radius:.65rem;border:1px solid #cfa760;background:#1e293e;color:#ffdc95;text-decoration:none;text-align:center;font:700 .9rem/1.2 system-ui,sans-serif}#nardino-resume-match small{display:block;margin:.25rem 0 0;color:#f4e2bc;font-weight:500}#nardino-resume-match[hidden],#nardino-resume-match small:empty{display:none}';
  document.head.append(linkStyle);
  link=document.createElement('a');link.id='nardino-resume-match';link.hidden=true;
  labels=[document.createElement('span'),document.createElement('small')];link.append(...labels);
  document.body.append(link);
  void check();
  setInterval(()=>{if(!document.hidden)render()},500);
  setInterval(()=>{if(read())void check()},5000);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
 addEventListener('online',check);
 addEventListener('pageshow',check);
 document.addEventListener('visibilitychange',check);
 addEventListener('storage',event=>{if(event.key===key){validated=null;render();void check()}});
})();
