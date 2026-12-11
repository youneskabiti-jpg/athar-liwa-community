import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';

const origin='https://first-ten.example.test';
async function call(db,path,{method='GET',data,cookie='',status=200}={}){
 const r=await app.fetch(new Request(origin+path,{method,
  headers:{cookie,'cf-connecting-ip':'192.0.2.201',...(data?{origin,'content-type':'application/json'}:{})},
  ...(data?{body:JSON.stringify(data)}:{})}),{DB:db});
 const result=await r.json();assert.equal(r.status,status,JSON.stringify(result));return {r,result};
}
test('ten fictional sellers can add products with private costs and cannot read each other’s CRM',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const sellers=[];
 for(let n=1;n<=10;n++){
  const name='Fictional Cohort '+n,email='seller-'+n+'@example.test', password='test-only-cohort-pass-'+n;
  const {r,result:{seller}}=await call(db,'/api/sellers/register',{method:'POST',status:201,data:{name,email,password,arabic:'بائع تجريبي '+n,city:'Liwa'}});
  const cookie=r.headers.getSetCookie()[0].split(';')[0];
  const res=await call(db,'/api/products',{method:'POST',status:201,cookie,data:{
   name:'Sample dates '+n,arabic:'تمر تجريبي '+n,category:'dates',availability:'available',price:35,privateCost:n}});
  const crm=await call(db,'/api/crm',{method:'POST',status:201,cookie,data:{name:'Fictional alias '+n,note:'Note '+n,consent:true}});
  sellers.push({seller,cookie,cost:n,product:res.result.product.id,contact:crm.result.id});
  assert.equal(Object.hasOwn(res.result.product,'privateCost'),false);
 }
 const market=(await call(db,'/api/market')).result;
 for(const [i,mine] of sellers.entries()){
  const other=sellers[(i+1)%10], opts={cookie:mine.cookie};
  await call(db,'/api/seller-products?slug='+other.seller.slug,{...opts,status:404});
  const own=(await call(db,'/api/seller-products',opts)).result.products;
  assert.deepEqual(own.map(p=>[p.id,p.privateCost]),[[mine.product,mine.cost]]);
  await call(db,'/api/crm?slug='+other.seller.slug,{...opts,status:404});
  const crm=(await call(db,'/api/crm',opts)).result.contacts;
  assert.deepEqual(crm.map(t=>t.id),[mine.contact]);
  await call(db,'/api/crm/'+other.contact,{method:'PATCH',cookie:mine.cookie,status:404,data:{note:'This is an isolation assertion.'}});
  const publicProduct=market.sellers.find(s=>s.slug===mine.seller.slug).products[0];
  assert.equal(Object.hasOwn(publicProduct,'privateCost'),false);
  assert.equal(Object.hasOwn(publicProduct,'private_cost_cents'),false);
 }
 await call(db,'/api/seller-products',{status:401});
 await call(db,'/api/crm',{status:401});
});
