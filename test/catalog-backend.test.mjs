import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';

const ORIGIN='https://athar-upgrade.example.test';
const authCookie='__Host-athar-seller';
const shopCookie='__Host-athar-shop';
const sellerToken='a'.repeat(64);
const visitorToken='b'.repeat(64);
const tokenHash=v=>createHash('sha256').update(v).digest('hex');
const cookieHeader=`${authCookie}=${sellerToken}; ${shopCookie}=${visitorToken}`;

async function call(db,path,{method='GET',payload,cookie='',status=200}={}){
 const headers={cookie,'cf-connecting-ip':'192.0.2.111',...(payload===undefined?{}:{origin:ORIGIN,'content-type':'application/json'})};
 const response=await app.fetch(new Request(ORIGIN+path,{method,headers,body:payload===undefined?undefined:JSON.stringify(payload)}),{DB:db});
 const json=response.headers.get('content-type')?.includes('application/json')?await response.json():null;
 assert.equal(response.status,status,JSON.stringify(json));
 return {json,response};
}
function binding(db){
 const wrap=(sql,values=[])=>({
  bind:(...args)=>wrap(sql,args),
  first:async()=>db.prepare(sql).get(...values)??null,
  all:async()=>({results:db.prepare(sql).all(...values)}),
  run:async()=>({meta:{changes:db.prepare(sql).run(...values).changes}})
 });
 return {prepare:wrap,async batch(xs){
  db.exec('BEGIN');
  try {const r=[]; for(const x of xs)r.push(await x.run());db.exec('COMMIT');return r;}
  catch(e){db.exec('ROLLBACK');throw e;}
 }};
}
const legacySql=()=>readFile(new URL('../drizzle/0000_athar.sql',import.meta.url),'utf8');
const upgradeSql=()=>readFile(new URL('../drizzle/0001_market_metadata.sql',import.meta.url),'utf8');

