import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {request} from 'node:http';
import {mkdtemp,mkdir,chmod,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openDb} from '../sqlite.mjs';
import {bootstrapOwnerInvite} from './invite-auth.mjs';
import {createCommerceReviewRouter} from './review-http.mjs';

const origin='https://athar-test.up.railway.app', host=new URL(origin).host;
const api='/api/commerce-review/';
const pass='temporary-synthetic-fixture-123';

async function boot(env,t){
 const p=spawn(process.execPath,['railway/server.mjs'],{env,stdio:['ignore','pipe','pipe']});
 const stop=async()=>{if(p.exitCode!==null||p.signalCode!==null)return;const done=once(p,'exit');p.kill('SIGTERM');await done;};
 t.after(stop);
 let output='',stderr='';p.stderr.on('data',chunk=>stderr+=chunk);
 const port=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Review startup timed out.')),6000);
  p.once('error',e=>{clearTimeout(timer);reject(e);});
  p.once('exit',()=>{clearTimeout(timer);reject(Error('Review did not start: '+stderr));});
  p.stdout.on('data',chunk=>{output+=chunk;const m=/adapter ready on (\d+)/.exec(output);
   if(m){clearTimeout(timer);resolve(Number(m[1]));}});
 });
 return {port,stop};
}
function access(port,path,{value,gate,cookie,from=origin,hostname=host}={}){
 const post=value!==undefined,body=post?JSON.stringify(value):undefined;
 const headers={host:hostname,...(gate?{authorization:'Bearer '+gate}:{}),...(cookie?{cookie}:{}),
  ...(post?{origin:from,'content-type':'application/json','content-length':Buffer.byteLength(body)}:{})};
 return new Promise((resolve,reject)=>{
  const req=request({host:'127.0.0.1',port,path,method:post?'POST':'GET',headers},res=>{
   let data='';res.setEncoding('utf8');res.on('data',x=>data+=x);
   res.on('end',()=>{try{resolve({status:res.statusCode,data:JSON.parse(data),headers:res.headers});}catch(e){reject(e);}});
  });
  req.on('error',reject);req.setTimeout(8000,()=>req.destroy(Error('Request timed out.')));req.end(body);
 });
}
function sessionCookie(result){
 assert.equal(result.status,200,JSON.stringify(result.data));
 const c=result.headers['set-cookie'][0];assert.match(c,/^__Host-athar_review=[a-f0-9]{64};/);
 for(const x of ['Path=/','Secure','HttpOnly','SameSite=Strict'])assert.ok(c.split('; ').includes(x));
 assert.deepEqual(result.data,{ok:true});return c.split(';')[0];
}

