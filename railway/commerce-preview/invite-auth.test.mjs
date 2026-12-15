import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {bootstrapOwnerInvite,createInviteAuth} from './invite-auth.mjs';

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const schema=read('../../drizzle-preview/0000_production_preview.sql');
const authSql=read('./0002_auth.sql');
const pass='synthetic-fixture-password-42';
function fixture(t){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec('PRAGMA foreign_keys=ON;');
 db.exec(schema);db.exec(authSql);
 db.exec(`INSERT INTO commerce_sellers(id,display_name,state) VALUES ('a','Synthetic A','active'),('b','Synthetic B','active');`);
 let current=1700000000;
 const now=()=>current;
 const auth=createInviteAuth(db,{now});
 return {db,auth,now,advance:seconds=>{current+=seconds;}};
}
async function owner(f){
 const invite=bootstrapOwnerInvite(f.db,'fixture.owner',{now:f.now});
 return {invite,session:await f.auth.redeem({inviteToken:invite.token,password:pass})};
}

test('bootstrap is single-use, seller invites are owner-issued and seller sessions are tenant-scoped',async t=>{
 const f=fixture(t),{db,auth,now}=f;
 const o=await owner(f);
 const op=auth.requireOwner(o.session.token);
 assert.equal(op.role,'owner');assert.equal(op.sellerId,null);
 assert.throws(()=>bootstrapOwnerInvite(db,'fixture.other',{now}),{code:'OWNER_BOOTSTRAP_UNAVAILABLE'});
 await assert.rejects(auth.redeem({inviteToken:o.invite.token,password:pass}),{code:'INVITE_UNAVAILABLE'});
 assert.equal(db.prepare('SELECT 1 FROM commerce_auth_invites WHERE token_hash=?').get(o.invite.token), undefined);
 assert.equal(db.prepare('SELECT 1 FROM commerce_auth_sessions WHERE token_hash=?').get(o.session.token), undefined);
 const a=auth.issueSellerInvite({ownerToken:o.session.token,sellerId:'a',handle:'fixture.a'});
 assert.throws(()=>auth.issueSellerInvite({ownerToken:o.session.token,sellerId:'a',handle:'fixture.duplicate'}),{code:'INVITE_UNAVAILABLE'});
 const b=auth.issueSellerInvite({ownerToken:o.session.token,sellerId:'b',handle:'fixture.b'});
 const as=await auth.redeem({inviteToken:a.token,password:pass});
 const bs=await auth.redeem({inviteToken:b.token,password:pass});
 assert.equal(auth.requireSeller(as.token,'a').sellerId,'a');
 assert.equal(auth.requireSeller(bs.token,'b').sellerId,'b');
 assert.throws(()=>db.exec("UPDATE commerce_accounts SET seller_id='b' WHERE seller_id='a';"),/scope is immutable/);
 assert.throws(()=>auth.requireSeller(as.token,'b'),{code:'SELLER_SCOPE_REQUIRED'});
 assert.throws(()=>auth.requireSeller(o.session.token,'a'),{code:'SELLER_SCOPE_REQUIRED'});
 assert.throws(()=>auth.requireOwner(as.token),{code:'OWNER_ROLE_REQUIRED'});
 assert.throws(()=>auth.issueSellerInvite({ownerToken:as.token,sellerId:'b',handle:'fixture.forbidden'}),{code:'OWNER_ROLE_REQUIRED'});
 const stored=db.prepare("SELECT password_hash,password_salt FROM commerce_auth_credentials WHERE handle='fixture.a'").get();
 assert.match(stored.password_hash,/^[a-f0-9]{64}$/);assert.match(stored.password_salt,/^[a-f0-9]{64}$/);
 assert.notEqual(stored.password_hash,pass);
 assert.notEqual(stored.password_hash,db.prepare("SELECT password_hash FROM commerce_auth_credentials WHERE handle='fixture.b'").get().password_hash);
});
test('expiry, revocation and account/seller suspension close sessions',async t=>{
 const f=fixture(t),{auth,advance,db}=f;
 const o=await owner(f);
 const a=auth.issueSellerInvite({ownerToken:o.session.token,sellerId:'a',handle:'fixture.a'});
 const as=await auth.redeem({inviteToken:a.token,password:pass});
 assert.ok(auth.session(as.token));
 assert.equal(auth.revoke(as.token),true);
 assert.equal(auth.revoke(as.token),false);
 assert.equal(auth.session(as.token),null);
 await assert.rejects(auth.login({handle:'fixture.unknown',password:pass}),{code:'LOGIN_DENIED'});
 await assert.rejects(auth.login({handle:'fixture.a',password:'synthetic-wrong-password'}),{code:'LOGIN_DENIED'});
 const s=await auth.login({handle:'fixture.a',password:pass});
 assert.ok(auth.session(s.token));
 db.exec("UPDATE commerce_sellers SET state='suspended' WHERE id='a';");
 assert.equal(auth.session(s.token),null);
 await assert.rejects(auth.login({handle:'fixture.a',password:pass}),{code:'LOGIN_DENIED'});
 db.exec("UPDATE commerce_sellers SET state='active' WHERE id='a';");
 assert.equal(auth.session(s.token),null);
 const s2=await auth.login({handle:'fixture.a',password:pass});
 db.exec("UPDATE commerce_accounts SET state='suspended' WHERE seller_id='a';");
 assert.equal(auth.session(s2.token),null);
 db.exec("UPDATE commerce_accounts SET state='active' WHERE seller_id='a';");
 assert.equal(auth.session(s2.token),null);
 const b=auth.issueSellerInvite({ownerToken:o.session.token,sellerId:'b',handle:'fixture.b'});
 advance(86400);
 assert.equal(auth.session(o.session.token),null);
 assert.equal(auth.session(s.token),null);
 await assert.rejects(auth.redeem({inviteToken:b.token,password:pass}),{code:'INVITE_UNAVAILABLE'});
});
test('competing claims on one invitation create only one account and session',async t=>{
 const f=fixture(t),{auth,db,now}=f;
 const i=bootstrapOwnerInvite(db,'fixture.owner',{now});
 const results=await Promise.allSettled([auth.redeem({inviteToken:i.token,password:pass}),auth.redeem({inviteToken:i.token,password:pass})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.find(r=>r.status==='rejected').reason.code,'INVITE_UNAVAILABLE');
 assert.equal(db.prepare('SELECT count(*) AS n FROM commerce_accounts').get().n,1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM commerce_auth_sessions').get().n,1);
});

test('seller or issuing owner suspension permanently revokes unclaimed invites',async t=>{
 const f=fixture(t),{auth,db}=f;
 const o=await owner(f);
 const a=auth.issueSellerInvite({ownerToken:o.session.token,sellerId:'a',handle:'fixture.a'});
 const b=auth.issueSellerInvite({ownerToken:o.session.token,sellerId:'b',handle:'fixture.b'});
 db.exec("UPDATE commerce_sellers SET state='suspended' WHERE id='a'; UPDATE commerce_sellers SET state='active' WHERE id='a';");
 await assert.rejects(auth.redeem({inviteToken:a.token,password:pass}),{code:'INVITE_UNAVAILABLE'});
 db.exec("UPDATE commerce_accounts SET state='suspended' WHERE role='owner'; UPDATE commerce_accounts SET state='active' WHERE role='owner';");
 await assert.rejects(auth.redeem({inviteToken:b.token,password:pass}),{code:'INVITE_UNAVAILABLE'});
 const next=await auth.login({handle:'fixture.owner',password:pass});
 const replacement=auth.issueSellerInvite({ownerToken:next.token,sellerId:'b',handle:'fixture.b'});
 assert.equal(auth.requireSeller((await auth.redeem({inviteToken:replacement.token,password:pass})).token,'b').sellerId,'b');
});
