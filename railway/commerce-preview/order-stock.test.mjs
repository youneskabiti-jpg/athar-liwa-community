import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createOrderStock} from './order-stock.mjs';

const source=relative=>readFileSync(new URL(relative,import.meta.url),'utf8');
const seed=source('../../drizzle-preview/0000_production_preview.sql');
const commerce=source('./0001_orders.sql');
const customerRef='c'.repeat(32);
function fixture(t){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec('PRAGMA foreign_keys=ON;');
 db.exec(seed); db.exec(commerce);
 db.exec(`INSERT INTO commerce_sellers(id,display_name,state) VALUES ('a','Synthetic A','active'),('b','Synthetic B','active');
  INSERT INTO commerce_accounts(id,role,seller_id,state) VALUES ('actor-a','seller','a','active'),('actor-b','seller','b','active'),('actor-owner','owner',NULL,'active');
  INSERT INTO commerce_inventory(seller_id,sku,stock_grams) VALUES ('a','dates',1000),('a','gift',100),('b','dates',1000);`);
 let sequence=0;
 const domain=createOrderStock(db,{newId:()=>`fixture-${++sequence}`,now:()=>`2026-01-01T00:00:0${sequence}.000Z`});
 return {db,domain};
}
const checkout=(requestKey,lines,sellerId='a')=>({sellerId,customerRef,requestKey:requestKey.repeat(32),lines});
const grams=(db,sellerId='a',sku='dates')=>db.prepare('SELECT stock_grams FROM commerce_inventory WHERE seller_id=? AND sku=?').get(sellerId,sku).stock_grams;
const count=(db,table)=>db.prepare('SELECT count(*) AS n FROM '+table).get().n;
test('single-store submit is idempotent and generates one seller notice without decrementing stock',t=>{
 const {db,domain}=fixture(t);
 const lines=[{sku:'gift',grams:50},{sku:'dates',grams:250}];
 const order=domain.submit(checkout('a',lines));
 assert.deepEqual(order,{id:'fixture-1',state:'requested',replayed:false});
 assert.deepEqual(domain.submit(checkout('a',lines.toReversed())),{...order,replayed:true});
 assert.throws(()=>domain.submit(checkout('a',[{sku:'dates',grams:251}])),{code:'IDEMPOTENCY_CONFLICT'});
 assert.throws(()=>domain.submit(checkout('b',[{sellerId:'b',sku:'dates',grams:1}])),{code:'MULTI_STORE_CHECKOUT'});
 assert.throws(()=>domain.submit(checkout('b',[{sku:'dates',grams:1.5}])),{code:'INVALID_INPUT'});
 assert.throws(()=>domain.submit(checkout('b',[{sku:'gift',grams:1}],'b')),{code:'SKU_UNAVAILABLE'});
 assert.equal(grams(db),1000);assert.equal(count(db,'commerce_orders'),1);
 assert.equal(count(db,'commerce_order_events'),1);assert.equal(count(db,'commerce_notice_outbox'),1);
 assert.equal(count(db,'commerce_stock_events'),0);
 assert.deepEqual({...db.prepare('SELECT seller_id,order_id,kind FROM commerce_notice_outbox').get()},{seller_id:'a',order_id:order.id,kind:'order_requested'});
});
test('authorized seller confirmation decrements exactly once, competitor cannot oversell or cross stores',t=>{
 const {db,domain}=fixture(t);
 const a=domain.submit(checkout('a',[{sku:'dates',grams:750}]));
 const b=domain.submit(checkout('b',[{sku:'dates',grams:500}]));
 assert.throws(()=>domain.confirm({actorAccountId:'actor-b',orderId:a.id}),{code:'ORDER_UNAVAILABLE'});
 assert.throws(()=>domain.confirm({actorAccountId:'actor-owner',orderId:a.id}),{code:'SELLER_ROLE_REQUIRED'});
 assert.deepEqual(domain.confirm({actorAccountId:'actor-a',orderId:a.id}),{id:a.id,state:'confirmed',replayed:false});
 assert.equal(domain.confirm({actorAccountId:'actor-a',orderId:a.id}).replayed,true);
 assert.throws(()=>domain.confirm({actorAccountId:'actor-a',orderId:b.id}),{code:'INSUFFICIENT_STOCK'});
 assert.equal(grams(db),250);assert.equal(grams(db,'b'),1000);
 assert.equal(count(db,'commerce_stock_events'),1);assert.equal(count(db,'commerce_order_events'),3);
 assert.equal(count(db,'commerce_notice_outbox'),2);
 assert.equal(db.prepare('SELECT state FROM commerce_orders WHERE id=?').get(b.id).state,'requested');
 assert.throws(()=>db.exec("UPDATE commerce_stock_events SET delta_grams=-1;"),/immutable/);
 assert.throws(()=>db.exec("DELETE FROM commerce_order_events;"),/immutable/);
 assert.throws(()=>db.exec("DELETE FROM commerce_notice_outbox;"),/immutable/);
 assert.throws(()=>db.exec("UPDATE commerce_order_lines SET grams=1;"),/immutable/);
});
test('multiline confirmation rolls earlier decrements and events back if a later SKU lacks stock',t=>{
 const {db,domain}=fixture(t);
 const x=domain.submit(checkout('a',[{sku:'dates',grams:500},{sku:'gift',grams:101}]));
 assert.throws(()=>domain.confirm({actorAccountId:'actor-a',orderId:x.id}),{code:'INSUFFICIENT_STOCK'});
 assert.equal(grams(db),1000);assert.equal(grams(db,'a','gift'),100);
 assert.equal(count(db,'commerce_stock_events'),0);
 assert.equal(count(db,'commerce_order_events'),1);
 assert.equal(db.prepare('SELECT state FROM commerce_orders WHERE id=?').get(x.id).state,'requested');
});
test('module rejects a database with foreign keys disabled',t=>{
 const {db}=fixture(t);db.exec('PRAGMA foreign_keys=OFF;');
 assert.throws(()=>createOrderStock(db),{code:'FOREIGN_KEYS_REQUIRED'});
});

test('outbox foreign key references the exact seller, order and event kind',t=>{
 const {db,domain}=fixture(t);
 const o=domain.submit(checkout('a',[{sku:'dates',grams:100}]));
 assert.throws(()=>db.prepare("INSERT INTO commerce_notice_outbox(seller_id,order_id,kind,created_at) VALUES('a',?,'order_confirmed','fixture')").run(o.id),/FOREIGN KEY/);
 assert.throws(()=>db.prepare("INSERT INTO commerce_notice_outbox(seller_id,order_id,kind,created_at) VALUES('b',?,'order_requested','fixture')").run(o.id),/FOREIGN KEY/);
 assert.equal(count(db,'commerce_notice_outbox'),1);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
