import {createMainEntry} from '../main-storefront/main-http.mjs';
import {createInviteAuth} from './invite-auth.mjs';
import {createOrderStock} from './order-stock.mjs';
import {makeOwnerCommerceOverview} from '../owner-commerce-preview/owner-overview.mjs';


const opaque=/^[a-f0-9]{64}$/;
const label=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const fixtureCustomer='3'.repeat(32);
const AUTH_WINDOW_MS=60_000;
const MAX_KDF_PER_WINDOW=12;
const MAX_KDF_INFLIGHT=2;
const boundedKdf=()=>{
 let bucket=-1,count=0,running=0;
 return async action=>{
  const now=Math.floor(Date.now()/AUTH_WINDOW_MS);
  if(now!==bucket){bucket=now;count=0;}
  if(count>=MAX_KDF_PER_WINDOW||running>=MAX_KDF_INFLIGHT)throw failure(429,'Authentication temporarily limited.');
  count++;running++;
  try{return await action();}finally{running--;}
 };
};
function failure(status,message){return Object.assign(new Error(message),{httpStatus:status});}
function cookie(cookieKey,token,seconds){
 return `${cookieKey}=${token}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`;
}
function sessionToken(cookieKey,header){
 if(typeof header!=='string')return null;
 const v=header.split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieKey+'='));
 if(v.length!==1)return null;
 const token=v[0].slice(cookieKey.length+1);
 return opaque.test(token)?token:null;
}
function respond(res,status,body,cookies){
 res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
  'x-content-type-options':'nosniff','strict-transport-security':'max-age=31536000',
  ...(cookies?{'set-cookie':[cookies]}:{}),
  ...(status===429?{'retry-after':'60'}:{})});
 return res.end(JSON.stringify(body));
}
async function payload(req,readBody,keys){
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''))
  throw failure(415,'JSON content type required.');
 const bytes=await readBody(req);
 let data;try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
 catch{throw failure(400,'Invalid JSON.');}
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!keys.includes(k)))
  throw failure(400,'Invalid request fields.');
 return data;
}
const expectedErrors={
 LOGIN_DENIED:[401,'Sign-in failed.'], INVITE_UNAVAILABLE:[404,'Invitation unavailable.'],
 OWNER_ROLE_REQUIRED:[403,'Owner access required.'], SELLER_SCOPE_REQUIRED:[403,'Seller access required.'],
 SELLER_ROLE_REQUIRED:[403,'Seller access required.'], ORDER_UNAVAILABLE:[404,'Order unavailable.'],
 SKU_UNAVAILABLE:[404,'Product unavailable.'], SELLER_UNAVAILABLE:[404,'Seller unavailable.'],
 INSUFFICIENT_STOCK:[409,'Insufficient stock.'], IDEMPOTENCY_CONFLICT:[409,'Request conflicts with an earlier request.'],
 ORDER_CHANGED:[409,'Order changed.'], MULTI_STORE_CHECKOUT:[400,'Use one seller per order.'],
 INVALID_INPUT:[400,'Invalid request fields.']
};

