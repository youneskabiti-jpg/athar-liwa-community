export function makeOwnerCommerceOverview({db,auth}) {
 if (typeof db?.prepare !== 'function' || typeof auth?.requireOwner !== 'function') throw Error('OWNER_DASHBOARD_DEPENDENCIES');
 return function ownerCommerceOverview(token) {
  const principal=auth.requireOwner(token);
  if(principal?.role!=='owner' || principal.sellerId!=null)throw Error('OWNER_ROLE_REQUIRED');
  const row=db.prepare(`SELECT
    (SELECT COUNT(*) FROM commerce_sellers WHERE state='pending') AS sellersPending,
    (SELECT COUNT(*) FROM commerce_sellers WHERE state='active') AS sellersActive,
    (SELECT COUNT(*) FROM commerce_sellers WHERE state='suspended') AS sellersSuspended,
    (SELECT COUNT(*) FROM commerce_orders WHERE state='requested') AS ordersRequested,
    (SELECT COUNT(*) FROM commerce_orders WHERE state='confirmed') AS ordersConfirmed,
    (SELECT COUNT(*) FROM commerce_inventory WHERE stock_grams=0) AS zeroStockSkus`).get();
  const out={};
  for(const k of ['sellersPending','sellersActive','sellersSuspended','ordersRequested','ordersConfirmed','zeroStockSkus']) {
   if(!Number.isSafeInteger(row?.[k])||row[k]<0)throw Error('OWNER_DASHBOARD_INVALID_METRIC');
   out[k]=row[k];
  }
  return Object.freeze(out);
 };
}
