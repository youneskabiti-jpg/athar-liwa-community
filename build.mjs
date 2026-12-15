import {readFile,readdir,mkdir,writeFile,cp,rm} from 'node:fs/promises';
const root = new URL('./', import.meta.url);
const from = p => new URL(p,root);
const read = p => readFile(from(p),'utf8');
const write = (p,s) => writeFile(from(p),s);
const files = (await readdir(from('public'),{withFileTypes:true})).filter(x=>x.isFile()).map(x=>x.name);
if(!files.includes('index.html')) throw new Error('Missing public/index.html');
const assets = Object.fromEntries(await Promise.all(files.map(async fn=>[/\.(?:png|webp)\.b64$/.test(fn)?'/'+fn.slice(0,-4):'/'+fn,await read('public/'+fn)])));
assets['/']=assets['/index.html'];
await write('assets.mjs','export default '+JSON.stringify(assets)+';\n');
const qrModules = (await readdir(from('vendor/qrcode'))).filter(x=>x.endsWith('.js')).sort();
const defs=await Promise.all(qrModules.map(async f=>JSON.stringify(f.slice(0,-3))+':(module,exports,require)=>{\n'+await read('vendor/qrcode/'+f)+'\n}'));
const qr = (await read('qr.mjs')).replace(/^import QRCode[^\n]*\n/m,"const QRCode=__qrReq('./index');\n")
  .replace(/^import correction[^\n]*\n/m,"const correction=__qrReq('./QRErrorCorrectLevel');\n")
  .replace('export function qrSvg','function qrSvg');
const aiModules=['athar-ai-market.mjs','athar-ai-insights.mjs','athar-ai-intent.mjs'];
const aiCode=(await Promise.all(aiModules.map(async f=>{
 const src=await read(f), exports=[...src.matchAll(/^export (?:async )?function (\w+)/gm)].map(m=>m[1]);
 if(!exports.length||/^import .*from/m.test(src))throw new Error('Unsupported AI module shape');
 return 'const {'+exports.join(',')+'}=(()=>{\n'+src.replace(/^export /gm,'')+'\nreturn {'+exports.join(',')+'};})();';
}))).join('\n');
const code = (await read('server.mjs')).replace(/^import [^\n]+ from ['"]\.\/assets\.mjs['"];?\s*/m,'')
  .replace(/^import [^\n]+ from ['"]\.\/qr\.mjs['"];?\s*/m,'')
  .replace(/^import [^\n]+ from ['"]\.\/athar-ai-(?:market|insights|intent)\.mjs['"];?\s*/gm,'');
if(!code.includes('export default')||/^import .*['"]\.\//m.test(code)) throw new Error('Unexpected server imports; update the explicit bundling map');
const src=(await read('server.mjs')), m=src.match(/^import (\w+) from ['"]\.\/assets\.mjs['"]/m);
if(!m) throw new Error('Expected named local default asset binding');
await rm(from('dist'),{force:true,recursive:true});
await mkdir(from('dist/server'),{recursive:true});await mkdir(from('dist/.openai'),{recursive:true});
await cp(from('drizzle'),from('dist/drizzle'),{recursive:true});
await cp(from('drizzle-preview'),from('dist/drizzle-preview'),{recursive:true});
await cp(from('drizzle-preview'),from('dist/drizzle-commerce-review'),{recursive:true});
await cp(from('drizzle-production'),from('dist/drizzle-commerce-production'),{recursive:true});
for(const f of ['0001_orders.sql','0002_auth.sql'])for(const target of ['drizzle-commerce-review','drizzle-commerce-production'])
 await cp(from('railway/commerce-preview/'+f),from('dist/'+target+'/'+f));
const manifest=await readFile(from('.openai/hosting.json'),'utf8').catch(()=>null);
if(manifest) await write('dist/.openai/hosting.json',manifest);
await write('dist/server/index.js','/* QRCode (c) 2009 Kazuhiko Arase. See repository vendor/qrcode/NOTICE and APACHE-2.0.txt. */\nconst '+m[1]+'='+JSON.stringify(assets)+';\nconst __qrDefs={'+defs.join(',\n')+'};\nconst __qrLoaded=Object.create(null);function __qrReq(name){const k=name.replace(/^\\.\\//,"").replace(/\\.js$/,"");if(!__qrLoaded[k]){const m={exports:{}};__qrLoaded[k]=m;__qrDefs[k](m,m.exports,__qrReq);}return __qrLoaded[k].exports;}\n'+qr+'\n'+aiCode+'\n'+code);