test('isolated HTTP router gates seller, owner and synthetic customer order flow',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'athar-railway-test-'));
 try{
  const sub=join(dir,'athar-commerce-review-v1');await mkdir(sub,{mode:0o700});
  const file=join(sub,'athar-production-preview.sqlite3');
  const migrations=fileURLToPath(new URL('../../dist/drizzle-commerce-review',import.meta.url));
  const db=openDb(file,migrations,{nativeOnly:true});let ownerInvite;
  try {
   db.exec(`INSERT INTO commerce_sellers(id,display_name,state) VALUES ('a','Synthetic A','active'),('b','Synthetic B','active');
   INSERT INTO commerce_inventory(seller_id,sku,stock_grams) VALUES ('a','sample',1000),('b','sample',500);`);
   ownerInvite=bootstrapOwnerInvite(db,'fixture.owner');
   const hosted=createCommerceReviewRouter(db);
   for(const path of [api+'fixture-orders',api+'seller/orders/test/confirm']){
    const response={writeHead(c){this.status=c;},end(){}};
    await hosted({method:'POST',headers:{origin}},response,{origin,path,readBody:()=>{throw Error('unexpected body read')}});
    // Fixture submit is blocked before reading; confirm is also unavailable.
    assert.equal(response.status,404);
   }
  } finally {db.close();}
  await chmod(file,0o600);
  const gate=randomBytes(32).toString('hex');
  const app=await boot({PATH:process.env.PATH,ATHAR_RUNTIME:'local-preview-test',ATHAR_TEST_PUBLIC_ORIGIN:origin,
   ATHAR_LOCAL_DATA_DIR:dir,ATHAR_LOCAL_TEST_COMMERCE_REVIEW:'enabled',
   ATHAR_PREVIEW_ACCESS_SHA256:createHash('sha256').update(gate).digest('hex'),PORT:'0'},t);
  try{
   const call=(path,opts={})=>access(app.port,api+path,{gate,...opts});
   assert.equal((await access(app.port,api+'session')).status,404);
   assert.equal((await call('session',{hostname:'wrong.test'})).status,421);
   assert.equal((await call('session')).status,401);
   assert.equal((await call('auth/bootstrap',{value:{}})).status,404);
   assert.equal((await call('auth/redeem',{from:'https://wrong.test',value:{inviteToken:ownerInvite.token,password:pass}})).status,403);
   const oc=sessionCookie(await call('auth/redeem',{value:{inviteToken:ownerInvite.token,password:pass}}));
   assert.deepEqual((await call('session',{cookie:oc})).data,{role:'owner',sellerId:null});
   const invites=[];
   for(const slug of ['a','b']){
    const r=await call('owner/seller-invites',{cookie:oc,value:{sellerId:slug,handle:'fixture.'+slug}});
    assert.equal(r.status,201);invites.push(r.data.invite);
   }
   const sa=sessionCookie(await call('auth/redeem',{value:{inviteToken:invites[0],password:pass}}));
   const sb=sessionCookie(await call('auth/redeem',{value:{inviteToken:invites[1],password:pass}}));
   assert.equal((await call('owner/seller-invites',{cookie:sa,value:{sellerId:'b',handle:'fixture.forbidden'}})).status,403);
   const checkout={sellerId:'a',requestKey:'a'.repeat(32),lines:[{sku:'sample',grams:400}]};
   assert.equal((await call('fixture-orders',{value:{...checkout,customerRef:'b'.repeat(32)}})).status,400);
   const created=await call('fixture-orders',{value:checkout});assert.equal(created.status,201);
   assert.equal((await call('fixture-orders',{value:checkout})).data.replayed,true);
   assert.deepEqual((await call('seller/orders',{cookie:sb})).data,{orders:[]});
   assert.equal((await call('owner/overview',{cookie:sa})).status,403);
   const overview=await call('owner/overview',{cookie:oc});
   assert.equal(overview.status,200);assert.equal(overview.headers['cache-control'],'no-store');
   assert.deepEqual(overview.data,{sellersPending:0,sellersActive:2,sellersSuspended:0,ordersRequested:1,ordersConfirmed:0,zeroStockSkus:0});
   assert.equal((await call('seller/panel',{cookie:oc})).status,403);
   assert.deepEqual((await call('seller/panel',{cookie:sb})).data,{inventory:[{sku:'sample',stockGrams:500}],orders:[]});
   assert.equal((await call('seller/orders',{cookie:sa})).data.orders[0].lines[0].grams,400);
   const path='seller/orders/'+created.data.id+'/confirm';
   assert.equal((await call(path,{cookie:sb,value:{}})).status,404);
   assert.equal((await call(path,{cookie:oc,value:{}})).status,403);
   assert.equal((await call(path,{cookie:sa,value:{actorAccountId:'spoof'}})).status,400);
   assert.equal((await call(path,{cookie:sa,value:{}})).data.replayed,false);
   assert.equal((await call(path,{cookie:sa,value:{}})).data.replayed,true);
   const logout=await call('auth/logout',{cookie:sa,value:{}});assert.equal(logout.status,200);
   assert.equal((await call('session',{cookie:sa})).status,401);
  } finally {await app.stop();}
  const out=openDb(file,migrations,{nativeOnly:true});
  try{
   assert.equal(out.prepare("SELECT stock_grams AS n FROM commerce_inventory WHERE seller_id='a' AND sku='sample'").get().n,600);
   assert.equal(out.prepare("SELECT stock_grams AS n FROM commerce_inventory WHERE seller_id='b' AND sku='sample'").get().n,500);
   assert.equal(out.prepare('SELECT count(*) AS n FROM commerce_notice_outbox').get().n,1);
   assert.equal(out.prepare('SELECT count(*) AS n FROM commerce_stock_events').get().n,1);
  } finally {out.close();}
 }finally{await rm(dir,{recursive:true,force:true});}
});
