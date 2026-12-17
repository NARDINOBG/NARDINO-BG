importScripts('./friendly-push-sw.js?v=onboarding1');
/* NARDINO v87 - installable app shell; live match pages always fetched from network. */
const CACHE = 'nardino-v302-static';
const ASSETS = ['./icons/nardino-192.png?v=302','./icons/nardino-512.png?v=302','./icons/nardino-maskable-512.png?v=302','./apple-touch-icon.png?v=302','./nardino-gold-transparent.png','./offline.html'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', e => {
 const r=e.request;
 if(r.method!=='GET' || new URL(r.url).origin!==self.location.origin) return;
 if(r.mode==='navigate') { e.respondWith(fetch(r,{cache:'no-store'}).catch(()=>caches.match('./offline.html'))); return; }
 if(new URL(r.url).pathname.match(/\/(icons\/[^/]+\.png|nardino-gold-transparent\.png)$/)) {
   e.respondWith(caches.match(r).then(cached=>cached || fetch(r).then(res=>{if(res.ok){const copy=res.clone();caches.open(CACHE).then(c=>c.put(r,copy));}return res;})));
 }
});