export function createCommerceReviewRouter(db,{localFixture=false,deploymentMode='production-preview',mainUi=false}={}){
 if(!['production-preview','production'].includes(deploymentMode)||(deploymentMode==='production'&&localFixture))
  throw Error('COMMERCE_ROUTING_MODE_REFUSED');
 const production=deploymentMode==='production';
 const api=production?'/api/commerce/':'/api/commerce-review/';
 const cookieKey=production?'__Host-athar_commerce':'__Host-athar_review';
 const auth=createInviteAuth(db,{databaseMode:deploymentMode});
 // No order mutation capability is constructed in production or hosted review.
 const orders=localFixture?createOrderStock(db):null,limitKdf=boundedKdf();
 const overview=makeOwnerCommerceOverview({db,auth});
 const accepted=production&&mainUi?db.prepare('SELECT 1 FROM commerce_account_consent WHERE account_id=?'):null;
 const main=accepted?createMainEntry(db,auth,id=>Boolean(id&&accepted.get(id))):null;
 const readOrders=db.prepare(`SELECT id,state,created_at,confirmed_at FROM commerce_orders
   WHERE seller_id=? ORDER BY created_at DESC,id DESC LIMIT 50`);
 const readLines=db.prepare('SELECT sku,grams FROM commerce_order_lines WHERE seller_id=? AND order_id=? ORDER BY sku');
 const inventory=db.prepare(`SELECT sku,stock_grams FROM commerce_inventory WHERE seller_id=? ORDER BY sku LIMIT 100`);
 const sellerOrders=sellerId=>readOrders.all(sellerId).map(x=>({...x,lines:readLines.all(sellerId,x.id)}));
 return async function route(req,res,{origin,path,readBody,publicEntry=false}){
  try{
   // Router is reachable only after the outer exact HTTPS host and opaque gate checks.
   // Never accept user identity, role or tenant from an HTTP request body.
   const method=req.method,token=sessionToken(cookieKey,req.headers.cookie);
   if(!path.startsWith(api))return respond(res,404,{error:'Route unavailable.'});
   if(publicEntry){
    const done=main&&await main(req,res,{origin,path,readBody,token:sessionToken('__Host-athar_main',req.headers.cookie),
     respond:(...args)=>respond(res,...args),sessionCookie:(t,seconds)=>cookie('__Host-athar_main',t,seconds),payload,limitKdf});
    if(!done)return respond(res,404,{error:'Route unavailable.'});return;
   }
   const action=/^\/api\/commerce-review\/seller\/orders\/([^/]+)\/confirm$/.exec(path);
   if(!localFixture&&(path===api+'fixture-orders'||action))return respond(res,404,{error:'Route unavailable.'});
   if(method==='POST'&&req.headers.origin!==origin)return respond(res,403,{error:'Invalid request origin.'});
   if(method==='GET'&&path===api+'session'){
    const principal=auth.session(token);
    return principal?respond(res,200,{role:principal.role,sellerId:principal.sellerId})
     :respond(res,401,{error:'Sign-in required.'});
   }
   if(method==='POST'&&(path===api+'auth/login'||path===api+'auth/redeem')){
    const redeem=path.endsWith('/redeem');
    const data=await payload(req,readBody,redeem?['inviteToken','password']:['handle','password']);
    const result=await limitKdf(()=>redeem?auth.redeem(data):auth.login(data));
    if(token)auth.revoke(token);
    return respond(res,200,{ok:true},cookie(cookieKey,result.token,1800));
   }
   if(method==='POST'&&path===api+'auth/logout'){
    await payload(req,readBody,[]);
    auth.revoke(token);
    return respond(res,200,{ok:true},cookie(cookieKey,'',0));
   }
   if(method==='POST'&&path===api+'owner/seller-invites'){
    auth.requireOwner(token);
    const {sellerId,handle}=await payload(req,readBody,['sellerId','handle']);
    const invite=auth.issueSellerInvite({ownerToken:token,sellerId,handle});
    return respond(res,201,{invite:invite.token,expiresAt:invite.expiresAt});
   }
   if(method==='GET'&&path===api+'owner/overview')return respond(res,200,overview(token));
   if(method==='GET'&&(path===api+'seller/orders'||path===api+'seller/panel')){
    const principal=auth.requireSeller(token),orders=sellerOrders(principal.sellerId);
    if(path.endsWith('/panel'))return respond(res,200,{
     orders,
     inventory:inventory.all(principal.sellerId).map(x=>({sku:x.sku,stockGrams:x.stock_grams}))
    });
    return respond(res,200,{orders});
   }
   if(method==='POST'&&action&&label.test(action[1])){
    await payload(req,readBody,[]);
    const principal=auth.requireSeller(token);
    const order=orders.confirm({actorAccountId:principal.accountId,orderId:action[1]});
    return respond(res,200,order);
   }
   if(localFixture&&method==='POST'&&path===api+'fixture-orders'){
    const data=await payload(req,readBody,['requestKey','sellerId','lines']);
    if(!Array.isArray(data.lines)||data.lines.some(x=>!x||typeof x!=='object'
       ||Object.keys(x).some(k=>!['sku','grams','sellerId'].includes(k))))
     throw failure(400,'Invalid request fields.');
    const result=orders.submit({...data,customerRef:fixtureCustomer});
    return respond(res,result.replayed?200:201,result);
   }
   return respond(res,404,{error:'Route unavailable.'});
  }catch(e){
   if(Number.isInteger(e.httpStatus))return respond(res,e.httpStatus,{error:e.message});
   if(e.status===413){req.resume();return respond(res,413,{error:'Request too large.'});}
   const x=Object.hasOwn(expectedErrors,e.code)?expectedErrors[e.code]:[500,'Unable to complete this request.'];
   return respond(res,x[0],{error:x[1]});
  }
 };
}
