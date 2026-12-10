import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import worker from './dist/server/index.js';
import {createD1} from './test/sqlite-d1.mjs';
const DB=await createD1();
const port=Number(process.env.PORT||3000);
// Local synthetic preview only. Deployment uses the Worker entry point instead.
createServer(async (req,res)=>{
 try {
  const h=new Headers();
  for(const [k,v] of Object.entries(req.headers))if(v!==undefined)h.set(k,Array.isArray(v)?v.join(', '):v);
  const proto=(h.get('x-forwarded-proto')||'http').split(',')[0].trim();
  const host=(h.get('x-forwarded-host')||h.get('host')||'127.0.0.1:'+port).split(',')[0].trim();
  const path=req.url||'/';
  if(!path.startsWith('/')||path.startsWith('//')) {res.writeHead(400).end();return;}
  const method=req.method||'GET',body=['GET','HEAD'].includes(method)?null:Readable.toWeb(req);
  const response=await worker.fetch(new Request(proto+'://'+host+path,{method,headers:h,...(body?{body,duplex:'half'}:{})}),{DB});
  for(const [k,v] of response.headers)if(k!=='set-cookie')res.setHeader(k,v);
  if(response.headers.getSetCookie().length)res.setHeader('set-cookie',response.headers.getSetCookie());
  res.writeHead(response.status);
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500).end('Local synthetic preview unavailable.');}
}).listen(port, '0.0.0.0', () => console.log('Synthetic ATHAR preview listening on port '+port));
