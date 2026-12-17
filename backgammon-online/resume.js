(() => {
 const key='nardino-active-backgammon';
 const read=()=>{
  try{
   const saved=JSON.parse(localStorage.getItem(key));
   if(saved&&typeof saved.room==='string'&&/^[0-9a-f-]{36}$/i.test(saved.room))return saved;
  }catch{}
  return null;
 };
 const base=new URL('../',document.currentScript.src);
 const normalize=route=>{
  if(route.origin===base.origin&&base.pathname!=='/'&&/^\/(backgammon-online\/match\.html|backgammon-board\.html)$/.test(route.pathname))route.pathname=base.pathname+route.pathname.slice(1);
  return route;
 };
 const roomFor=route=>{
  normalize(route);
  if(route.origin!==location.origin)return null;
  if(route.pathname===base.pathname+'backgammon-online/match.html')return route.searchParams.get('room');
  if(route.pathname===base.pathname+'backgammon-board.html'&&/^[012]$/.test(route.searchParams.get('computer')||''))return route.searchParams.get('computerMatch');
  return null;
 };
 const save=()=>({
  current:read,
  remember(url){
   const route=new URL(url,location.href);
   const room=roomFor(route);
   if(!room||!/^[0-9a-f-]{36}$/i.test(room))return;
   try{sessionStorage.removeItem('nardino-resume-dismissed');localStorage.setItem(key,JSON.stringify({room,path:route.pathname+route.search}));}catch{}
  },
  clear(room){
   try{if(read()?.room===room)localStorage.removeItem(key);}catch{}
  }
 });
 window.nardinoMatchResume=save();
 const script=document.currentScript;
 if(!script?.hasAttribute('data-restore-match'))return;
 const rememberBack=()=>{const saved=read();if(saved){try{sessionStorage.setItem('nardino-resume-dismissed',saved.room);}catch{}}};
 if(performance.getEntriesByType('navigation')[0]?.type==='back_forward')rememberBack();
 const restore=()=>{
  const saved=read();
  if(!saved)return;
  try{if(sessionStorage.getItem('nardino-resume-dismissed')===saved.room)return;}catch{}
  try{if(sessionStorage.getItem('nardino_match_open_elsewhere')===saved.room&&Date.now()-Number(localStorage.getItem('nardino_match_tab:'+saved.room))<15000)return;}catch{}
  try{
   const route=new URL(saved.path,location.origin);
   if(roomFor(route)===saved.room&&route.href!==location.href)location.assign(route.href);
  }catch{}
 };
 restore();
 addEventListener('pageshow',event=>{if(event.persisted)rememberBack();else restore();});
 addEventListener('online',restore);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)restore();});
 addEventListener('storage',event=>{if(event.key===key&&event.newValue)restore();});
})();
