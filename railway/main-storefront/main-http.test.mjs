import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {openDb} from '../sqlite.mjs';
import {bootstrapOwnerInvite,createInviteAuth} from '../commerce-preview/invite-auth.mjs';

test('MAIN real HTTP pilot: empty catalogue, explicit consent, store isolation, and no Demo, ordering or owner exposure',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'athar-railway-test-'));
 const gate='e'.repeat(64),sha=createHash('sha256').update(gate).digest('hex');
 const migrations=new URL('../../dist/drizzle-commerce-production/',import.meta.url).pathname;
 async function boot(){
  const child=spawn(process.execPath,['railway/server.mjs'],{env:{PATH:process.env.PATH,PORT:'0',
   ATHAR_RUNTIME:'local-main-test',ATHAR_LOCAL_DATA_DIR:dir,ATHAR_PRODUCTION_ACCESS_SHA256:sha},stdio:['ignore','pipe','pipe']});
  let error='';child.stderr.on('data',chunk=>error+=chunk);
  t.after(async()=>{if(child.exitCode===null){const done=once(child,'exit');child.kill();await done;}});
  const port=await new Promise((yes,no)=>{
   const deadline=setTimeout(()=>no(Error('MAIN listener timed out')),8000);
   child.once('exit',()=>{clearTimeout(deadline);no(Error(error));});
   child.stdout.on('data',chunk=>{
    const match=/ready on (\d+)/.exec(String(chunk));if(match){clearTimeout(deadline);yes(match[1]);}
   });
  });
  return {child,root:'http://127.0.0.1:'+port};
 }
 let host;
 try{
  host=await boot();
  async function request(path,payload,{cookie,authorization,origin=host.root}={}){
   const headers={...(payload===undefined?{}:{origin,'content-type':'application/json'}),...(cookie?{cookie}:{}),...(authorization?{authorization}:{} )};
   const response=await fetch(host.root+path,{headers,...(payload===undefined?{}:{method:'POST',body:JSON.stringify(payload)})});
   return {status:response.status,cookie:response.headers.get('set-cookie'),data:(response.headers.get('content-type')??'').includes('application/json')?await response.json():await response.text()};
  }
  const main='/api/commerce/main/', pass='synthetic-fixture-password';
  assert.deepEqual((await request('/api/health')).data,{ok:true,mode:'main',demo:false});
  assert.match((await request('/')).data,/ATHAR 365/);
  assert.match((await request('/styles.css')).data,/market-hero/);
  assert.deepEqual((await request(main+'catalogue')).data,{products:[]});
  for(const path of ['/api/market','/api/sellers/demo','/app.js','/qr?slug=oasis-dates','/api/commerce/owner/overview'])assert.equal((await request(path)).status,404);
  assert.equal((await request('/api/commerce/orders',{})).status,404);
  assert.equal((await request(main+'seller-panel')).status,401);
  const authDb=openDb(join(dir,'athar-production-v1','athar-production.sqlite3'),migrations,{nativeOnly:true});
  let invites;
  try{
   assert.equal(authDb.prepare('SELECT count(*) AS n FROM commerce_accounts').get().n,0);
   assert.equal(authDb.prepare('SELECT count(*) AS n FROM commerce_sellers').get().n,0);
   const mode={databaseMode:'production'},auth=createInviteAuth(authDb,mode);
   const ownerInvite=bootstrapOwnerInvite(authDb,'fixture.owner',mode);
   assert.equal((await request(main+'redeem',{inviteToken:ownerInvite.token,password:pass,noticeAccepted:true})).status,404);
   const owner=await auth.redeem({inviteToken:ownerInvite.token,password:pass});
   authDb.exec(`INSERT INTO commerce_sellers(id,display_name,state) VALUES ('a','Synthetic A','active'),('b','Synthetic B','active'),('c','Synthetic C','suspended');
    INSERT INTO commerce_inventory(seller_id,sku,stock_grams) VALUES('a','a-sku',175),('b','b-sku',295),('c','c-sku',399);
    INSERT INTO commerce_main_public_catalogue(seller_id,sku,title_en,title_ar,published_at) VALUES('a','a-sku','Approved Dates','تمر معتمد',1),('c','c-sku','Suspended Item','غير متاح',1);`);
   invites=['a','b'].map(sellerId=>auth.issueSellerInvite({ownerToken:owner.token,sellerId,handle:'seller.'+sellerId}));
   assert.deepEqual((await request(main+'catalogue')).data,{products:[{sellerId:'a',titleEn:'Approved Dates',titleAr:'تمر معتمد',sellerName:'Synthetic A'}]});
   assert.equal((await request(main+'login',{handle:'fixture.owner',password:pass})).status,401);
   assert.equal((await request(main+'redeem',{inviteToken:invites[0].token,password:pass,noticeAccepted:false})).status,400);
   assert.equal((await request(main+'redeem',{inviteToken:invites[0].token,password:pass,noticeAccepted:true},{origin:'https://another.example.test'})).status,403);
   assert.equal(authDb.prepare('SELECT count(*) AS n FROM commerce_account_consent').get().n,0);
   const accounts=[];
   for(const [index,inv] of invites.entries()){
    const activated=await request(main+'redeem',{inviteToken:inv.token,password:pass,noticeAccepted:true});
    assert.equal(activated.status,200);assert.match(activated.cookie,/^__Host-athar_main=[0-9a-f]{64}; Path=\/; Max-Age=1800; HttpOnly; Secure; SameSite=Strict$/);
    const cookie=activated.cookie.split(';')[0];accounts.push(cookie);
    assert.deepEqual((await request(main+'seller-panel',undefined,{cookie})).data,{inventory:[{sku:index?'b-sku':'a-sku',stockGrams:index?295:175}]});
    assert.equal((await request('/api/commerce/owner/overview',undefined,{cookie,authorization:'Bearer '+gate})).status,403);
   }
   assert.equal(authDb.prepare("SELECT count(*) AS n FROM commerce_account_consent WHERE notice_version='athar-account-v1'").get().n,2);
   assert.equal((await request(main+'redeem',{inviteToken:invites[0].token,password:pass,noticeAccepted:true})).status,404);
   assert.equal((await request(main+'logout',{},{cookie:accounts[0]})).status,200);
   assert.equal((await request(main+'session',undefined,{cookie:accounts[0]})).status,401);
   const remaining=300_000-Date.now()%300_000;
   if(remaining<10_000)await new Promise(resolve=>setTimeout(resolve,remaining+20));
   for(let i=0;i<5;i++)assert.equal((await request(main+'login',{handle:'seller.a',password:'synthetic-invalid-password'})).status,401);
   assert.equal((await request(main+'login',{handle:'seller.a',password:pass})).status,429);
   assert.equal(authDb.prepare('SELECT count(*) AS n FROM commerce_orders').get().n,0);
   assert.equal(authDb.prepare('SELECT count(*) AS n FROM commerce_notice_outbox').get().n,0);
  }finally{authDb.close();}
  const done=once(host.child,'exit');host.child.kill();assert.deepEqual(await done,[0,null]);
  host=await boot();
  assert.equal((await request(main+'login',{handle:'seller.a',password:pass})).status,429);
  const ownerUnavailable=await request('/api/commerce/owner/overview');
  assert.equal(ownerUnavailable.status,404);
  const b=await request(main+'login',{handle:'seller.b',password:pass});assert.equal(b.status,200);
  assert.deepEqual((await request(main+'seller-panel',undefined,{cookie:b.cookie.split(';')[0]})).data,{inventory:[{sku:'b-sku',stockGrams:295}]});
 }finally{
  if(host?.child&&host.child.exitCode===null){const done=once(host.child,'exit');host.child.kill();await done;}
  rmSync(dir,{recursive:true,force:true});
 }
});
