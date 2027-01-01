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
  if(roomFor(url)!==saved.room)return null;
  if(url.pathname===boardPath){url.searchParams.set('v','767');url.searchParams.set('resume','1');url.searchParams.set('appearance','1');url.searchParams.set('lang',(document.documentElement.lang||'en').slice(0,2));}
  return url;
 }catch{return null}};
 const releaseTab=room=>{try{localStorage.removeItem('nardino_match_tab:'+room)}catch{}};
 window.nardinoMatchResume={
  current:read,
  remember(url,userId){
   const route=new URL(url,location.href),room=roomFor(route);
   if(!idMatch.test(room||''))return;
   try{sessionStorage.removeItem('nardino-resume-dismissed')}catch{}
   const saved=read();
   const reconnectMs=saved?.room===room&&saved.userId===userId?saved.reconnectMs:undefined;
   write({room,path:route.pathname+route.search,userId:userId||null,mode:'board',reconnectMs});
  },
  budget(room,reconnectMs){
   const saved=read();
   if(saved?.room===room&&saved.reconnectMs!==reconnectMs)write({...saved,reconnectMs});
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
 // The approved online board is itself an iframe. A resume prompt in that
 // embedded board would navigate it into another match page, recursively
 // mounting live boards and issuing duplicate server requests. Resume is
 // strictly a top-level menu feature, never an in-game feature.
 if(window.self!==window.top||home.searchParams.has('stage')||home.pathname===boardPath)return;
 // Explicit navigation into the menu never auto-enters a game.
 const browserBack=performance.getEntriesByType('navigation')[0]?.type==='back_forward';
 const intentionalEntry=home.searchParams.get('menu')==='1'||home.searchParams.get('entry')==='1'||browserBack;
 let link,labels,checking=false,again=false,validated=null;
 function render(){
  if(!link)return;
  const saved=read(),route=saved&&routeFor(saved);
  if(!validated||saved?.room!==validated.room||!route){link.hidden=true;return}
  const fa=document.documentElement.lang==='fa';
  link.href=route.href;
  labels[0].textContent=fa?'برگشت به بازی تخته‌نرد':'Resume Backgammon';
  const seconds=Math.max(0,Math.ceil(((saved.leftAt||0)+(saved.reconnectMs??0)-Date.now())/1000));
  labels[1].textContent=saved.mode==='menu'&&saved.leftAt&&seconds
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
   const {verifiedSession}=await import(new URL('portal-session.mjs?v=admin-identity-790',base));
   const {origin,key:anon}=await import(new URL('nardino-auth-config.mjs',base));
   const auth=await verifiedSession();
   if(!auth){validated=null;render();return}
   // Use the very same active-match rule as Create Room, not the lobby row's
   // lifecycle status (kept "active" for the replay / rematch after completion).
   const response=await fetch(origin+'/rest/v1/rpc/nardino_online_match',{
    method:'POST',headers:{apikey:anon,Authorization:'Bearer '+auth.token,'Content-Type':'application/json'},body:'{}',cache:'no-store'
   });
   if(!response.ok)return;
   const active=await response.json(),current=read();
   if(current?.room!==saved?.room||current?.mode!==saved?.mode)return;
   const room=active?.kind==='backgammon'&&idMatch.test(active.room||'')?active.room:null;
   if(!room){
    validated=null;
    if(saved&&(!saved.userId||saved.userId===auth.user.id))window.nardinoMatchResume.clear(saved.room);
    render();return;
   }
   if(!saved||saved.room!==room||saved.userId&&saved.userId!==auth.user.id){
    const match=new URL(boardPath,location.origin);
    match.searchParams.set('room',room);
    match.searchParams.set('v','767');match.searchParams.set('resume','1');match.searchParams.set('appearance','1');
    match.searchParams.set('lang',(document.documentElement.lang||'en').slice(0,2));
    // Recover the same mode from the authenticated room, not from another device's local storage.
    try{
     const query=new URLSearchParams({select:'friendly_private,tournament_match_id,app_friendly,match_length',id:'eq.'+room,limit:'1'});
     const infoResponse=await fetch(origin+'/rest/v1/nardino_lobby_rooms?'+query,{headers:{apikey:anon,Authorization:'Bearer '+auth.token},cache:'no-store'});
     if(infoResponse.ok){const info=(await infoResponse.json())?.[0];
      if(info?.friendly_private)match.searchParams.set('private','1');
      else if(idMatch.test(info?.tournament_match_id||''))match.searchParams.set('tournament',info.tournament_match_id);
      else if(info&&!info.app_friendly&&String(info.match_length).split(':')[0]==='1')match.searchParams.set('quick','1');
     }
    }catch{}
    const latest=read();if(latest?.room!==saved?.room||latest?.mode!==saved?.mode||latest?.userId!==saved?.userId)return;
    // A server-only recovery can't tell why you left. Offer the link.
    write({room,path:match.pathname+match.search,userId:auth.user.id,mode:'menu'});
    validated={room};render();return;
   }
   validated={room};
   let openElsewhere=false;
   try{openElsewhere=Date.now()-Number(localStorage.getItem('nardino_match_tab:'+room))<15000}catch{}
   if(!intentionalEntry&&current.mode!=='menu'&&!openElsewhere){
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
  setInterval(()=>{if(!document.hidden)void check()},10000);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
 addEventListener('online',check);
 addEventListener('pageshow',check);
 document.addEventListener('visibilitychange',check);
 addEventListener('storage',event=>{if(event.key===key||event.key==='nardino-staging-account'){validated=null;render();void check()}});
})();