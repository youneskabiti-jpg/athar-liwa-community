'use strict';
const CACHE='athar-public-offline-v1';
const OFFLINE='/offline.html';
self.addEventListener('install', event => {
 event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.add(OFFLINE);await self.skipWaiting();})());
});
self.addEventListener('activate', event => {
 event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('athar-public-offline-') && name!==CACHE)await caches.delete(name);await self.clients.claim();})());
});
self.addEventListener('fetch',event=>{
 const req=event.request;const url=new URL(req.url);
 // Never intercept or cache seller/customer data, auth, APIs, or writes.
 if(req.method!=='GET'||req.mode!=='navigate'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 event.respondWith(fetch(req).catch(async() => (await caches.match(OFFLINE)) || new Response('Offline. Reconnect to use ATHAR.',{status:503})));
});
