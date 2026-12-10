import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';

const origin='https://demo-tour.example.test';
const headersOf=(method,ip,cookie,from)=>({
 'cf-connecting-ip':ip, ...(cookie?{cookie}:{}),
 ...(method==='GET'?{}:{origin:from,'content-type':'application/json'})
});
const browser=(db,ip)=>{
 let session='';
 return async (path,{method='GET',data,status=200,from=origin}={})=>{
  const res=await app.fetch(new Request(origin+path,{method,headers:headersOf(method,ip,session,from),
   ...(method==='GET'?{}:{body:JSON.stringify(data??{})})}),{DB:db});
  const cookies=res.headers.getSetCookie();
  for(const c of cookies) if(c.startsWith('__Host-athar-seller='))session=c.split(';')[0];
  const out=res.headers.get('content-type')?.includes('json')?await res.json():null;
  assert.equal(res.status,status,JSON.stringify(out));
  return {out,cookies};
 };
};
test('credential-free demo remains browser-private and does not count as public impact',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const a=browser(db,'192.0.2.81'),b=browser(db,'192.0.2.82'),anon=browser(db,'192.0.2.83');
 const preMarket=(await anon('/api/market')).out;
 const preImpact=(await anon('/api/impact')).out;
 await anon('/api/sellers/demo',{method:'POST',from:'https://elsewhere.example.test',status:403});
 await anon('/api/sellers/demo',{method:'POST',data:{email:'someone@example.test'},status:400});
 await anon('/api/crm',{status:401});
 const demo=async viewer=>viewer('/api/sellers/demo',{method:'POST',status:201});
 const first=await demo(a), second=await demo(b);
 assert.equal(first.out.demo,true);
 assert.equal(first.out.seller.demo,true);
 assert.notEqual(first.out.seller.slug,second.out.seller.slug);
 assert.ok(/^__Host-athar-seller=[0-9a-f]{64}; Path=\/; Max-Age=604800; HttpOnly; Secure; SameSite=Strict$/.test(first.cookies[0]));
 const repeat=await a('/api/sellers/demo',{method:'POST'});
 assert.equal(repeat.out.seller.slug,first.out.seller.slug);
 assert.equal(repeat.cookies.length,0);
 assert.equal((await a('/api/session')).out.seller.demo,true);
 const crm=(await a('/api/crm')).out;
 const other=(await b('/api/crm')).out;
 assert.match(crm.contacts[0].name,/fictional/i);assert.equal(crm.contacts[0].consent,true);
 assert.equal(crm.requests.length,1);assert.equal(crm.requests[0].slug,first.out.seller.slug);
 assert.notEqual(crm.contacts[0].id,other.contacts[0].id);
 assert.notEqual(crm.requests[0].id,other.requests[0].id);
 await b('/api/crm/'+crm.contacts[0].id,{method:'PATCH',data:{revoke:true},status:404});
 await b('/api/request-status',{method:'POST',data:{id:crm.requests[0].id,status:'accepted'},status:404});
 await a('/api/request-status',{method:'POST',data:{id:crm.requests[0].id,status:'accepted'}});
 assert.equal((await a('/api/crm')).out.requests[0].status,'accepted');
 await anon('/qr?slug='+first.out.seller.slug,{status:404});
 await anon('/api/favorites',{method:'POST',data:{slug:first.out.seller.slug,enabled:true},status:404});
 await anon('/api/requests',{method:'POST',data:{kind:'order',slug:first.out.seller.slug,product:crm.requests[0].product,city:'Liwa',quantity:1,consent:true},status:404});
 assert.deepEqual((await anon('/api/market')).out,preMarket);
 assert.deepEqual((await anon('/api/impact')).out,preImpact);
 assert.deepEqual((await anon('/api/session')).out,{seller:null,favorites:[]});
});
test('existing manual seller login and storefront stay separate from the demo route',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const a=browser(db,'192.0.2.91'),b=browser(db,'192.0.2.92');
 const fake={name:'Original manual fixture',arabic:'متجر تجريبي',city:'Liwa',email:'manual-fixture@example.test',password:'demo-fixture-952400'};
 const reg=await a('/api/sellers/register',{method:'POST',data:fake,status:201});
 const touch=await a('/api/sellers/demo',{method:'POST'});
 assert.equal(touch.out.demo,false);
 assert.equal(touch.out.seller.slug,reg.out.seller.slug);
 assert.equal(touch.cookies.length,0);
 const product=(await a('/api/products',{method:'POST',status:201,data:{name:'Original listing',price:10}})).out.product;
 assert.ok((await b('/api/market')).out.sellers.some(x=>x.slug===reg.out.seller.slug&&x.products.some(p=>p.id===product.id)));
 const login=await b('/api/sellers/login',{method:'POST',data:{email:fake.email,password:fake.password}});
 assert.deepEqual(login.out.seller,reg.out.seller);
});
