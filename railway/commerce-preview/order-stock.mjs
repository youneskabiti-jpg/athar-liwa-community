import {createHash,randomUUID} from 'node:crypto';

const label=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const opaque=/^[0-9a-f]{32,64}$/;
const fail=code=>{throw Object.assign(new Error(code),{code});};
function token(value,pattern=label){
 if(typeof value!=='string'||!pattern.test(value))fail('INVALID_INPUT');
 return value;
}
function normalize(input){
 if(!input||typeof input!=='object')fail('INVALID_INPUT');
 const sellerId=token(input.sellerId),customerRef=token(input.customerRef,opaque),requestKey=token(input.requestKey,opaque);
 if(!Array.isArray(input.lines)||input.lines.length<1||input.lines.length>20)fail('INVALID_INPUT');
 const seen=new Set();
 const lines=input.lines.map(item=>{
  if(!item||typeof item!=='object')fail('INVALID_INPUT');
  if(Object.hasOwn(item,'sellerId')&&item.sellerId!==sellerId)fail('MULTI_STORE_CHECKOUT');
  const sku=token(item.sku),grams=item.grams;
  if (!Number.isSafeInteger(grams)||grams<1||grams>1000000000||seen.has(sku))fail('INVALID_INPUT');
  seen.add(sku);return {sku,grams};
 }).sort((a,b)=>a.sku<b.sku?-1:a.sku>b.sku?1:0);
 return {sellerId,customerRef,requestKey,lines};
}

function atomic(db,step){
 db.exec('BEGIN IMMEDIATE');
 try {const result=step();db.exec('COMMIT');return result;}
 catch(e){db.exec('ROLLBACK');throw e;}
}

// Domain only. Caller must supply a DB opened with foreign_keys ON and a trusted
// opaque customer identity / verified actor account, never values from a request
// body alone. Do not wire to HTTP until those caller-side checks are implemented.
export function createOrderStock(db,{newId=randomUUID,now=()=>new Date().toISOString()}={}){
 if(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys!==1)fail('FOREIGN_KEYS_REQUIRED');
 if(db.prepare("SELECT mode FROM athar_preview_identity WHERE singleton=1").get()?.mode!=='production-preview')
  fail('COMMERCE_PREVIEW_DATABASE_REQUIRED');
 const lookup=db.prepare('SELECT id,state,request_digest FROM commerce_orders WHERE seller_id=? AND customer_ref=? AND request_key=?');
 const order=db.prepare('SELECT id,state FROM commerce_orders WHERE seller_id=? AND id=?');
 const activeSeller=db.prepare("SELECT 1 FROM commerce_sellers WHERE id=? AND state='active'");
 const actor=db.prepare("SELECT a.seller_id FROM commerce_accounts a JOIN commerce_sellers s ON s.id=a.seller_id WHERE a.id=? AND a.role='seller' AND a.state='active' AND s.state='active'");
 const skuExists=db.prepare('SELECT 1 FROM commerce_inventory WHERE seller_id=? AND sku=?');
 const addOrder=db.prepare("INSERT INTO commerce_orders(id,seller_id,customer_ref,request_key,request_digest,state,created_at) VALUES(?,?,?,?,?,'requested',?)");
 const addLine=db.prepare('INSERT INTO commerce_order_lines(seller_id,order_id,sku,grams) VALUES(?,?,?,?)');
 const getLines=db.prepare('SELECT sku,grams FROM commerce_order_lines WHERE seller_id=? AND order_id=? ORDER BY sku');
 const dec=db.prepare('UPDATE commerce_inventory SET stock_grams=stock_grams-? WHERE seller_id=? AND sku=? AND stock_grams>=?');
 const addStockEvent=db.prepare('INSERT INTO commerce_stock_events(seller_id,order_id,sku,delta_grams,created_at) VALUES(?,?,?,?,?)');
 const confirm=db.prepare("UPDATE commerce_orders SET state='confirmed',confirmed_at=? WHERE seller_id=? AND id=? AND state='requested'");
 const event=db.prepare('INSERT INTO commerce_order_events(seller_id,order_id,kind,actor_account_id,created_at) VALUES(?,?,?,?,?)');
 const notice=db.prepare('INSERT INTO commerce_notice_outbox(seller_id,order_id,kind,created_at) VALUES(?,?,?,?)');
 return Object.freeze({
  submit(input){
   const {sellerId,customerRef,requestKey,lines}=normalize(input);
   const digest=createHash('sha256').update(JSON.stringify(lines)).digest('hex');
   return atomic(db,()=>{
    if(!activeSeller.get(sellerId))fail('SELLER_UNAVAILABLE');
    const former=lookup.get(sellerId,customerRef,requestKey);
    if(former){if(former.request_digest!==digest)fail('IDEMPOTENCY_CONFLICT');
      return {id:former.id,state:former.state,replayed:true};}
    for(const line of lines)if(!skuExists.get(sellerId,line.sku))fail('SKU_UNAVAILABLE');
    const id=token(newId()),at=now();
    addOrder.run(id,sellerId,customerRef,requestKey,digest,at);
    for(const line of lines)addLine.run(sellerId,id,line.sku,line.grams);
    event.run(sellerId,id,'order_requested',null,at);
    notice.run(sellerId,id,'order_requested',at);
    return {id,state:'requested',replayed:false};
   });
  },
  confirm({actorAccountId,orderId}){
   token(actorAccountId);token(orderId);
   return atomic(db,()=>{
    const sellerId=actor.get(actorAccountId)?.seller_id;
    if(!sellerId)fail('SELLER_ROLE_REQUIRED');
    const current=order.get(sellerId,orderId);
    if(!current)fail('ORDER_UNAVAILABLE');
    if(current.state==='confirmed')return {id:orderId,state:'confirmed',replayed:true};
    const lines=getLines.all(sellerId,orderId),at=now();
    if(lines.length===0)fail('ORDER_UNAVAILABLE');
    for(const {sku,grams} of lines){
     if(Number(dec.run(grams,sellerId,sku,grams).changes)!==1)fail('INSUFFICIENT_STOCK');
     addStockEvent.run(sellerId,orderId,sku,-grams,at);
    }
    if(Number(confirm.run(at,sellerId,orderId).changes)!==1)fail('ORDER_CHANGED');
    event.run(sellerId,orderId,'order_confirmed',actorAccountId,at);
    return {id:orderId,state:'confirmed',replayed:false};
   });
  },
 });
}
