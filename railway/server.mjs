import {createServer} from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {createReadStream,existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,statSync} from 'node:fs';
import {basename,dirname,isAbsolute,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import app from '../dist/server/index.js';
import {openDb} from './sqlite.mjs';
import {createCommerceReviewRouter} from './commerce-preview/review-http.mjs';
import {isMainEntryPath,mainStaticPath,noticeVersion} from './main-storefront/main-http.mjs';

const HEALTH='/api/health';
const MAX_BODY=8192;
const volumes='/data';
const launchHosts='healthcheck.railway.app';
const ipLoopback='127.0.0.1';
const safeOrigin=/^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.up\.railway\.app$/;
const volumeFile='athar-railway-demo.sqlite3';
const previewFile='athar-production-preview.sqlite3';
const productionFile='athar-production.sqlite3';
const DEMO_RAILWAY_SERVICE='99d974db-144e-46ec-a26a-867d161f7fd0';
const DEMO_RAILWAY_ENVIRONMENT='77f55cb1-bfeb-474f-b00a-595e45d3f2a7';
const DEMO_RAILWAY_HOST='athar-365-production.up.railway.app';
const mainAssets=new Set(['/styles.css','/athar-180.png','/athar-192.png']);
const previewGate=/^[0-9a-f]{64}$/;
const platformId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
function previewSettings(env,origin){
 const digest=env.ATHAR_PREVIEW_ACCESS_SHA256;
 if(!previewGate.test(digest??'')||/^0{64}$/.test(digest))throw Error('Independent ATHAR_PREVIEW_ACCESS_SHA256 required.');
 return {origin,previewGateHash:Buffer.from(digest,'hex')};
}
function isolatedCommercePath(dir,{commerceReview=false,production=false}={}){
 // Refuse any known demo/review data marker on a proposed production volume.
 if(production)for(const name of [volumeFile,volumeFile+'-wal',volumeFile+'-shm',
  'athar-commerce-review-v1','athar-production-preview-v1']){
  try{lstatSync(join(dir,name));throw Error('Production requires a separate data volume.');}
  catch(e){if(e.code!=='ENOENT')throw e;}
 }
 const target=join(dir,production?'athar-production-v1':commerceReview?'athar-commerce-review-v1':'athar-production-preview-v1');
 const file=production?productionFile:previewFile;
 try{mkdirSync(target,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
 const st=lstatSync(target);
 if(!st.isDirectory()||realpathSync(target)!==target||(st.mode&0o077)!==0)
  throw Error('Production preview requires a private, non-symlink directory.');
 for(const suffix of ['','-wal','-shm','-journal']){
  try{
   const x=lstatSync(join(target,file+suffix));
   if(!x.isFile()||x.nlink!==1||(x.mode&0o077)!==0)throw Error('Invalid production preview file.');
  }catch(e){if(e.code!=='ENOENT')throw e;}
 }
 return join(target,file);
}
function previewAuthorized(header,hash){
 if(typeof header!=='string')return false;
 const match=/^Bearer ([0-9a-f]{64})$/.exec(header);
 return Boolean(match&&timingSafeEqual(createHash('sha256').update(match[1],'ascii').digest(),hash));
}
// These two allowlisted, lockfile-pinned public packages never read cookies or database records.
const aiRuntime={
 '/ai-runtime.mjs':['index.js','text/javascript; charset=utf-8'],
 '/ai-runtime.wasm':['wasm/wllama.wasm','application/wasm'],
};
function serveAiRuntime(method,url,res,settings){
 if(!['GET','HEAD'].includes(method)||!Object.hasOwn(aiRuntime,url.pathname))return false;
 const [file,type]=aiRuntime[url.pathname],src=fileURLToPath(new URL('../node_modules/@wllama/wllama/esm/'+file,import.meta.url));
 if(!existsSync(src)){responseError(res,503,'On-device model runtime unavailable.');return true;}
 res.writeHead(200,{'content-type':type,'content-length':statSync(src).size,'cache-control':'public,max-age=86400',
  'x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','referrer-policy':'no-referrer',
  ...(settings.origin?{'strict-transport-security':'max-age=31536000'}:{})});
 if(method==='HEAD')res.end();else createReadStream(src).on('error',()=>res.destroy()).pipe(res);
 return true;
}
function canonical(value,publicDomain){
 if(typeof value!=='string'||!safeOrigin.test(value))throw Error('ATHAR_PUBLIC_ORIGIN must be the exact HTTPS Railway public service origin.');
 const u=new URL(value);
 if(publicDomain && u.hostname!==publicDomain)throw Error('Configured origin is not the Railway public domain.');
 return u;
}
function mountVerified(d){
 if(!existsSync(d)||!lstatSync(d).isDirectory()||realpathSync(d)!==d)return false;
 return readFileSync('/proc/self/mountinfo','utf8').split('\n').some(line=>line.split(' ')[4]===d);
}
function localDir(v){
 if(typeof v!=='string'||!isAbsolute(v)||realpathSync(v)!==v||dirname(v)!==realpathSync(tmpdir())||
    !/^athar-railway-test-[A-Za-z0-9]+$/.test(basename(v))||!lstatSync(v).isDirectory()){
  throw Error('Local-test data directory must be an existing temporary athar-railway-test-* directory.');
 }
 return v;
}
function port(v){
 if(!/^\d{1,5}$/.test(v??'')||Number(v)>65535)throw Error('Invalid PORT.');
 return Number(v);
}
export function config(env=process.env){
 if(env.ATHAR_RUNTIME==='railway-production'){
  if(![undefined,'disabled'].includes(env.ATHAR_REAL_REQUESTS))throw Error('Real requests are disabled on this release.');
  if(env.RAILWAY_SERVICE_ID===DEMO_RAILWAY_SERVICE||env.RAILWAY_ENVIRONMENT_ID===DEMO_RAILWAY_ENVIRONMENT
   ||env.RAILWAY_PUBLIC_DOMAIN===DEMO_RAILWAY_HOST)throw Error('Production refuses the demo environment, service and domain.');
  for(const [actual,expected] of [
   [env.RAILWAY_PROJECT_ID,env.ATHAR_PRODUCTION_PROJECT_ID],
   [env.RAILWAY_ENVIRONMENT_ID,env.ATHAR_PRODUCTION_ENVIRONMENT_ID],
   [env.RAILWAY_SERVICE_ID,env.ATHAR_PRODUCTION_SERVICE_ID]
  ])if(!platformId.test(expected??'')||actual!==expected)throw Error('Exact Railway production identity required.');
  if(env.ATHAR_VOLUME!==volumes||env.RAILWAY_VOLUME_MOUNT_PATH!==volumes||!mountVerified(volumes))
   throw Error('Production requires the verified persistent volume; no fallback storage.');
  if(!env.RAILWAY_PUBLIC_DOMAIN)throw Error('Railway production public domain required.');
  const origin=canonical(env.ATHAR_PRODUCTION_ORIGIN,env.RAILWAY_PUBLIC_DOMAIN),n=port(env.PORT);
  if(n===0)throw Error('Railway production PORT must be nonzero.');
  const digest=env.ATHAR_PRODUCTION_ACCESS_SHA256;
  if(!previewGate.test(digest??'')||/^0{64}$/.test(digest)||digest===env.ATHAR_PREVIEW_ACCESS_SHA256)
   throw Error('Independent ATHAR_PRODUCTION_ACCESS_SHA256 required.');
  if(![undefined,'disabled',noticeVersion].includes(env.ATHAR_MAIN_ACCOUNT_NOTICE))throw Error('Unrecognized MAIN account notice.');
  return {mode:'production',bind:'0.0.0.0',dir:volumes,port:n,origin,previewGateHash:Buffer.from(digest,'hex'),mainUi:env.ATHAR_MAIN_ACCOUNT_NOTICE===noticeVersion};
 }
 if(env.ATHAR_RUNTIME==='railway-preview'){
  if(!platformId.test(env.ATHAR_PREVIEW_SERVICE_ID??'')||env.RAILWAY_SERVICE_ID!==env.ATHAR_PREVIEW_SERVICE_ID
   ||!platformId.test(env.ATHAR_PREVIEW_ENVIRONMENT_ID??'')||env.RAILWAY_ENVIRONMENT_ID!==env.ATHAR_PREVIEW_ENVIRONMENT_ID
   ||env.ATHAR_VOLUME!==volumes||env.RAILWAY_VOLUME_MOUNT_PATH!==volumes||!mountVerified(volumes))
   throw Error('Exact Railway preview identity and mounted /data volume required; no fallback storage.');
  if(!env.RAILWAY_PUBLIC_DOMAIN)throw Error('Railway preview public domain required.');
  const origin=canonical(env.ATHAR_PREVIEW_ORIGIN,env.RAILWAY_PUBLIC_DOMAIN);
  const n=port(env.PORT);if(n===0)throw Error('Railway PORT must be nonzero.');
  return {...previewSettings(env,origin),mode:'preview',bind:'0.0.0.0',dir:volumes,port:n,
   commerceReview:env.ATHAR_PREVIEW_COMMERCE_REVIEW==='enabled',localCommerceFixture:false};
 }
 if(env.ATHAR_RUNTIME==='local-main-test'){
  if(env.RAILWAY_PROJECT_ID||env.RAILWAY_SERVICE_ID||env.RAILWAY_ENVIRONMENT_ID||env.RAILWAY_VOLUME_MOUNT_PATH||env.ATHAR_VOLUME)
   throw Error('Local MAIN test refuses Railway identities and volumes.');
  if(![undefined,'disabled'].includes(env.ATHAR_REAL_REQUESTS))throw Error('Real requests are disabled on this release.');
  if(!previewGate.test(env.ATHAR_PRODUCTION_ACCESS_SHA256??''))throw Error('Local MAIN test requires a synthetic gate digest.');
  return {mode:'production',bind:ipLoopback,dir:localDir(env.ATHAR_LOCAL_DATA_DIR),port:port(env.PORT??'0'),origin:null,mainUi:true,previewGateHash:Buffer.from(env.ATHAR_PRODUCTION_ACCESS_SHA256,'hex')};
 }
 if(env.ATHAR_RUNTIME==='local-preview-test'){
  if(env.RAILWAY_SERVICE_ID||env.RAILWAY_ENVIRONMENT_ID||env.RAILWAY_VOLUME_MOUNT_PATH||env.ATHAR_VOLUME)
   throw Error('Local-test mode refuses Railway variables or the public volume.');
  const origin=canonical(env.ATHAR_TEST_PUBLIC_ORIGIN);
  const localCommerceFixture=env.ATHAR_LOCAL_TEST_COMMERCE_REVIEW==='enabled';
  return {...previewSettings(env,origin),mode:'preview',bind:ipLoopback,dir:localDir(env.ATHAR_LOCAL_DATA_DIR),port:port(env.PORT??'0'),
   commerceReview:localCommerceFixture,localCommerceFixture};
 }
 if(env.ATHAR_RUNTIME==='railway'){
  if(!env.RAILWAY_SERVICE_ID || !env.RAILWAY_ENVIRONMENT_ID || env.ATHAR_VOLUME!==volumes || env.RAILWAY_VOLUME_MOUNT_PATH!==volumes || !mountVerified(volumes))
   throw Error('Dedicated Railway service and mounted /data volume required; no fallback storage.');
  const n=port(env.PORT); if(n===0)throw Error('Railway PORT must be nonzero.');
  return {mode:'railway',bind:'0.0.0.0',dir:volumes,port:n,origin:canonical(env.ATHAR_PUBLIC_ORIGIN,env.RAILWAY_PUBLIC_DOMAIN),versions:true};
 }
 if(env.ATHAR_RUNTIME==='local-test'){
  if(env.RAILWAY_SERVICE_ID||env.RAILWAY_ENVIRONMENT_ID||env.RAILWAY_VOLUME_MOUNT_PATH||env.ATHAR_VOLUME)
   throw Error('Local-test mode refuses Railway variables or the public volume.');
  return {mode:'local-test',bind:ipLoopback,dir:localDir(env.ATHAR_LOCAL_DATA_DIR),port:port(env.PORT??'0'),
   origin:env.ATHAR_TEST_PUBLIC_ORIGIN?canonical(env.ATHAR_TEST_PUBLIC_ORIGIN):null,versions:false};
 }
 throw Error('Explicit ATHAR_RUNTIME required.');
}
const ownHeaders=['origin','content-type','accept','cookie'];
const acceptedMethods=new Set(['GET','HEAD','POST','PATCH','DELETE']);
const readBody=async request=>{
 if(Number(request.headers['content-length'])>MAX_BODY)throw Object.assign(Error('Size limit'),{status:413});
 const parts=[]; let size=0;
 for await(const chunk of request.iterator({destroyOnReturn:false})){
  size+=chunk.length;
  if(size>MAX_BODY)throw Object.assign(Error('Size limit'),{status:413});
  parts.push(chunk);
 }
 return Buffer.concat(parts,size);
};
function responseError(res,status,text){
 if(res.headersSent){res.destroy();return;}
 res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','connection':'close'});
 res.end(JSON.stringify({error:text}));
}
async function handle(req,res,settings,db,selfPort,commerceReview){
 try{
  const method=req.method, target=req.url;
  if(!acceptedMethods.has(method))return responseError(res,405,'Method not allowed.');
  if(typeof target!=='string'||target.length>4096||!target.startsWith('/')||target.startsWith('//')||target.includes('\\'))return responseError(res,400,'Invalid request.');
  const origin=settings.origin??new URL(`http://${ipLoopback}:${selfPort()}`);
  const official=req.headers.host===origin.host;
  const readiness=req.headers.host===launchHosts&&method==='GET'&&target===HEALTH&&Boolean(settings.origin);
  if(!official&&!readiness)return responseError(res,421,'Invalid host.');
  const url=new URL(target,origin);
  if(url.origin!==origin.origin)return responseError(res,400,'Invalid request.');
  if(settings.mode==='preview'||settings.mode==='production'){
   // Isolated hosted runtimes never invoke the demo worker, even for readiness.
   const production=settings.mode==='production';
   const commercePrefix=production?'/api/commerce/':'/api/commerce-review/';
   if(production&&settings.mainUi&&official){
    if(mainStaticPath(req,res,url.pathname))return;
    if(mainAssets.has(url.pathname)&&['GET','HEAD'].includes(method)){
     const response=await app.fetch(new Request(url,{method}),{});
     const headers=Object.fromEntries(response.headers);
     headers['strict-transport-security']='max-age=31536000';
     res.writeHead(response.status,headers);
     return res.end(method==='HEAD'?undefined:Buffer.from(await response.arrayBuffer()));
    }
    if(commerceReview&&isMainEntryPath(url.pathname))return await commerceReview(req,res,{origin:origin.origin,path:url.pathname,readBody,publicEntry:true});
   }
   if(commerceReview&&official&&url.pathname.startsWith(commercePrefix)){
    if(!previewAuthorized(req.headers.authorization,settings.previewGateHash))return responseError(res,404,'Route unavailable.');
    return await commerceReview(req,res,{origin:origin.origin,path:url.pathname,readBody});
   }
   const health=method==='GET'&&target===HEALTH;
   const status=!production&&method==='GET'&&target==='/api/preview/status'
     &&official&&previewAuthorized(req.headers.authorization,settings.previewGateHash);
   if(!health&&!status)return responseError(res,404,'Route unavailable.');
   const q=db.prepare("SELECT mode FROM athar_preview_identity WHERE singleton=1");
   const schema=commerceReview?q.get():await q.first();
   if(schema?.mode!==(production?'production':'production-preview'))return responseError(res,503,'Service unavailable.');
   res.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',
    'x-content-type-options':'nosniff','strict-transport-security':'max-age=31536000'});
   return res.end(JSON.stringify(health?(production&&settings.mainUi?{ok:true,mode:'main',demo:false}:{ok:true}):{ok:true,mode:'production-preview',realOrders:false}));
  }
  if(official&&serveAiRuntime(method,url,res,settings))return;
  if(official&&method==='GET'&&url.pathname==='/api/ai/health'){
   const sha=process.env.RAILWAY_GIT_COMMIT_SHA??'';
   const body=JSON.stringify({ok:true,revision:/^[0-9a-f]{40}$/.test(sha)?sha:null,model:'local-optional',generationEnabled:process.env.ATHAR_AI_GENERATION==='verified-beta',
    runtime:existsSync(fileURLToPath(new URL('../node_modules/@wllama/wllama/esm/wasm/wllama.wasm',import.meta.url)))});
   res.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',
    ...(settings.origin?{'strict-transport-security':'max-age=31536000'}:{})});
   return res.end(body);
  }

  const headers=new Headers();
  for(const key of ownHeaders)if(typeof req.headers[key]==='string')headers.set(key,req.headers[key]);
  // Do not consume unverified client-supplied proxy/CDN identity headers.
  headers.set('cf-connecting-ip',req.socket.remoteAddress??'railway-proxy');
  const body=['GET','HEAD'].includes(method)?undefined:await readBody(req);
  const result=await app.fetch(new Request(url,{method,headers,body}),{DB:db});
  const out=new Headers(result.headers);
  const cookies=out.getSetCookie();out.delete('set-cookie');
  if(settings.origin)out.set('strict-transport-security','max-age=31536000');
  let bytes;
  if(url.pathname===HEALTH&&result.ok&&method==='GET'){
   const health=await result.json();
   bytes=Buffer.from(JSON.stringify({ok:health.ok===true,database:'sqlite-volume',demo:true}));
  }else bytes=method==='HEAD'?undefined:Buffer.from(await result.arrayBuffer());
  const pairs=Object.fromEntries(out);
  if(cookies.length)pairs['set-cookie']=cookies;
  res.writeHead(result.status,pairs);
  res.end(bytes);
 }catch(e){
  if(e.status===413){req.resume();return responseError(res,413,'Request too large.');}
  responseError(res,500,'Unable to complete this request.');
 }
}
function main(){
 const settings=config();
 process.umask(0o077);
 const preview=settings.mode==='preview';
 const production=settings.mode==='production';
 const review=preview&&settings.commerceReview===true;
 const migrations=production?'../dist/drizzle-commerce-production':review?'../dist/drizzle-commerce-review':preview?'../dist/drizzle-preview':'../dist/drizzle';
 const db=openDb(preview||production?isolatedCommercePath(settings.dir,{commerceReview:review,production}):join(settings.dir,volumeFile),
  fileURLToPath(new URL(migrations,import.meta.url)),{nativeOnly:review||production});
 const commerceReview=review||production?createCommerceReviewRouter(db,{
  localFixture:settings.localCommerceFixture===true,deploymentMode:production?'production':'production-preview',mainUi:settings.mainUi===true
 }):null;
 const server=createServer({maxHeaderSize:16384,requestTimeout:10000,headersTimeout:6000},
  (req,res)=>void handle(req,res,settings,db,()=>server.address().port,commerceReview));
 server.maxRequestsPerSocket=100;
 server.once('error',e=>{db.close();console.error('ATHAR Railway listener failed.');process.exitCode=1;});
 server.listen(settings.port,settings.bind,()=>console.log(`ATHAR Railway adapter ready on ${server.address().port}`));
 let stopping=false;
 for (const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{
  if(stopping)return;stopping=true;
  server.close(()=>db.close());
  setTimeout(()=>server.closeAllConnections(),4000).unref();
 });
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 try{main();}catch(e){console.error(e.message);process.exitCode=1;}
}
