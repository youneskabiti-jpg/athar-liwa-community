import test from 'node:test';
import assert from 'node:assert/strict';
import {createD1} from './sqlite-d1.mjs';
import app from '../dist/server/index.js';

const ORIGIN='https://athar-demo.example.test';
const password='unique-demo-pass-01';
function browser(db, address='192.0.2.101'){
 let jar=new Map();
 async function req(path,method='GET',payload,expected=200,overrides={}) {
  const headers=new Headers({'cf-connecting-ip':address,'cookie':[...jar].map(([k,v])=>k+'='+v).join('; ')});
  if(method!=='GET'&&method!=='HEAD'){
   headers.set('origin',overrides.origin??ORIGIN);
   headers.set('content-type','application/json');
  }
  const response=await app.fetch(new Request(ORIGIN+path,{method,headers,body:payload===undefined?undefined:JSON.stringify(payload)}),{DB:db});
  for(const set of response.headers.getSetCookie()){
   assert.match(set,/; Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Strict/);
   const [raw] = set.split(';'); const idx=raw.indexOf('=');
   if(raw.slice(idx+1))jar.set(raw.slice(0,idx),raw.slice(idx+1)); else jar.delete(raw.slice(0,idx));
  }
  let data=null; if(method!=='HEAD')data=response.headers.get('content-type')?.startsWith('application/json')?await response.json():await response.text();
  assert.equal(response.status,expected,`${method} ${path}: ${JSON.stringify(data)}`);
  return {data,response};
 }
 return {req, cookieNames:()=>[...jar.keys()]};
}

test('D1 startup, bilingual market, self-hosted QR and protected demo disclosure',async t=>{
 const db=await createD1();t.after(()=>db.close());const web=browser(db);
 assert.deepEqual((await web.req('/api/health')).data,{ok:true,database:'d1',demo:true});
 const list=(await web.req('/api/market')).data;
 assert.equal(list.sellers.length,3);
 const dates=list.sellers.find(s=>s.slug==='oasis-dates').products[0];
 assert.deepEqual({id:dates.id,name:dates.name,arabic:dates.arabic,price:dates.price},{id:'dates',name:'Khalas Dates',arabic:'تمور خلاص',price:35});
 assert.ok(list.cities.includes('Madinat Zayed'));
 const svg=await web.req('/qr?slug=oasis-dates');
 assert.match(svg.response.headers.get('content-type'),/^image\/svg\+xml/);
 assert.match(svg.data,/^<svg /);assert.doesNotMatch(svg.data,/<script\b/);
 await web.req('/qr?slug=NotValid','GET',undefined,400);
 await web.req('/qr?slug=not-an-existing-shop','GET',undefined,404);
 const html=(await web.req('/')).response;
 assert.match(html.headers.get('content-security-policy'),/script-src 'self'/);
 assert.equal((await web.req('/api/impact')).data.verifiedSales,null);
});

test('seller registration, password/login/logout and cross-seller CRM privacy',async t=>{
 const db=await createD1();t.after(()=>db.close());const first=browser(db), peer=browser(db,'192.0.2.102'), anon=browser(db,'192.0.2.103');
 await first.req('/api/health');
 const form={name:'Demo A',arabic:'متجر تجريبي',city:'Liwa',email:'one@example.test',password};
 await first.req('/api/sellers/register','POST',{...form,email:'wrong@unapproved.tld'},400);
 const a=(await first.req('/api/sellers/register','POST',form,201)).data.seller;
 const b=(await peer.req('/api/sellers/register','POST',{...form,name:'Demo B',email:'second@example.test'},201)).data.seller;
 assert.notEqual(a.slug,b.slug);
 await first.req('/api/sellers/register','POST',form,409);
 assert.deepEqual(first.cookieNames(),['__Host-athar-seller']);
 assert.equal((await first.req('/api/session')).data.seller.slug,a.slug);
 await anon.req('/api/crm','GET',undefined,401);
 await anon.req('/api/products','POST',{name:'Test',price:1},401);
 await first.req('/api/crm','POST',{name:'Sample contact',note:'test',followup:'2026-12-18',consent:false},400);
 const c=(await first.req('/api/crm','POST',{name:'Sample contact',note:'demo note',followup:'2026-12-18',consent:true},201)).data.id;
 assert.equal((await first.req('/api/crm')).data.contacts[0].consent,true);
 assert.equal((await peer.req('/api/crm')).data.contacts.length,0);
 await peer.req('/api/crm/'+c,'PATCH',{note:'other tenant cannot change this'},404);
 await first.req('/api/crm/'+c,'PATCH',{note:'new note',followup:'2026-12-20'});
 assert.equal((await first.req('/api/crm')).data.contacts[0].note,'new note');
 await first.req('/api/crm/'+c,'PATCH',{revoke:true});
 const gone=(await first.req('/api/crm')).data.contacts[0];
 assert.equal(gone.consent,false);assert.equal(gone.note,'');assert.equal(gone.name,'[withdrawn]');assert.equal(gone.followup,'');
 await first.req('/api/crm/'+c,'PATCH',{note:'restore'},404);
 await first.req('/api/sellers/logout','POST',{});
 assert.deepEqual(first.cookieNames(),[]);
 await first.req('/api/crm','GET',undefined,401);
 await first.req('/api/sellers/login','POST',{email:form.email,password:'wrong-demo-pass-999'},401);
 const logged=await first.req('/api/sellers/login','POST',{email:form.email,password});
 assert.equal(logged.data.seller.slug,a.slug);
 const secret=await db.prepare('SELECT login_hash,password_hash FROM sellers WHERE slug=?').bind(a.slug).first();
 assert.match(secret.login_hash,/^[a-f0-9]{64}$/);assert.match(secret.password_hash,/^[a-f0-9]{64}$/);
 assert.notEqual(secret.password_hash,password);
});

