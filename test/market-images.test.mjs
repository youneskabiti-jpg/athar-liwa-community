import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../dist/server/index.js';
test('compiled worker serves real WebP binary instead of base64 strings',async()=>{
 for(const category of ['dates','honey','coffee','other']){
  const res=await worker.fetch(new Request('https://athar.example.test/product-'+category+'.webp'),{});
  assert.equal(res.status,200);
  assert.equal(res.headers.get('content-type'),'image/webp');
  const body=Buffer.from(await res.arrayBuffer());
  assert.ok(body.length>8000);
  assert.equal(body.subarray(0,4).toString(),'RIFF');
  assert.equal(body.subarray(8,12).toString(),'WEBP');
 }
});
