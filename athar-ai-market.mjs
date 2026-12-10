/**
 * ATHAR AI grounded catalogue retrieval. Trusted server-side public market
 * snapshots only. This is not the generative model; provide selected facts to it.
 */
const t=(lang,en,ar)=>lang==='ar'?ar:en;
const cityRows=[['Liwa','ليوا'],['Mezairaa','مزيرعة'],['Madinat Zayed','مدينة زايد'],['Ghayathi','غياثي'],['Ruwais','الرويس'],['Mirfa','المرفأ'],['Sila','السلع'],['Abu Dhabi','أبوظبي'],['Dubai','دبي'],['Al Ain','العين'],['Sharjah','الشارقة'],['Other','أخرى']];
const digits=s=>String(s??'').replace(/[٠-٩۰-۹]/g,c=>String(c.codePointAt(0)-(c<='٩'?0x660:0x6f0)));
const norm=s=>digits(s).normalize('NFKC').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const cityKey=v=>cityRows.find(([e,a])=>norm(v)===norm(e)||norm(v)===norm(a)||norm(v)===norm(a.replace('أبوظبي','أبو ظبي')))?.[0]||'';
const availability=new Set(['available','limited']);
const categoryWords={
 dates:['dates','date','khalas','tamr','تمر','تمور','خلاص','رطب'],
 honey:['honey','asal','عسل','العسل'],
 coffee:['coffee','qahwa','قهوه','القهوه','بن','هيل']
};
const categoryTerms=Object.fromEntries(Object.entries(categoryWords).map(([k,v])=>[k,v.map(norm)]));
const stop=new Set('i want need some me for under and or the a an to from in local buy find please product products any recommend suggest good affordable nearby gift اريد ابغى ابي اريد ابحث اعطيني لو سمحت مع من في منتجات منتج اقل تحت بحدود لي ميزانيه درهم اشتري محلي اقترح'.split(' ').map(norm));
const tokens=s=>[...new Set(norm(s).split(' ').filter(w=>w.length>1&&!/^\d+$/.test(w)&&!stop.has(w)))].slice(0,20);
function money(v){
 if(v==null||v==='')return null;
 const raw=digits(v).trim().replace('٫','.');
 if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw)||Number(raw)>100000)return null;
 return Math.round(Number(raw)*100);
}
const known=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max;
const safeBound=(v,max,fallback)=>Number.isInteger(v)&&v>0?Math.min(v,max):fallback;
const allowlistRow=s=>s&&s.demo_private!==1&&s.demo_private!==true&&s.demo_private!=='1';
function pick(sellers){
 const seen=new Set(), out=[];
 for(const seller of Array.isArray(sellers)?sellers.slice(0,100):[]){
  if(!allowlistRow(seller)||!known(seller.slug,80)||!known(seller.name,100)||!known(seller.arabic,100))continue;
  for(const p of Array.isArray(seller.products)?seller.products.slice(0,2000):[]){
   if(!p||!known(p.id,100)||!known(p.name,120)||!known(p.arabic,120)||!availability.has(p.availability)||typeof p.price!=='number')continue;
   const cents=money(p.price);
   if(cents===null||cents===0||seen.has(p.id))continue;
   seen.add(p.id);
   out.push({id:p.id,slug:seller.slug,name:p.name,arabic:p.arabic,sellerName:seller.name,sellerArabic:seller.arabic,
    city:cityKey(seller.city),category:Object.hasOwn(categoryWords,p.category)?p.category:'other',availability:p.availability,price:cents/100,
    description:known(p.description,220)?p.description:'',descriptionAr:known(p.descriptionAr,220)?p.descriptionAr:''});
   if(out.length>=2000)return out;
  }
 }
 return out;
}
export function recommendMarket({sellers,favorites=[],interests='',city='',budgetAed,language='en',limit=6,learnedCategory=null}={}){
 const favoriteSet=new Set(Array.isArray(favorites)?favorites.slice(0,100):[]);
 const preferred=cityKey(city), max=money(budgetAed);
 const cityInvalid=Boolean(city&&!preferred), budgetInvalid=Boolean(budgetAed!=null&&budgetAed!==''&&max===null);
 const query=typeof interests==='string'?interests.slice(0,280):'';
 const words=tokens(query);
 const constrained=words.filter(w=>w!=='aed'&&w!=='د');
 const targetCategories=new Set(Object.entries(categoryTerms).filter(([,terms])=>constrained.some(w=>terms.includes(w))).map(([k])=>k));
 const requestedCategories=targetCategories.size>0;
 const scored=[];
 for(const p of pick(sellers)){
  if(cityInvalid||budgetInvalid||max!==null&&Math.round(p.price*100)>max)continue;
  const favorite=favoriteSet.has(p.slug);
  const matchesCity=Boolean(preferred&&preferred!=='Other'&&p.city===preferred);
  const categoryMatch=targetCategories.has(p.category);
  const learnedMatch=!requestedCategories&&p.category===learnedCategory;
  const textWords=new Set(tokens([p.name,p.arabic,p.sellerName,p.sellerArabic,p.description,p.descriptionAr].join(' ')));
  const matches=constrained.filter(w=>textWords.has(w));
  if(requestedCategories&&!categoryMatch)continue;
  const reasons=[];
  if(categoryMatch||matches.length)reasons.push(t(language,'Matches your interests','يطابق اهتماماتك'));
  if(learnedMatch&&!matches.length)reasons.push(t(language,'Likely matches your description','يبدو مناسبًا لوصفك'));
  if(favorite)reasons.push(t(language,'Saved in your Digital Passport','محفوظ في جواز أثر'));
  if(matchesCity)reasons.push(t(language,'Seller is listed in your selected city','البائع مسجّل في المدينة التي اخترتها'));
  if(max!==null)reasons.push(t(language,'Listed unit price is within budget','سعر الوحدة المعروض ضمن الميزانية'));
  const score=(categoryMatch?25:0)+(learnedMatch?22:0)+Math.min(5,matches.length)*4+(favorite?6:0)+(matchesCity?10:0)+(p.availability==='available'?1:0);
  scored.push({item:{...p,reasons},score});
 }
 scored.sort((a,b)=>b.score-a.score||a.item.price-b.item.price||a.item.id.localeCompare(b.item.id,'en'));
 return {items:scored.slice(0,safeBound(limit,12,6)).map(r=>r.item),filters:{city:preferred||null,budgetAed:max===null?null:max/100,cityInvalid,budgetInvalid,interestMatched:scored.some(r=>r.item.reasons.includes(t(language,'Matches your interests','يطابق اهتماماتك')))},demo:true};
}
/**
 * Inputs for demand are server-produced, no per-person data. For each row use:
 * count(DISTINCT visitor) (exclude visitor NULL), sum eligible quantity, grouped
 * by public seller, product and supported city. Never aggregate the same rows twice.
 */
