import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';
const origin='https://sample-stock.example.test';
async function call(db,path,{data,method=data?'POST':'GET',cookie='',status=200}={}){
 const r=await app.fetch(new Request(origin+path,{method,
  headers:{cookie,'cf-connecting-ip':'192.0.2.204',...(data?{origin,'content-type':'application/json'}:{})},
  ...(data?{body:JSON.stringify(data)}:{})}),{DB:db});
 const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return {r,result};
}
test('buyer selects their package size and quantities; stock is not deducted by a demo request',async t=>{
 const db=await createD1();t.after(()=>db.close());
 await call(db,'/api/market');
 const reg=await call(db,'/api/sellers/register',{status:201,data:{name:'Stock Fixture',arabic:'متجر تجريبي',city:'Liwa',
  email:'stock@example.test',password:'test-only-stock-long'}});
 const cookie=reg.r.headers.getSetCookie()[0].split(';')[0],slug=reg.result.seller.slug;
 const add=(name,category,packSize,stockPacks,status=201)=>call(db,'/api/products',{cookie,status,data:{name,category,packSize,stockPacks,price:25,availability:'available'}});
 const first=(await add('Honey Half','honey','500ml',3)).result.product;
 const zero=(await add('Dates One','dates','1kg',0)).result.product;
 const grain=(await add('Dry Grain','other','1kg',12)).result.product;
 const water=(await add('Liquid Product','other','1l',8)).result.product;
 const piece=(await add('Dates piece','dates','piece',20)).result.product;
 const box=(await add('Coffee box','coffee','box',5)).result.product;
 assert.deepEqual([piece.packSize,piece.stockPacks,box.packSize,box.stockPacks],['piece',20,'box',5]);
 assert.equal(grain.packSize,'1kg');assert.equal(water.packSize,'1l');assert.equal(zero.availability,'unavailable');
 await add('Inexact stock','other','1l',1.5,400);
 const request=(slug,product,quantity,packSize,status)=>call(db,'/api/requests',{status,data:{slug,product,kind:'order',city:'Liwa',quantity,packSize,consent:true}});
 assert.equal((await request('dune-honey','honey',3,'500ml',201)).result.request.pack_size,'500ml');
 assert.equal((await request('dune-honey','honey',1,'1l',201)).result.request.pack_size,'1l');
 assert.equal((await request('liwa-coffee','coffee',2,'1kg',201)).result.request.pack_size,'1kg');
 await request('oasis-dates','dates',1,'1l',400);
 assert.equal((await request(slug,piece.id,2,'piece',201)).result.request.pack_size,'piece');
 assert.equal((await request(slug,box.id,1,'box',201)).result.request.pack_size,'box');
 await request(slug,first.id,1,'1l',400);
 await request(slug,first.id,4,'500ml',409);
 await request(slug,zero.id,1,'1kg',409);
 assert.equal((await request(slug,first.id,3,'500ml',201)).result.request.quantity,3);
 const market=(await call(db,'/api/market')).result.sellers.find(s=>s.slug===slug);
 assert.equal(market.products.find(p=>p.id===first.id).stockPacks,3);
});
