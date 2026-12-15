import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {request} from 'node:http';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {config} from './server.mjs';

const origin='https://athar-test.up.railway.app';
const host=new URL(origin).host;

async function boot(env,t){
 const child=spawn(process.execPath,['railway/server.mjs'],{env,stdio:['ignore','pipe','pipe']});
 const stop=async()=>{if(child.exitCode!==null||child.signalCode!==null)return;
  const done=once(child,'exit');child.kill('SIGTERM');await done;};
 t.after(stop);
 let logs='',output='';child.stderr.on('data',chunk=>logs+=chunk);
 const port=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Preview startup timed out.')),6000);
  child.once('error',e=>{clearTimeout(timer);reject(e);});
  child.once('exit',()=>{clearTimeout(timer);reject(Error('Preview did not start: '+logs));});
  child.stdout.on('data',chunk=>{output+=chunk;
   const match=output.match(/adapter ready on (\d+)/);if(match){clearTimeout(timer);resolve(Number(match[1]));}});
 });
 return {port,stop};
}
function call(port,path,{method='GET',token,hostname=host}={}){
 return new Promise((resolve,reject)=>{
  const req=request({host:'127.0.0.1',port,path,method,headers:{
   host:hostname,...(token?{authorization:'Bearer '+token}:{})
  }},res=>{let body='';res.setEncoding('utf8');res.on('data',x=>body+=x);
   res.on('end',()=>resolve({code:res.statusCode,headers:res.headers,body}));});
  req.on('error',reject);req.setTimeout(4000,()=>req.destroy(Error('Request timed out.')));req.end();
 });
}

test('production preview is separately stored, authenticated, and closed to real or demo requests',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'athar-railway-test-'));
 try{
  const token=randomBytes(32).toString('hex');
  const env={PATH:process.env.PATH,ATHAR_RUNTIME:'local-preview-test',ATHAR_LOCAL_DATA_DIR:dir,
   ATHAR_TEST_PUBLIC_ORIGIN:origin,ATHAR_PREVIEW_ACCESS_SHA256:createHash('sha256').update(token).digest('hex'),PORT:'0'};
  assert.throws(()=>config({...env,ATHAR_PREVIEW_ACCESS_SHA256:''}),/Independent/);
  assert.throws(()=>config({...env,RAILWAY_VOLUME_MOUNT_PATH:'/data'}),/refuses Railway/);
  assert.throws(()=>config({...env,ATHAR_RUNTIME:'railway-preview'}),/Exact Railway preview identity/);
  assert.throws(()=>config({...env,ATHAR_TEST_PUBLIC_ORIGIN:'https://wrong.example.test'}),/exact HTTPS Railway/);
  const demo=join(dir,'athar-railway-demo.sqlite3');
  await writeFile(demo,'synthetic untouched demo sentinel',{mode:0o600});
  const app=await boot(env,t);
  try{
   assert.equal((await call(app.port,'/api/health',{hostname:'healthcheck.railway.app'})).body,'{"ok":true}');
   assert.equal((await call(app.port,'/api/preview/status')).code,404);
   assert.equal((await call(app.port,'/api/preview/status',{token:randomBytes(32).toString('hex')})).code,404);
   const status=await call(app.port,'/api/preview/status',{token});
   assert.equal(status.code,200);
   assert.deepEqual(JSON.parse(status.body),{ok:true,mode:'production-preview',realOrders:false});
   assert.equal(status.headers['cache-control'],'no-store');
   for(const [path,method] of [['/','GET'],['/api/market','GET'],['/api/sellers/register','POST'],['/api/requests','POST'],['/api/request-status','POST'],['/api/ai/health','GET']])
    assert.equal((await call(app.port,path,{token,method})).code,404);
   assert.equal((await call(app.port,'/api/preview/status',{token,hostname:'other.test'})).code,421);
  } finally {await app.stop();}
  assert.equal(await readFile(demo,'utf8'),'synthetic untouched demo sentinel');
  const db=new DatabaseSync(join(dir,'athar-production-preview-v1','athar-production-preview.sqlite3'));
  try {
   db.exec('PRAGMA foreign_keys=ON; BEGIN');
   for(const tab of ['commerce_sellers','commerce_accounts','commerce_inventory'])
    assert.equal(db.prepare('SELECT count(*) AS n FROM '+tab).get().n,0);
   assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name='requests'").get().n,0);
   db.prepare("INSERT INTO commerce_sellers(id,display_name) VALUES('fixture','Synthetic fixture')").run();
   assert.throws(()=>db.prepare("INSERT INTO commerce_accounts(id,role,seller_id) VALUES('fixture','owner','fixture')").run());
   assert.throws(()=>db.prepare("INSERT INTO commerce_accounts(id,role) VALUES('fixture','seller')").run());
   assert.throws(()=>db.prepare("INSERT INTO commerce_inventory(seller_id,sku,stock_grams) VALUES('fixture','sample',-1)").run());
   db.exec('ROLLBACK');
  } finally {db.close();}
  const next=await boot(env,t);
  try {assert.equal((await call(next.port,'/api/preview/status',{token})).code,200);}
  finally {await next.stop();}
 }finally{await rm(dir,{recursive:true,force:true});}
});
