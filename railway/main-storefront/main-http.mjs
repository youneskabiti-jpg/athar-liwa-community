import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export const noticeVersion='athar-account-v1';
const entryPaths=new Set(['/api/commerce/main/redeem','/api/commerce/main/login','/api/commerce/main/logout','/api/commerce/main/session','/api/commerce/main/catalogue','/api/commerce/main/seller-panel']);
const staticPaths=new Map([['/',['index.html','text/html']],['/index.html',['index.html','text/html']],['/athar-main.mjs',['main-ui.mjs','text/javascript']],['/athar-main.css',['main.css','text/css']]]);
const security={'cache-control':'no-store','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",'strict-transport-security':'max-age=31536000','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=()','x-robots-tag':'noindex, nofollow'};
const files=new Map([...staticPaths.values()].map(([f])=>[f,readFileSync(new URL(f,import.meta.url))]));
export function mainStaticPath(req,res,path) {
 const file=staticPaths.get(path);
 if(!file||!['GET','HEAD'].includes(req.method))return false;
 res.writeHead(200,{...security,'content-type':file[1]+'; charset=utf-8','content-length':files.get(file[0]).length});
 res.end(req.method==='HEAD'?undefined:files.get(file[0]));
 return true;
}
const sha=v=>createHash('sha256').update(v,'utf8').digest('hex');
const err=(httpStatus,message)=>Object.assign(Error(message),{httpStatus});
const handle=/^[a-z][a-z0-9._-]{2,47}$/;
const secret=/^[0-9a-f]{64}$/;
export function createMainEntry(db,auth,access) {
 // Routing is production-only. Never derives identity or role from a caller-supplied field.
 const upsert=db.prepare(`INSERT INTO commerce_main_rate_limit(bucket,scope,attempts) VALUES(?,?,1)
 ON CONFLICT(bucket,scope) DO UPDATE SET attempts=attempts+1
 WHERE attempts < ? RETURNING attempts`);
 const prune=db.prepare('DELETE FROM commerce_main_rate_limit WHERE bucket<?');
 const personalStock=db.prepare('SELECT sku,stock_grams AS stockGrams FROM commerce_inventory WHERE seller_id=? ORDER BY sku LIMIT 100');
 const catalog=db.prepare(`SELECT p.seller_id AS sellerId, p.title_en AS titleEn,p.title_ar AS titleAr,
   s.display_name AS sellerName FROM commerce_main_public_catalogue p
   JOIN commerce_sellers s ON s.id=p.seller_id
   WHERE s.state='active' ORDER BY s.id,p.sku LIMIT 120`);
 function limit(kind,value) {
  const now=Math.floor(Date.now()/300_000),scope=sha(kind+'\0'+value);
  db.exec('BEGIN IMMEDIATE');
  let accepted;
  try {
   prune.run(now-1);
   const overall=upsert.get(now,'main-global',30);
   const individual=overall&&upsert.get(now,scope,5);
   accepted=Boolean(overall&&individual);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  if(!accepted)throw err(429,'Authentication temporarily limited.');
 }
 return async(req,res,context)=>{
  const {path,origin,readBody,token,respond,sessionCookie,payload,limitKdf}=context;
  if(!entryPaths.has(path))return false;
  const method=req.method;
  if(method==='GET'&&path.endsWith('/catalogue')){respond(200,{products:catalog.all()});return true;}
  if(method==='GET'&&(path.endsWith('/session')||path.endsWith('/seller-panel'))){
   const principal=auth.session(token);
   if(principal?.role!=='seller'||!access(principal.accountId)){respond(401,{error:'Sign-in required.'});return true;}
   respond(200,path.endsWith('/seller-panel')?{inventory:personalStock.all(principal.sellerId)}:{role:'seller'});return true;
  }
  if(method!=='POST'){respond(405,{error:'Method not allowed.'});return true;}
  if(req.headers.origin!==origin){respond(403,{error:'Invalid request origin.'});return true;}
  if(path.endsWith('/logout')){
   await payload(req,readBody,[]);
   const principal=auth.session(token);
   if(principal?.role==='seller'&&access(principal.accountId))auth.revoke(token);
   respond(200,{ok:true},sessionCookie('',0));return true;
  }
  if(!path.endsWith('/login')&&!path.endsWith('/redeem')){respond(405,{error:'Method not allowed.'});return true;}
  const redeem=path.endsWith('/redeem');
  const data=await payload(req,readBody,redeem?['inviteToken','password','noticeAccepted']:['handle','password']);
  if(redeem&&(data.noticeAccepted!==true||typeof data.inviteToken!=='string'||!secret.test(data.inviteToken)))
   throw err(400,'Valid invitation and privacy acknowledgement required.');
  if(!redeem&&(typeof data.handle!=='string'||!handle.test(data.handle)))throw err(401,'Sign-in failed.');
  limit(redeem?'invite':'handle',redeem?data.inviteToken:data.handle);
  const result=await limitKdf(()=>redeem?auth.redeem({...data,role:'seller',consentVersion:noticeVersion}):auth.login({...data,role:'seller',noticeVersion}));
  if(!access(auth.session(result.token)?.accountId)){auth.revoke(result.token);throw err(401,'Sign-in failed.');}
  const previous=auth.session(token); if(previous?.role==='seller'&&access(previous.accountId))auth.revoke(token);
  respond(200,{ok:true},sessionCookie(result.token,1800));return true;
 };
}
export const isMainEntryPath=path=>entryPaths.has(path);
