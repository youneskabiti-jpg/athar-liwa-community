import test from 'node:test';
import assert from 'node:assert/strict';
import {backup, DatabaseSync} from 'node:sqlite';
import {execFileSync, spawnSync} from 'node:child_process';
import {chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {performance} from 'node:perf_hooks';
import {openDb} from '../sqlite.mjs';
import {bootstrapOwnerInvite, createInviteAuth} from './invite-auth.mjs';

const openssl=(...args)=>execFileSync('openssl',args,{stdio:['ignore','ignore','pipe']});
const privateWrite=(file,bytes)=>writeFileSync(file,bytes,{flag:'wx',mode:0o600});
const assertDb=db=>{
 assert.deepEqual({...db.prepare('PRAGMA integrity_check').get()},{integrity_check:'ok'});
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(db.prepare('SELECT mode FROM athar_preview_identity').get().mode,'production');
};

test('synthetic ATHAR-only WAL online backup, encrypted transfer, independent restore and revoked sessions',async t=>{
 const work=mkdtempSync(join(tmpdir(),'athar-local-recovery-'));
 t.after(()=>rmSync(work,{force:true,recursive:true}));
 const source=join(work,'source.sqlite'),plain=join(work,'snapshot.sqlite'),archive=join(work,'snapshot.cms');
 const privateKey=join(work,'synthetic.key'),cert=join(work,'synthetic.crt'),wrongKey=join(work,'wrong.key'),wrongCert=join(work,'wrong.crt');
 const received=join(work,'received.cms'), restored=join(work,'new-target.sqlite');
 const migrations=new URL('../../dist/drizzle-commerce-production/',import.meta.url).pathname;
 const db=openDb(source,migrations,{nativeOnly:true}); t.after(()=>db.close());
 const mode={databaseMode:'production'}, ownerInvite=bootstrapOwnerInvite(db,'synthetic.owner',mode);
 const auth=createInviteAuth(db,mode), password='synthetic-fixture-mock-password';
 const owner=await auth.redeem({inviteToken:ownerInvite.token,password});
 db.exec("INSERT INTO commerce_sellers(id,display_name,state) VALUES('a','Synthetic A','active'),('b','Synthetic B','active');"+
  "INSERT INTO commerce_inventory(seller_id,sku,stock_grams) VALUES ('a','sku',100),('b','sku',200);");
 const a=await auth.redeem({inviteToken:auth.issueSellerInvite({ownerToken:owner.token,sellerId:'a',handle:'seller.a'}).token,password});
 const pending=auth.issueSellerInvite({ownerToken:owner.token,sellerId:'b',handle:'seller.b'});
 assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal');
 const writer=new DatabaseSync(source);
 try{
  const update=()=>writer.exec("BEGIN IMMEDIATE; UPDATE commerce_inventory SET stock_grams=stock_grams+1 WHERE seller_id='a'; UPDATE commerce_inventory SET stock_grams=stock_grams+1 WHERE seller_id='b'; COMMIT;");
  update();
  let committed=0;
  await backup(db,plain,{rate:1,progress:()=>{if(committed===0){update();committed++;}}});
  assert.equal(committed,1);
 }finally{writer.close();}
 chmodSync(plain,0o600);
 const oldSession=a.token;
 for(const [key,crt] of [[privateKey,cert],[wrongKey,wrongCert]])openssl('req','-x509','-newkey','rsa:3072','-nodes',
  '-subj','/CN=ATHAR synthetic test only','-days','1','-keyout',key,'-out',crt);
 openssl('cms','-encrypt','-binary','-aes-256-gcm','-in',plain,'-outform','DER','-out',archive,'-recip',cert,
  '-keyopt','rsa_padding_mode:oaep','-keyopt','rsa_oaep_md:sha256');
 privateWrite(received,readFileSync(archive)); rmSync(plain);
 const original=readFileSync(received);
 const damaged=join(work,'damaged.cms'); privateWrite(damaged,original.subarray(0, original.length-15));
 for(const [file,key,crt] of [[received,wrongKey,wrongCert],[damaged,privateKey,cert]]){
  const result=spawnSync('openssl',['cms','-decrypt','-binary','-inform','DER','-in',file,'-recip',crt,'-inkey',key]);
  assert.notEqual(result.status,0);
  assert.equal(existsSync(restored),false);
 }
 const before=performance.now();
 const recovered=execFileSync('openssl',['cms','-decrypt','-binary','-inform','DER','-in',received,'-recip',cert,'-inkey',privateKey]);
 privateWrite(restored,recovered);
 const target=openDb(restored,migrations,{nativeOnly:true});
 try{
  assertDb(target);
  const stock=target.prepare('SELECT seller_id,stock_grams FROM commerce_inventory ORDER BY seller_id').all();
  assert.equal(stock.length,2);
  assert.equal(stock[1].stock_grams-stock[0].stock_grams,100);
  assert.deepEqual(target.prepare('SELECT name,sha256 FROM athar_railway_migrations ORDER BY name').all(),db.prepare('SELECT name,sha256 FROM athar_railway_migrations ORDER BY name').all());
  // A recovery operator revokes sessions and unconsumed invitations on the isolated restored copy BEFORE listening.
  const now=Math.floor(Date.now()/1000);
  target.prepare('UPDATE commerce_auth_sessions SET revoked_at=? WHERE revoked_at IS NULL').run(now);
  target.prepare('UPDATE commerce_auth_invites SET revoked_at=? WHERE revoked_at IS NULL AND redeemed_at IS NULL').run(now);
  const restoredAuth=createInviteAuth(target,mode);
  assert.equal(restoredAuth.session(oldSession),null);
  assert.equal(restoredAuth.session(owner.token),null);
  await assert.rejects(restoredAuth.redeem({inviteToken:pending.token,password}),{code:'INVITE_UNAVAILABLE'});
  const session=await restoredAuth.login({handle:'seller.a',password});
  assert.equal(restoredAuth.requireSeller(session.token).sellerId,'a');
  assert.throws(()=>restoredAuth.requireSeller(session.token,'b'),{code:'SELLER_SCOPE_REQUIRED'});
  assert.equal(auth.session(oldSession).sellerId,'a');
 }finally{target.close();}
 const reopened=openDb(restored,migrations,{nativeOnly:true});
 try{assertDb(reopened);assert.equal(createInviteAuth(reopened,mode).session(oldSession),null);}finally{reopened.close();}
 t.diagnostic('Local synthetic decrypt, validate and reopen '+Math.round(performance.now()-before)+' ms; excludes remote transfer.');
});
