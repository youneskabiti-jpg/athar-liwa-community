import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';
const origin='https://pack-fixture.example.test';
async function call(db,path,{method='GET',data,cookie='',status=200}={}){
 const r=await app.fetch(new Request(origin+path,{method,
  headers:{cookie,'cf-connecting-ip':'192.0.2.202',...(data?{origin,'content-type':'application/json'}:{})},
  ...(data?{body:JSON.stringify(data)}:{})}),{DB:db});
 const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return {r,result};
}
test('seller sets weights, honey volumes have separate prices, and old listings stay unchanged',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const {r,result:{seller}}=await call(db,'/api/sellers/register',{method:'POST',status:201,data:{
  name:'Fixture producer',arabic:'منتج تجريبي',city:'Liwa',email:'packs@example.test',password:'test-only-package-preview'}});
 const cookie=r.headers.getSetCookie()[0].split(';')[0];const products=[];
 for(const [category,packSize,price] of [['dates','1kg',12],['coffee','1kg',15],['honey','500ml',28],['honey','1l',52]]){
  const v=await call(db,'/api/products',{method:'POST',status:201,cookie,data:{name:category,category,packSize,price,availability:'available'}});
  const p=v.result.product;assert.deepEqual([p.category,p.packSize,p.price],[category,packSize,price]);
  products.push(p);
 }
 await call(db,'/api/products',{method:'POST',status:400,cookie,data:{name:'Invalid',category:'honey',packSize:'1kg',price:11}});
 await call(db,'/api/products',{method:'POST',status:400,cookie,data:{name:'Invalid',category:'coffee',packSize:'500ml',price:11}});
 const market=(await call(db,'/api/market')).result;
 assert.equal(market.sellers.find(s=>s.slug==='oasis-dates').products[0].packSize,undefined);
 const mine=market.sellers.find(s=>s.slug===seller.slug).products;
 assert.equal(mine.length,4);assert.deepEqual(mine.filter(p=>p.category==='honey').map(p=>p.price).sort((a,b)=>a-b),[28,52]);
 const request=(await call(db,'/api/requests',{method:'POST',status:201,data:{slug:seller.slug,product:products[2].id,kind:'order',quantity:2,consent:true,city:'Liwa'}})).result.request;
 assert.deepEqual([request.product,request.quantity],[products[2].id,2]);
});
