import assert from 'node:assert/strict';
import test from 'node:test';
import {recommendMarket,suggestMarketPlans,groundMarketChoices} from '../athar-ai-market.mjs';
const item=(id,name,arabic,category,price,availability='available')=>({id,name,arabic,category,price,availability});
const seller=(slug,city,products,extra)=>({slug,city,name:slug,arabic:'متجر تجريبي',products,...extra});
const sellers=[
 seller('oasis-dates','Liwa',[item('dates','Khalas Dates','تمر خلاص','dates',35),item('private-price','Pear','كمثرى','other','5')]),
 seller('dune-honey','Liwa',[item('honey','Desert honey','عسل صحراوي','honey',48,'limited')]),
 seller('liwa-coffee','Mezairaa',[item('coffee','Arabic coffee','قهوة عربية','coffee',32)]),
 seller('dubai-coffee','Dubai',[item('coffee2','Fresh coffee','قهوة طازجة','coffee',52),item('out','Out of stock coffee','قهوة نفدت','coffee',20,'unavailable'),item('unknown','Unknown stock','قهوة غير مؤكدة','coffee',15,null)]),
 seller('hidden','Dubai',[item('hidden','Private coffee','قهوة خاصة','coffee',15)],{demo_private:1})
];
test('real public catalog details and budget are authoritative',()=>{
 const p=recommendMarket({sellers,language:'ar',interests:'أريد تمر تحت ٤٠ درهم',city:'ليوا',budgetAed:'٤٠٫٠٠'});
 assert.deepEqual(p.items.map(x=>[x.id,x.price,x.availability]),[['dates',35,'available']]);
 assert.deepEqual(p.filters,{city:'Liwa',budgetAed:40,cityInvalid:false,budgetInvalid:false,interestMatched:true});
 assert.equal(p.items[0].reasons.length,3);
 assert.ok(p.items[0].reasons.every(x=>/[\u0600-\u06ff]/.test(x)));
});
test('favors the selected city plus Passport and does not claim it ships',()=>{
 const p=recommendMarket({sellers,city:'دبي',interests:'Arabic coffee',favorites:['dubai-coffee','hidden']});
 assert.equal(p.items[0].id,'coffee2');
 assert.equal(p.items[0].city,'Dubai');
 assert.ok(p.items[0].reasons.includes('Saved in your Digital Passport'));
 assert.ok(p.items[0].reasons.includes('Seller is listed in your selected city'));
 assert.deepEqual(p.items.map(x=>x.id),['coffee2','coffee']);
});
test('invalid filters fail closed rather than bypassing price and city',()=>{
 for(const budgetAed of [NaN,-1,0.001,Infinity,'10 USD','<40'])assert.deepEqual(recommendMarket({sellers,budgetAed}).items,[]);
 assert.equal(recommendMarket({sellers,city:'unknown'}).filters.cityInvalid,true);
 assert.deepEqual(recommendMarket({sellers,city:'unknown'}).items,[]);
 assert.deepEqual(recommendMarket({sellers,budgetAed:0}).items,[]);
 assert.deepEqual(recommendMarket({sellers,budgetAed:31.99}).items,[]);
});
test('matches requested category, short budgets never show out-of-stock data',()=>{
 const p=recommendMarket({sellers,interests:'want honey',budgetAed:47.99});
 assert.deepEqual(p.items,[]);
 assert.deepEqual(recommendMarket({sellers,interests:'want honey',budgetAed:48}).items.map(x=>x.id),['honey']);
});
test('group thresholds only support actual demo intent counts with no delivery promises',()=>{
 const recommendations=recommendMarket({sellers});
 const row={city:'دبي',slug:'oasis-dates',product:'dates',requests:3,quantity:6};
 const plans=suggestMarketPlans({recommendations,city:'Dubai',minRequests:1,
  demand:[row,{...row},{...row,slug:'hidden',product:'hidden',requests:100,quantity:101},
  {...row,slug:'dune-honey',product:'honey',requests:2},{...row,city:'Other',requests:10,quantity:10},{...row,city:'Liwa',requests:10,quantity:10}]});
 assert.equal(plans.minRequests,3);
 assert.equal(plans.groups.length,1);
 assert.deepEqual(plans.groups[0],{city:'Dubai',slug:'oasis-dates',product:'dates',requests:3,quantity:6,
  basis:'observed-demo-interest',deliveryStatus:'unconfirmed',suggestion:'Ask the seller whether one city pickup point or one delivery window is possible. Capacity, fees and availability are not confirmed.'});
 assert.ok(plans.box.every(r=>r.status==='interest-only'&&r.quantity===1&&r.city==='Dubai'&&!Object.hasOwn(r,'finalPrice')));
});
test('model choices can point only to trusted returned items and cannot rewrite facts',()=>{
 const recommendations=recommendMarket({sellers,interests:'dates',budgetAed:36});
 const choices=groundMarketChoices(['nonexistent',{id:'dates',price:1},'dates','dates','honey'],recommendations);
 assert.deepEqual(choices.map(p=>[p.id,p.price]),[['dates',35]]);
 assert.deepEqual(groundMarketChoices('dates',recommendations),[]);
});
