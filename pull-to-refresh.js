(() => {
  'use strict';
  const root = document.documentElement;
  if (root.dataset.nardinoPullRefresh) return;
  root.dataset.nardinoPullRefresh = 'on';
  root.style.setProperty('overscroll-behavior-y','none');
  const fields='input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]';
  const logoDice='.brand .dice,.nd-directional-shell,nardino-logo[data-no-home-navigation],.nd-orbit-grab';
  const gameIgnore=fields+',button,a,[role="button"],[data-look],canvas,#dice,.checker,#checker-drops,.spot,#match-inspect,.inspect-panel';
  const menuGesture=path=>Boolean(document.body?.hasAttribute('data-nardino-refresh-menu')||
    path.some(el=>el instanceof Element&&el.matches('.lab-entry:not([hidden])')));
  const passive = {passive:true,capture:true};
  const active = {passive:false,capture:true};
  let state, badge, status, arrow, reloading=false, suppressClickUntil=0;
  function atTop(path) {
    if ((document.scrollingElement?.scrollTop || window.scrollY || 0) > 1) return false;
    return !path.some(el => el instanceof Element && el.scrollTop > 1 &&
      (el.clientHeight < el.scrollHeight) && /(auto|scroll|overlay)/.test(getComputedStyle(el).overflowY));
  }
  function copy() {
    let language;
    try { language=localStorage.getItem('nardino-language'); } catch {}
    const fa=/^(fa|persian)([-_]|$)/i.test(language || root.lang || '');
    return fa?['برای تازه‌سازی بکشید','برای تازه‌سازی رها کنید','در حال تازه‌سازی…']:['Pull to refresh','Release to refresh','Refreshing…'];
  }
  function show(stage) {
    if (!badge) {
      badge=document.getElementById('lab-refresh-hint')||document.createElement('div');
      badge.setAttribute('role','status');
      if(!badge.isConnected)badge.style.cssText='position:fixed;top:calc(env(safe-area-inset-top, 0px) + 12px);left:50%;transform:translateX(-50%);z-index:2147483000;pointer-events:none;display:flex;align-items:center;gap:8px;color:#fff0d4;background:#111b2e;border:1px solid #cda463;border-radius:30px;padding:8px 13px;box-shadow:0 4px 18px #0008;font:600 13px system-ui,sans-serif;white-space:nowrap';
      arrow=document.createElement('span');arrow.setAttribute('aria-hidden','true');
      status=document.createElement('span');badge.append(arrow,status);if(!badge.isConnected)document.body.append(badge);
    }
    badge.hidden=false;badge.style.display='flex';
    arrow.textContent=stage===0?'↓':stage===1?'↑':'↻';
    const label=copy()[stage];
    if(status.textContent!==label) status.textContent=label;
  }
  function clear() {
    state=null;
    if(badge){badge.hidden=true;badge.style.display='none';}
  }
  function start(event) {
    if(reloading||root.hasAttribute('data-nd-intro')||root.hasAttribute('data-plain-launch')||root.classList.contains('nardino-tap-pending')||root.classList.contains('nardino-intro-docking')) return;
    if(event.touches.length!==1){clear();return;}
    const path=event.composedPath();
    // A gesture here belongs to the draggable logo die, including downwards spins.
    if(path.some(el=>el instanceof Element&&el.matches(logoDice))){clear();return;}
    if(root.classList.contains('board-lab-page')&&document.querySelector('body>.lab-entry:not([hidden])')){clear();return;}
    const menu=menuGesture(path);
    if(path.some(el=>el instanceof Element && el.matches(menu?fields:gameIgnore)) ||
      document.querySelector('dialog[open]') || !atTop(path)) return;
    const t=event.touches[0];
    const below=(window.visualViewport?.height||window.innerHeight)-t.clientY;
    const minimum=menu?Number(document.body?.dataset.nardinoRefreshDistance):NaN;
    const threshold=Number.isFinite(minimum)&&minimum>=90?Math.min(180,minimum):menu?Math.min(66,Math.max(28,below*.72)):76;
    state={id:t.identifier,x:t.clientX,y:t.clientY,path,menu,threshold,tracking:false,armed:false};
  }
  function move(event) {
    if(!state)return;
    if(event.touches.length!==1 || !atTop(state.path)){clear();return;}
    const t=event.touches[0];
    if(t.identifier!==state.id){clear();return;}
    const dy=t.clientY-state.y,dx=Math.abs(t.clientX-state.x);
    if(!state.tracking){
      if(dy < -7 || (dx>9 && dx>=dy)){clear();return;}
      if(dy<(state.menu?4:10) || dy<dx*1.35)return;
      if(!event.cancelable&&!state.menu){clear();return;}
      state.tracking=true;
    }
    if(event.cancelable)event.preventDefault();
    if(dx>Math.max(45,dy)){clear();return;}
    state.armed=dy>=state.threshold;
    if(dy>=10)show(state.armed?1:0);
    else if(badge){badge.hidden=true;badge.style.display='none';}
  }
  async function latestMatchVersion(url){
    const probe=new URL(url.pathname,url.origin);probe.searchParams.set('_nd_release_check',Date.now().toString(36));
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),2500);
    try{const response=await fetch(probe.href,{cache:'no-store',headers:{Range:'bytes=0-2047'},signal:controller.signal});if(!response.ok)return null;
      const html=await response.text();return html.match(/<meta\s+name="nardino-match-version"\s+content="(\d+)"/i)?.[1]||null;
    }catch{return null}finally{clearTimeout(timeout)}
  }
  function end(e) {
    if(!state||![...e.changedTouches].some(t=>t.identifier===state.id))return;
    const refresh=state.tracking&&state.armed&&e.touches.length===0&&atTop(state.path);
    const menu=state.menu;
    if(menu&&state.tracking)suppressClickUntil=Date.now()+350;
    clear();
    if(refresh){
     reloading=true;show(2);
     requestAnimationFrame(()=>setTimeout(async()=>{
      // The live board is an iframe. Refresh the owning match, not just its
      // visual child, so the controller and board cannot run different releases.
      if(location.hostname==='nardinobg.github.io'){
       try{
        let target=window,url=new URL(location.href);
        if(window.parent!==window){
         const outer=new URL(window.parent.location.href);
         if(outer.origin===url.origin&&outer.pathname==='/NARDINO-BG/backgammon-online/match.html'){target=window.parent;url=outer;}
        }
        if(/^\/NARDINO-BG\/(?:backgammon-board-lab\.html|backgammon-online\/match\.html|index\.html)?$/.test(url.pathname)){
         if(url.pathname.endsWith('/backgammon-online/match.html')){
          const latest=await latestMatchVersion(url);
          const current=target.document.querySelector('meta[name="nardino-match-version"]')?.content;
          if(latest&&latest===current&&typeof target.ndRefreshMatchInPlace==='function'){
           try{if(await target.ndRefreshMatchInPlace()){reloading=false;clear();return;}}catch{}
          }
          if(latest)url.searchParams.set('v',latest);
         }
         url.searchParams.set('_refresh',Date.now().toString(36));target.location.replace(url.href);return;
        }
       }catch{}
      }
      if(!menu||document.body?.hasAttribute('data-nardino-reload-in-place')){location.reload();return;}
      const url=new URL(location.href);
      url.searchParams.set('_refresh',Date.now().toString(36));
      location.replace(url.href);
     },80));
    }
  }
  window.addEventListener('click',event=>{
   if(Date.now()>=suppressClickUntil)return;
   event.preventDefault();event.stopImmediatePropagation();
  },true);
  window.addEventListener('touchmove',move,active);
  window.addEventListener('touchstart',start,passive);
  window.addEventListener('touchend',end,passive);
  window.addEventListener('touchcancel',clear,passive);
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',()=>{reloading=false;clear();});
})();
