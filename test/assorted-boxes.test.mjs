import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';
const origin='https://assortment.example.test';
async function call(db,path,{data,method=data?'POST':'GET',cookie='',status=200}={}){
 const r=await app.fetch(new Request(origin+path,{method,headers:{cookie,'cf-connecting-ip':'192.0.2.45',...(data?{origin,'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})}),{DB:db});
 const json=await r.json();assert.equal(r.status,status,JSON.stringify(json));return {r,json};
}
test('mixed box uses whole units and exposes composition only to the buyer and owning seller',async t=>{
 const db=await createD1();t.after(()=>db.close());await call(db,'/api/market');
 const reg=async n=>{const {r,json}=await call(db,'/api/sellers/register',{status:201,data:{name:'Demo seller '+n,email:'mixed'+n+'@example.test',password:'demo-pass-123456789',city:'Liwa'}});return {slug:json.seller.slug,cookie:r.headers.getSetCookie()[0].split(';')[0]};};
 const own=await reg(1),other=await reg(2);
 const add=async (seller,name,stockPacks)=>(await call(db,'/api/products',{status:201,cookie:seller.cookie,data:{name,price:20,availability:'available',stockPacks}})).json.product.id;
 const p=await add(own,'One',3),q=await add(own,'Two',5),foreign=await add(other,'Other',9),empty=await add(own,'Empty',0);
 const a=[{product:p,quantity:2},{product:q,quantity:1}];
 const submit=(items,status,extra={})=>call(db,'/api/requests',{status,data:{kind:'box',slug:own.slug,city:'Liwa',quantity:1,consent:true,assortedItems:items,...extra}});
 await submit([{product:p,quantity:2}],400);
 await submit([{product:p,quantity:2},{product:p,quantity:1}],400);
 await submit([{product:p,quantity:1.5},a[1]],400);
 await submit([{product:p,quantity:4},a[1]],409);
 await submit([{product:empty,quantity:1},a[1]],409);
 await submit([a[0],{product:foreign,quantity:1}],404);
 await submit(a,400,{quantity:2});await submit(a,400,{consent:false});
 const {r,json}=await submit(a,201);
 const buyer=r.headers.getSetCookie()[0].split(';')[0];
 assert.equal(json.request.quantity,1);assert.equal(json.request.pack_size,null);assert.deepEqual(json.request.assortedItems.map(p=>p.quantity),[2,1]);
 const get=(path,cookie)=>(call(db,path,{cookie})).then(x=>x.json);
 assert.deepEqual((await get('/api/requests',buyer)).requests[0].assortedItems,json.request.assortedItems);
 assert.deepEqual((await get('/api/crm',own.cookie)).requests[0].assortedItems,json.request.assortedItems);
 assert.deepEqual((await get('/api/crm',other.cookie)).requests,[]);
 assert.deepEqual((await get('/api/requests','')).requests,[]);
 const market=await get('/api/market','');assert.equal(market.sellers.find(s=>s.slug===own.slug).products.find(x=>x.id===p).stockPacks,3);
 assert.equal(JSON.stringify(market).includes('assortedItems'),false);
 await call(db,'/api/requests/'+json.id,{method:'PATCH',cookie:buyer,data:{revoke:true}});
 assert.equal((await get('/api/crm',own.cookie)).requests[0].assortedItems,undefined);
});
