import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {config} from './server.mjs';

const origin='https://athar-test.up.railway.app';
const hostname=new URL(origin).host;
const file='athar-railway-demo.sqlite3';

async function boot(dir,t){
 const env={PATH:process.env.PATH,ATHAR_RUNTIME:'local-test',ATHAR_LOCAL_DATA_DIR:dir,ATHAR_TEST_PUBLIC_ORIGIN:origin,PORT:'0'};
 const child=spawn(process.execPath,['railway/server.mjs'],{env,stdio:['ignore','pipe','pipe']});
 let logs='';child.stderr.on('data',x=>logs+=x);
 const stop=async()=>{
  if(child.exitCode!==null||child.signalCode!==null)return;
  const done=once(child,'exit');child.kill('SIGTERM');const [code]=await done;
  assert.equal(code,0,logs);
 };
 t.after(stop);
 let buffer='';
 const port=await new Promise((ok,fail)=>{
  const timer=setTimeout(()=>fail(new Error('Timed out launching: '+logs)),5000);
  child.once('exit',()=>{clearTimeout(timer);fail(new Error('Early adapter exit: '+logs));});
  child.stdout.on('data',data=>{
   buffer+=data;
   const m=buffer.match(/adapter ready on (\d+)/);if(m){clearTimeout(timer);ok(Number(m[1]));}
  });
 });
 return {port,stop};
}

async function call(port,path,{host=hostname,method='GET',payload,cookie,src=origin,expected=200}={}){
 const body=payload===undefined?undefined:JSON.stringify(payload);
 const headers={host,...(body===undefined?{}:{origin:src,'content-type':'application/json','content-length':Buffer.byteLength(body)}),
  ...(cookie?{cookie}:{})};
 return new Promise((resolve,reject)=>{
  const r=request({host:'127.0.0.1',port,path,method,headers},res=>{
   let data='';res.setEncoding('utf8');res.on('data',part=>data+=part);
   res.on('end',()=>{try{
    assert.equal(res.statusCode,expected,data);
    resolve({data:res.headers['content-type']?.includes('application/json')?JSON.parse(data):data,headers:res.headers});
   }catch(e){reject(e);}});
  });r.setTimeout(4000,()=>r.destroy(new Error('Request timed out')));r.on('error',reject);r.end(body);
 });
}
const cookieOf=response=>response.headers['set-cookie'][0].split(';')[0];

