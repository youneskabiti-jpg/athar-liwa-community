import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import app from '../dist/server/index.js';
const get=p=>app.fetch(new Request('https://athar.example.test'+p),{});
test('PWA serves standalone metadata, Apple icon, instructions and valid PNGs',async()=>{
 const html=await (await get('/')).text();assert.match(html,/rel="manifest"/);assert.match(html,/apple-touch-icon/);
 const res=await get('/manifest.webmanifest');assert.match(res.headers.get('content-type'),/application\/manifest\+json/);
 const m=await res.json();assert.equal(m.display,'standalone');assert.equal(m.start_url,'/');assert.equal(m.scope,'/');
 for(const n of [180,192,512]){
  const r=await get('/athar-'+n+'.png');const b=Buffer.from(await r.arrayBuffer());
  assert.equal(r.headers.get('content-type'),'image/png');assert.equal(b.readUInt32BE(16),n);assert.equal(b.readUInt32BE(20),n);
 }
 assert.match(await (await get('/install.html')).text(),/iPhone.*Safari/s);
 assert.match(await (await get('/install.html')).text(),/Android.*Chrome/s);
});
test('service worker falls back offline but never intercepts API or writes',async()=>{
 const r=await get('/sw.js'); assert.equal(r.headers.get('cache-control'),'no-cache');
 const handlers={};const offline=new Response('offline');
 const local={self:{location:{origin:'https://athar.example.test'},addEventListener:(e,h)=>handlers[e]=h},URL,Response,
  fetch:()=>Promise.reject(Error('network unavailable')),caches:{match:async()=>offline}};
 vm.runInNewContext(await r.text(),local);
 let pending;
 for(const req of [{method:'POST',mode:'navigate',url:'https://athar.example.test/'},{method:'GET',mode:'navigate',url:'https://athar.example.test/api/requests'}]){
  handlers.fetch({request:req,respondWith:r=>pending=r}); assert.equal(pending,undefined);
 }
 handlers.fetch({request:{method:'GET',mode:'navigate',url:'https://athar.example.test/'},respondWith:r=>pending=r});
 assert.equal(await pending,offline);
});
