importScripts('./friendly-push-sw.js?v=onboarding1');
/* NARDINO v87 - installable app shell; live match pages always fetched from network. */
const CACHE = 'nardino-v562-static';
const OFFLINE = './offline.html?v=421-language';
const ASSETS = ['./icons/nardino-floating-dice-192.png','./icons/nardino-floating-dice-512.png','./icons/nardino-floating-dice-maskable-512.png','./nardino-touch-floating-dice.png','./nardino-gold-transparent.png',OFFLINE];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nardino-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', e => {
 const r=e.request;
 if(r.method!=='GET' || new URL(r.url).origin!==self.location.origin) return;
 if(r.mode==='navigate') {
   const url=new URL(r.url);
   let fresh=fetch;
   if(self.location.hostname==='nardinobg.github.io'&&
      /^\/NARDINO-BG\/(?:index\.html|backgammon-board-lab\.html)?$/.test(url.pathname)&&[null,'ai'].includes(url.searchParams.get('stage'))){
    url.searchParams.set('_ndnav',Date.now().toString(36));
    fresh=(request,options)=>fetch(url.href,{...options,credentials:request.credentials,headers:request.headers});
   }
   e.respondWith(fresh(r,{cache:'no-store'}).catch(async()=>{
     const cached=await (await caches.open(CACHE)).match(OFFLINE);
     if(!cached)return Response.error();
     const safeTarget=encodeURIComponent(r.url).replace(/'/g,'%27');
     const html=(await cached.text()).replace('data-retry-target=""','data-retry-target="'+safeTarget+'"');
     return new Response(html,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
   }));return;
 }
 if(new URL(r.url).pathname.match(/\/(icons\/[^/]+\.png|nardino-gold-transparent\.png)$/)) {
   e.respondWith(caches.match(r).then(cached=>cached || fetch(r).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(r,copy));}return res;})));
 }
});
