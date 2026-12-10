import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../dist/server/index.js';
import {createD1} from './sqlite-d1.mjs';
import {predictAtharIntent as predict} from '../athar-ai-intent.mjs';
import {atharSafePrompt as prompt,atharDraftLooksUsable as usable} from '../public/athar-ai-model.mjs';
const origin='https://athar-test.example.test';
function client(db){
 let cookie='';
 return async (path,input,expected=200,orig=origin)=>{
  const headers={cookie};
  if(input!==undefined){headers.origin=orig;headers['content-type']='application/json';}
  const r=await app.fetch(new Request(origin+'/api/'+path,{method:input===undefined?'GET':'POST',headers,
   body:input===undefined?undefined:JSON.stringify(input)}),{DB:db});
  const ck=r.headers.get('set-cookie');if(ck)cookie=ck.split(';')[0];
  const out=await r.json();assert.equal(r.status,expected,JSON.stringify(out));return out;
 };
}
test('learned bilingual intent infers unseen paraphrases and abstains on ambiguous requests',()=>{
 for(const [s,x] of [['Arabic roasted beans','coffee'],['تمرات رخوة','dates'],['عسل على التوست','honey'],['hand woven vase','other']])assert.equal(predict(s)?.category,x);
 assert.equal(predict('هدية لزوجتي'),null);
});
test('recommendation Worker uses only current public catalog, shopper session and budget',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const a=client(db), b=client(db);
 await a('market');
 await a('favorites',{slug:'oasis-dates',enabled:true});
 assert.equal((await a('ai/recommend',{useFavorites:true})).items[0].id,'dates');
 assert.equal((await a('ai/recommend',{useFavorites:false})).items[0].id,'coffee');
 assert.equal((await b('ai/recommend',{useFavorites:true,favorites:['oasis-dates']})).items[0].id,'coffee');
 const result=await a('ai/recommend',{budgetAed:'٤٠',interests:'حبوب محمصة للقهوة',language:'ar',city:'مزيرعة'});
 assert.equal(result.items[0].id,'coffee');assert.ok(result.model);
 assert.ok(result.items.every(x=>x.price<=40));assert.equal(result.plans.groups.length,0);
 await a('ai/recommend',{budgetAed:-1},400);
 await a('ai/recommend',{interests:'dates'},403,'https://another.example.test');
});
test('seller insight and active consent are isolated from other sessions and public metrics',async t=>{
 const db=await createD1();t.after(()=>db.close());
 const seller=client(db), other=client(db);
 await seller('sellers/demo',{},201);
 const {contacts}=await seller('crm'), contactId=contacts[0].id;
 assert.equal((await seller('ai/check-consent',{contactId})).consent,true);
 await other('ai/seller-insights',undefined,401);
 await other('sellers/demo',{},201);
 await other('ai/check-consent',{contactId},404);
 const pub=await other('ai/economic-insights');
 assert.equal(pub.observed.requests,0);
 assert.equal(pub.verifiedCommerce.verifiedRevenueAed,null);
 const own=await seller('ai/seller-insights');
 assert.equal(own.observed.requests,1);assert.equal(own.forecast.estimate,null);
 assert.deepEqual((await seller('ai/seller-facts')).observed,{});
});
test('local prompt excludes identity, rejects direct contact details and keeps only approved aggregates',()=>{
 const p=prompt({task:'personalized',language:'ar',fields:{product:'تمر خلاص',details:'إعادة الطلب',contactId:'private-id',consent:true}});
 assert.doesNotMatch(JSON.stringify(p),/private-id/);
 assert.throws(()=>prompt({task:'personalized',fields:{product:'Dates',consent:false}}),/active customer consent/i);
 assert.throws(()=>prompt({task:'campaign',fields:{product:'Dates',details:'email x@y.example'}}),/Remove contacts/);
 const b=prompt({task:'business',facts:{observed:{requests:7,note:'not sent'},requestEstimate:{estimate:4}}});
 assert.match(JSON.stringify(b),/estimatedDemoRequestsPerWeek/);assert.doesNotMatch(JSON.stringify(b),/not sent/);
});

test('browser filter refuses wrong language and repetitive drafts rather than pretending to translate',()=>{
 assert.equal(usable('Soft dates from Liwa.','ar'),false);
 assert.equal(usable('تمر ليوا طري طري طري طري طري طري','ar'),false);
 assert.equal(usable('تمر طري من مزارع ليوا.','ar'),true);
 assert.equal(usable('This is a draft product description.','en'),true);
});
