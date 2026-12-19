import {createHash,randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';

const KDF=promisify(scrypt);
const KDF_OPTIONS={N:32768,r:8,p:1,maxmem:48*1024*1024};
const SESSION_TTL=1800;
const BOOTSTRAP_TTL=1800;
const SELLER_INVITE_TTL=86400;
const opaque=/^[a-f0-9]{64}$/;
const handleRule=/^[a-z][a-z0-9._-]{2,47}$/;
const sellerRule=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const fail=code=>{throw Object.assign(new Error(code),{code});};

const randomToken=()=>randomBytes(32).toString('hex');
const hashToken=token=>createHash('sha256').update(token,'ascii').digest('hex');
const tokenInput=t=>typeof t==='string'&&opaque.test(t);
const handleInput=h=>typeof h==='string'&&handleRule.test(h);
function passwordInput(p){
 return typeof p==='string'&&p.length>=12&&p.length<=128&&Buffer.byteLength(p,'utf8')<=256;
}
async function derive(p,salt){
 return (await KDF(p,Buffer.from(salt,'hex'),32,KDF_OPTIONS)).toString('hex');
}
function atomic(db,step){
 db.exec('BEGIN IMMEDIATE');
 try{const out=step();db.exec('COMMIT');return out;}
 catch(e){db.exec('ROLLBACK');throw e;}
}
function verifyDB(db,databaseMode){
 if(!['production','production-preview'].includes(databaseMode))fail('COMMERCE_DATABASE_MODE_REFUSED');
 if(db.prepare('PRAGMA foreign_keys').get()?.foreign_keys!==1)fail('FOREIGN_KEYS_REQUIRED');
 if(db.prepare("SELECT mode FROM athar_preview_identity WHERE singleton=1").get()?.mode!==databaseMode)
  fail('COMMERCE_PREVIEW_DATABASE_REQUIRED');
}
function lookupSession(db,token,at){
 if(!tokenInput(token))return null;
 const row=db.prepare(`SELECT a.id,a.role,a.seller_id FROM commerce_auth_sessions s
  JOIN commerce_accounts a ON a.id=s.account_id
  LEFT JOIN commerce_sellers v ON v.id=a.seller_id
  WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND a.state='active'
  AND (a.role='owner' OR (a.role='seller' AND v.state='active'))`).get(hashToken(token),at);
 return row?Object.freeze({accountId:row.id,role:row.role,sellerId:row.seller_id}):null;
}
function newInvite(db,{role,sellerId,handle,creator,at,ttl}){
 const token=randomToken(),expiresAt=at+ttl;
 db.prepare(`INSERT INTO commerce_auth_invites(token_hash,role,seller_id,handle,creator_account_id,expires_at)
  VALUES(?,?,?,?,?,?)`).run(hashToken(token),role,sellerId,handle,creator,expiresAt);
 return {token,expiresAt};
}
const clockDefault=()=>Math.floor(Date.now()/1000);
function clock(clockFn){
 const value=clockFn();
 if(!Number.isSafeInteger(value)||value<0||value>Number.MAX_SAFE_INTEGER-SELLER_INVITE_TTL)fail('INVALID_CLOCK');
 return value;
}

// Trusted offline DB operator only. Never expose this function via HTTP.
export function bootstrapOwnerInvite(db,handle,{now=clockDefault,databaseMode='production-preview'}={}){
 verifyDB(db,databaseMode);if(!handleInput(handle))fail('INVALID_HANDLE');
 return atomic(db,()=>{
  const at=clock(now);
  if(db.prepare("SELECT 1 FROM commerce_accounts WHERE role='owner' LIMIT 1").get()
   ||db.prepare("SELECT 1 FROM commerce_auth_invites WHERE role='owner' AND expires_at>? AND redeemed_at IS NULL AND revoked_at IS NULL LIMIT 1").get(at))
   fail('OWNER_BOOTSTRAP_UNAVAILABLE');
  if(db.prepare('SELECT 1 FROM commerce_auth_credentials WHERE handle=?').get(handle))fail('INVITE_UNAVAILABLE');
  return newInvite(db,{role:'owner',sellerId:null,handle,creator:null,at,ttl:BOOTSTRAP_TTL});
 });
}

export function createInviteAuth(db,{now=clockDefault,databaseMode='production-preview'}={}){
 verifyDB(db,databaseMode);
 const usableInvite=db.prepare(`SELECT i.* FROM commerce_auth_invites i
   LEFT JOIN commerce_sellers s ON s.id=i.seller_id
   LEFT JOIN commerce_accounts creator ON creator.id=i.creator_account_id
   WHERE i.token_hash=? AND i.expires_at>? AND i.redeemed_at IS NULL AND i.revoked_at IS NULL
   AND (i.role='owner' OR (i.role='seller' AND s.state='active' AND creator.role='owner' AND creator.state='active'))`);
 const credentials=db.prepare(`SELECT c.account_id,c.password_salt,c.password_hash,a.role FROM commerce_auth_credentials c
  JOIN commerce_accounts a ON a.id=c.account_id LEFT JOIN commerce_sellers s ON s.id=a.seller_id
  WHERE c.handle=? AND a.state='active' AND (a.role='owner' OR (a.role='seller' AND s.state='active'))`);
 const handleExists=db.prepare('SELECT 1 FROM commerce_auth_credentials WHERE handle=?');
 const pendingHandle=db.prepare('SELECT 1 FROM commerce_auth_invites WHERE handle=? AND expires_at>? AND redeemed_at IS NULL AND revoked_at IS NULL LIMIT 1');
 const lease=(id,at)=>{
  const token=randomToken();
  db.prepare('INSERT INTO commerce_auth_sessions(token_hash,account_id,expires_at) VALUES(?,?,?)').run(hashToken(token),id,at+SESSION_TTL);
  return {token,expiresAt:at+SESSION_TTL};
 };
 return Object.freeze({
  issueSellerInvite({ownerToken,sellerId,handle}){
   if(!handleInput(handle)||typeof sellerId!=='string'||!sellerRule.test(sellerId))fail('INVALID_INPUT');
   return atomic(db,()=>{
    const at=clock(now),owner=lookupSession(db,ownerToken,at);
    if(owner?.role!=='owner')fail('OWNER_ROLE_REQUIRED');
    if(!db.prepare("SELECT 1 FROM commerce_sellers WHERE id=? AND state='active'").get(sellerId)
     ||handleExists.get(handle)||pendingHandle.get(handle,at)
     ||db.prepare("SELECT 1 FROM commerce_accounts WHERE seller_id=? AND role='seller' LIMIT 1").get(sellerId)
     ||db.prepare("SELECT 1 FROM commerce_auth_invites WHERE seller_id=? AND expires_at>? AND redeemed_at IS NULL AND revoked_at IS NULL LIMIT 1").get(sellerId,at))
     fail('INVITE_UNAVAILABLE');
    return newInvite(db,{role:'seller',sellerId,handle,creator:owner.accountId,at,ttl:SELLER_INVITE_TTL});
   });
  },
  async redeem({inviteToken,password,role,consentVersion}){
   if(!tokenInput(inviteToken)||!passwordInput(password))fail('INVALID_INPUT');
   const hash=hashToken(inviteToken);
   const permitted=i=>Boolean(i&&(!role||i.role===role));
   if(!permitted(usableInvite.get(hash,clock(now))))fail('INVITE_UNAVAILABLE');
   const salt=randomToken(),verifier=await derive(password,salt);
   return atomic(db,()=>{
    const at=clock(now),i=usableInvite.get(hash,at);
    if(!permitted(i)||handleExists.get(i.handle))fail('INVITE_UNAVAILABLE');
    const exists=i.role==='owner'?db.prepare("SELECT 1 FROM commerce_accounts WHERE role='owner' LIMIT 1").get():
      db.prepare("SELECT 1 FROM commerce_accounts WHERE role='seller' AND seller_id=? LIMIT 1").get(i.seller_id);
    if(exists)fail('INVITE_UNAVAILABLE');
    const accountId=randomUUID();
    db.prepare("INSERT INTO commerce_accounts(id,role,seller_id,state) VALUES(?,?,?,'active')").run(accountId,i.role,i.seller_id);
    db.prepare('INSERT INTO commerce_auth_credentials(account_id,handle,password_salt,password_hash) VALUES(?,?,?,?)').run(accountId,i.handle,salt,verifier);
    const claimed=db.prepare(`UPDATE commerce_auth_invites SET redeemed_account_id=?,redeemed_at=?
       WHERE token_hash=? AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>?`).run(accountId,at,hash,at);
    if(Number(claimed.changes)!==1)fail('INVITE_UNAVAILABLE');
    if(consentVersion)db.prepare('INSERT INTO commerce_account_consent(account_id,notice_version,accepted_at) VALUES(?,?,?)').run(accountId,consentVersion,at);
    return lease(accountId,at);
   });
  },
  async login({handle,password,role,noticeVersion}){
   if(!handleInput(handle)||!passwordInput(password))fail('LOGIN_DENIED');
   const found=credentials.get(handle);
   const r=!role||found?.role===role?found:null;
   const verifier=await derive(password,r?.password_salt??'0'.repeat(64));
   if(!timingSafeEqual(Buffer.from(verifier,'hex'),Buffer.from(r?.password_hash??'0'.repeat(64),'hex'))||!r)
    fail('LOGIN_DENIED');
   return atomic(db,()=>{
    const current=credentials.get(handle);
    if(!current||current.account_id!==r.account_id||current.password_hash!==r.password_hash||current.password_salt!==r.password_salt
     ||(noticeVersion&&!db.prepare('SELECT 1 FROM commerce_account_consent WHERE account_id=? AND notice_version=?').get(current.account_id,noticeVersion)))
     fail('LOGIN_DENIED');
    return lease(r.account_id,clock(now));
   });
  },
  session(token){return lookupSession(db,token,clock(now));},
  requireOwner(token){
   const principal=lookupSession(db,token,clock(now));
   if(principal?.role!=='owner')fail('OWNER_ROLE_REQUIRED');
   return principal;
  },
  requireSeller(token,expectedSellerId){
   const principal=lookupSession(db,token,clock(now));
   if(principal?.role!=='seller'||(expectedSellerId!==undefined&&principal.sellerId!==expectedSellerId))
    fail('SELLER_SCOPE_REQUIRED');
   return principal;
  },
  revoke(token){
   if(!tokenInput(token))return false;
   const at=clock(now),out=db.prepare('UPDATE commerce_auth_sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?').run(at,hashToken(token),at);
   return Number(out.changes)===1;
  },
 });
}
