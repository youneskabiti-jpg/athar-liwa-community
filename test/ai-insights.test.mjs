import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {sellerInsights,publicInsights,modelFacts} from '../athar-ai-insights.mjs';

const appRoot=process.env.ATHAR_BASE?resolve(process.env.ATHAR_BASE):fileURLToPath(new URL('..',import.meta.url));
const {openDb}=await import(pathToFileURL(join(appRoot,'railway/sqlite.mjs')));
const now=Date.parse('2026-12-09T12:00:00Z'), week=604_800_000, start=Date.parse('2026-10-11T20:00:00Z');
async function fixture(t){
 const dir=await mkdtemp(join(os.tmpdir(),'athar-insights-'));
 const db=openDb(join(dir,'demo.sqlite'),join(appRoot,'drizzle'));
 t.after(async()=>{db.close();await rm(dir,{force:true,recursive:true})});
 const run=(sql,...args)=>db.prepare(sql).bind(...args).run();
 for(const [slug,isPrivate] of [['market-a',0],['market-b',0],['private-demo-c',1]]){
  await run('INSERT INTO sellers(slug,name,arabic,city,demo_private,created) VALUES(?,?,?,?,?,?)',
   slug,slug,slug,'Liwa',isPrivate,'2026-10-01T00:00:00.000Z');
  await run('INSERT INTO products(id,slug,name,arabic,price_cents) VALUES(?,?,?,?,?)','product-'+slug,slug,'Coffee','قهوة',2200);
 }
 for(const v of ['visitor-1','visitor-2','visitor-3','visitor-4'])await run('INSERT INTO visitors(token_hash,expires) VALUES(?,?)',v,9999999999);
 let seq=0;
 const req=({slug='market-a',kind='order',status='new',visitor='visitor-1',consent='demo',created=start,city='Liwa',qty=2}={})=>
  run('INSERT INTO requests(id,visitor,slug,product,kind,city,quantity,status,consent_version,created) VALUES(?,?,?,?,?,?,?,?,?,?)',
   'req-'+(++seq),visitor,slug,'product-'+slug,kind,city,qty,status,consent,new Date(created).toISOString());
 const contact=(id,slug,followup,consent='demo',revoked=null)=>run(
  'INSERT INTO crm(id,slug,name,note,followup,consent_version,revoked_at) VALUES(?,?,?,?,?,?,?)',
  id,slug,'secret-alias-'+id,'secret-note-'+id,followup,consent,revoked);
 return {db,req,contact};
}

test('seller analytics is scoped and privacy-conscious, with due consented follow-ups only',async t=>{
 const {db,req,contact}=await fixture(t);
 await req({status:'accepted'});await req({status:'contacted'});
 await req({slug:'market-b'});await req({status:'declined'});await req({status:'withdrawn',consent:null});
 await req({consent:null});await req({created:now+week});
 await contact('due-a','market-a','2026-12-09');await contact('future-a','market-a','2026-12-10');
 await contact('revoked-a','market-a','2026-12-07','demo','2026-12-08');await contact('missing-consent','market-a','2026-12-05',null);
 await contact('due-b','market-b','2026-12-04');
 const x=await sellerInsights(db,'market-a',{now});
 assert.deepEqual(x.observed,{requests:2,newRequests:0,acceptedRequests:1,engagedVisitors:1,repeatRequestVisitors:1,activeConsentedContacts:2,crmDue:1});
 assert.deepEqual(x.privateWorklist.contacts,[{id:'due-a',followup:'2026-12-09',action:'review_consent_before_followup'}]);
 assert.deepEqual(x.privateWorklist.requests.map(r=>r.id),['req-2']);
 assert.equal(x.verifiedCommerce.verifiedRevenueAed,null);
 assert.equal(x.verifiedCommerce.repeatPurchases,null);
 assert.equal(x.forecast.status,'insufficient_data');
 for(const forbidden of ['visitor-1','secret-alias','secret-note','due-b','product-market-b'])assert.ok(!JSON.stringify(x).includes(forbidden));
 assert.deepEqual(modelFacts(x).observed,{});
 await assert.rejects(sellerInsights(db,"market-a' OR 1=1",{now}),/Verified seller scope/);
});

test('public dashboard privacy suppresses small demand groups and private workspace activity',async t=>{
 const {db,req}=await fixture(t);
 for(const visitor of ['visitor-1','visitor-2','visitor-3'])await req({kind:'demand',city:'Liwa',visitor});
 for(let i=0;i<4;i++)await req({kind:'demand',city:'Dubai',visitor:'visitor-1'});
 await req({kind:'demand',city:'Dubai',visitor:'visitor-2',status:'withdrawn'});
 await req({slug:'private-demo-c',kind:'demand',city:'Dubai',visitor:'visitor-2'});
 await req({slug:'private-demo-c',kind:'demand',city:'Dubai',visitor:'visitor-3'});
 const x=await publicInsights(db,{now});
 assert.equal(x.observed.sellers,2);
 assert.equal(x.observed.products,2);
 assert.equal(x.observed.requests,7);
 assert.equal(x.weekly[0].requests,7);
 assert.deepEqual(x.cityDemand,[{city:'Liwa',requests:3,unitsRequested:6}]);
 assert.equal(x.estimates,null);
 assert.equal(modelFacts(x).observed.requests,7);
 for(const forbidden of ['Dubai','visitor-1','private-demo-c','req-1'])assert.ok(!JSON.stringify(x).includes(forbidden));
});
test('forecast uses complete Monday-to-Sunday UAE weeks, evidence threshold and no sales claim',async t=>{
 const {db,req}=await fixture(t);
 for(let i=0;i<8;i++){
  for(let j=0;j<4;j++)await req({created:start+i*week+j,visitor:'visitor-'+(j+1)});
 }
 for(let i=0;i<5;i++)await req({created:start+8*week+i});
 const x=await sellerInsights(db,'market-a',{now});
 assert.equal(x.observed.requests,37);
 assert.equal(x.weekly[0].weekOf,'2026-10-12');
 assert.equal(x.weekly.at(-1).weekOf,'2026-11-30');
 assert.deepEqual(x.weekly.map(v=>v.requests),Array(8).fill(4));
 assert.equal(x.forecast.status,'estimate');
 assert.equal(x.forecast.estimate,4);
 assert.equal(x.forecast.targetWeekOf,'2026-12-07');
 assert.equal(x.forecast.evidence.requestsObserved,32);
 assert.equal(modelFacts(x).requestEstimate.estimate,4);
 for(const forbidden of ['product-','req-','visitor-','privateWorklist'])assert.ok(!JSON.stringify(modelFacts(x)).includes(forbidden));
});
test('high recent counts do not trigger a forecast without full observation history',async t=>{
 const {db,req}=await fixture(t);
 for(let i=1;i<8;i++)for(let j=0;j<4;j++)await req({created:start+i*week+j});
 const x=await sellerInsights(db,'market-a',{now});
 assert.equal(x.forecast.evidence.requestsObserved,28);
 assert.equal(x.forecast.estimate,null);
});
test('contact follow-up deadline follows the UAE calendar date at local midnight',async t=>{
 const {db,contact}=await fixture(t);
 await contact('due-tomorrow','market-a','2026-12-10');
 for(const [ts, expected] of [['2026-12-09T19:59:59.999Z',0],['2026-12-09T20:00:00.000Z',1]]){
  assert.equal((await sellerInsights(db,'market-a',{now:ts})).observed.crmDue,expected);
 }
});
