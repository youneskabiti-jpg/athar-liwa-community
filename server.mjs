import assets from './assets.mjs';
import {qrSvg} from './qr.mjs';
import {recommendMarket,suggestMarketPlans} from './athar-ai-market.mjs';
import {sellerInsights,publicInsights,modelFacts} from './athar-ai-insights.mjs';
import {predictAtharIntent} from './athar-ai-intent.mjs';

const CONSENT = 'athar-demo-v1';
const SHOP = '__Host-athar-shop';
const SELL = '__Host-athar-seller';
const DAY = 86400;
const encoder = new TextEncoder();
const statusSet = new Set(['new','contacted','accepted','declined']);
const kindSet = new Set(['order','box','demand']);
const cityList = [
 ['Liwa','ليوا'],['Mezairaa','مزيرعة'],['Madinat Zayed','مدينة زايد'],
 ['Ghayathi','غياثي'],['Ruwais','الرويس'],['Mirfa','المرفأ'],['Sila','السلع'],
 ['Abu Dhabi','أبوظبي'],['Dubai','دبي'],['Al Ain','العين'],['Sharjah','الشارقة'],
 ['Other','أخرى']
];
const cityName = v => cityList.find(([en,ar]) => v?.toLowerCase?.() === en.toLowerCase() || v === ar)?.[0] ?? null;
const stamp = () => new Date().toISOString();
const now = () => Math.floor(Date.now()/1000);
class Http extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new Http(status,message); };
const required = (val,max,label,min=1) => {
 if (typeof val !== 'string' || val.trim().length < min || val.trim().length > max || /[\p{Cc}\p{Cf}\x3c\x3e]/u.test(val))
  fail(400,`Invalid ${label}.`);
 return val.trim();
};
const optional = (val,max,label) => val == null || val === '' ? '' : required(val,max,label);
const followup = val => {
 if (val == null || val === '') return '';
 if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(val)) fail(400,'Use a valid follow-up date.');
 const d=new Date(val+'T00:00:00Z');
 if (isNaN(+d)||d.toISOString().slice(0,10)!==val) fail(400,'Use a valid follow-up date.');
 return val;
};
const city = v => cityName(required(v,60,'city')) ?? fail(400,'Choose a supported city.');
const id = () => crypto.randomUUID();
const hex = b => Array.from(new Uint8Array(b), n => n.toString(16).padStart(2,'0')).join('');
const hash = async s => hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
const random = n => crypto.getRandomValues(new Uint8Array(n));
async function derive(password, salt) {
 const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256));
}
function equal(a,b) {
 if (typeof a!=='string'||typeof b!=='string'||a.length!==b.length) return false;
 let v=0; for(let i=0;i<a.length;i++) v |= a.charCodeAt(i)^b.charCodeAt(i); return v===0;
}
const jsonHeaders = {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY'};
const json = (body,status=200,cookies=[]) => {
 const h=new Headers(jsonHeaders); cookies.forEach(c=>h.append('set-cookie',c)); return new Response(JSON.stringify(body),{status,headers:h});
};
const cookie = (name,val,max) => `${name}=${val}; Path=/; Max-Age=${max}; HttpOnly; Secure; SameSite=Strict`;
function credential(req,name) {
 const m=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='));
 const val=m?.slice(name.length+1);
 return /^[0-9a-f]{64}$/.test(val??'')?val:null;
}
async function body(req,url) {
 if (req.headers.get('origin') !== url.origin) fail(403,'Same-origin request required.');
 if ((req.headers.get('content-type')||'').split(';')[0].trim().toLowerCase() !== 'application/json') fail(415,'Use JSON.');
 const maximum=url.pathname==='/api/products'&&req.method==='POST'?560*1024:8192;
 if (Number(req.headers.get('content-length')) > maximum) fail(413,'Request too large.');
 const reader=req.body?.getReader();
 if (!reader) fail(400,'JSON body required.');
 const decoder=new TextDecoder(); let len=0, data='';
 for (;;) {
  const {value,done}=await reader.read(); if(done) break;
  len += value.byteLength;
  if (len>maximum) { await reader.cancel(); fail(413,'Request too large.'); }
  data += decoder.decode(value,{stream:true});
 }
 data += decoder.decode();
 let value; try {value=JSON.parse(data);} catch {fail(400,'Invalid JSON.');}
 if(!value || typeof value!=='object' || Array.isArray(value)) fail(400,'JSON object required.');
 return value;
}
const stmt = (db,sql,p=[]) => db.prepare(sql).bind(...p);
const first = (db,sql,...p) => stmt(db,sql,p).first();
const all = async (db,sql,...p) => (await stmt(db,sql,p).all()).results ?? [];
const run = (db,sql,...p) => stmt(db,sql,p).run();
const count = async (db,sql,...p) => Number((await first(db,sql,...p))?.n ?? 0);
const initialized=new WeakMap();
function initDemo(db){
 if(!initialized.has(db)){
  const p=(async()=>{
   if(await first(db,'SELECT id FROM products WHERE id=?','coffee')) return;
   await db.batch([
    stmt(db,`INSERT OR IGNORE INTO sellers(slug,name,arabic,city) VALUES
     ('oasis-dates','Oasis Dates · Demo','تمور الواحة · تجريبي','Liwa'),
     ('dune-honey','Dune Honey · Demo','عسل الكثبان · تجريبي','Liwa'),
     ('liwa-coffee','Liwa Coffee · Demo','قهوة ليوا · تجريبي','Mezairaa')`),
    stmt(db,`INSERT OR IGNORE INTO products(id,slug,name,arabic,price_cents) VALUES
     ('dates','oasis-dates','Khalas Dates','تمور خلاص',3500),
     ('honey','dune-honey','Desert Honey','عسل صحراوي',4800),
     ('coffee','liwa-coffee','Arabic Coffee','قهوة عربية',3200)`)
   ]);
  })().catch(e=>{initialized.delete(db);throw e;});
  initialized.set(db,p);
 }
 return initialized.get(db);
}

async function limit(req,db,key,max,window=900) {
 const ip=req.headers.get('cf-connecting-ip')??'local';
 const ident=await hash(`ratelimit:${key}:${ip}`);
 const bucket=Math.floor(now()/window);
 const result=await first(db,'INSERT INTO rate_limits(id,bucket,n) VALUES(?,?,1) ON CONFLICT(id,bucket) DO UPDATE SET n=n+1 RETURNING n',ident,bucket);
 if ((result?.n ?? 0)>max) fail(429,'Too many attempts. Try again later.');
 if((result?.n??0)===1) await run(db,'DELETE FROM rate_limits WHERE id=? AND bucket<?',ident,bucket-2);
}
async function shopper(db,req,cookies,create=false) {
 const raw=credential(req,SHOP), t=raw?await hash(raw):null;
 if(t && await first(db,'SELECT 1 AS live FROM visitors WHERE token_hash=? AND expires>?',t,now())) return t;
 if(!create) return null;
 const val=hex(random(32)), token=await hash(val);
 await run(db,'INSERT INTO visitors(token_hash,expires) VALUES(?,?)',token,now()+30*DAY);
 cookies.push(cookie(SHOP,val,30*DAY)); return token;
}
const sellerView = r => r ? {slug:r.slug,name:r.name,arabic:r.arabic,city:r.city,...(r.demo_private?{demo:true}:{})}:null;
async function seller(db,req,need=false) {
 const raw=credential(req,SELL);
 const r=raw?await first(db,'SELECT s.slug,s.name,s.arabic,s.city,s.demo_private FROM seller_sessions a JOIN sellers s ON s.slug=a.slug WHERE a.token_hash=? AND a.expires>?', await hash(raw),now()):null;
 if(need && !r) fail(401,'Seller sign-in required.');
 return r;
}
async function session(db,req,cookies,slug) {
 const old=credential(req,SELL);
 if(old) await run(db,'DELETE FROM seller_sessions WHERE token_hash=?',await hash(old));
 const val=hex(random(32));
 await run(db,'INSERT INTO seller_sessions(token_hash,slug,expires) VALUES(?,?,?)',await hash(val),slug,7*DAY+now());
 cookies.push(cookie(SELL,val,7*DAY));
}
function loginId(v) {
 const email=required(v,110,'email').toLowerCase();
 if(!/^[a-z0-9][a-z0-9.+_-]{0,63}@(example\.(test|com|org|net)|athar\.test)$/.test(email))
  fail(400,'Use a demo alias such as seller@example.test. Do not use a real email address.');
 return hash('athar-seller:'+email);
}
function password(v) {
 if(typeof v!=='string'||v.length<12||v.length>100||/[\p{Cc}]/u.test(v)) fail(400,'Use a dedicated demo password of 12–100 characters.');
 return v;
}
const price = v => {
 if (typeof v !== 'string' && typeof v !== 'number') fail(400,'Invalid price.');
 if (!/^\d{1,6}(\.\d{1,2})?$/.test(String(v))) fail(400,'Use a valid AED price.');
 const n=Math.round(Number(v)*100); if(n<1||n>10000000) fail(400,'Use a valid AED price.'); return n;
};
const categories = new Set(['dates','honey','coffee','other']);
const availabilityValues = new Set(['available','limited','unavailable']);
const images = {'dates':'/product-dates.webp','honey':'/product-honey.webp','coffee':'/product-coffee.webp','other':'/product-other.webp'};
const demoDetails = {
 dates:{category:'dates',availability:'available',description:'Soft, caramel-like Khalas dates in an everyday sharing box.',descriptionAr:'تمر خلاص طري بنكهة تشبه الكراميل، في علبة مناسبة للمشاركة.'},
 honey:{category:'honey',availability:'limited',description:'A jar of honey for breakfast, warm drinks or a simple gift.',descriptionAr:'مرطبان عسل للفطور والمشروبات الدافئة أو كهدية بسيطة.'},
 coffee:{category:'coffee',availability:'available',description:'Arabic coffee with cardamom notes, made for the shared pot.',descriptionAr:'قهوة عربية بلمسة هيل، مناسبة للتقديم في الدلّة ومشاركتها.'}
};
const photoURL=(id,slot)=>'/media/products/'+id+'/'+slot+'.jpg';
function photoPair(productId,count){
 const photos=Array.from({length:Math.max(0,Math.min(3,Number(count)||0))},(_,slot)=>photoURL(productId,slot));
 return photos.length?{image:photos[0],photos}:{};
}
// Accept the simple baseline format produced by the browser canvas. Strip all
// auxiliary/comment segments so original metadata is never saved or published.
function cleanJPEG(value){
 const invalid=()=>fail(400,'Choose up to three clear, standard product images.');
 if(typeof value!=='string'||value.length>192*1024||value.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))invalid();
 let raw;
 try{raw=atob(value);}catch{invalid();}
 if(raw.length>140*1024||raw.length<24)invalid();
 const byte=n=>raw.charCodeAt(n), u16=n=>byte(n)*256+byte(n+1);
 if(u16(0)!==0xffd8)invalid();
 let cursor=2, clean=raw.slice(0,2), frame=false, quantization=false, huffman=false, segments=0;
 while(cursor+4<=raw.length){
  if(++segments>64||byte(cursor)!==255)invalid();
  const marker=byte(cursor+1), length=u16(cursor+2), end=cursor+2+length;
  if(length<2||end>raw.length)invalid();
  if(marker===0xc0){
   if(frame||length!==17||byte(cursor+4)!==8||byte(cursor+9)!==3)invalid();
   const height=u16(cursor+5), width=u16(cursor+7);
   if(height<1||width<1||height>1200||width>1200||height*width>1440000)invalid();
   frame=true;
  }else if(marker===0xdb)quantization=true;
  else if(marker===0xc4)huffman=true;
  else if(marker===0xdd){if(length!==4)invalid();}
  else if(marker===0xda){
   if(!frame||!quantization||!huffman||length!==12||byte(cursor+4)!==3)invalid();
   for(let i=end;i<raw.length;i++){
    if(byte(i)!==255)continue;
    const next=byte(++i);
    if(next===0||next>=0xd0&&next<=0xd7)continue;
    if(next===0xd9&&i===raw.length-1&&i>end+1)return btoa(clean+raw.slice(cursor));
    invalid();
   }
   invalid();
  }else if(marker>=0xe0&&marker<=0xef||marker===0xfe){
   cursor=end;
   continue;
  }else invalid();
  clean+=raw.slice(cursor,end);
  cursor=end;
 }
 invalid();
}
function productPhotoInputs(value){
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>3)fail(400,'Choose up to three clear, standard product images.');
 return value.map(cleanJPEG);
}

