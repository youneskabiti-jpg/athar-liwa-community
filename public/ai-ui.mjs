/* ATHAR AI interface. Untrusted catalog and model text always renders as text. */
export function mountAtharAI(element, options) {
 const {api,onProduct,onBox,onDemand,onSellerInsights,generate,seller,cities=[],contacts=[]}=options;
 const lang=options.language==='ar'?'ar':'en', tr=(en,ar)=>lang==='ar'?ar:en;
 const doc=element.ownerDocument, locale=tr('en-AE','ar-AE');
 const number=n=>new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(n);
 const currency=n=>Number.isFinite(n)?number(n)+' '+tr('AED','د.إ'):'';
 const cityNames={Liwa:'ليوا',Mezairaa:'مزيرعة','Madinat Zayed':'مدينة زايد',Ghayathi:'غياثي',Ruwais:'الرويس',Mirfa:'المرفأ',Sila:'السلع','Abu Dhabi':'أبوظبي',Dubai:'دبي','Al Ain':'العين',Sharjah:'الشارقة',Other:'أخرى'};
 const cityName=c=>tr(c,cityNames[c]||c);
 const make=(tag,cls='',s)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(s!=null)e.textContent=s;return e;};
 const add=(parent,...kids)=>{parent.append(...kids.filter(Boolean));return parent;};
 const btn=(s,fn,cls='outline',type='button')=>{const e=make('button','btn '+cls,s);e.type=type;if(fn)e.addEventListener('click',fn);return e;};
 const field=(label,control)=>add(make('label','athar-ai-field'),make('span','',label),control);
 const input=(name,type='text',extra={})=>Object.assign(make('input'),{name,type,...extra});
 const select=(name,choices)=>add(Object.assign(make('select'),{name}),...choices.map(([value,caption])=>Object.assign(make('option','',caption),{value})));
 const checkbox=(label,control)=>add(make('label','check'),control,make('span','',label));
 const panel=(title,...parts)=>add(make('section','panel athar-ai-panel'),make('h2','',title),...parts);
 const help=(s)=>make('p','muted smalltext',s);
 const live=()=>{const e=make('p','athar-ai-status');e.setAttribute('role','status');e.setAttribute('aria-live','polite');return e;};
 const setStatus=(e,s,error=false)=>{e.textContent=s;e.classList.toggle('error',error);};
 const rows=make('div','athar-ai-output'), shoppingStatus=live(), generationStatus=live(), draftStatus=live();
 shoppingStatus.dataset.aiStatus='shopping';generationStatus.dataset.aiStatus='marketing';
 const nameOf=p=>tr(p?.name||p?.arabic,p?.arabic||p?.name);
 const follow=link=>{if(typeof link==='function')link();};
 const modelNote=()=>help(tr('Optional on-device model. The first run downloads approximately 490 MB; use Wi-Fi. Prompts stay on this device.','النموذج اختياري ويعمل على جهازك. يحتاج أول تشغيل إلى تنزيل نحو ٤٩٠ ميغابايت؛ يُفضّل استخدام الواي فاي. تبقى التعليمات على جهازك.'));
 function localDialogue(label,task,prepare,review){
  const state=live(), output=make('div','result athar-ai-draft');output.hidden=true;
  const button=btn(label,async()=>{
   if(!active||button.disabled||typeof generate!=='function')return;
   button.disabled=true;output.hidden=true;output.textContent='';setStatus(state,tr('Preparing the model…','جارٍ تجهيز النموذج…'));
   try{
    const data=await prepare();
    if(!active)return;
    const response=await generate({task,language:lang,...data});
    if(!active)return;
    if(typeof response?.text!=='string'||!response.text.trim()||!response.model)throw Error('no model output');
    output.textContent=response.text.trim();output.hidden=false;setStatus(state,review);
   }catch{if(active)setStatus(state,tr('The model or data is unavailable right now.','النموذج أو البيانات غير متاحة الآن.'),true);}
   finally{if(active)button.disabled=false;}
  });
  return add(make('section','athar-ai-local-model'),modelNote(),button,state,output);
 }
 let results=[],active=true;
 element.classList.add('athar-ai');element.lang=lang;element.dir=tr('ltr','rtl');
 const heading=add(make('div','sectionhead'),add(make('div'),make('div','kicker','ATHAR AI'),make('h1','',tr('Your local guide','دليلك إلى المنتجات المحلية')),make('p','',tr('Find products in the catalog, explore group requests and prepare drafts with a real model when available.','استكشف منتجات السوق وطلبات المدن، وأنشئ مسودات بنموذج ذكاء اصطناعي حقيقي عندما يكون متاحًا.'))));
 const demobar=add(make('div','demobar'),make('b','',tr('DEMO','تجريبي')),make('span','',tr('Fictional products and requests only. No messages, payments or deliveries are sent.','المنتجات والطلبات تجريبية. لا تُرسل رسائل أو مدفوعات ولا تُنفّذ أي عمليات توصيل.')));
 const interest=input('interests','text',{maxLength:160,placeholder:tr('e.g. coffee for a gift','مثلاً: قهوة لهدية')});
 const city=select('city',[['',tr('Any city','أي مدينة')],...cities.map(c=>[c,cityName(c)])]);
 const budget=input('budgetAed','number',{min:'0.01',max:'100000',step:'0.01',placeholder:tr('e.g. 50','مثلاً: ٥٠')});
 budget.inputMode='decimal';
 const favorite=input('useFavorites','checkbox',{checked:true});
 const recommend=btn(tr('Find products','اقترح منتجات'),null,'','submit');
 const shoppingForm=add(make('form'),field(tr('What are you looking for?','وش تبحث عنه؟'),interest),
  add(make('div','athar-ai-fields'),field(tr('City (optional)','المدينة (اختياري)'),city),field(tr('Maximum price per item, AED','أعلى سعر للقطعة، بالدرهم'),budget)),
  checkbox(tr('Use sellers saved in this browser’s Passport','استفد من البائعين المحفوظين في جواز أثر على هذا المتصفح'),favorite),
  recommend);
 const reasonLabels={
  interest:tr('Matches your interests','يطابق اهتماماتك'),category:tr('Relevant category','فئة مناسبة'),
  city:tr('Matches your city','يطابق مدينتك'),favorite:tr('Saved in your Passport','محفوظ في جواز أثر'),
  budget:tr('Within your budget','ضمن ميزانيتك'),available:tr('Listed as available','معروض كمتوفر')};
 function productCard(p){
  const availability={available:tr('Available','متوفر'),limited:tr('Limited','كمية محدودة'),unavailable:tr('Unavailable','غير متوفر')};
  const card=add(make('article','athar-ai-card'),make('h3','',nameOf(p)||tr('Listed product','منتج معروض')),
   help([tr(p.sellerName||p.sellerArabic,p.sellerArabic||p.sellerName),p.city&&cityName(p.city)].filter(Boolean).join(' · ')),
   add(make('div','inline'),make('strong','price',currency(p.price)),make('span','badge',availability[p.availability]??tr('Confirm availability','أكّد التوفر'))));
  const reasons=Array.isArray(p.reasons)?p.reasons.map(r=>typeof r==='string'?(reasonLabels[r]??r.slice(0,130)):reasonLabels[r?.code]).filter(Boolean):[];
  if(reasons.length)add(card,add(make('ul','athar-ai-reasons'),...reasons.map(r=>make('li','',r))));
  if(typeof onProduct==='function')add(card,btn(tr('Open in market','افتح في السوق'),()=>onProduct(p)));
  return card;
 }
 function findItem(value){
  if(!value)return;
  const target=value.item??value.product;
  if(target&&typeof target==='object'&&target.id&&target.slug)return target;
  return results.find(p=>p.slug===value.slug&&p.id===(value.productId??value.id??target));
 }
 function plansView(plans){
  const region=make('div','athar-ai-plans'), groups=Array.isArray(plans?.groups)?plans.groups:[];
  if(groups.length){
   const groupRegion=add(make('section','athar-ai-card'),make('h3','',tr('Potential city groups','فرص للطلبات الجماعية')),help(tr('Interest signals only. Delivery, availability and final price are not confirmed.','هذه إشارات اهتمام فقط. التوصيل والتوفر والسعر النهائي غير مؤكدة.')));
   for(const g of groups){
    const p=findItem(g), n=Number(g.requests??g.count), q=Number(g.quantity);
    add(groupRegion,add(make('div','athar-ai-plan-row'),make('strong','',[nameOf(p),cityName(g.city||'')].filter(Boolean).join(' · ')),
     help([Number.isFinite(n)?tr('Requests: ','الطلبات: ')+number(n):null,Number.isFinite(q)?tr('Requested units: ','الكمية المطلوبة: ')+number(q):null].filter(Boolean).join(' · ')),
     help(tr('Ask the seller about shared pickup or one coordinated delivery.','اسأل البائع عن نقطة استلام مشتركة أو توصيل منسّق.')),
     p&&typeof onDemand==='function'?btn(tr('Request with your city','اطلب مع مدينتك'),()=>onDemand(p,g.city)):null));
   }
   add(region,groupRegion);
  }
  const b=plans?.box;
  if(b){
   const list=(Array.isArray(b)?b:Array.isArray(b.items)?b.items:[b]).map(findItem).filter(Boolean);
   if(list.length){
    const total=b.estimatedTotalAed??b.totalAed??b.total;
    add(region,add(make('section','athar-ai-card'),make('h3','',tr('Monthly box ideas','اقتراحات للصندوق الشهري')),
     help(tr('Suggested products only. No active subscription or final delivery fee.','هذه منتجات مقترحة فقط، وليست اشتراكًا مفعّلًا أو سعر توصيل نهائيًا.')),
     Number.isFinite(total)?help(tr('Catalog price estimate: ','تقدير أسعار السوق: ')+currency(total)):null,
     ...list.map(p=>add(make('div','athar-ai-plan-row'),make('strong','',nameOf(p)),typeof onBox==='function'?btn(tr('Request a monthly box','اطلب صندوقًا شهريًا'),()=>onBox(p)):null))));
   }
  }
  return region.childNodes.length?region:null;
 }
 shoppingForm.addEventListener('submit',async event=>{
  event.preventDefault();if(!active||recommend.disabled)return;
  if(typeof api!=='function'){setStatus(shoppingStatus,tr('Recommendations are not available.','التوصيات غير متاحة حاليًا.'),true);return;}
  rows.replaceChildren();setStatus(shoppingStatus,tr('Checking the catalog…','جارٍ البحث في السوق…'));recommend.disabled=true;
  try{
   const out=await api('ai/recommend','POST',{language:lang,interests:interest.value.trim(),city:city.value,useFavorites:favorite.checked,...(budget.value!==''?{budgetAed:Number(budget.value)}:{})});
   if(!active)return;
   results=Array.isArray(out?.items)?out.items.filter(p=>p?.id&&p?.slug):[];
   setStatus(shoppingStatus,results.length?(lang==='ar'?number(results.length)+' منتجات مطابقة':number(results.length)+(results.length===1?' matching product':' matching products')):tr('No products match. Try a different city, interest or budget.','لا توجد منتجات مطابقة. جرّب تعديل المدينة أو الاهتمام أو الميزانية.'));
   if(results.length)add(rows,add(make('div','athar-ai-grid'),...results.map(productCard)));
   add(rows,plansView(out?.plans));
   if(results.length&&typeof generate==='function'){
    const safeCatalog=Array.from(results.slice(0,6),p=>({id:p.id,name:p.name,arabic:p.arabic,city:p.city,category:p.category,availability:p.availability,price:p.price}));
    add(rows,localDialogue(tr('Explain these options with AI','اشرح هذه الخيارات بالذكاء الاصطناعي'),'shopping',
     async()=>({fields:{},items:safeCatalog}),tr('AI explanation. Use the catalog cards to verify prices and availability.','شرح من الذكاء الاصطناعي. اعتمد على بطاقات السوق للتحقق من الأسعار والتوفر.')));
   }
  }catch{ if(active)setStatus(shoppingStatus,tr('Could not check the catalog. Try again.','تعذّر البحث في السوق. حاول مرة أخرى.'),true); }
  finally{ if(active)recommend.disabled=false; }
 });
 const modes=[['description',tr('Product description','وصف المنتج')],['campaign',tr('Campaign draft','مسودة حملة')],['translation',tr('Translate product copy','ترجمة نص المنتج')]];
 if(seller)modes.push(['personalized',tr('Follow-up draft (consent required)','مسودة متابعة (تتطلب الموافقة)')]);
 const task=select('task',modes);
 const product=input('product','text',{maxLength:100,required:true});
 const details=Object.assign(make('textarea'),{name:'details',maxLength:400,rows:3});
 const tone=select('tone',[['warm',tr('Warm','ودّي')],['professional',tr('Professional','مهني')],['concise',tr('Concise','موجز')]]);
 const target=select('targetLanguage',[['ar','العربية'],['en','English']]);target.value=tr('ar','en');
 const consent=input('consent','checkbox');
 const contact=select('contactId',[['',tr('Choose a consenting contact','اختر عميلًا وافق على المتابعة')],...contacts.filter(c=>c?.id&&(c.consent===true||c.consent===1)&&!c.revoked&&!c.revoked_at).map(c=>[c.id,c.name||tr('Demo contact','عميل تجريبي')])]);
 const contactField=field(tr('Consenting contact','عميل وافق على المتابعة'),contact);
 const scenarios=[['repeat',tr('Invite back after a purchase','دعوة للعودة بعد شراء سابق')],['request',tr('Follow up on a product request','متابعة طلب منتج')],['festival',tr('Reconnect after the festival','تواصل بعد المهرجان')]];
 const scenario=select('scenario',scenarios);
 const scenarioField=field(tr('Follow-up purpose','هدف المتابعة'),scenario);
 const detailsField=field(tr('Verified product facts or source text','معلومات المنتج المؤكدة أو النص الأصلي'),details);
 const toneField=field(tr('Tone','الأسلوب'),tone),targetField=field(tr('Translate into','ترجم إلى'),target);
 const consentField=checkbox(tr('The recipient has agreed to follow-up. Do not enter their name or contact details.','العميل وافق على المتابعة. لا تدخل اسمه أو معلومات الاتصال به.'),consent);
 const draft=make('div','result athar-ai-draft'), draftText=make('div'), draftHeading=make('strong','',tr('AI draft · review before use','مسودة بالذكاء الاصطناعي · راجعها قبل الاستخدام'));
 let copyText='';
 const copy=btn(tr('Copy draft','انسخ المسودة'),async ()=>{
  try{await doc.defaultView.navigator.clipboard.writeText(copyText);setStatus(draftStatus,tr('Copied.','تم النسخ.'));}
  catch{setStatus(draftStatus,tr('Copy is unavailable. You can select the draft manually.','النسخ غير متاح. يمكنك تحديد المسودة يدويًا.'),true);}
 });
 add(draft,draftHeading,draftText,copy,draftStatus);draft.hidden=true;
 const generateButton=btn(tr('Generate draft','أنشئ المسودة'),null,'','submit');
 const writing=add(make('form'),field(tr('Draft type','نوع المسودة'),task),field(tr('Product name','اسم المنتج'),product),
  detailsField,toneField,targetField,scenarioField,contactField,consentField,
  help(tr('Use fictional product details only. Do not enter names, phone numbers, addresses or customer notes. Nothing is sent to customers.','استخدم تفاصيل منتجات تجريبية فقط. لا تدخل أسماء العملاء أو أرقامهم أو عناوينهم أو ملاحظاتهم. لن تُرسل أي رسالة.')),typeof generate==='function'?modelNote():null,generateButton);
 function toggleMode(){
  targetField.hidden=task.value!=='translation';toneField.hidden=task.value==='translation';consentField.hidden=task.value!=='personalized';consent.required=!consentField.hidden;contactField.hidden=consentField.hidden;contact.required=consent.required;scenarioField.hidden=consentField.hidden;detailsField.hidden=consent.required;
  consent.checked=false;contact.value='';
  details.required=task.value==='translation';draft.hidden=true;copyText='';setStatus(generationStatus,'');setStatus(draftStatus,'');
 }
 task.addEventListener('change',toggleMode);toggleMode();
 writing.addEventListener('submit',async event=>{
  event.preventDefault();if(!active||generateButton.disabled)return;
  if(task.value==='personalized'&&(!seller||!contact.value||!consent.checked)){setStatus(generationStatus,tr('Seller access and customer consent required.','تتطلب المتابعة دخول البائع وموافقة العميل.'),true);return;}
  if(typeof generate!=='function'){setStatus(generationStatus,tr('The generative model is not configured. No draft was generated.','نموذج التوليد غير مفعّل. لم تُنشأ مسودة.'),true);return;}
  const fields={product:product.value.trim(),details:details.value.trim(),tone:tone.value};
  if(task.value==='personalized') {
   // This mode intentionally does not pass free-form customer information to the model.
   fields.details=scenarios.find(([key])=>key===scenario.value)?.[1]??'';fields.consent=true;
  }
  if(task.value==='translation')fields.targetLanguage=target.value;
  if(!fields.product||[fields.product,fields.details].some(v=>/@|https?:\/\/|(?:\+|00)?[\d٠-٩۰-۹][\s().-]*[\d٠-٩۰-۹](?:[\s().-]*[\d٠-٩۰-۹]){7,}/u.test(v))){
   setStatus(generationStatus,tr('Enter a product name and remove contact details.','أدخل اسم منتج واحذف معلومات الاتصال.'),true);return;
  }
  generateButton.disabled=true;task.disabled=true;contact.disabled=true;consent.disabled=true;draft.hidden=true;copyText='';setStatus(draftStatus,'');
  setStatus(generationStatus,tr('Waiting for the model…','جارٍ إعداد المسودة بالنموذج…'));
  try{
   if(task.value==='personalized'){
    let permitted=false;
    try{permitted=typeof api==='function'&&(await api('ai/check-consent','POST',{contactId:contact.value}))?.consent===true;}
    catch{}
    if(!active)return;
    if(!permitted){setStatus(generationStatus,tr('Consent could not be verified. No draft was generated.','تعذّر التحقق من الموافقة. لم تُنشأ مسودة.'),true);return;}
   }
   const response=await generate({task:task.value,language:lang,fields,items:[]});
   if(!active)return;
   if(typeof response?.text!=='string'||!response.text.trim()||!response.model)throw Error('unavailable');
   copyText=response.text.trim();draftText.textContent=copyText;draft.hidden=false;
   setStatus(generationStatus,tr('Draft ready. Check product claims before using it.','المسودة جاهزة. راجع ادعاءات المنتج قبل استخدامها.'));
  }catch{if(active)setStatus(generationStatus,tr('The model is unavailable right now. No draft was generated.','النموذج غير متاح حاليًا. لم تُنشأ مسودة.'),true);}
  finally{if(active){generateButton.disabled=false;task.disabled=false;contact.disabled=false;consent.disabled=false;}}
 });
 const shopperPanel=panel(tr('Shopping assistant','مساعد التسوق'),help(tr('Recommendations use the live demo catalog. Listed prices are examples.','التوصيات تستند إلى السوق التجريبي الحالي. الأسعار المعروضة أمثلة.')),shoppingForm,shoppingStatus,rows);
 const draftPanel=panel(tr('Marketing studio','مساعد التسويق'), typeof generate!=='function'?help(tr('On-device generation is not enabled in this beta. The separate Marketing templates tab remains available.','التوليد على الجهاز غير مفعّل في هذه النسخة. تبويب قوالب التسويق المنفصل متاح.')):null,typeof generate==='function'?writing:null,generationStatus,draft);
 const sellerRegion=typeof onSellerInsights==='function'||seller?panel(tr('Seller insights','رؤى للبائع'),
  help(tr('Review requests and follow-up opportunities. Request activity is not verified sales.','راجع الطلبات وفرص المتابعة. نشاط الطلبات لا يُعد مبيعات محققة.')),
  typeof onSellerInsights==='function'?btn(seller?tr('View seller insights','عرض رؤى البائع'):tr('Open seller workspace','افتح مساحة البائع'),()=>follow(onSellerInsights)):null,
  seller&&typeof generate==='function'&&typeof api==='function'?localDialogue(tr('Ask the AI business advisor','اسأل المستشار الذكي للبائع'),'business',async()=>{
    const raw=await api('ai/seller-facts');
    if(!raw||!Object.hasOwn(raw,'observed'))throw Error('seller facts unavailable');
    const observed=raw.observed??{};
    const metrics=['requests','newRequests','acceptedRequests','orderRequests','boxRequests','demandRequests'];
    const counts=Object.fromEntries(metrics.filter(k=>Number.isSafeInteger(observed[k])&&observed[k]>=0).map(k=>[k,observed[k]]));
    const estimate=raw.requestEstimate?.estimate;
    return {fields:{},items:[],facts:{observed:counts,requestEstimate:Number.isSafeInteger(estimate)&&estimate>=0?{estimate}:null}};
  },tr('AI suggestion based on request activity. This is not a verified sales report.','اقتراح من الذكاء الاصطناعي يستند إلى نشاط الطلبات، وليس تقرير مبيعات موثّقًا.')):null):null;
 element.replaceChildren(heading,demobar,shopperPanel,draftPanel,...(sellerRegion?[sellerRegion]:[]));
 return ()=>{active=false;};
}
