import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOwnerCommerceOverview} from './owner-overview.mjs';
test('owner-only counts and explicit redaction with mock dependencies',()=>{
 const row={sellersPending:2,sellersActive:1,sellersSuspended:0,ordersRequested:3,ordersConfirmed:1,zeroStockSkus:1,privateField:'never return'};
 let queries=0;
 const overview=makeOwnerCommerceOverview({db:{prepare(sql){queries++; assert.match(sql,/commerce_orders/);assert.doesNotMatch(sql,/customer_ref/);return {get:()=>row};}},
   auth:{requireOwner(token){if(token==='owner')return {role:'owner',sellerId:null};if(token==='seller')return {role:'seller',sellerId:'a'};throw Error('DENIED');}}});
 assert.throws(()=>overview('invalid'),/DENIED/);
 assert.throws(()=>overview('seller'),/OWNER_ROLE_REQUIRED/);
 assert.equal(queries,0);
 assert.deepEqual(overview('owner'),{sellersPending:2,sellersActive:1,sellersSuspended:0,ordersRequested:3,ordersConfirmed:1,zeroStockSkus:1});
 assert.equal(queries,1);
 row.zeroStockSkus=-1;
 assert.throws(()=>overview('owner'),/OWNER_DASHBOARD_INVALID_METRIC/);
});
