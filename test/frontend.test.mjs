import vm from 'node:vm';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const base = new URL('../', import.meta.url);
const {createD1}=await import(new URL('test/sqlite-d1.mjs', base));
const app=(await import(new URL('dist/server/index.js', base))).default;
const db=await createD1();
const code=await readFile(new URL('public/app.js', base),'utf8');
const origin='https://athar.example.test';
function client(query='',remote='192.0.2.80',memory=new Map()){
  const element=()=>({addEventListener(t,f){this[t]=f;},focus(){},scrollIntoView(){},setAttribute(){},querySelectorAll(){return [];},dataset:{},style:{},innerHTML:'',textContent:''});
  const els=Object.fromEntries(['#main','#nav','#lang','#notice','#footer-note','#market-stores','#order-form','#marketing-text','#catalog-results','#catalog-categories','#catalog-search'].map(k=>[k,element()]));
  const document={querySelector:k=>els[k],documentElement:{}};
  const cookies=new Map(),loc={search:query};
  const net=async(path,o)=>{
    const h={'cf-connecting-ip':remote,'cookie':[...cookies].map(([k,v])=>k+'='+v).join('; '),...o.headers};
    if (o.method!=='GET')h.origin=origin;
    const res=await app.fetch(new Request(origin+path,{method:o.method,body:o.body,headers:h}),{DB:db});
    for(const set of res.headers.getSetCookie()){const [key,val]=set.split(';')[0].split('='); if(val) cookies.set(key,val);else cookies.delete(key);}
    return res;
  };
  const env={document,location:loc,URLSearchParams,history:{replaceState:(a,b,u)=>{loc.search=new URL(u,origin).search;}},
   localStorage:{getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)},fetch:net,window:{scrollTo(){}},
   setTimeout:()=>1,clearTimeout(){},confirm:()=>true,requestAnimationFrame:fn=>fn(),
   navigator:{clipboard:{async writeText(){}}},FormData:class {constructor(form){return Object.entries(form.values);}}};
  vm.runInNewContext(code,env);
  const until=async(fn,why)=>{for(let n=0;n<50;n++){if(fn()) return;await new Promise(r=>setTimeout(r,4));} throw Error(why+'. Toast: '+els['#notice'].textContent);};
  const includes=(str)=>els['#main'].innerHTML.includes(str);
  const ev=(data)=>({target:{closest:()=>({...element(),dataset:data})}});
  const main=els['#main'];
  return {document,loc,main,els,net,until,includes,async go(view,condition){
    els['#nav'].click(ev({view}));
    await until(condition || (()=>els['#nav'].innerHTML.includes('data-view="'+view+'" aria-current="page"')),'navigate '+view);
  }, act:data=>main.click(ev(data)),typeQuery:value=>main.input({target:{id:'catalog-search',value}}),form:async(mode,values,extras={})=>main.submit({preventDefault(){},target:{values,dataset:{form:mode,...extras},querySelector:element,reset(){}}})};
}
try{
 const persistence=new Map();const c=client('?seller=oasis-dates&product=dates','192.0.2.80',persistence); const p=client('','192.0.2.81');
 await c.until(()=>c.includes('Khalas Dates'),'market loaded'); await p.until(()=>p.includes('Khalas Dates'),'second buyer initial market');
 assert.match(c.main.innerHTML,/data-all="1"/);
 assert.match(c.main.innerHTML,/\/qr\?slug=oasis-dates/);
 assert.match(c.main.innerHTML,/item-card highlight/);
 assert.match(c.main.innerHTML,/\/product-dates\.webp/);
 assert.match(c.main.innerHTML,/stock available/);
 assert.match(c.main.innerHTML,/product=dates/);
 assert.match(c.main.innerHTML,/Soft, caramel-like Khalas dates/);
 await c.act({order:'oasis-dates',product:'dates'});
 assert.match(c.main.innerHTML,/id="order-form"/);
 assert.match(c.main.innerHTML,/value="dates" selected/);
 await c.act({closeOrder:'1'});
 assert.doesNotMatch(c.main.innerHTML,/id="order-form"/);
 p.typeQuery('LoCaL'); // arbitrary non-match should not throw
 p.typeQuery('KHALAS Liwa');
 assert.match(p.els['#catalog-results'].innerHTML,/Khalas Dates/);
 assert.doesNotMatch(p.els['#catalog-results'].innerHTML,/Desert Honey/);
 await p.act({resetFilters:'1'});
 await p.act({category:'honey'});
 assert.match(p.els['#catalog-results'].innerHTML,/Desert Honey/);
 assert.match(p.els['#catalog-results'].innerHTML,/stock limited/);
 assert.doesNotMatch(p.els['#catalog-results'].innerHTML,/Khalas Dates/);
 p.typeQuery('عَسَل');
 assert.match(p.els['#catalog-results'].innerHTML,/Desert Honey/);
 p.typeQuery('not-an-athar-product');
 assert.match(p.els['#catalog-results'].innerHTML,/No products match/);
 await p.act({resetFilters:'1'});
 assert.match(p.els['#catalog-results'].innerHTML,/Khalas Dates/);
 assert.match(p.els['#catalog-results'].innerHTML,/Desert Honey/);
 await c.act({favorite:'oasis-dates'}); await c.go('passport',()=>c.includes('Oasis Dates')); assert.match(c.main.innerHTML,/Your Liwa passport/);
 c.els['#lang'].click();assert.equal(c.document.documentElement.dir,'rtl');assert.match(c.main.innerHTML,/تمور الواحة/);
 const persisted=client('','192.0.2.83',persistence);
 await persisted.until(()=>persisted.includes('تمور خلاص'),'Arabic persisted across boot');
 assert.equal(persisted.document.documentElement.dir,'rtl');c.els['#lang'].click();
 await c.act({box:'oasis-dates',product:'dates'});
 assert.match(c.main.innerHTML,/value="dates" selected/);
 await c.form('request',{slug:'oasis-dates',product:'dates',city:'Liwa',quantity:'2',consent:'yes'},{kind:'box'}); assert.match(c.main.innerHTML,/Monthly box/);
 await c.go('demand'); await c.form('request',{slug:'oasis-dates',product:'dates',city:'Liwa',quantity:'4',consent:'yes'},{kind:'demand'}); assert.match(c.main.innerHTML,/4 units requested/);
 const ident=c.main.innerHTML.match(/data-withdraw="([^"]+)"/)?.[1];assert.ok(ident);await c.act({withdraw:ident});assert.match(c.main.innerHTML,/Consent withdrawn/);assert.match(c.main.innerHTML,/No collective demand yet/);
 await p.go('crm');await p.form('register',{email:'front-check@example.test',password:'Synthetic-demo-key97',city:'Liwa',name:'Test seller',arabic:'متجر اختبار'}); assert.match(p.main.innerHTML,/Sign out/);
 await p.form('product',{name:'Synthetic saffron',arabic:'زعفران تجريبي',price:'23',category:'other',availability:'unavailable',description:'Not accepting requests today',descriptionAr:'لا نقبل الطلبات اليوم'});await p.go('market',()=>p.includes('Synthetic saffron'));assert.match(p.main.innerHTML,/23 AED/);
 assert.match(p.main.innerHTML,/Not accepting requests today/);
 assert.match(p.main.innerHTML,/stock unavailable/);
 assert.match(p.main.innerHTML,/Requests are closed for this item/);
 await p.go('crm'); await p.form('crm',{name:'Demo Alias',consent:'yes',note:'Example',followup:'2026-12-17'});assert.match(p.main.innerHTML,/Demo Alias/);
 const contact=p.main.innerHTML.match(/data-revoke="([^"]+)"/)?.[1];assert.ok(contact);await p.form('crm-edit',{note:'updated note',followup:'2026-12-18'},{id:contact});assert.match(p.main.innerHTML,/updated note/);await p.act({revoke:contact});assert.match(p.main.innerHTML,/Consent withdrawn/);await p.act({logout:'1'});assert.match(p.main.innerHTML,/Seller sign in/);
 await p.go('marketing'); await p.form('marketing',{product:'Synthetic Dates',tone:'professional',language:'en'});assert.match(p.main.innerHTML,/Discover Synthetic Dates/);
 await p.go('impact',()=>p.includes('Units requested by city'));assert.match(p.main.innerHTML,/No actual revenue/);
 console.log('Frontend VM integration passed: catalog photo source, price and description, product/seller deep links and QR, availability, bilingual search and filters, AR RTL and persistence, order/box selection, seller signup/listing, favorites, city demand and withdrawal, CRM follow-up/revocation/logout, marketing and impact. No real-browser or pixel claims.');
} finally{db.close();}