test('end-to-end seller listing, anonymous passport, box/demand, city totals and revocation',async t=>{
 const db=await createD1();t.after(()=>db.close());const host=browser(db), shopper=browser(db,'192.0.2.202'), stranger=browser(db,'192.0.2.205');
 await host.req('/api/health');
 const s=(await host.req('/api/sellers/register','POST',{name:'Test Demo Seller',arabic:'متجر عرض',city:'Liwa',email:'showcase@example.test',password},201)).data.seller;
 const product=(await host.req('/api/products','POST',{name:'Trial Box',arabic:'صندوق تجريبي',price:'19.90'},201)).data.product;
 assert.equal(product.price,19.9);
 assert.equal((await shopper.req('/api/market')).data.sellers.find(r=>r.slug===s.slug).products[0].id,product.id);
 await shopper.req('/api/favorites','POST',{slug:s.slug,enabled:true},403,{origin:'https://independent.example.test'});
 assert.equal(shopper.cookieNames().length,0);
 await shopper.req('/api/favorites','POST',{slug:s.slug,enabled:true});
 assert.deepEqual((await shopper.req('/api/session')).data.favorites,[s.slug]);
 assert.deepEqual((await stranger.req('/api/session')).data.favorites,[]);
 await shopper.req('/api/favorites','POST',{slug:s.slug,enabled:false});
 assert.deepEqual((await shopper.req('/api/session')).data.favorites,[]);
 const base={slug:s.slug,product:product.id,city:'Liwa',quantity:3,consent:true};
 await shopper.req('/api/requests','POST',{...base,kind:'demand',consent:false},400);
 await shopper.req('/api/requests','POST',{...base,kind:'demand',product:'dates'},404);
 await shopper.req('/api/requests','POST',{...base,kind:'demand',quantity:null},400);
 const ids={};
 for(const kind of ['order','box','demand']) ids[kind]=(await shopper.req('/api/requests','POST',{...base,kind},201)).data.id;
 assert.equal((await shopper.req('/api/requests')).data.requests.length,3);
 assert.deepEqual((await stranger.req('/api/requests')).data.requests,[]);
 assert.equal((await host.req('/api/crm')).data.requests.length,3);
 await stranger.req('/api/request-status','POST',{id:ids.order,status:'accepted'},401);
 await host.req('/api/request-status','POST',{id:ids.order,status:'contacted'});
 assert.equal((await shopper.req('/api/requests')).data.requests.find(r=>r.id===ids.order).status,'contacted');
 let impact=(await shopper.req('/api/impact')).data;
 assert.ok(impact.demo);assert.equal(impact.requestCount,3);assert.equal(impact.boxCount,1);assert.equal(impact.verifiedSales,null);
 assert.deepEqual(impact.byCity,[{city:'Liwa',count:1,quantity:3}]);
 await stranger.req('/api/requests/'+ids.demand,'PATCH',{revoke:true},404);
 await shopper.req('/api/requests/'+ids.demand,'PATCH',{revoke:true});
 const revoked=(await shopper.req('/api/requests')).data.requests.find(r=>r.id===ids.demand);
 assert.equal(revoked.status,'withdrawn');await host.req('/api/request-status','POST',{id:ids.demand,status:'accepted'},404);
 impact=(await shopper.req('/api/impact')).data;
 assert.equal(impact.demandCount,0);assert.deepEqual(impact.byCity,[]);
 const assistant=(await host.req('/api/marketing','POST',{product:'Trial Box',tone:'formal',language:'ar'})).data;
 assert.equal(assistant.mode,'rules');assert.equal(assistant.model,false);assert.match(assistant.message,/Trial Box/);
});
