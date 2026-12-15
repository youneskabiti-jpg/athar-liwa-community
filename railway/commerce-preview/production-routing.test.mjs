import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {config} from '../server.mjs';
import {createCommerceReviewRouter} from './review-http.mjs';
import {bootstrapOwnerInvite,createInviteAuth} from './invite-auth.mjs';

const source=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const id='12345678-1234-1234-1234-123456789abc';
test('production mode cannot start for known demo identities or with real requests enabled',()=>{
 const flags={ATHAR_RUNTIME:'railway-production',ATHAR_PRODUCTION_PROJECT_ID:id,
  ATHAR_PRODUCTION_ENVIRONMENT_ID:id,ATHAR_PRODUCTION_SERVICE_ID:id,
  RAILWAY_PROJECT_ID:id,RAILWAY_ENVIRONMENT_ID:id,RAILWAY_SERVICE_ID:id};
 assert.throws(()=>config({...flags,ATHAR_REAL_REQUESTS:'enabled'}),/Real requests are disabled/);
 assert.throws(()=>config({...flags,RAILWAY_SERVICE_ID:'99d974db-144e-46ec-a26a-867d161f7fd0'}),/refuses the demo/);
 assert.throws(()=>config({...flags,RAILWAY_ENVIRONMENT_ID:'77f55cb1-bfeb-474f-b00a-595e45d3f2a7'}),/refuses the demo/);
 assert.throws(()=>config({...flags,RAILWAY_PUBLIC_DOMAIN:'athar-365-production.up.railway.app'}),/refuses the demo/);
 assert.throws(()=>config({...flags,RAILWAY_PROJECT_ID:'wrong'}),/Exact Railway production identity/);
 assert.throws(()=>config(flags),/verified persistent volume/);
});

test('fresh production schema and API mode are separate, narrowly scoped and never activate ordering',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec('PRAGMA foreign_keys=ON');
 db.exec(source('../../drizzle-production/0000_production.sql'));
 for(const file of ['0001_orders.sql','0002_auth.sql'])db.exec(source('./'+file));
 for(const table of ['commerce_accounts','commerce_sellers','commerce_inventory','commerce_orders','commerce_auth_invites'])
  assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,0);
 assert.throws(()=>createInviteAuth(db),{code:'COMMERCE_PREVIEW_DATABASE_REQUIRED'});
 assert.throws(()=>createCommerceReviewRouter(db,{deploymentMode:'production',localFixture:true}),/ROUTING_MODE_REFUSED/);
 const mode={databaseMode:'production'};
 const ownerInvite=bootstrapOwnerInvite(db,'factory.owner',mode);
 const auth=createInviteAuth(db,mode);
 const password='synthetic-fixture-password';
 const owner=await auth.redeem({inviteToken:ownerInvite.token,password});
 db.exec(`INSERT INTO commerce_sellers(id,display_name,state) VALUES('a','Synthetic A','active'),('b','Synthetic B','active');
  INSERT INTO commerce_inventory(seller_id,sku,stock_grams) VALUES ('a','sample-a',300),('b','sample-b',0);`);
 const sellerInvite=auth.issueSellerInvite({ownerToken:owner.token,sellerId:'a',handle:'factory.seller'});
 const seller=await auth.redeem({inviteToken:sellerInvite.token,password});
 const route=createCommerceReviewRouter(db,{deploymentMode:'production'});
 const origin='https://athar-fixture.up.railway.app';
 async function invoke(path,{token,key='__Host-athar_commerce',method='GET'}={}){
  let out={};
  const response={writeHead(status,headers){out={status,headers};},end(json){out.value=JSON.parse(json);}};
  await route({method,headers:{origin,...(token?{cookie:key+'='+token}:{})}},response,
   {origin,path,readBody:()=>{throw Error('No body may be read here.')}});
  return out;
 }
 assert.equal((await invoke('/api/commerce-review/owner/overview',{token:owner.token})).status,404);
 assert.equal((await invoke('/api/commerce/owner/overview',{token:seller.token})).status,403);
 assert.equal((await invoke('/api/commerce/owner/overview',{token:owner.token,key:'__Host-athar_review'})).status,403);
 const dashboard=await invoke('/api/commerce/owner/overview',{token:owner.token});
 assert.equal(dashboard.status,200);assert.equal(dashboard.headers['cache-control'],'no-store');
 assert.deepEqual(dashboard.value,{sellersPending:0,sellersActive:2,sellersSuspended:0,ordersRequested:0,ordersConfirmed:0,zeroStockSkus:1});
 assert.equal((await invoke('/api/commerce/seller/panel',{token:owner.token})).status,403);
 const panel=await invoke('/api/commerce/seller/panel',{token:seller.token});
 assert.deepEqual(panel.value,{orders:[],inventory:[{sku:'sample-a',stockGrams:300}]});
 for(const path of ['/api/commerce/fixture-orders','/api/commerce/seller/orders/fixture/confirm','/api/commerce/orders','/api/commerce/auth/bootstrap'])
  assert.equal((await invoke(path,{token:seller.token,method:'POST'})).status,404);
 assert.equal(db.prepare('SELECT count(*) AS n FROM commerce_notice_outbox').get().n,0);
});
