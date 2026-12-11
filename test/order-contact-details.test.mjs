import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';
const origin='https://athar-order-fixture.example.test';
async function call(db,path,{method='GET',data,cookie='',status=200}={}){
 const r=await app.fetch(new Request(origin+path,{method,headers:{cookie,'cf-connecting-ip':'192.0.2.203',...(data?{origin,'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})}),{DB:db});
 const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return {r,result};
}
const cookie=r=>r.headers.getSetCookie()[0].split(';')[0];
test('optional order details stay seller-only and are scrubbed on buyer withdrawal or seller removal',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const reg=async n=>call(db,'/api/sellers/register',{method:'POST',status:201,data:{name:'Fictional seller '+n,city:'Liwa',email:'orders'+n+'@example.test',password:'test-order-workspace-0123'}});
 const a=await reg(1),b=await reg(2),ac=cookie(a.r),bc=cookie(b.r),slug=a.result.seller.slug;
 const p=await call(db,'/api/products',{method:'POST',status:201,cookie:ac,data:{name:'Fictional date pack',category:'dates',price:12}});
 const order={kind:'order',slug,product:p.result.product.id,quantity:1,city:'Liwa',consent:true};
 const put=(data,status=201,cookie)=>call(db,'/api/requests',{method:'POST',status,cookie,data:{...order,...data}});
 const anon=await put({});
 assert.equal((await call(db,'/api/crm',{cookie:ac})).result.orderContacts.length,0);
 await put({customerName:'Demo Buyer 12'},400);
 await put({customerName:'Unapproved contact fixture',shareOrderDetails:true},400);
 await put({customerPhone:'1234567890',shareOrderDetails:true},400);
 await put({kind:'box',customerPhone:'0000000000',shareOrderDetails:true},400);
 const payload={customerName:'Demo Buyer 12',customerPhone:'0000000000',customerAddress:'عنوان تجريبي ١',shareOrderDetails:true};
 const placed=await put(payload), buyer=cookie(placed.r),{id}=placed.result.request;
 assert.equal(placed.result.request.contact,undefined);
 const crm=(await call(db,'/api/crm',{cookie:ac})).result;
 const contact={name:payload.customerName,phone:payload.customerPhone,address:payload.customerAddress};
 assert.deepEqual(crm.requests.find(x=>x.id===id).contact,contact);
 assert.deepEqual(crm.orderContacts.map(x=>[x.id,x.contact]),[[id,contact]]);
 assert.equal(crm.requests.find(x=>x.id===anon.result.request.id).contact,undefined);
 assert.deepEqual((await call(db,'/api/crm?slug='+slug,{cookie:bc})).result.orderContacts,[]);
 await call(db,'/api/crm',{status:401});
 await call(db,'/api/crm/'+id,{method:'PATCH',cookie:bc,status:404,data:{revoke:true}});
 await call(db,'/api/requests/'+id,{method:'PATCH',cookie:cookie(anon.r),status:404,data:{revoke:true}});
 for(const [path,cookie] of [['/api/market',''],['/api/impact',''],['/api/requests',buyer],['/api/ai/seller-facts',ac],['/api/ai/seller-insights',ac]]){
  const v=JSON.stringify((await call(db,path,{cookie})).result);
  assert.equal(v.includes(payload.customerName)||v.includes(payload.customerAddress),false);
 }
 await call(db,'/api/requests/'+id,{method:'PATCH',cookie:buyer,data:{revoke:true}});
 let after=(await call(db,'/api/crm',{cookie:ac})).result;
 assert.equal(after.requests.find(x=>x.id===id).status,'withdrawn');
 assert.equal(after.requests.find(x=>x.id===id).contact,undefined);
 assert.equal(after.orderContacts.length,0);
 const next=(await put({customerPhone:'0000000000',shareOrderDetails:true},201,buyer)).result.request.id;
 await call(db,'/api/crm/'+next,{method:'PATCH',cookie:ac,data:{revoke:true}});
 after=(await call(db,'/api/crm',{cookie:ac})).result;
 assert.equal(after.requests.find(x=>x.id===next).status,'new');
 assert.equal(after.requests.find(x=>x.id===next).contact,undefined);
 assert.equal(after.orderContacts.length,0);
});