const packChoices={dates:['1kg','piece','box'],coffee:['1kg','piece','box'],honey:['500ml','1l','piece','box'],other:['1kg','500ml','1l','piece','box']};
function packFor(category, value){
 if(value===undefined||value===null||value==='')return null;
 if(!packChoices[category].includes(value))fail(400,'Choose a valid package size for this product category.');
 return value;
}
function orderPack(listing,slug,product,value){
 const supplied=value!==undefined&&value!==null&&value!=='';
 if(listing.pack_size){
  if(supplied&&value!==listing.pack_size)fail(400,'Package size does not match this listing.');
  return listing.pack_size;
 }
 if(!supplied)return null;
 const demo=(slug==='oasis-dates'&&product==='dates'||slug==='liwa-coffee'&&product==='coffee')?['1kg']:
   slug==='dune-honey'&&product==='honey'?['500ml','1l']:[];
 if(!demo.includes(value))fail(400,'Choose an available package size.');
 return value;
}
function stockValue(v){
 if(v===undefined||v===null||v==='')return null;
 if(!['number','string'].includes(typeof v)||!/^\d{1,5}$/.test(String(v)))fail(400,'Enter a stock quantity from 0 to 99999 packs.');
 return Number(v);
}
function productView(p) {
 const seed=Object.hasOwn(demoDetails,p.id)?demoDetails[p.id]:null;
 const category=p.category==='other'&&seed?seed.category:(p.category||'other');
 return {id:p.id,name:p.name,arabic:p.arabic,price:p.price_cents/100,
  description:p.description??seed?.description??'Ask the seller for product details.',
  descriptionAr:p.description_ar??seed?.descriptionAr??'اسأل البائع عن تفاصيل المنتج.',
  category,availability:p.stock_packs===0?'unavailable':p.availability??seed?.availability??null,image:images[category]??images.other,...(p.pack_size?{packSize:p.pack_size}:{}),...(p.stock_packs!=null?{stockPacks:p.stock_packs}:{}),...photoPair(p.id,p.photo_count)};
}
function productChoice(value, choices, fallback, label) {
 if(value===undefined||value===null||value==='') return fallback;
 if(!choices.has(value))fail(400,`Invalid ${label}.`);
 return value;
}
const productCols='id,slug,name,arabic,price_cents,description,description_ar,category,availability,pack_size,stock_packs';
const requestCols = 'id,kind,slug,product,city,quantity,status,created,pack_size,assortment';
const requestView=({assortment,...row})=>assortment&&row.status!=='withdrawn'?{...row,assortedItems:JSON.parse(assortment)}:row;
const requestColsScoped=requestCols.split(',').map(key=>'r.'+key).join(',');
const ORDER_DETAILS_CONSENT='athar-demo-order-details-v1';
function demoOrderDetails(data){
 const o={};
 for(const key of ['customerName','customerPhone','customerAddress']){
  if(data[key]!==undefined&&typeof data[key]!=='string')fail(400,'Use fictional demo contact details only.');
  o[key]=data[key]?.trim()||'';
 }
 if(!Object.values(o).some(Boolean))return null;
 if(data.kind!=='order'||data.shareOrderDetails!==true)fail(400,'Separate consent to share order details with this seller is required.');
 if((o.customerName&&!/^(?:Demo Buyer|عميل تجريبي) [0-9٠-٩]{1,3}$/.test(o.customerName))||
    (o.customerAddress&&!/^(?:Demo Address|عنوان تجريبي) [0-9٠-٩]{1,3}$/.test(o.customerAddress))||
    (o.customerPhone&&o.customerPhone!=='0000000000'))
   fail(400,'Only clearly fictional contact details are accepted in this demo.');
 return o;
}
const orderDetailsView=d=>({name:d.customer_name||'',phone:d.customer_phone||'',address:d.customer_address||''});
const slugFor = n => (n.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,35)||'seller')+'-'+id().slice(0,8);
const isId = v => typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);
async function publicMarket(db){
 const rows=await all(db,'SELECT slug,name,arabic,city FROM sellers WHERE demo_private=0 ORDER BY created,slug LIMIT 100');
 const products=await all(db,`SELECT ${productCols},(SELECT COUNT(*) FROM product_photos WHERE product_id=products.id) photo_count FROM products WHERE slug IN (SELECT slug FROM sellers WHERE demo_private=0) ORDER BY name LIMIT 2000`);
 return rows.map(s=>({...sellerView(s),products:products.filter(p=>p.slug===s.slug).map(productView)}));
}
async function assortedBox(db,slug,data){
 if(data.kind!=='box'||!Array.isArray(data.assortedItems)||data.assortedItems.length<2||data.assortedItems.length>5||
    Number(data.quantity)!==1||data.packSize||data.product)fail(400,'Build one mixed box with two to five different products.');
 const used=new Set(), items=[];let units=0;
 for(const line of data.assortedItems){
  if(!line||typeof line!=='object'||Array.isArray(line)||Object.keys(line).length!==2||
     typeof line.product!=='string'||!/^[A-Za-z0-9-]{1,90}$/.test(line.product)||used.has(line.product)||
     !Number.isInteger(line.quantity)||line.quantity<1||line.quantity>20)fail(400,'Choose distinct products with 1 to 20 whole units each.');
  used.add(line.product);units+=line.quantity;
  if(units>30)fail(400,'A mixed box can contain at most 30 units.');
  const product=await first(db,'SELECT p.id,p.name,p.arabic,p.availability,p.stock_packs FROM products p JOIN sellers s ON s.slug=p.slug WHERE p.slug=? AND p.id=? AND s.demo_private=0',slug,line.product);
  if(!product)fail(404,'Product not found for this seller.');
  if(product.availability==='unavailable'||product.stock_packs!=null&&line.quantity>product.stock_packs)fail(409,'An item exceeds available stock.');
  items.push({product:product.id,name:product.name,arabic:product.arabic,quantity:line.quantity});
 }
 return items;
}
async function api(req, env, url) {
 const db=env.DB; if(!db) fail(503,'Database not configured.');
 const path=url.pathname, mode=req.method, cookies=[];
 const ok=(out,status=200)=>json(out,status,cookies);
 if (mode==='GET' && (path==='/api/health'||path==='/api/market')) await initDemo(db);
 if(mode==='GET'&&path==='/api/health'){
  await first(db,'SELECT slug FROM sellers LIMIT 1');
  return ok({ok:true,database:'d1',demo:true});
 }
 if(mode==='GET'&&path==='/api/market')return ok({sellers:await publicMarket(db),cities:cityList.map(x=>x[0])});
 if(mode==='GET'&&path==='/api/ai/economic-insights'){
  await initDemo(db);
  return ok(await publicInsights(db));
 }
 if(mode==='GET'&&path==='/api/ai/seller-insights'){
  const s=await seller(db,req,true);
  return ok(await sellerInsights(db,s.slug));
 }
 if(mode==='GET'&&path==='/api/ai/seller-facts'){
  const s=await seller(db,req,true);
  return ok(modelFacts(await sellerInsights(db,s.slug)));
 }
 if(mode==='GET'&&path==='/api/session'){
  const [s,v]=await Promise.all([seller(db,req),shopper(db,req,cookies)]);
  const f=v?await all(db,'SELECT slug FROM favorites WHERE visitor=? AND slug IN (SELECT slug FROM sellers WHERE demo_private=0) ORDER BY slug',v):[];
  return ok({seller:sellerView(s),favorites:f.map(x=>x.slug)});
 }
 if(mode==='GET'&&path==='/api/requests'){
  const v=await shopper(db,req,cookies);
  return ok({requests:v?(await all(db,`SELECT ${requestCols} FROM requests WHERE visitor=? ORDER BY created DESC LIMIT 200`,v)).map(requestView):[]});
 }
 if(mode==='GET'&&path==='/api/crm'){
  const s=await seller(db,req,true);
  const [contacts,requests,orderContacts]=await Promise.all([
   all(db,'SELECT id,name,note,followup,created,consented_at,revoked_at,consent_version FROM crm WHERE slug=? ORDER BY created DESC LIMIT 200',s.slug),
   all(db,`SELECT ${requestCols} FROM requests WHERE slug=? ORDER BY created DESC LIMIT 200`,s.slug),
   all(db,`SELECT ${requestColsScoped},c.customer_name,c.customer_phone,c.customer_address,c.consented_at,c.consent_version FROM order_contact_details c JOIN requests r ON r.id=c.request_id WHERE r.slug=? AND r.status!='withdrawn' ORDER BY r.created DESC LIMIT 200`,s.slug)]);
  const scopedDetails=new Map(orderContacts.map(d=>[d.id,orderDetailsView(d)]));
  return ok({sellerSlug:s.slug,contacts:contacts.map(c=>({...c,consent:!c.revoked_at,revoked:Boolean(c.revoked_at),consentedAt:c.consented_at,revokedAt:c.revoked_at})),
   orderContacts:orderContacts.map(d=>({id:d.id,contact:orderDetailsView(d),consentedAt:d.consented_at,consentVersion:d.consent_version})),
   requests:requests.map(requestView).map(r=>scopedDetails.has(r.id)?{...r,contact:scopedDetails.get(r.id)}:r)});
 }
 if(mode==='GET'&&path==='/api/impact'){
  const [sellerCount,productCount,favoritesCount,byKind,byCity]=await Promise.all([
   count(db,'SELECT COUNT(*) n FROM sellers WHERE demo_private=0'),
   count(db,'SELECT COUNT(*) n FROM products WHERE slug IN (SELECT slug FROM sellers WHERE demo_private=0)'),
   count(db,'SELECT COUNT(*) n FROM favorites WHERE slug IN (SELECT slug FROM sellers WHERE demo_private=0)'),
   all(db,"SELECT kind,COUNT(*) n FROM requests WHERE status!='withdrawn' AND slug IN (SELECT slug FROM sellers WHERE demo_private=0) GROUP BY kind"),
   all(db,"SELECT city,COUNT(*) AS count, SUM(quantity) AS quantity FROM requests WHERE kind='demand' AND status NOT IN ('withdrawn','declined') AND slug IN (SELECT slug FROM sellers WHERE demo_private=0) GROUP BY city ORDER BY count DESC,city")]);
  const [orderCount,boxCount,demandCount]=['order','box','demand'].map(k=>byKind.find(x=>x.kind===k)?.n??0);
  return ok({sellerCount,productCount,favoritesCount,requestCount:orderCount+boxCount+demandCount,orderCount,boxCount,demandCount,byCity,revenue:null,verifiedSales:null,demo:true});
 }
 if (!['POST','PATCH','DELETE'].includes(mode)) fail(404,'Not found.');
 const data=await body(req,url);
 if(mode==='POST'&&path==='/api/ai/recommend'){
  const interests=optional(data.interests,280,'interests'), language=data.language==='ar'?'ar':'en';
  const location=data.city?city(data.city):'';
  const modeInput=data.useFavorites===true;
  if(data.useFavorites!==undefined&&typeof data.useFavorites!=='boolean')fail(400,'Invalid favorite preference.');
  await limit(req,db,'ai-recommend',180,60);
  await initDemo(db);
  const v=modeInput?await shopper(db,req,cookies):null;
  const [sellers,favorites,cohorts]=await Promise.all([
   publicMarket(db),
   v?all(db,'SELECT f.slug FROM favorites f JOIN sellers s ON f.slug=s.slug WHERE f.visitor=? AND s.demo_private=0 LIMIT 100',v):[],
   all(db,`SELECT r.city,r.slug,r.product,COUNT(DISTINCT r.visitor) requests,SUM(r.quantity) quantity
    FROM requests r JOIN sellers s ON s.slug=r.slug
    WHERE s.demo_private=0 AND r.kind='demand' AND r.visitor IS NOT NULL
      AND r.consent_version IS NOT NULL AND r.status NOT IN ('withdrawn','declined') AND r.city<>'Other'
    GROUP BY r.city,r.slug,r.product HAVING COUNT(DISTINCT r.visitor)>=3 LIMIT 150`)
  ]);
  const prediction=predictAtharIntent(interests);
  const recommendations=recommendMarket({sellers,favorites:favorites.map(x=>x.slug),interests,language,
   city:location,budgetAed:data.budgetAed,learnedCategory:prediction?.category});
  if(recommendations.filters.budgetInvalid)fail(400,'Invalid shopping budget.');
  const plans=suggestMarketPlans({recommendations,city:location,demand:cohorts,language});
  return ok({...recommendations,plans,model:prediction?.engine??null,usesPassport:Boolean(v)});
 }
 if(mode==='POST'&&path==='/api/ai/check-consent'){
  const s=await seller(db,req,true), cid=data.contactId;
  if(!isId(cid))fail(404,'Active contact not found.');
  const active=await first(db,'SELECT 1 AS ok FROM crm WHERE slug=? AND id=? AND consent_version IS NOT NULL AND revoked_at IS NULL',s.slug,cid);
  if(!active)fail(404,'Active contact not found.');
  return ok({ok:true,consent:true});
 }
 if(mode==='POST'&&path==='/api/sellers/demo'){
  if(Object.keys(data).length) fail(400,'This demo does not accept personal information.');
  const current=await seller(db,req);
  if(current) return ok({seller:sellerView(current),demo:Boolean(current.demo_private)});
  await limit(req,db,'private-seller-demo',20);
  const slug='private-demo-'+id(), product=id(), requestId=id(), contactId=id();
  const val=hex(random(32)), token=await hash(val);
  const profile={slug,name:'Liwa Sample Shop · Private demo',arabic:'متجر ليوا الوهمي · تجربة خاصة',city:'Liwa',demo_private:1};
  await db.batch([
   stmt(db,'INSERT INTO sellers(slug,name,arabic,city,demo_private) VALUES(?,?,?,?,1)',[slug,profile.name,profile.arabic,profile.city]),
   stmt(db,'INSERT INTO products(id,slug,name,arabic,price_cents,description,description_ar,category,availability) VALUES(?,?,?,?,?,?,?,?,?)',
    [product,slug,'Sample Khalas dates','تمر خلاص تجريبي',3500,'Fictional product for the private CRM tour.','منتج وهمي للتجربة الخاصة.','dates','available']),
   stmt(db,'INSERT INTO crm(id,slug,name,note,consent_version) VALUES(?,?,?,?,?)',
    [contactId,slug,'Fictional visitor 01 · زائر وهمي','Practice updating the follow-up. No messages are sent. | جرّب تعديل المتابعة. لن تُرسل رسائل.',CONSENT]),
   stmt(db,"INSERT INTO requests(id,visitor,slug,product,kind,city,quantity,consent_version) VALUES(?,NULL,?,?,'order','Liwa',1,?)",
    [requestId,slug,product,CONSENT]),
   stmt(db,'INSERT INTO seller_sessions(token_hash,slug,expires) VALUES(?,?,?)',[token,slug,7*DAY+now()])
  ]);
  cookies.push(cookie(SELL,val,7*DAY));
  return ok({seller:sellerView(profile),demo:true},201);
 }
 if(mode==='POST'&&path==='/api/sellers/register'){
  await limit(req,db,'register',12);
  const login=await loginId(data.email), pw=password(data.password), name=required(data.name,80,'seller name'), arabic=optional(data.arabic,80,'Arabic name')||name, location=city(data.city), slug=slugFor(name);
  const salt=hex(random(20)); const verifier=await derive(pw,salt);
  const result=await run(db,'INSERT OR IGNORE INTO sellers(slug,name,arabic,city,login_hash,salt,password_hash) VALUES(?,?,?,?,?,?,?)',slug,name,arabic,location,login,salt,verifier);
  if(!result.meta.changes) fail(409,'This demo account is unavailable.');
  await session(db,req,cookies,slug); return ok({seller:{slug,name,arabic,city:location}},201);
 }
 if(mode==='POST'&&path==='/api/sellers/login'){
  await limit(req,db,'login',30);
  const login=await loginId(data.email),pw=password(data.password);
  const record=await first(db,'SELECT slug,name,arabic,city,salt,password_hash FROM sellers WHERE login_hash=? AND demo_private=0',login);
  const verifier=await derive(pw,record?.salt??'d14abfad467ebdc488283b0c1512989b83726fc9');
  if(!equal(verifier,record?.password_hash??'0'.repeat(64)) || !record) fail(401,'Email or password not recognized.');
  await session(db,req,cookies,record.slug); return ok({seller:sellerView(record)});
 }
 if(mode==='POST'&&path==='/api/sellers/logout'){
  const raw=credential(req,SELL);
  if(raw)await run(db,'DELETE FROM seller_sessions WHERE token_hash=?',await hash(raw));
  cookies.push(cookie(SELL,'',0)); return ok({ok:true});
 }
 if(mode==='POST'&&path==='/api/products'){
  const s=await seller(db,req,true);
  const n=required(data.name,100,'product name'),ar=optional(data.arabic,100,'Arabic product name')||n,p=price(data.price), product=id();
  if(await count(db,'SELECT COUNT(*) n FROM products WHERE slug=?',s.slug)>=40) fail(409,'Demo storefront product limit reached.');
  const description=optional(data.description,220,'description')||null;
  const descriptionAr=optional(data.descriptionAr,220,'Arabic description')||null;
  const category=productChoice(data.category,categories,'other','category');
  const availability=productChoice(data.availability,availabilityValues,null,'availability');
  if(data.photos!==undefined)await limit(req,db,'listing-with-photos',12);
  const photographs=productPhotoInputs(data.photos);
  const pack_size=packFor(category,data.packSize),stock_packs=stockValue(data.stockPacks);
  const listing=stmt(db,'INSERT INTO products(id,slug,name,arabic,price_cents,description,description_ar,category,availability,pack_size,stock_packs) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[product,s.slug,n,ar,p,description,descriptionAr,category,availability,pack_size,stock_packs]);
  if(photographs.length){
   await db.batch([listing,...photographs.map((photo,slot)=>stmt(db,'INSERT INTO product_photos(product_id,slot,jpeg) VALUES(?,?,?)',[product,slot,photo]))]);
  }else await listing.run();
  return ok({product:productView({id:product,name:n,arabic:ar,price_cents:p,description,description_ar:descriptionAr,category,availability,pack_size,stock_packs,photo_count:photographs.length})},201);
 }
 if(mode==='POST'&&path==='/api/favorites'){
  await limit(req,db,'favorite',80);
  const slug=required(data.slug,90,'seller');
  if(typeof data.enabled!=='boolean') fail(400,'Choose favorite or remove.');
  if(!await first(db,'SELECT 1 AS present FROM sellers WHERE slug=? AND demo_private=0',slug)) fail(404,'Seller not found.');
  const v=await shopper(db,req,cookies,data.enabled);
  if(v&&data.enabled) await run(db,'INSERT OR IGNORE INTO favorites(visitor,slug) VALUES(?,?)',v,slug);
  if(v&&!data.enabled) await run(db,'DELETE FROM favorites WHERE visitor=? AND slug=?',v,slug);
  return ok({ok:true,favorites:v?(await all(db,'SELECT slug FROM favorites WHERE visitor=? AND slug IN (SELECT slug FROM sellers WHERE demo_private=0) ORDER BY slug',v)).map(x=>x.slug):[]});
 }
 if(mode==='POST'&&path==='/api/requests'){
  await limit(req,db,'request',30);
  if(!kindSet.has(data.kind))fail(400,'Unknown request type.');
  if(data.consent!==true)fail(400,'Explicit demo consent is required.');
  const contact=demoOrderDetails(data);
  if(data.assortedItems!==undefined){
   const slug=required(data.slug,90,'seller'),location=city(data.city),items=await assortedBox(db,slug,data);
   const visitor=await shopper(db,req,cookies,true),requestId=id();
   await run(db,'INSERT INTO requests(id,visitor,slug,product,kind,city,quantity,consent_version,assortment) VALUES(?,?,?,?,?,?,?,?,?)',requestId,visitor,slug,items[0].product,'box',location,1,CONSENT,JSON.stringify(items));
   return ok({id:requestId,request:requestView(await first(db,`SELECT ${requestCols} FROM requests WHERE id=?`,requestId))},201);
  }
  const slug=required(data.slug,90,'seller'),product=required(data.product,90,'product'),location=city(data.city),qty=Number(data.quantity);
  if(!['string','number'].includes(typeof data.quantity)||!Number.isInteger(qty)||qty<1||qty>100)fail(400,'Choose a quantity from 1 to 100.');
  const listing=await first(db,'SELECT p.id,p.availability,p.pack_size,p.stock_packs FROM products p JOIN sellers s ON s.slug=p.slug WHERE p.slug=? AND p.id=? AND s.demo_private=0',slug,product);
  if(!listing) fail(404,'Product not found for this seller.');
  if(listing.availability==='unavailable'||listing.stock_packs===0) fail(409,'This product is currently unavailable.');
  if(data.kind!=='box'&&listing.stock_packs!=null&&qty>listing.stock_packs)fail(409,'Requested quantity exceeds the available packs.');
  const pack_size=data.kind==='box'?null:orderPack(listing,slug,product,data.packSize);
  const visitor=await shopper(db,req,cookies,true), requestId=id();
  const insert=stmt(db,'INSERT INTO requests(id,visitor,slug,product,kind,city,quantity,consent_version,pack_size) VALUES(?,?,?,?,?,?,?,?,?)',[requestId,visitor,slug,product,data.kind,location,qty,CONSENT,pack_size]);
  if(contact){
   await db.batch([insert,stmt(db,'INSERT INTO order_contact_details(request_id,customer_name,customer_phone,customer_address,consent_version) VALUES(?,?,?,?,?)',
    [requestId,contact.customerName,contact.customerPhone,contact.customerAddress,ORDER_DETAILS_CONSENT])]);
  }else await insert.run();
  const request=await first(db,`SELECT ${requestCols} FROM requests WHERE id=?`,requestId);
  return ok({id:requestId,request:requestView(request)},201);
 }
 if(mode==='PATCH'&& /^\/api\/requests\/[^/]+$/.test(path)){
  const requestId=path.split('/').pop(), visitor=await shopper(db,req,cookies);
  if(!visitor || !isId(requestId) || data.revoke!==true)fail(404,'Request not found.');
  const r=await run(db,"UPDATE requests SET status='withdrawn',consent_version=NULL WHERE id=? AND visitor=?",requestId,visitor);
  if(!r.meta.changes)fail(404,'Request not found.');
  return ok({ok:true,status:'withdrawn'});
 }
 if(mode==='POST'&&path==='/api/crm'){
  const s=await seller(db,req,true);
  if(data.consent!==true) fail(400,'Explicit demo consent is required.');
  const name=required(data.name,70,'demo alias'),note=optional(data.note,300,'note'),when=followup(data.followup),contactId=id();
  if(await count(db,'SELECT COUNT(*) n FROM crm WHERE slug=?',s.slug)>=200) fail(409,'Demo contact limit reached.');
  await run(db,'INSERT INTO crm(id,slug,name,note,followup,consent_version) VALUES(?,?,?,?,?,?)',contactId,s.slug,name,note,when,CONSENT);
  return ok({id:contactId},201);
 }
 if(mode==='PATCH'&& /^\/api\/crm\/[^/]+$/.test(path)){
  const s=await seller(db,req,true),contactId=path.split('/').pop();
  if(!isId(contactId)) fail(404,'Contact not found.');
  if(data.revoke===true){
   const r=await run(db,"UPDATE crm SET name='[withdrawn]',note='',followup='',consent_version=NULL,revoked_at=? WHERE slug=? AND id=? AND revoked_at IS NULL",stamp(),s.slug,contactId);
   if(!r.meta.changes){
    const deleted=await run(db,'DELETE FROM order_contact_details WHERE request_id IN (SELECT id FROM requests WHERE id=? AND slug=?)',contactId,s.slug);
    if(!deleted.meta.changes)fail(404,'Active contact not found.');
   }
   return ok({ok:true});
  }
  if(!Object.hasOwn(data,'note')&&!Object.hasOwn(data,'followup')) fail(400,'Nothing to update.');
  const note=Object.hasOwn(data,'note')?optional(data.note,300,'note'):null, when=Object.hasOwn(data,'followup')?followup(data.followup):null;
  const r=await run(db,'UPDATE crm SET note=COALESCE(?,note),followup=COALESCE(?,followup) WHERE slug=? AND id=? AND revoked_at IS NULL',note,when,s.slug,contactId);
  if(!r.meta.changes) fail(404,'Active contact not found.'); return ok({ok:true});
 }
 if(mode==='POST'&&path==='/api/request-status'){
  const s=await seller(db,req,true),requestId=data.id;
  if(!isId(requestId)) fail(404,'Request not found.');
  if(!statusSet.has(data.status)) fail(400,'Unknown status.');
  const r=await run(db,"UPDATE requests SET status=? WHERE id=? AND slug=? AND status!='withdrawn'",data.status,requestId,s.slug);
  if(!r.meta.changes) fail(404,'Active request not found.'); return ok({ok:true,status:data.status});
 }
 if(mode==='POST'&&path==='/api/marketing'){
  await limit(req,db,'marketing',60);
  const product=required(data.product,100,'product');
  const tone=optional(data.tone,30,'tone').toLowerCase(), isAr=data.language==='ar';
  const formal=['formal','professional','premium','رسمي'].includes(tone);
  const message=isAr?(formal?`اكتشف ${product} لدى منتجي الظفرة. استعرض التفاصيل وسجّل اهتمامك بالطلب القادم بعد المهرجان.`:`اشتقت لليوا؟ خلّي زيارتك تستمر مع ${product}. احفظ المنتج وجرّب طلبه مرة ثانية من البائع المحلي.`):(formal?`Discover ${product} from an Al Dhafra seller. View the details and register interest for a future order after the festival.`:`Missing Liwa? Keep the visit going with ${product}. Save the product and request it again from a local seller.`);
  return ok({message,text:message,copy:message,mode:'rules',model:false,notice:isAr?'نص مقترح بقوالب محلية، دون نموذج ذكاء اصطناعي.':'Template-based draft; no generative model or external messaging.'});
 }
 fail(404,'Not found.');
}
export default {
 async fetch(req, env) {
  try {
   const url=new URL(req.url);
   if(url.pathname.startsWith('/api/'))return await api(req,env,url);
   if(!['GET','HEAD'].includes(req.method))return json({error:'Method not allowed.'},405);
   if(url.pathname.startsWith('/media/products/')){
    const match=/^\/media\/products\/([0-9a-f-]{36})\/([012])\.jpg$/.exec(url.pathname);
    if(!match||!isId(match[1])||url.search)fail(404,'Not found.');
    if(!env.DB)fail(503,'Database not configured.');
    const row=await first(env.DB,'SELECT ph.jpeg FROM product_photos ph JOIN products p ON p.id=ph.product_id JOIN sellers s ON s.slug=p.slug WHERE ph.product_id=? AND ph.slot=? AND s.demo_private=0',match[1],Number(match[2]));
    if(!row)fail(404,'Not found.');
    return new Response(req.method==='HEAD'?null:Uint8Array.from(atob(row.jpeg),x=>x.charCodeAt(0)),{headers:{
     'content-type':'image/jpeg','cache-control':'public,max-age=300','cross-origin-resource-policy':'same-origin',
     'x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox",
     'referrer-policy':'no-referrer','x-frame-options':'DENY'
    }});
   }
   if(url.pathname==='/qr'){
    const slug=url.searchParams.get('slug');
    if(!/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(slug??''))return json({error:'Invalid seller slug.'},400);
    if(!env.DB)fail(503,'Database not configured.');
    await initDemo(env.DB);
    if(!await first(env.DB,'SELECT slug FROM sellers WHERE slug=? AND demo_private=0',slug))return json({error:'Seller not found.'},404);
    const target=new URL('/?seller='+encodeURIComponent(slug),url.origin).href;
    return new Response(req.method==='HEAD'?null:qrSvg(target),{headers:{'content-type':'image/svg+xml; charset=utf-8',
     'cache-control':'public,max-age=300','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"}});
   }
   const isPage=['/','/index.html','/install.html','/offline.html'].includes(url.pathname);
   const ext=isPage?'html':url.pathname.split('.').at(-1);
   const data=Object.hasOwn(assets,url.pathname)?assets[url.pathname]:url.pathname==='/'?(assets['/index.html']??assets['/']):null;
   if(typeof data!=='string') return json({error:'Not found.'},404);
   const binary=ext==='png'||ext==='webp';
   const mime={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',svg:'image/svg+xml',json:'application/json',webmanifest:'application/manifest+json',png:'image/png',webp:'image/webp',txt:'text/plain'}[ext]??'text/plain';
   return new Response(req.method==='HEAD'?null:binary?Uint8Array.from(atob(data),x=>x.charCodeAt(0)):data,{headers:{
    'content-type':mime+(binary?'':'; charset=utf-8'),'cache-control':isPage||url.pathname==='/sw.js'?'no-cache':'public,max-age=300',
    'referrer-policy':'no-referrer','x-content-type-options':'nosniff','x-frame-options':'DENY',
    'permissions-policy':'geolocation=(), microphone=(), camera=()',
    'content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' data:; connect-src 'self' https://huggingface.co https://*.hf.co; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
   }});
  } catch(e) {
   return e instanceof Http?json({error:e.message},e.status):json({error:'Unable to complete this request.'},500);
  }
 }
};