export function suggestMarketPlans({recommendations,city='',demand=[],language='en',minRequests=3}={}){
 const sumCity=cityKey(city);
 const byProduct=new Map();
 const items=Array.isArray(recommendations?.items)?recommendations.items.slice(0,12):[];
 for(const p of items)if(p&&known(p.id,100)&&known(p.slug,80)&&availability.has(p.availability))byProduct.set(p.id,p);
 const threshold=Math.max(3,safeBound(minRequests,50,3));
 const groups=[],seen=new Set();
 for(const r of Array.isArray(demand)?demand.slice(0,1000):[]){
  const place=cityKey(r?.city);
  if(!place||place==='Other'||sumCity&&place!==sumCity||city&&!sumCity)continue;
  const p=byProduct.get(r.product);
  if(!p||p.slug!==r.slug||!Number.isSafeInteger(r.requests)||!Number.isSafeInteger(r.quantity)||r.requests<threshold||r.quantity<r.requests)continue;
  const key=JSON.stringify([place,r.slug,r.product]);
  if(seen.has(key))continue;
  seen.add(key);
  groups.push({city:place,slug:p.slug,product:p.id,requests:r.requests,quantity:r.quantity,basis:'observed-demo-interest',deliveryStatus:'unconfirmed',
   suggestion:t(language,'Ask the seller whether one city pickup point or one delivery window is possible. Capacity, fees and availability are not confirmed.','اسأل البائع عن إمكانية تخصيص نقطة استلام واحدة أو نافذة توصيل مشتركة للمدينة. السعة والرسوم والتوفّر غير مؤكدة.')});
 }
 groups.sort((a,b)=>b.requests-a.requests||b.quantity-a.quantity||a.product.localeCompare(b.product,'en')||a.city.localeCompare(b.city,'en'));
 const box=items.slice(0,3).filter(p=>p&&byProduct.has(p.id)&&availability.has(p.availability)).map(p=>({
  slug:p.slug,product:p.id,quantity:1,city:sumCity&&sumCity!=='Other'?sumCity:null,listedUnitPriceAed:p.price,
  status:'interest-only',suggestion:t(language,'Request one per month from this seller. This is an expression of interest, not a subscription or a confirmed box price.','أبدِ اهتمامك بوحدة واحدة شهريًا من هذا البائع. الطلب ليس اشتراكًا ولا يؤكد سعر الصندوق.')
 }));
 return {groups:groups.slice(0,6),box,minRequests:threshold,demo:true};
}
/** Do not render fabricated ids, prices or invented availability from model text. */
export function groundMarketChoices(ids,recommendations){
 const items=Array.isArray(recommendations?.items)?recommendations.items:[];
 if(!Array.isArray(ids))return [];
 const seen=new Set(), byId=new Map(items.map(p=>[p.id,p])), out=[];
 for(const id of ids.slice(0,12)){
  if(typeof id!=='string'||seen.has(id)||!byId.has(id))continue;
  seen.add(id); out.push(byId.get(id));
 }
 return out;
}