test('additive migration carries existing seller and shopper sessions, IDs, price, consent and history without inventing stock',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec('PRAGMA foreign_keys=ON');
 db.exec(await legacySql());
 const sellerHash=tokenHash(sellerToken), visitorHash=tokenHash(visitorToken);
 db.exec(`INSERT INTO sellers(slug,name,arabic,city) VALUES('existing-demo-shop','Existing Demo','تجريبي موجود','Liwa');
 INSERT INTO products(id,slug,name,arabic,price_cents) VALUES('existing-product','existing-demo-shop','Existing product','منتج موجود',1975);`);
 db.prepare('INSERT INTO seller_sessions(token_hash,slug,expires) VALUES(?,?,?)').run(sellerHash,'existing-demo-shop',2147483000);
 db.prepare('INSERT INTO visitors(token_hash,expires) VALUES(?,?)').run(visitorHash,2147483000);
 db.prepare('INSERT INTO favorites(visitor,slug) VALUES(?,?)').run(visitorHash,'existing-demo-shop');
 db.prepare("INSERT INTO requests(id,visitor,slug,product,kind,city,quantity,status,consent_version) VALUES(?,?,?,?,?,?,?,?,?)").run('example-history',visitorHash,'existing-demo-shop','existing-product','order','Liwa',2,'contacted','athar-demo-v1');
 db.exec("INSERT INTO crm(id,slug,name,note,followup,consent_version) VALUES('existing-contact','existing-demo-shop','Synthetic alias','Pilot note','2026-12-19','athar-demo-v1')");
 const protectedTables=['sellers','seller_sessions','visitors','favorites','requests','crm'];
 const capture=()=>protectedTables.map(table=>db.prepare('SELECT * FROM '+table).all());
 const original=capture();
 db.exec(await upgradeSql());
 assert.deepEqual(capture(),original);
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 await db.exec(await readFile(new URL('../drizzle/0002_private_crm_demo.sql',import.meta.url),'utf8'));
 db.exec(await readFile(new URL('../drizzle/0003_package_sizes.sql',import.meta.url),'utf8'));
 db.exec(await readFile(new URL('../drizzle/0004_product_photos.sql',import.meta.url),'utf8'));
 db.exec(await readFile(new URL('../drizzle/0005_order_contact_details.sql',import.meta.url),'utf8'));
 db.exec(await readFile(new URL('../drizzle/0006_order_sizes_and_stock.sql',import.meta.url),'utf8'));
 db.exec(await readFile(new URL('../drizzle/0007_assorted_boxes.sql',import.meta.url),'utf8'));
 assert.equal(db.prepare("SELECT demo_private FROM sellers WHERE slug=?").get('existing-demo-shop').demo_private,0);
 const shim=binding(db);
 const publicMarket=(await call(shim,'/api/market')).json;
 const p=publicMarket.sellers.find(s=>s.slug==='existing-demo-shop').products[0];
 assert.deepEqual(p,{id:'existing-product',name:'Existing product',arabic:'منتج موجود',price:19.75,
  description:'Ask the seller for product details.',descriptionAr:'اسأل البائع عن تفاصيل المنتج.',
  category:'other',availability:null,image:'/product-other.webp'});
 const seed=publicMarket.sellers.find(s=>s.slug==='oasis-dates').products[0];
 assert.equal(seed.image,'/product-dates.webp'); assert.equal(seed.category,'dates'); assert.equal(seed.availability,'available');
 assert.notEqual(seed.description,seed.descriptionAr);
 const session=(await call(shim,'/api/session',{cookie:cookieHeader})).json;
 assert.equal(session.seller.slug,'existing-demo-shop');assert.deepEqual(session.favorites,['existing-demo-shop']);
 const crm=(await call(shim,'/api/crm',{cookie:cookieHeader})).json;
 assert.equal(crm.contacts[0].id,'existing-contact');assert.equal(crm.contacts[0].consent,true);
 assert.equal(crm.requests[0].status,'contacted');
 assert.equal((await call(shim,'/api/requests',{cookie:cookieHeader})).json.requests[0].id,'example-history');
 const requested=await call(shim,'/api/requests',{method:'POST',cookie:cookieHeader,status:201,payload:{
  slug:'existing-demo-shop',product:'existing-product',kind:'order',city:'Liwa',quantity:1,consent:true
 }});
 assert.equal(requested.json.request.product,'existing-product');
});

test('new metadata persists, legacy create stays compatible, and unavailable listing cannot receive new requests',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const {json:reg,response}=await call(db,'/api/sellers/register',{method:'POST',status:201,payload:{
  email:'demo-catalog@example.test',password:'catalog-demo-only-123',name:'Catalog demo',arabic:'المتجر التجريبي',city:'Liwa'}});
 const seller=response.headers.getSetCookie()[0].split(';')[0];
 const old=(await call(db,'/api/products',{method:'POST',cookie:seller,status:201,payload:{
  name:'Legacy listing',arabic:'منتج قديم',price:21}})).json.product;
 assert.equal(old.availability,null);assert.equal(old.category,'other');
 const payload={name:'Demo honey',arabic:'عسل تجريبي',price:25,description:'Sample EN description',
  descriptionAr:'وصف عربي تجريبي',availability:'unavailable',category:'honey',image:'https://ignored.example.test/photo.webp'};
 const listing=(await call(db,'/api/products',{method:'POST',cookie:seller,status:201,payload})).json.product;
 assert.equal(listing.image,'/product-honey.webp');assert.equal(listing.descriptionAr,payload.descriptionAr);
 const market=(await call(db,'/api/market')).json;
 assert.deepEqual(market.sellers.find(s=>s.slug===reg.seller.slug).products.find(p=>p.id===listing.id),listing);
 await call(db,'/api/products',{method:'POST',cookie:seller,status:400,payload:{...payload,category:'unsupported'}});
 await call(db,'/api/products',{method:'POST',cookie:seller,status:400,payload:{...payload,availability:'unsupported'}});
 await call(db,'/api/requests',{method:'POST',status:409,payload:{
  slug:reg.seller.slug,product:listing.id,kind:'order',city:'Liwa',quantity:1,consent:true
 }});
});
