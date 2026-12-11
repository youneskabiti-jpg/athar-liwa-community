import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';

const origin='https://gallery.example.test';
async function call(db,path,{method='GET',data,cookie='',status=200}={}){
 const r=await app.fetch(new Request(origin+path,{method,
  headers:{cookie,'cf-connecting-ip':'192.0.2.181',...(data===undefined?{}:{origin,'content-type':'application/json'})},
  ...(data===undefined?{}:{body:JSON.stringify(data)})}),{DB:db});
 assert.equal(r.status,status, r.headers.get('content-type')?.startsWith('application/json')?JSON.stringify(await r.clone().json()):path);
 return r;
}
function jpeg(width=1, height=1, metadata=''){
 const m=(code,bytes)=>[255,code,(bytes.length+2)>>8,(bytes.length+2)&255,...bytes];
 const table=[1,...Array(15).fill(0),0];
 return Buffer.from([255,216,...(metadata?m(225,[...Buffer.from(metadata)]):[]),
  ...m(219,[0,...Array(64).fill(1)]),
  ...m(192,[8,height>>8,height&255,width>>8,width&255,3,1,17,0,2,17,0,3,17,0]),
  ...m(196,[0,...table,16,...table]),
  ...m(218,[3,1,0,2,0,3,0,0,63,0]),3,255,217]);
}
const listing={name:'Fictional dates',arabic:'تمر وهمي',price:35,category:'dates',availability:'available'};
const cookie=r=>r.headers.getSetCookie()[0].split(';')[0];
test('seller can publish three photos in cover order and metadata is discarded',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const auth=await call(db,'/api/sellers/register',{method:'POST',status:201,data:{name:'Fictional Orchard',arabic:'واحة وهمية',email:'gallery@example.test',password:'temporary-fixture-only',city:'Liwa'}});
 const seller=(await auth.clone().json()).seller;
 const ordered=[jpeg(2,2,'REMOVE_METADATA'),jpeg(1,1),jpeg(3,3)].map(x=>x.toString('base64'));
 await call(db,'/api/products',{method:'POST',data:{...listing,photos:ordered},status:401});
 await call(db,'/api/products',{method:'POST',cookie:cookie(auth),data:{...listing,photos:[...ordered,ordered[0]]},status:400});
 await call(db,'/api/products',{method:'POST',cookie:cookie(auth),data:{...listing,photos:[Buffer.from('<svg></svg>').toString('base64')]},status:400});
 await call(db,'/api/products',{method:'POST',cookie:cookie(auth),data:{...listing,photos:[jpeg(1500).toString('base64')]},status:400});
 const created=await call(db,'/api/products',{method:'POST',cookie:cookie(auth),data:{...listing,photos:ordered},status:201});
 const product=(await created.json()).product;
 assert.equal(product.photos.length,3);assert.equal(product.image,product.photos[0]);
 const listingView=(await (await call(db,'/api/market')).json()).sellers.find(s=>s.slug===seller.slug);
 assert.deepEqual(listingView.products,[product]);
 const cover=await call(db,product.photos[0]);
 assert.equal(cover.headers.get('content-type'),'image/jpeg');
 assert.equal(cover.headers.get('x-content-type-options'),'nosniff');
 const saved=Buffer.from(await cover.arrayBuffer());
 assert.deepEqual(saved,jpeg(2,2));
 assert.ok(!saved.includes('REMOVE_METADATA'));
 assert.deepEqual(Buffer.from(await (await call(db,product.photos[1])).arrayBuffer()),jpeg(1,1));
 assert.deepEqual(Buffer.from(await (await call(db,product.photos[2])).arrayBuffer()),jpeg(3,3));
 assert.equal((await call(db,product.photos[0],{method:'HEAD'})).body,null);
 await call(db,product.photos[0]+'?other=1',{status:404});
});
test('photos attached in a private demo workspace never enter the public market or image routes',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const demo=await call(db,'/api/sellers/demo',{method:'POST',status:201,data:{}});
 const res=await call(db,'/api/products',{method:'POST',status:201,cookie:cookie(demo),data:{...listing,photos:[jpeg().toString('base64')]}});
 const p=(await res.json()).product;
 await call(db,p.image,{status:404});
 assert.ok(!(await (await call(db,'/api/market')).text()).includes(p.id));
});
