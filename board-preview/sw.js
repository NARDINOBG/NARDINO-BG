const key='nardino-preview-v16-neutral-avatars';
self.addEventListener('install',event=>event.waitUntil(caches.open(key).then(cache=>cache.addAll(['./','./game-v16.js','./vs.html','./vs-preview.webp','./nardino-logo.png','./checker-wave-light.webp','./checker-wave-dark.webp','./checker-folds.jpg'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nardino-preview-')&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin || (event.request.mode!=='navigate'&&!/(game-v16\.js|checker-folds\.jpg|checker-wave-(light|dark)\.webp|nardino-logo\.png|vs-preview\.webp)$/.test(url.pathname)))return;
 event.respondWith(fetch(event.request).catch(()=>caches.match(event.request)));
});
