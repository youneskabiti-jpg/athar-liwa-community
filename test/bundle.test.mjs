import assert from 'node:assert/strict';
import {test} from 'node:test';
import Worker from '../dist/server/index.js';
import {qrSvg} from '../qr.mjs';
import {createD1} from './sqlite-d1.mjs';

const origin='https://athar.example.test';
test('bundled homepage references same-origin JS and CSS and disallows inline script',async t=>{
 const DB=await createD1();t.after(()=>DB.close());
 const send=path=>Worker.fetch(new Request(origin+path),{DB});
 const html=await send('/');
 assert.equal(html.status,200);
 assert.match(html.headers.get('content-security-policy'),/script-src 'self'/);
 const page=await html.text();
 assert.match(page,/ATHAR/);
 for(const p of ['/styles.css','/app.js']){
  const a=await send(p);assert.equal(a.status,200,p);
  assert.match(await a.text(),/\w{5}/);
 }
 const health=await send('/api/health');
 assert.equal(health.status,200);
 assert.deepEqual(await health.json(),{ok:true,database:'d1',demo:true});
});
test('bundled storefront QR is generated locally using the exact HTTPS deep link',async t=>{
 const DB=await createD1();t.after(()=>DB.close());
 const send=path=>Worker.fetch(new Request(origin+path),{DB});
 const r=await send('/qr?slug=oasis-dates');
 assert.equal(r.status,200);
 assert.match(r.headers.get('content-type'),/^image\/svg\+xml/);
 assert.equal(await r.text(),qrSvg(origin+'/?seller=oasis-dates'));
 assert.equal((await send('/qr?slug=not-an-existing-seller')).status,404);
 assert.equal((await send('/qr?slug=%3CHTML')).status,400);
});