async function tmp(t){
 const dir=await mkdtemp(join(tmpdir(),'athar-railway-test-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 return dir;
}

test('runtime denies unsafe configuration and only binds the temporary test fixture to loopback',async t=>{
 const dir=await tmp(t);
 const local={ATHAR_RUNTIME:'local-test',ATHAR_LOCAL_DATA_DIR:dir,PORT:'0',ATHAR_TEST_PUBLIC_ORIGIN:origin};
 assert.equal(config(local).bind,'127.0.0.1');
 assert.throws(()=>config({}),/Explicit ATHAR_RUNTIME required/);
 assert.throws(()=>config({...local,RAILWAY_VOLUME_MOUNT_PATH:'/data'}),/refuses Railway variables/);
 assert.throws(()=>config({...local,ATHAR_TEST_PUBLIC_ORIGIN:'https://outside.example.test'}),/exact HTTPS Railway/);
 assert.throws(()=>config({...local,ATHAR_LOCAL_DATA_DIR:'/data'}));
 assert.throws(()=>config({ATHAR_RUNTIME:'railway',ATHAR_PUBLIC_ORIGIN:origin,PORT:'8080'}),/no fallback storage/);
});

test('real HTTP process restart retains seller/shopper cookies, consent, favorite, order and migration journal',async t=>{
 const dir=await tmp(t);
 const p=await boot(dir,t);
 let read=await call(p.port,'/api/health',{host:'healthcheck.railway.app'});
 assert.deepEqual(read.data,{ok:true,database:'sqlite-volume',demo:true});
 assert.equal(read.headers['strict-transport-security'],'max-age=31536000');
 await call(p.port,'/api/market',{host:'healthcheck.railway.app',expected:421});
 await call(p.port,'/api/health',{host:'other.example.test',expected:421});
 const seller=await call(p.port,'/api/sellers/register',{method:'POST',expected:201,payload:{
  email:'railway-fixture@example.test',password:'railway-demo-long-2026',name:'Synthetic Railway Seller',arabic:'متجر تجريبي',city:'Liwa'}});
 const sc=cookieOf(seller), slug=seller.data.seller.slug;
 assert.match(seller.headers['set-cookie'][0],/HttpOnly; Secure; SameSite=Strict/);
 await call(p.port,'/api/products',{method:'POST',cookie:sc,src:'https://outside.example.test',payload:{name:'Not written',price:2},expected:403});
 const cover=Buffer.from('/9j/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAARCAACAAIDAREAAhEAAxEA/8QAJgABAAAAAAAAAAAAAAAAAAAAABABAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACAAMAAD8AA//Z','base64');
 const padding=Buffer.alloc(9000,65);
 const photo=Buffer.concat([cover.subarray(0,2),Buffer.from([255,225,(padding.length+2)>>8,(padding.length+2)&255]),padding,cover.subarray(2)]);
 assert.ok(photo.length>8192);
 const result=await call(p.port,'/api/products',{method:'POST',expected:201,cookie:sc,payload:{
  name:'Synthetic Railway Product',arabic:'منتج تجريبي',price:29,category:'coffee',availability:'available',packSize:'1kg',photos:[photo.toString('base64')]}});
 const pid=result.data.product.id;
 const image=result.data.product.image;
 assert.deepEqual(result.data.product.photos,[image]);
 const favorite=await call(p.port,'/api/favorites',{method:'POST',payload:{slug,enabled:true}});
 const vc=cookieOf(favorite);
 const order=await call(p.port,'/api/requests',{method:'POST',expected:201,cookie:vc,payload:{
  slug,product:pid,kind:'order',quantity:2,city:'Liwa',consent:true,shareOrderDetails:true,customerName:'Demo Buyer 1'}});
 const orderId=order.data.request.id;
 const demo=await call(p.port,'/api/sellers/demo',{method:'POST',expected:201,payload:{}});
 const dc=cookieOf(demo);assert.equal(demo.data.seller.demo,true);
 await p.stop();

 const db=new DatabaseSync(join(dir,file),{readOnly:true});
 const before=db.prepare('SELECT * FROM athar_railway_migrations ORDER BY name').all();
 assert.deepEqual(before.map(row=>row.name),["0000_athar.sql","0001_market_metadata.sql","0002_private_crm_demo.sql","0003_package_sizes.sql","0004_product_photos.sql","0005_order_contact_details.sql","0006_order_sizes_and_stock.sql","0007_assorted_boxes.sql"]);
 assert.ok(before.every(x=>/^[a-f0-9]{64}$/.test(x.sha256)));
 assert.equal(db.prepare('SELECT consent_version FROM requests WHERE id=?').get(orderId).consent_version,'athar-demo-v1');
 assert.equal(db.prepare('SELECT jpeg FROM product_photos WHERE product_id=? AND slot=0').get(pid).jpeg,cover.toString('base64'));
 db.close();
 const p2=await boot(dir,t);
 assert.equal((await call(p2.port,image)).headers['content-type'],'image/jpeg');
 assert.equal((await call(p2.port,'/api/session',{cookie:sc})).data.seller.slug,slug);
 assert.deepEqual((await call(p2.port,'/api/session',{cookie:vc})).data.favorites,[slug]);
 assert.equal((await call(p2.port,'/api/requests',{cookie:vc})).data.requests[0].id,orderId);
 const crmAfter=(await call(p2.port,'/api/crm',{cookie:sc})).data;
 assert.equal(crmAfter.requests[0].product,pid);
 assert.equal(crmAfter.requests[0].contact.name,'Demo Buyer 1');
 assert.equal(crmAfter.orderContacts[0].id,orderId);
 const listing=(await call(p2.port,'/api/market')).data.sellers.find(s=>s.slug===slug).products.find(p=>p.id===pid);
 assert.deepEqual([listing.packSize,listing.price],['1kg',29]);
 assert.equal((await call(p2.port,'/api/session',{cookie:dc})).data.seller.demo,true);
 assert.equal((await call(p2.port,'/api/crm',{cookie:dc})).data.contacts.length,1);
 assert.equal((await call(p2.port,'/api/impact')).data.orderCount,1);
 await p2.stop();
 const check=new DatabaseSync(join(dir,file),{readOnly:true});
 assert.deepEqual(check.prepare('SELECT * FROM athar_railway_migrations ORDER BY name').all(),before);
 check.close();
});
