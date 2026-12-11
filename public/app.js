(() => {
  'use strict';
  const root = document.querySelector('#main'), nav = document.querySelector('#nav');
  const sellerEntry=document.querySelector('#seller-entry'),refreshButton=document.querySelector('#athar-refresh'),backButton=document.querySelector('#athar-back');
  const langBtn = document.querySelector('#lang'), toast = document.querySelector('#notice');
  const qs = new URLSearchParams(location.search);
  let aiUnmount;
  const names = {
    market:['Market','السوق'], passport:['Passport','جواز أثر'], box:['Box','صندوق أثر'],
    demand:['Demand','طلبات المدن'], crm:['Seller CRM','إدارة البائعين'], marketing:['Marketing templates','قوالب التسويق'], ai:['ATHAR AI','ذكاء أثر'],
    impact:['Impact','الأثر']
  };
  let storedLanguage;
  try { storedLanguage = localStorage.getItem('athar-language'); } catch {}
  const st = {view:['ai','crm','passport','box','demand','marketing','impact'].includes(qs.get('view'))?qs.get('view'):'market',aiPublic:null,aiSeller:null,cities:['Liwa','Mezairaa','Madinat Zayed','Ghayathi','Ruwais','Mirfa','Sila','Abu Dhabi','Dubai','Al Ain','Sharjah','Other'],lang:storedLanguage === 'ar' ? 'ar' : 'en',market:[],seller:null,
              favorites:[],contactRows:[],sellerRows:[],orderContacts:[],requests:[],impact:{},selection:qs.get('seller'),
              selectedProduct:qs.get('product'),marketing:'',fatal:false,detailError:'',openedRequest:null,query:'',category:'all',boxDraft:null,demandDraft:null,crmDraft:null,marketingDemo:null,demoSeller:false};
  let toastTimer;
  const tr = (en,ar) => st.lang === 'ar' ? ar : en;
  const title = a => tr(a[0],a[1]);
  const cityNames={'Liwa':'ليوا','Mezairaa':'مزيرعة','Ruwais':'الرويس','Al Ain':'العين','Sharjah':'الشارقة','Madinat Zayed':'مدينة زايد','Ghayathi':'غياثي','Mirfa':'المرفأ','Al Dhanna':'الظنة','Sila':'السلع','Abu Dhabi':'أبوظبي','Dubai':'دبي','Other':'أخرى'};
  const cit = name => st.lang === 'ar' ? (cityNames[name] || name) : name;
  const html = val => String(val ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const display = row => st.lang === 'ar' ? (row?.arabic || row?.name || '') : (row?.name || row?.arabic || '');
  const number = n => new Intl.NumberFormat(st.lang === 'ar' ? 'ar-AE' : 'en-AE',{maximumFractionDigits:2}).format(n ?? 0);
  const currency = n => `${number(n)} ${tr('AED','د.إ')}`;
  const btn = (label, className='', args='') => `<button type="button" class="btn ${className}" ${args}>${html(label)}</button>`;
  const submit = (label, klass='') => `<button type="submit" class="btn ${klass}">${html(label)}</button>`;
  const empty = label => `<p class="empty">${html(label)}</p>`;
  const header = (v, label, desc, h='h1') => `<div class="sectionhead"><div><div class="kicker">${html(v)}</div><${h}>${html(label)}</${h}><p>${html(desc)}</p></div></div>`;
  const box = (label, body) => `<section class="panel"><h2>${html(label)}</h2>${body}</section>`;
  const flash = (s, error=false) => {
    toast.textContent = s; toast.dataset.error = error ? 'true' : 'false';
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>{toast.textContent='';},5200);
  };
  const arabicErrors = {
    'Email or password not recognized.':'البريد التجريبي أو كلمة المرور غير صحيحة.',
    'Seller sign-in required.':'سجّل دخولك كبائع للمتابعة.',
    'Explicit demo consent is required.':'فعّل خانة الموافقة لحفظ الطلب التجريبي.',
    'This product is currently unavailable.':'هذا المنتج غير متوفر حاليًا.',
    'Use a demo alias such as seller@example.test. Do not use a real email address.':'استخدم بريدًا تجريبيًا مثل seller@example.test، وليس بريدك الفعلي.',
    'Use a dedicated demo password of 12–100 characters.':'اختر كلمة مرور تجريبية خاصة من ١٢ إلى ١٠٠ حرف.',
    'This demo account is unavailable.':'هذا الحساب التجريبي غير متاح. جرّب اسمًا آخر.',
    'Use a valid AED price.':'أدخل سعرًا صحيحًا بالدرهم.',
    'Choose a supported city.':'اختر مدينة من القائمة.',
    'Choose a quantity from 1 to 100.':'اختر كمية من ١ إلى ١٠٠.',
    'Too many attempts. Try again later.':'محاولات كثيرة. حاول لاحقًا.'
  };
  const arabicStatus = {400:'راجع المعلومات وأعد المحاولة.',401:'تحتاج تسجيل الدخول للمتابعة.',403:'ما عندك صلاحية لتنفيذ هذا الإجراء.',404:'العنصر غير موجود أو لم يعد متاحًا.',409:'تغيرت حالة العنصر. حدّث الصفحة وحاول مجددًا.',429:'محاولات كثيرة. حاول لاحقًا.'};
  async function api(path, method='GET', body) {
    let res;
    try {
      res = await fetch('/api/'+path, {
        method, credentials:'same-origin', cache:'no-store', headers:body===undefined?{}:{'Content-Type':'application/json'},
        ...(body===undefined?{}:{body:JSON.stringify(body)})
      });
    } catch {
      throw Error(tr('Network unavailable. Try again.','تعذّر الاتصال. حاول مجددًا.'));
    }
    let payload;
    try { payload = await res.json(); }
    catch { throw Error(tr('Server is temporarily unavailable.','الخادم غير متاح مؤقتًا.')); }
    if (!res.ok) {if (res.status===401&&path==='crm') {st.seller=null;st.contactRows=[];st.sellerRows=[];st.orderContacts=[];} throw Error(st.lang==='ar'?(Object.hasOwn(arabicErrors,payload.error)?arabicErrors[payload.error]:arabicStatus[res.status]||'حاول مرة أخرى بعد قليل.'):(payload.error||'Try again in a moment.'));}
    return payload;
  }
  async function getSession() {
    const s = await api('session');
    if(st.seller?.slug!==s.seller?.slug){st.contactRows=[];st.sellerRows=[];st.orderContacts=[];}
    st.seller=s.seller || null; st.demoSeller=Boolean(s.seller?.demo||s.demo); st.favorites=Array.isArray(s.favorites)?s.favorites:[];
  }
  async function getMarket() {
    const data=await api('market'); st.market=data.sellers || []; if(Array.isArray(data.cities)&&data.cities.length)st.cities=data.cities;
    if (!st.selection && st.selectedProduct) st.selection=st.market.find(s=>s.products?.some(p=>String(p.id)===st.selectedProduct))?.slug || null;
  }
  async function viewData() {
    switch(st.view){
      case 'passport': case 'box': case 'demand': {
        const data=await api('requests'); st.requests=data.requests || [];
        if (st.view === 'demand') st.impact=await api('impact');
        break;
      }
      case 'impact': st.impact=await api('impact'); st.aiPublic=await api('ai/economic-insights').catch(()=>null); break;
      case 'ai': if(st.seller){const a=await api('crm').catch(()=>null);st.contactRows=a?.contacts||[];} break;
      case 'crm': if(st.seller) {
        const slug=st.seller.slug,data=await api('crm');
        if(st.seller?.slug!==slug||data.sellerSlug&&data.sellerSlug!==slug)break;
        st.contactRows=data.contacts||[];
        st.sellerRows=data.requests||[];
        st.orderContacts=data.sellerSlug===slug?data.orderContacts||[]:[];
        st.aiSeller=await api('ai/seller-insights').catch(()=>null);
      } break;
    }
  }
  const demo = () => `<div class="demobar"><b>${tr('DEMO','تجريبي')}</b><span>${tr('Use fictional seller and buyer details only. No payments, messages or orders are sent.','استخدم بيانات وهمية للبائع والمشتري فقط. لا تُرسل مدفوعات أو رسائل أو طلبات فعلية.')}</span></div>`;
  const art = `<div class="art" aria-hidden="true"><svg viewBox="0 0 520 370" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sun-grad" x2="1" y2="1"><stop stop-color="#ffdc95"/><stop offset="1" stop-color="#b8793c"/></linearGradient><pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#faf0cb" opacity=".18"/></pattern></defs><path fill="url(#dots)" d="M0 0h520v370H0z"/><circle cx="342" cy="124" r="65" fill="url(#sun-grad)"/><circle cx="342" cy="124" r="84" fill="none" stroke="#efcb87" opacity=".45"/><path fill="#b07d48" d="M0 252c116-31 163 65 269 22 97-40 179-25 251 12v84H0Z"/><path fill="#8a744e" d="M0 295c94-33 220-21 310 10 74 25 130 30 210-9v74H0Z"/><path fill="#476048" d="M0 330c150 22 259-44 387-22 51 8 88 22 133 29v33H0Z"/><path fill="#244b3c" d="M0 357c195-34 303-13 520 1v12H0Z"/><g fill="none" stroke="#243e32" stroke-width="5" stroke-linecap="round"><path d="M175 303q9-62 4-115m0 0q-36-4-49 23m49-23q-22-21-48-13m48 13q2-27 22-36m-22 36q28-14 48 10m-48-10q30 4 32 28"/><path d="M141 302q9-38 1-66m0 0q-24 1-30 18m30-18q-6-19-26-17m26 17q15-17 29-13m-29 13q19 1 27 17" stroke-width="3"/></g></svg></div>`;
  const categories = Object.freeze({all:['All','الكل'],dates:['Dates','تمور'],honey:['Honey','عسل'],coffee:['Coffee','قهوة'],other:['Other','منتجات أخرى']});
  const photos = Object.freeze({dates:'/product-dates.webp',honey:'/product-honey.webp',coffee:'/product-coffee.webp',other:'/product-other.webp'});
  const category = p => Object.hasOwn(categories,p?.category) && p.category!=='all' ? p.category : 'other';
  const description = p => tr(p?.description || p?.descriptionAr,p?.descriptionAr || p?.description) || '';
  const availability = p => ({available:tr('Available','متوفر'), limited:tr('Limited stock','كمية محدودة'), unavailable:tr('Unavailable','غير متوفر')}[p?.availability] || tr('Confirm with seller','أكّد التوفر مع البائع'));
  const photoPath=/^\/media\/products\/[0-9a-f-]{36}\/[012]\.jpg$/;
  const productPhotoURLs=p=>Array.isArray(p?.photos)?p.photos.slice(0,3).filter((src,slot)=>photoPath.test(src)&&src==='/media/products/'+p.id+'/'+slot+'.jpg'):[];
  const productImage = p => productPhotoURLs(p)[0] || (Object.values(photos).includes(p?.image) ? p.image : photos[category(p)]);
  const requestable = p => p.availability!=='unavailable';
  const storeURL = seller => '/?seller='+encodeURIComponent(seller.slug);
  const productURL = (seller,p) => storeURL(seller)+'&amp;product='+encodeURIComponent(p.id);
  const norm = text => String(text??'').normalize('NFKD').replace(/\p{Mark}/gu,'').replace(/[اأإآٱ]/g,'ا').replace(/ى/g,'ي').toLocaleLowerCase().trim();
  const favoriteButton = (seller, small=false) => {
    const saved=st.favorites.includes(seller.slug);
    return btn(saved?tr('♥ Seller saved','♥ البائع محفوظ'):tr('♡ Save seller','♡ احفظ البائع'),
      small?'outline small':'outline',`data-favorite="${html(seller.slug)}" aria-pressed="${saved}"`);
  };
  const packOptions={dates:['1kg','piece','box'],coffee:['1kg','piece','box'],honey:['500ml','1l','piece','box'],other:['','1kg','500ml','1l','piece','box']};
  function packLabel(code){
    if(code==='1kg')return tr('1 kg','١ كجم');
    if(code==='500ml')return tr('½ litre','نصف لتر');
    if(code==='1l')return tr('1 litre','١ لتر');
    if(code==='piece')return tr('1 piece','قطعة');
    if(code==='box')return tr('1 box','بوكس');
    return '';
  }
  const displayPack=p=>display(p)+(packLabel(p.packSize)?' · '+packLabel(p.packSize):'');
  function packTotal(p,quantity){
    const q=Number(quantity);
    if(!Number.isInteger(q)||q<1||q>100)return '';
    if(p?.packSize==='piece')return tr('Number of pieces: ','عدد القطع: ')+number(q);
    if(p?.packSize==='box')return tr('Number of boxes: ','عدد البوكسات: ')+number(q);
    if(p?.packSize==='1kg')return tr('Total weight: ','إجمالي الوزن: ')+number(q)+tr(' kg',' كجم');
    if(p?.packSize==='500ml'||p?.packSize==='1l')return tr('Total volume: ','إجمالي الحجم: ')+number(q*(p.packSize==='500ml'?0.5:1))+tr(' L',' لتر');
    return '';
  }
  function buyerSizes(seller,p){
    if(p?.packSize&&packLabel(p.packSize))return [p.packSize];
    if(seller?.slug==='oasis-dates'&&p?.id==='dates'||seller?.slug==='liwa-coffee'&&p?.id==='coffee')return ['1kg'];
    if(seller?.slug==='dune-honey'&&p?.id==='honey')return ['500ml','1l'];
    return [];
  }
  const buyerSizeOptions=(sizes,selected)=>sizes.length?sizes.map(key=>opt(key,packLabel(key),key===selected)).join(''):
    opt('',tr('Size not specified','الحجم غير محدد'));
  function showPackTotal(form,refreshSizes=false){
    const out=form.querySelector?.('[data-pack-total]');
    if(!out||!form.elements?.slug||!form.elements?.product||!form.elements?.quantity)return;
    const seller=st.market.find(s=>s.slug===form.elements.slug.value);
    const product=seller?.products?.find(p=>p.id===form.elements.product.value);
    const size=form.elements.requestPackSize;
    if(refreshSizes&&size){
      const sizes=buyerSizes(seller,product);
      size.innerHTML=buyerSizeOptions(sizes,size.value);
    }
    form.elements.quantity.max=product?.stockPacks>0?Math.min(100,product.stockPacks):100;
    out.textContent=packTotal({packSize:size?.value||product?.packSize},form.elements.quantity.value);
  }
  function productTile(seller,p,{featured=false}={}) {
    const id=html(seller.slug), key=html(p.id), image=html(productImage(p)+(productPhotoURLs(p).length?'':'?v=market4')), details=html(description(p));
    const rawStatus=['available','limited','unavailable'].includes(p.availability)?p.availability:'unknown';
    const chosen=String(p.id)===st.selectedProduct, gallery=productPhotoURLs(p);
    const photoType=gallery.length?tr('Product photo','صورة المنتج'):tr('Illustration','صورة توضيحية');
    return `<article class="item-card${chosen?' highlight':''}" id="product-${key}"><div class="item-media">
      <a href="${productURL(seller,p)}" aria-label="${html(tr('Open ', 'افتح ')+display(p))}"><img data-cover-photo="1" src="${image}" width="800" height="650" alt="${html(display(p)+' · '+photoType)}" ${featured?'fetchpriority="high"':'loading="lazy"'} decoding="async"></a>
      <span class="stock ${rawStatus}">${html(availability(p))}</span></div>
      <div class="item-body"><p class="item-metadata">${html(title(categories[category(p)]))} <span aria-hidden="true">•</span> ${html(cit(seller.city))}${packLabel(p.packSize)?' · '+html(packLabel(p.packSize)):''}</p>
      <div class="item-heading"><h3><a href="${productURL(seller,p)}">${html(display(p))}</a></h3><span class="price">${currency(p.price)}${packLabel(p.packSize)?' / '+html(packLabel(p.packSize)):''}</span></div>
      ${chosen&&gallery.length>1?`<div class="photo-gallery" role="group" aria-label="${tr('Product pictures','صور المنتج')}">${gallery.map((src,i)=>`<button type="button" class="photo-thumb" aria-pressed="${i===0}" data-show-photo="${html(src)}" aria-label="${tr('Show photo','اعرض الصورة')} ${number(i+1)}"><img src="${html(src)}" alt="" width="70" height="56" loading="lazy"></button>`).join('')}</div>`:''}
      <a class="store-ref" href="${storeURL(seller)}">${html(display(seller))}</a>
      ${details?`<p class="item-description">${details}</p>`:''}${Number.isInteger(p.stockPacks)?`<p class="muted">${html(tr('Available: ','المخزون المتوفر: ')+number(p.stockPacks)+(packLabel(p.packSize)?' × '+packLabel(p.packSize):' '+tr('units','وحدات')))}</p>`:''}
      <div class="item-actions">
      ${requestable(p)?btn(tr('Request product','اطلب المنتج'),'',`data-order="${id}" data-product="${key}"`)+btn(tr('Monthly box','الصندوق الشهري'),'alt',`data-box="${id}" data-product="${key}"`):`<p class="muted">${tr('Requests are closed for this item.','الطلبات مغلقة لهذا المنتج.')}</p>`}
      ${favoriteButton(seller,true)}</div></div></article>`;
  }
  function sellerPanel(seller) {
    const store=storeURL(seller), id=html(seller.slug);
    return `<section class="panel storefront" id="seller-${id}"><div><div class="kicker">${tr('Al Dhafra storefront','متجر من الظفرة')}</div><h2>${html(display(seller))}</h2><span class="loc">${html(cit(seller.city))}</span></div><div class="storefront-actions">${favoriteButton(seller)}<details class="reveal"><summary>${tr('Share store by QR','شارك المتجر برمز QR')}</summary><div class="qs"><img class="qr" loading="lazy" width="145" height="145" src="/qr?slug=${encodeURIComponent(seller.slug)}" alt="${tr('Store QR code','رمز المتجر')}"><a href="${store}">${tr('Open store link','افتح رابط المتجر')}</a></div></details></div></section>`;
  }
  function sellerTile(s, focused=false) {
    const products=s.products || [];
    return sellerPanel(s)+`<div class="catalog-grid">${products.map((p,i)=>productTile(s,p,{featured:i<2})).join('')||empty(tr('No products listed yet.','لا توجد منتجات معروضة بعد.'))}</div>`;
  }
  function catalogResults() {
    const words=norm(st.query).split(/\s+/).filter(Boolean);
    const items=st.market.flatMap(seller=>(seller.products||[]).map(p=>({seller,p}))).filter(({seller,p})=>{
      if(st.category!=='all'&&category(p)!==st.category) return false;
      const hay=norm([seller.name,seller.arabic,seller.city,cityNames[seller.city],p.name,p.arabic,p.description,p.descriptionAr,...categories[category(p)]].filter(Boolean).join(' '));
      return words.every(word=>hay.includes(word));
    }).sort((a,b)=>Number(!requestable(a.p))-Number(!requestable(b.p)));
    return `<p class="result-count" role="status" aria-live="polite">${number(items.length)} ${tr(items.length===1?'product':'products','منتج')}</p>`+
      `<div class="catalog-grid">${items.map(({seller,p},i)=>productTile(seller,p,{featured:i<2})).join('')||empty(tr('No products match. Try a different search or clear your filters.','لا توجد نتائج. جرّب بحثًا آخر أو امسح الفلاتر.'))}</div>`;
  }
  function refreshCatalog() {
    const results=document.querySelector('#catalog-results');
    if (results) results.innerHTML=catalogResults();
    const filters=document.querySelector('#catalog-categories');
    if (filters) filters.querySelectorAll('[data-category]').forEach(el=>el.setAttribute('aria-pressed',String(st.category===el.dataset.category)));
  }
  function controls(){
    return `<div class="catalog-controls"><label for="catalog-search">${tr('Search products or sellers','ابحث عن منتج أو بائع')}</label>
      <div class="search-row"><span class="search-icon" aria-hidden="true">⌕</span><input type="search" id="catalog-search" autocomplete="off" maxlength="100" value="${html(st.query)}" placeholder="${tr('Try dates, honey or Liwa','جرّب تمر، عسل أو ليوا')}">${btn(tr('Clear','مسح'),'outline small','data-reset-filters="1"')}</div>
      <div class="category-list" id="catalog-categories" role="group" aria-label="${tr('Product category','فئة المنتج')}">${Object.keys(categories).map(k=>btn(title(categories[k]),'chip',`data-category="${k}" aria-pressed="${k===st.category}"`)).join('')}</div></div>`;
  }
  function marketView(){
    const selected=st.market.find(s=>s.slug===st.selection);
    const hero=`<section class="hero market-hero"><div class="hero-copy"><div class="kicker">${tr('Al Dhafra · Community marketplace','الظفرة · سوق مجتمعي')}</div><h1>${tr('Take Liwa<br><span>home.</span>','خذ من ليوا<br><span>أثرًا يبقى.</span>')}</h1><p>${tr('Discover local makers and keep buying from them long after the festival.','تعرّف على المنتجين المحليين وواصل الطلب منهم بعد المهرجان.')}</p><a class="hero-link" href="#market-stores">${tr('Shop Al Dhafra','تسوّق من الظفرة')} ↘</a></div>${art}</section>`;
    const shortcuts=demoShortcuts();
    const order=st.openedRequest?`<section class="panel quick-request" id="order-form" tabindex="-1"><div class="inline between"><h2>${tr('Request a repeat purchase','اطلب شراءً جديدًا')}</h2>${btn(tr('Close','إغلاق'),'outline small','data-close-order="1"')}</div><p class="muted">${tr('Log an expression of interest. It is not a sale or a payment.','سجّل اهتمامك. لا يُعد هذا بيعًا أو دفعًا.')}</p>${requestForm('order',st.openedRequest)}</section>`:'';
    const content=selected ? btn(tr('← All products','عرض كل المنتجات'),'outline small','data-all="1"')+order+sellerTile(selected,true) :
      header(tr('01 · Market','٠١ · السوق'),tr('Made in Al Dhafra','من صنع أهل الظفرة'),tr('Browse local products. Default catalog images are illustrations; sellers and prices are examples. Do not upload private images.','تصفّح المنتجات المحلية. صور الدليل الافتراضية توضيحية؛ البائعون والأسعار أمثلة تجريبية. لا ترفع صورًا خاصة.'),'h2')+
      order+controls()+`<div id="catalog-results">${catalogResults()}</div>`;
    return (selected?'':hero+shortcuts)+demo()+`<section id="market-stores">${content}</section>`;
  }
  function demoShortcuts(){
    const modules=[
      ['crm','01',tr('Seller CRM','علاقات العملاء'),tr('Try a private workspace','جرّب مساحة بائع خاصة')],
      ['marketing','02',tr('Marketing templates','قوالب التسويق'),tr('Draft in both languages','أنشئ مسودة باللغتين')],
      ['demand','03',tr('City demand','طلبات المدن'),tr('Try a group request','جرّب طلبًا جماعيًا')],
      ['impact','04',tr('Impact','الأثر'),tr('Read live and sample figures','اقرأ الأرقام الحية والمثال')],
      ['ai','05',tr('ATHAR AI','ذكاء أثر'),tr('Find products and draft copy','اعثر على منتجات واكتب مسودات')]
    ];
    return `<section class="demo-shortcuts" aria-label="${tr('Quick tour','جولة سريعة')}">${modules.map(([id,num,label,desc])=>`<button type="button" class="tour-tile" data-tour="${id}"><span class="tour-num" aria-hidden="true">${num}</span><span><strong>${html(label)}</strong><small>${html(desc)}</small></span></button>`).join('')}</section>`;
  }
  const status = x => ({
    pending:tr('Pending','قيد المراجعة'), new:tr('New','جديد'), accepted:tr('Accepted','مقبول'), contacted:tr('Contacted','تم التواصل'),
    confirmed:tr('Confirmed demo request','تم تأكيد الطلب التجريبي'), closed:tr('Closed','مغلق'), declined:tr('Declined','مرفوض'),
    rejected:tr('Rejected','مرفوض'), completed:tr('Completed demo request','اكتمل الطلب التجريبي'), cancelled:tr('Cancelled','ملغى'), withdrawn:tr('Consent withdrawn','سُحبت الموافقة')
  }[x] || String(x || tr('Pending','قيد المراجعة')));
  const datePart = s => {const match=String(s||'').match(/^\d{4}-\d{2}-\d{2}/);return match?match[0]:'';};
  function requestLabel(r) {
    if(r.assortedItems?.length)return tr('Mixed box','بوكس تشكيلة');
    const seller=st.market.find(s=>s.slug===(r.slug || r.seller_slug));
    const p=seller?.products?.find(p=>String(p.id)===String(r.product));
    return p?(r.pack_size?displayPack({...p,packSize:r.pack_size}):displayPack(p)):(r.product_name || r.productName || (st.demoSeller&&st.seller?.slug===r.slug?tr('Sample Khalas dates','تمر خلاص تجريبي'):r.product) || tr('General request','طلب عام'));
  }
  function orderContactFields(c){
    if(!c)return '';
    return '<dl>'+[[tr('Customer name','اسم العميل'),c.name],[tr('Phone','رقم الهاتف'),c.phone],[tr('Delivery address','عنوان التسليم'),c.address]].filter(([,value])=>value)
     .map(([label,value])=>'<dt>'+html(label)+'</dt><dd>'+html(value)+'</dd>').join('')+'</dl>';
  }
  function orderContactsList(){
    if(!st.orderContacts.length)return '';
    return '<section class="panel"><h3>'+html(tr('Customers from orders','عملاء الطلبات'))+'</h3>'+st.orderContacts.map(c=>
      '<article class="record">'+orderContactFields(c.contact)+
      btn(tr('Remove shared details','احذف التفاصيل المشتركة'),'danger small','data-revoke="'+html(c.id)+'"')+'</article>'
    ).join('')+'</section>';
  }
  function requestRows(requests, isSeller=false){
    return requests.map(r=>`<article class="record"><strong>${html(requestLabel(r))}</strong> <span class="badge ${html(r.status||'pending')}">${html(status(r.status))}</span><p>${html(tr(r.kind==='box'?'Monthly box':r.kind==='demand'?'City demand':'Repeat order',r.kind==='box'?'صندوق شهري':r.kind==='demand'?'طلب جماعي':'شراء متكرر'))} · ${html(cit(r.city))} · ${number(r.quantity||1)} ${tr('unit(s)','وحدة')}${datePart(r.created)?' · '+html(datePart(r.created)):''}</p>${assortmentLines(r.assortedItems)}${isSeller?orderContactFields(r.contact):''}${isSeller&&['pending','new','contacted','accepted','confirmed'].includes(r.status||'pending')?`<div class="inline">${btn(tr('Accept','قبول'),'alt small',`data-request-id="${html(r.id)}" data-status="accepted"`)}${btn(tr('Decline','رفض'),'danger small',`data-request-id="${html(r.id)}" data-status="declined"`)}</div>`:!isSeller&&r.status!=='withdrawn'?`<div class="inline">${btn(tr('Withdraw consent','اسحب الموافقة'),'outline small',`data-withdraw="${html(r.id)}"`)}</div>`:''}</article>`).join('');
  }
  const requestSection=(rows, seller=false) => rows.length?requestRows(rows,seller):empty(tr('No requests yet.','لا توجد طلبات حتى الآن.'));
  function passport(){
    const favorites=st.market.filter(s=>st.favorites.includes(s.slug));
    return header(tr('02 · Passport','٠٢ · جواز أثر'),tr('Your Liwa passport','جوازك في ليوا'),tr('Keep the producers you want to return to. QR links always open the same storefront.','احتفظ بمنتجيك المفضلين. رمز QR يفتح صفحة المتجر نفسها.'))+demo()+
      `<div class="sectionhead"><h2>${tr('Favorite sellers','البائعون المفضلون')}</h2></div><div class="grid">${favorites.map(s=>sellerPanel(s)).join('')||empty(tr('Save a seller from the market first.','احفظ بائعًا من السوق أولًا.'))}</div><div class="sectionhead"><h2>${tr('Your demo requests','طلباتك التجريبية')}</h2></div>`+box(tr('History','السجل'),requestSection(st.requests));
  }
  function opt(value,text, selected) {return `<option value="${html(value)}"${selected?' selected':''}>${html(text)}</option>`;}
  function input(label,name,params='',type='text',value='') {return `<label>${html(label)}<input type="${html(type)}" name="${html(name)}" ${params} value="${html(value)}"></label>`;}
  function checkbox(label) {return `<label class="check"><input type="checkbox" name="consent" value="yes" required><span>${html(label)}</span></label>`;}
  function textarea(label,name,params='',value='') {return `<label>${html(label)}<textarea name="${html(name)}" ${params}>${html(value)}</textarea></label>`;}
  function select(label,name,content) {return `<label>${html(label)}<select name="${html(name)}" required>${content}</select></label>`;}
  function optionalOrderDetails(){
    return `<fieldset><legend>${tr('Optional demo order details','بيانات الطلب التجريبي الاختيارية')}</legend>
      <p class="muted">${tr('Use fictional examples only. The selected seller will see shared details in this order and its CRM. Leave blank to stay anonymous.','استخدم أمثلة وهمية فقط. تظهر البيانات المشتركة للبائع المحدد في الطلب وCRM الخاص به. اتركها فارغة للطلب المجهول.')}</p>
      ${input(tr('Name (e.g. Demo Buyer 1)','الاسم (مثال: عميل تجريبي ١)'),'customerName','maxlength="25" autocomplete="off"')}
      ${input(tr('Phone (demo: 0000000000)','الهاتف (للتجربة: 0000000000)'),'customerPhone','maxlength="10" inputmode="numeric" autocomplete="off"','tel')}
      ${input(tr('Address (e.g. Demo Address 1)','العنوان (مثال: عنوان تجريبي ١)'),'customerAddress','maxlength="25" autocomplete="off"')}
      <label class="check"><input type="checkbox" name="shareOrderDetails" value="yes"><span>${tr('Share these fictional details with this seller only.','أوافق على مشاركة هذه البيانات الوهمية مع هذا البائع فقط.')}</span></label></fieldset>`;
  }
  function requestForm(kind, init={}){
    const sellers=st.market.filter(s=>s.products?.some(requestable));
    let selected=sellers.find(s=>s.slug===init.slug)||sellers[0];
    if(!selected) return empty(tr('No seller products are listed yet.','لم تُطرح منتجات بعد.'));
    const cities=st.cities;
    const inStock=selected.products.filter(requestable);
    const defaultProduct=inStock.find(p=>String(p.id)===String(init.product))||inStock[0];
    const sizeChoices=kind==='box'?[]:buyerSizes(selected,defaultProduct);
    const packControl=kind==='box'?'':select(tr('Pack size','حجم العبوة'),'requestPackSize',buyerSizeOptions(sizeChoices));
    const sizeTotal=kind==='box'?'':`<p class="muted" data-pack-total aria-live="polite">${html(packTotal({packSize:sizeChoices[0]},init.quantity||1))}</p><p class="muted">${tr('Demo request only. Unpriced sizes are confirmed by the seller.','طلب تجريبي فقط. البائع يؤكد سعر الحجم غير المسعّر.')}</p>`;
    const products=s=>s.products.filter(requestable).map(p=>opt(p.id,displayPack(p),String(init.product)===String(p.id))).join('');
    const example=init.example?`<p class="sample-ready" role="status">${tr('Example filled in. Review it, then select consent and Save only if you want to post this demo request.','تمت تعبئة المثال. راجعه ثم اختر الموافقة والحفظ فقط إذا أردت تسجيل طلب تجريبي.')}</p>`:'';
    return `<form data-form="request" data-kind="${html(kind)}">${select(tr('Seller','البائع'),'slug',sellers.map(s=>opt(s.slug,display(s),s.slug===selected.slug)).join(''))}${select(tr('Product','المنتج'),'product',products(selected))}${packControl}${example}${select(tr('Your city','مدينتك'),'city',cities.map(c=>opt(c,cit(c),c===init.city)).join(''))}${input(kind==='box'?tr('Boxes per month','عدد الصناديق شهريًا'):tr('Number of packs','عدد العبوات'),'quantity',`required min="1" max="${kind!=='box'&&defaultProduct?.stockPacks>0?Math.min(100,defaultProduct.stockPacks):100}" step="1"`,'number',String(init.quantity||1))}${sizeTotal}${kind==='order'?optionalOrderDetails():''}${checkbox(tr('I consent to storing this demo request on this site. No payment or message.','أوافق على حفظ الطلب التجريبي على هذا الموقع، بدون دفع أو إرسال رسالة.'))}${submit(tr('Save demo request','احفظ الطلب التجريبي'))}</form>`;
  }
  function demandGroups() {
    const rows=st.impact.byCity || st.impact.demandByCity || st.impact.demand_by_city || st.impact.cities || [];
    if (!Array.isArray(rows)) return '';
    return rows.length?`<div>${rows.map(r=>`<p class="record"><strong>${html(cit(r.city))}</strong> · ${number(r.quantity ?? r.units ?? r.total ?? r.count)} ${tr('units requested','وحدة مطلوبة')}</p>`).join('')}</div>`:empty(tr('No collective demand yet.','لا توجد طلبات جماعية بعد.'));
  }
  const assortmentSellers=()=>st.market.filter(s=>s.products?.filter(requestable).length>=2);
  function assortmentFields(seller){
    return (seller?.products||[]).filter(requestable).map(p=>input(displayPack(p),'assortment-'+p.id,
      `min="0" max="${Math.min(20,p.stockPacks??20)}" step="1"`,'number','0')).join('');
  }
  function assortmentForm(){
    const sellers=assortmentSellers();
    if(!sellers.length)return empty(tr('No seller has two available products for a mixed box yet.','لا يوجد بائع لديه منتجان متوفران للتشكيلة حاليًا.'));
    return `<form data-form="assortedBox"><p>${tr('Build one box from the same seller. Choose 2–5 different products and up to 30 units total. Each quantity counts whole units, not weight.','شكّل بوكسًا واحدًا من نفس البائع. اختر ٢–٥ منتجات مختلفة وحتى ٣٠ وحدة إجمالًا. كميات الأصناف بالوحدة، مو بالوزن.')}</p>${select(tr('Seller','البائع'),'slug',sellers.map(s=>opt(s.slug,display(s))).join(''))}<fieldset><legend>${tr('Units per product','عدد الوحدات لكل صنف')}</legend><div data-assortment-items>${assortmentFields(sellers[0])}</div></fieldset>${select(tr('Your city','مدينتك'),'city',st.cities.map(c=>opt(c,cit(c))).join(''))}${checkbox(tr('I consent to saving this anonymous demo request. No payment or reservation.','أوافق على حفظ طلب التشكيلة التجريبي المجهول. لا دفع ولا حجز.'))}${submit(tr('Save mixed box request','احفظ طلب بوكس التشكيلة'))}</form>`;
  }
  function assortmentLines(items){
    return Array.isArray(items)&&items.length?`<ul aria-label="${html(tr('Mixed box items','أصناف بوكس التشكيلة'))}">${items.map(p=>`<li>${html(display(p))} × ${number(p.quantity)}</li>`).join('')}</ul>`:'';
  }
  function requestsPage(kind) {
    const isBox = kind==='box';
    const example=`<section class="sample-strip"><div><strong>${isBox?tr('Try the box example','جرّب مثال الصندوق'):tr('Try a Dubai group request','جرّب طلبًا جماعيًا لدبي')}</strong><p>${isBox?tr('Fill one monthly box. Nothing is booked.','عبّئ مثال صندوق شهري واحد. لا يتم حجز شيء.'):tr('Fill two units of Khalas dates for Dubai. It will not submit anything.','عبّئ وحدتين من تمر الخلاص لدبي. لن يُرسل أي طلب.')}</p></div>${btn(tr('Use example','استخدم المثال'),'alt',`data-request-example="${kind}"`)}</section>`;
    return header(isBox?tr('03 · Box','٠٣ · الصندوق'):tr('04 · Demand','٠٤ · طلبات المدن'),isBox?tr('Monthly maker box','صندوق المنتجين الشهري'):tr('Collective orders by city','طلبات جماعية حسب المدينة'),
      isBox?tr('Tell one maker how many boxes interest you each month. Requests are not subscriptions or charges.','أبلغ المنتج بعدد الصناديق المطلوبة شهريًا. الطلب مجرد اهتمام وليس اشتراكًا أو دفعة.')
      :tr('Group demand by city, so makers can decide if a local batch makes sense.','تجميع الطلبات حسب المدينة يساعد المنتج على اتخاذ قرار تخصيص دفعة للمنطقة.'))+demo()+
      `<div class="pair">${box(tr('New demo request','طلب تجريبي جديد'),example+requestForm(kind,(isBox?st.boxDraft:st.demandDraft)||{})+(isBox?`<details><summary>${tr('Build a mixed box','شكّل بوكس منتجات')}</summary>${assortmentForm()}</details>`:''))}${box(tr('Your requests','طلباتك'),requestSection(st.requests.filter(r=>r.kind===kind))+(isBox?'':`<h3>${tr('Collective demand','إجمالي الطلب الجماعي')}</h3>${demandGroups()}`))}</div>`;
  }
  const sellerFields=() => input(tr('Demo email','بريد تجريبي'),'email','required maxlength="150" autocomplete="username" placeholder="seller@example.test"','email')+
    input(tr('Password','كلمة المرور'),'password','required minlength="12" maxlength="100" autocomplete="current-password"','password');
  function sellerLogin(){
    const quick=`<section class="sample-strip sample-feature"><div><span class="kicker">${tr('Private walkthrough','جولة خاصة')}</span><h2>${tr('Try the seller demo','جرّب مساحة البائع')}</h2><p>${tr('Open a private fictional seller workspace without making an account or using your real data.','افتح مساحة بائع وهمية خاصة دون إنشاء حساب أو إدخال بياناتك الحقيقية.')}</p></div>${btn(tr('Try seller demo','جرّب البائع التجريبي'),'', 'data-seller-demo="1"')}</section>`;
    return quick+`<div class="pair">${box(tr('Seller sign in','دخول البائع'),`<form data-form="login">${sellerFields()}${submit(tr('Sign in','سجّل الدخول'))}</form>`)}
     ${box(tr('Create a demo seller','أنشئ حساب بائع تجريبي'),`<p class="muted">${tr('Use a unique fictional email like liwa-maker@example.test, and a new test password.','استخدم بريدًا وهميًا فريدًا مثل liwa-maker@example.test وكلمة مرور تجريبية جديدة.')}</p><form data-form="register">${sellerFields().replace('current-password','new-password')}${input(tr('Store name (English)','اسم المتجر بالإنجليزي'),'name','required maxlength="80"')}${input(tr('Store name (Arabic)','اسم المتجر بالعربي'),'arabic','required maxlength="80" lang="ar"')}${select(tr('City','المدينة'),'city',st.cities.map(c=>opt(c,cit(c))).join(''))}${submit(tr('Create seller account','أنشئ حساب بائع'))}</form>`)}</div>`;
  }
  function contactHistory(c){
    const history=c.history||c.events||[
      ...(c.consentedAt?[{action:tr('Consent recorded','سُجلت الموافقة'),created:c.consentedAt}]:[]),
      ...(c.revokedAt?[{action:tr('Consent withdrawn','سُحبت الموافقة'),created:c.revokedAt}]:[])
    ];
    if(!Array.isArray(history)||!history.length)return'';
    return `<details class="reveal"><summary>${tr('Consent and activity history','سجلّ الموافقة والنشاط')}</summary><ul>${history.map(e=>`<li>${html(e.action||e.kind||e.status||e.event||String(e))}${datePart(e.created||e.created_at)?' · '+html(datePart(e.created||e.created_at)):''}</li>`).join('')}</ul></details>`;
  }
  function crmContacts() {
    if(!st.contactRows.length) return empty(tr('No customer records for this account.','لا توجد سجلات عملاء لهذا الحساب.'));
    return st.contactRows.map(c=>{
      const isRevoked = c.consent===false||Number(c.consent)===0||c.revoked||c.revoked_at||c.status==='revoked';
      return `<article id="followup-${html(c.id)}" class="record"><strong>${html(c.name)}</strong> <span class="badge ${isRevoked?'declined':'accepted'}">${isRevoked?tr('Consent withdrawn','سُحبت الموافقة'):tr('Consent recorded','الموافقة مسجّلة')}</span>${contactHistory(c)}${isRevoked?'':`<details class="reveal"><summary>${tr('Edit follow-up','عدّل المتابعة')}</summary><form data-form="crm-edit" data-id="${html(c.id)}">${input(tr('Follow-up date','تاريخ المتابعة'),'followup','','date',datePart(c.followup||c.followup_date))}${textarea(tr('Note (fictional only)','ملاحظة وهمية فقط'),'note','maxlength="300"',c.note||'')}${submit(tr('Update','حدّث'),'alt small')}</form></details>${btn(tr('Withdraw consent','اسحب الموافقة'),'danger small',`data-revoke="${html(c.id)}"`) }`}</article>`;
    }).join('');
  }
  const photoDrafts = new WeakMap();
  const photoFields = () => `<fieldset class="product-photo-fields"><legend>${tr('Product photos (optional)','صور المنتج (اختياري)')}</legend><label for="product-photo-files">${tr('Add up to 3 photos','أضف حتى ٣ صور')}</label><input id="product-photo-files" name="photoFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-describedby="product-photo-help">
    <p id="product-photo-help" class="muted">${tr('JPEG, PNG or WebP. Pick the clearest cover, shown first in the market. Use only photos you can publish.','JPEG أو PNG أو WebP. اختر أوضح صورة غلاف لتظهر أولًا في السوق. ارفع صورًا مسموحًا لك بنشرها فقط.')}</p>
    <div data-photo-preview class="photo-gallery"></div><p role="status" data-photo-status></p><label for="product-photo-cover">${tr('Cover photo','صورة الغلاف')}</label>
    <select id="product-photo-cover" name="photoCover"><option value="0">${tr('Photo 1 (default)','الصورة ١ (الافتراضية)')}</option></select></fieldset>`;
  const photoError=()=>Error(tr('Choose up to three standard JPEG, PNG or WebP images, each no larger than 10 MB.','اختر حتى ٣ صور JPEG أو PNG أو WebP، كل صورة لا تتجاوز ١٠ ميغابايت.'));
  async function encodeProductPhoto(file){
    if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size<1||file.size>10*1024*1024)throw photoError();
    const url=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(photoError());reader.readAsDataURL(file);
    });
    const image=await new Promise((resolve,reject)=>{
      const el=new Image();el.onload=()=>resolve(el);el.onerror=()=>reject(photoError());el.src=url;
    });
    if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>40000000)throw photoError();
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw photoError();
    for(const [size,quality] of [[1200,.85],[1000,.74],[800,.68],[600,.58]]){
      const scale=Math.min(1,size/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const result=canvas.toDataURL('image/jpeg',quality);
      if(result.startsWith('data:image/jpeg;base64,')&&result.length-23<=190000)return result.slice(23);
    }
    throw photoError();
  }
  async function preparePhotos(files){
    if(files.length>3)throw photoError();
    const ready=[];
    for(const file of files)ready.push(await encodeProductPhoto(file));
    return ready;
  }
  function beginPhotoDraft(form){
    const files=[...(form.elements?.photoFiles?.files||[])], state={files,photos:null,error:null};
    const status=form.querySelector('[data-photo-status]'),preview=form.querySelector('[data-photo-preview]');
    const cover=form.elements.photoCover;
    if(status)status.textContent=files.length?tr('Preparing images…','جارٍ تجهيز الصور…'):'';
    if(preview)preview.replaceChildren();
    if(cover)cover.innerHTML=opt('0',tr('Photo 1 (default)','الصورة ١ (الافتراضية)'));
    photoDrafts.set(form,state);
    state.pending=preparePhotos(files).then(photos=>{
      state.photos=photos;
      if(photoDrafts.get(form)!==state)return;
      if(status)status.textContent=photos.length?tr('Choose the cover. Photos upload when you save.','اختر الغلاف. تُرفع الصور عند الحفظ.'):'';
      if(cover&&photos.length)cover.innerHTML=photos.map((_,i)=>opt(String(i),tr('Photo','الصورة')+' '+number(i+1))).join('');
      if(preview)preview.innerHTML=photos.map((photo,i)=>`<img width="70" height="56" src="data:image/jpeg;base64,${photo}" alt="${tr('Photo','الصورة')} ${number(i+1)}">`).join('');
    },error=>{state.error=error;if(photoDrafts.get(form)===state&&status)status.textContent=error.message;});
  }
  async function orderedProductPhotos(form){
    const files=[...(form.elements?.photoFiles?.files||[])];
    if(!files.length)return [];
    const state=photoDrafts.get(form);
    const matched=state&&state.files.length===files.length&&files.every((f,i)=>state.files[i]===f);
    if(matched){await state.pending;if(state.error)throw state.error;}
    const photos=matched?state.photos:await preparePhotos(files);
    const selected=Number(form.elements?.photoCover?.value||'0'), index=Number.isInteger(selected)&&selected>=0&&selected<photos.length?selected:0;
    return [photos[index],...photos.filter((_,i)=>i!==index)];
  }
  function crm(){
    const intro=header(tr('05 · CRM','٠٥ · علاقات العملاء'),tr('Seller workspace','مساحة البائع'),tr('Manage your storefront, requests, fictional contacts and follow-up. Only this seller can access its records.','أدر متجرك، طلباتك، والعملاء الوهميين ومتابعتهم. لا يصل إلى سجلاتك إلا بائع هذا المتجر.'))+demo();
    if(!st.seller) return intro+sellerLogin();
    const demoInfo=st.demoSeller?`<section class="sample-strip"><div><strong>${tr('Private fictional seller demo','مساحة بائع وهمية خاصة')}</strong><p>${tr('Only your demo session can see its records. Never enter a real name or phone number.','سجلات هذه المساحة متاحة لجلستك التجريبية فقط. لا تُدخل اسمًا أو رقم هاتف حقيقيًا.')}</p></div>${btn(tr('Fill sample contact','عبّئ سجلًا تجريبيًا'),'alt','data-crm-example="1"')}</section>`:'';
    return intro+demoInfo+orderContactsList()+`<div class="panel inline between"><div><strong>${html(display(st.seller))}</strong><span class="loc">${html(cit(st.seller.city))}</span></div>${btn(tr('Sign out','سجّل الخروج'),'outline','data-logout="1"')}</div><br><div class="pair">${box(tr('Add storefront product','أضف منتجًا للمتجر'),`<form data-form="product">${input(tr('Product name (English)','اسم المنتج بالإنجليزي'),'name','required maxlength="100"')}${input(tr('Product name (Arabic)','اسم المنتج بالعربي'),'arabic','required maxlength="100" lang="ar"')}${input(tr('Price (AED)','السعر بالدرهم'),'price','required min="0.01" max="100000" step="0.01"','number')}${select(tr('Category','الفئة'),'category',Object.keys(categories).filter(k=>k!=='all').map(k=>opt(k,title(categories[k]))).join(''))}${select(tr('Selling unit / pack size','وحدة البيع / حجم العبوة'),'packSize',packOptions.dates.map(key=>opt(key,packLabel(key))).join(''))}${input(tr('Available selling units (optional)','عدد وحدات البيع المتوفرة (اختياري)'),'stockPacks','min="0" max="99999" step="1"','number')}<p class="hint">${tr('Use the price and available quantity for the selected selling unit. Add each honey size as a separate listing.','أدخل سعر وكمية وحدة البيع المختارة. أضف كل حجم عسل كمنتج مستقل.')}</p>${select(tr('Availability','التوفر'),'availability',['available','limited','unavailable'].map(k=>opt(k,availability({availability:k}))).join(''))}${textarea(tr('Description (English)','الوصف بالإنجليزي'),'description','maxlength="220"')}${textarea(tr('Description (Arabic)','الوصف بالعربي'),'descriptionAr','maxlength="220" lang="ar"')}${photoFields()}${submit(tr('Publish example product','اعرض المنتج التجريبي'))}</form>`)}${box(tr('Incoming demo requests','الطلبات التجريبية الواردة'),requestSection(st.sellerRows,true))}</div><br><div class="pair">${box(tr('New customer record','سجل عميل جديد'),`<form data-form="crm">${input(tr('Fictional display name','اسم عرض وهمي'),'name','required maxlength="70"', 'text',st.crmDraft?.name||'')}${input(tr('Follow-up date','تاريخ المتابعة'),'followup','','date',st.crmDraft?.followup||'')}${textarea(tr('Note (no personal details)','ملاحظة بدون بيانات شخصية'),'note','maxlength="300"',st.crmDraft?.note||'')}${checkbox(tr('This fictional record is approved for CRM follow-up.','هذه موافقة تسجيل ومتابعة للسجل الوهمي.'))}${submit(tr('Save contact','احفظ السجل'))}</form>`)}${box(tr('Customer consent and follow-up','موافقة العملاء ومتابعتهم'),crmContacts())}</div>`+insightPanel(st.aiSeller,true);
  }
  function marketing(){
    const sample=`<section class="sample-strip"><div><strong>${tr('Try one product in both languages','جرّب منتجًا واحدًا باللغتين')}</strong><p>${tr('Generate two ready-to-copy drafts for Khalas dates. Nothing is sent.','أنشئ مسودتين جاهزتين للنسخ عن تمر الخلاص. لن تُرسل أي رسالة.')}</p></div>${btn(tr('Generate bilingual sample','أنشئ مثالًا باللغتين'),'alt','data-marketing-example="1"')}</section>`;
    const result=st.marketingDemo?`<section class="draft-example"><h3>${tr('English sample','مثال إنجليزي')}</h3><div class="result" dir="ltr">${html(st.marketingDemo.en)}</div>${btn(tr('Copy English','انسخ الإنجليزية'),'alt small','data-copy-draft="en"')}<h3>${tr('Arabic sample','مثال عربي')}</h3><div class="result" dir="rtl">${html(st.marketingDemo.ar)}</div>${btn(tr('Copy Arabic','انسخ العربية'),'alt small','data-copy-draft="ar"')}</section>`:'';
    return header(tr('06 · Marketing','٠٦ · التسويق'),tr('Marketing assistant','مساعد التسويق'),tr('Draft a bilingual-friendly announcement to promote a local product after the festival.','جهّز مسودة إعلان لمنتج محلي بعد انتهاء المهرجان.'))+demo()+sample+
      `<div class="pair">${box(tr('Make a draft','أنشئ مسودة'),`<p class="muted">${tr('A rules-based drafting assistant, not a generative AI service. It does not post or send messages.','مساعد صياغة يعمل بقواعد ثابتة، وليس نموذج ذكاء اصطناعي توليديًا. لا ينشر ولا يرسل رسائل.')}</p><form data-form="marketing">${input(tr('Product name','اسم المنتج'),'product','required maxlength="100"','text',st.marketingDemo?tr('Khalas dates','تمر خلاص'):'')}${select(tr('Tone','أسلوب الصياغة'),'tone',[['warm',tr('Warm','ودّي')],['professional',tr('Professional','رسمي')]].map(([k,v])=>opt(k,v)).join(''))}${select(tr('Output language','لغة المسودة'),'language',opt('en','English',st.lang==='en')+opt('ar','العربية',st.lang==='ar'))}${submit(tr('Generate draft','ولّد المسودة'))}</form>`)}${box(tr('Your draft','المسودة'),st.marketing?`<div class="result" id="marketing-text" dir="auto" tabindex="-1">${html(st.marketing)}</div><br>${btn(tr('Copy text','انسخ النص'),'alt','data-copy="1"')}`:result||empty(tr('Draft text will appear here.','سيظهر نص المسودة هنا.')))}</div>`;
  }
  function impact(){
    const data=st.impact.metrics || st.impact.counts || st.impact;
    const get=(...keys)=>keys.map(k=>data[k]).find(n=>typeof n==='number')??0;
    const metrics=[
      [tr('Storefronts','متاجر'),get('sellers','storefronts','sellerCount','seller_count')],
      [tr('Saved sellers','بائعون محفوظون'),get('favorites','favoritesCount','favoriteCount','saved_sellers')],
      [tr('Repeat purchase requests','طلبات شراء متكرر'),get('orders','orderCount','orderRequests','order_requests','order')],
      [tr('Monthly box requests','طلبات الصندوق الشهري'),get('boxes','boxCount','boxRequests','box_requests','box')],
      [tr('City demand requests','طلبات المدن'),get('demand','demandCount','demandRequests','demand_requests')],
      [tr('Units requested by city','وحدات طلبتها المدن'),get('demandUnits','demand_units','units') || (Array.isArray(st.impact.byCity)?st.impact.byCity.reduce((n,r)=>n+Number(r.quantity||0),0):0)]
    ];
    const hypothetical=`<section class="panel impact-worked"><div class="kicker">${tr('Hypothetical example · not saved','مثال افتراضي · غير محفوظ')}</div><h2>${tr('What a Liwa-to-Dubai batch could look like','كيف قد تبدو دفعة من ليوا إلى دبي')}</h2><p>${tr('If three households each request two boxes priced at AED 35, that is six boxes and AED 210 of potential demand before costs.','لو طلبت ثلاث أسر صندوقين لكل أسرة بسعر ٣٥ درهمًا، يصبح الإجمالي ستة صناديق و٢١٠ دراهم من الطلب المحتمل قبل التكاليف.')}</p><p class="smalltext muted">${tr('This is example arithmetic, not an order, revenue or measured impact. It does not affect the live dashboard.','هذا مثال حسابي، وليس طلبًا أو إيرادًا أو أثرًا مقاسًا. لا يغيّر الأرقام الحية.')}</p></section>`;
    return header(tr('07 · Impact','٠٧ · الأثر'),tr('What lasts after the visit','ما يبقى بعد الزيارة'),tr('Live counts of observed demo activity. Private CRM examples are excluded. No actual revenue or verified community benefit is included.','أعداد فعلية لنشاط النسخة التجريبية، ولا تشمل أمثلة مساحة البائع الخاصة أو تمثّل إيرادات حقيقية أو أثرًا مجتمعيًا مثبتًا.'))+demo()+
      `<h2 class="live-label">${tr('Actual demo activity','النشاط التجريبي الفعلي')}</h2><div class="grid">${metrics.map(([label,n])=>`<article class="metric"><span>${html(label)}</span><b>${number(n)}</b></article>`).join('')}</div><br>`+
      box(tr('Collective demand by city','إجمالي الطلب حسب المدينة'),demandGroups())+hypothetical+insightPanel(st.aiPublic,false);
  }
  function insightPanel(data,sellerSide){
    if(!data)return '';
    const o=data.observed||{}, f=data.forecast;
    const rows=sellerSide? [
      [tr('New requests','طلبات جديدة'),o.newRequests],
      [tr('Visitors with repeat requests (not sales)','زوار كرّروا الطلب (لا يثبت الشراء)'),o.repeatRequestVisitors],
      [tr('Due consented follow-ups','متابعات مستحقة مع موافقة'),o.crmDue]
    ]:[
      [tr('Logged demo requests','طلبات تجريبية مسجّلة'),o.requests],
      [tr('Group requests','طلبات جماعية'),o.demandRequests],
      [tr('New storefronts in this period','متاجر جديدة خلال الفترة'),o.sellersAddedDuringWindow]
    ];
    const stats='<div class="grid">'+rows.map(([l,n])=>'<article class="metric"><span>'+html(l)+'</span><b>'+html(number(n))+'</b></article>').join('')+'</div>';
    const forecast=!sellerSide?'':f?.status==='estimate'?'<p><strong>'+tr('Estimate only:','تقدير فقط:')+'</strong> '+number(f.estimate)+' '+tr('demo requests next week, not sales.','طلبات تجريبية الأسبوع المقبل، لا مبيعات.')+'</p>':'<p>'+tr('No forecast yet: at least 8 fully observed weeks and 24 eligible requests are required.','لا توقع بعد: نحتاج ثمانية أسابيع كاملة و٢٤ طلبًا مؤهلًا على الأقل.')+'</p>';
    const weeks=(Array.isArray(data.weekly)?data.weekly:[]).map(w=>html(w.weekOf)+' · '+html(number(w.requests))).join('<br>');
    const actions=(Array.isArray(data.recommendations)?data.recommendations:[]).map(a=>'<li>'+html(tr(a.en,a.ar))+'</li>').join('');
    const followups=sellerSide?(data.privateWorklist?.contacts||[]).map(row=>{
      const c=st.contactRows.find(c=>c.id===row.id&&c.consent&&!c.revoked);
      return c?'<li><a href="#followup-'+html(c.id)+'">'+html(c.name)+'</a> · '+html(datePart(row.followup))+'</li>':'';
    }).join(''):'';
    const work=followups?'<h3>'+tr('Consented follow-ups to review','متابعات بالموافقة تحتاج مراجعة')+'</h3><ul>'+followups+'</ul>':'';
    return box(tr(sellerSide?'Business insights':'Economic intelligence',sellerSide?'تحليلات نشاط البائع':'تحليل الأثر الاقتصادي'),
      stats+'<p>'+tr('Verified sales, revenue, customer satisfaction and economic impact have not been measured.','لم تُقَس المبيعات والإيرادات ورضا العملاء والأثر الاقتصادي الفعلي.')+'</p>'+forecast+
      (actions?'<ul>'+actions+'</ul>':'')+work+(weeks?'<details class="reveal"><summary>'+tr('Weekly demo request counts','الطلبات التجريبية حسب الأسبوع')+'</summary><p>'+weeks+'</p></details>':'')+
      btn(tr('Open ATHAR AI','افتح ذكاء أثر'),'alt','data-tour="ai"'));
  }
  function aiView(){
    return '<div id="athar-ai-mount" aria-busy="true"></div><p id="athar-model-progress" class="muted" role="status"></p>';
  }
  async function setupAI(){
    const target=document.getElementById?.('athar-ai-mount');
    if(!target)return;
    try{
      const [{mountAtharAI},{runAtharModel},modelHealth]=await Promise.all([
        import('/ai-ui.mjs'),import('/athar-ai-model.mjs'),api('ai/health').catch(()=>null)
      ]);
      if(!target.isConnected)return;
      target.removeAttribute('aria-busy');
      const go=async (p,mode,city)=>{
        if(mode==='product'){location.href='/?seller='+encodeURIComponent(p.slug)+'&product='+encodeURIComponent(p.id);return;}
        const d={slug:p.slug,product:p.id,city:city||st.aiCity||'',quantity:1};
        if(mode==='box')st.boxDraft=d;else st.demandDraft=d;
        await openPage(mode);
      };
      aiUnmount=mountAtharAI(target,{language:st.lang,cities:st.cities,seller:st.seller,contacts:st.contactRows,
        api:async(path,method,data)=>{const v=await api(path,method,data);if(path==='ai/recommend')st.aiCity=v.filters?.city;return v;},
        onProduct:p=>go(p,'product'),onBox:p=>go(p,'box'),onDemand:(p,city)=>go(p,'demand',city),onSellerInsights:()=>openPage('crm'),
        generate:modelHealth?.generationEnabled&&modelHealth?.runtime?async payload=>runAtharModel(payload,{
          onProgress:n=>{const el=document.getElementById('athar-model-progress');if(el)el.textContent=n>0&&n<100?tr('Downloading model: ','تحميل النموذج: ')+n+'%':'';}
        }):undefined
      });
    }catch{if(target.isConnected)target.textContent=tr('AI tools could not load. The marketplace remains available.','تعذّر تحميل أدوات الذكاء. يظل السوق متاحًا.');}
  }
  const views={market:marketView,passport,box:()=>requestsPage('box'),demand:()=>requestsPage('demand'),crm,marketing,impact,ai:aiView};
  const backStack=[];
  let backPending=false;
  function hasAppReferrer(){
    if(!document.referrer||typeof history.length!=='number'||history.length<=1)return false;
    try{
      const ref=new URL(document.referrer);
      return ref.origin===location.origin&&['/','/index.html'].includes(ref.pathname);
    }catch{return false;}
  }
  function rememberView(){
    backStack.push({view:st.view,selection:st.selection,selectedProduct:st.selectedProduct,
      query:st.query,category:st.category,scroll:window.scrollY||0});
    if(backStack.length>20)backStack.shift();
  }
  function canGoBack(){
    return Boolean(backStack.length||st.openedRequest||st.selection||st.view!=='market'||hasAppReferrer());
  }
  function render() {
    aiUnmount?.();aiUnmount=undefined;
    document.documentElement.lang=st.lang;
    document.documentElement.dir=tr('ltr','rtl');
    langBtn.textContent=tr('العربية','English');
    langBtn.setAttribute('aria-label',tr('Switch to Arabic','اعرض بالإنجليزية'));
    nav.setAttribute('aria-label',tr('Primary navigation','التنقل الرئيسي'));
    if(sellerEntry)sellerEntry.textContent=tr('Seller management','إدارة البائعين');
    if(refreshButton)refreshButton.textContent=tr('Refresh','تحديث');
    if(backButton){
      backButton.textContent=tr('Back','رجوع');
      backButton.disabled=backPending||!canGoBack();
    }
    document.querySelector('#footer-note').textContent=tr('Demo data only • Al Dhafra, UAE','بيانات تجريبية فقط • الظفرة، الإمارات');
    nav.innerHTML=Object.entries(names).map(([k,n])=>`<button type="button" data-view="${k}"${st.view===k?' aria-current="page"':''}>${html(title(n))}</button>`).join('');
    if(st.fatal) {
      root.innerHTML=`<div class="panel"><p class="error">${tr('Could not load ATHAR data.','تعذّر تحميل بيانات أثر.')}</p>${btn(tr('Retry','حاول مجددًا'),'','data-retry="1"')}</div>`;return;
    }
    root.innerHTML=(st.detailError?`<p class="empty error" role="alert">${html(st.detailError)}</p>`:'')+views[st.view]();
    if(st.view==='ai')void setupAI();
  }
  async function boot(){
    try {
      await getSession(); await getMarket(); if(st.view!=='market')await viewData(); st.fatal=false; render();
      if(st.selection) requestAnimationFrame(()=>((st.selectedProduct&&document.getElementById?.('product-'+st.selectedProduct))||document.querySelector('#market-stores'))?.scrollIntoView({block:'start',behavior:'instant'}));
    } catch(error) { st.fatal=true; render(); flash(error.message,true); }
  }
  async function openPage(v,{remember=true}={}){
    if (!views[v])return;
    if(remember&&v!==st.view)rememberView();
    st.view=v; st.detailError=''; st.openedRequest=null; if(v!=='box')st.boxDraft=null;if(v!=='demand')st.demandDraft=null; render();
    if(v==='market'&&st.selection)history.replaceState({},'', '/?seller='+encodeURIComponent(st.selection)+(st.selectedProduct?'&product='+encodeURIComponent(st.selectedProduct):''));
    else if(v!=='market')history.replaceState({},'', '/?view='+encodeURIComponent(v));
    else if(location.search)history.replaceState({},'', '/');
    try {await viewData();} catch(err) {st.detailError=err.message;}
    render(); root.focus({preventScroll:true}); window.scrollTo(0,0);
  }
  function requestProducts(form) {
    const s=st.market.find(x=>x.slug===form.elements.slug.value);
    form.elements.product.innerHTML=(s?.products||[]).filter(requestable).map(p=>opt(p.id, displayPack(p))).join('');
  }
  root.addEventListener('input',ev=>{
    if(ev.target.id==='catalog-search'){st.query=ev.target.value;refreshCatalog();}
    if(ev.target.name==='quantity'){const form=ev.target.closest?.('form');if(form?.dataset.form==='request')showPackTotal(form);}
  });
  root.addEventListener('keydown',ev=>{
    if(ev.key==='Enter' && ev.target.id==='catalog-search'){ev.preventDefault();refreshCatalog();}
  });
  root.addEventListener('change',ev=>{
    const el=ev.target, form=el.closest('form');
    if(form?.dataset.form==='request'){
      if(el.name==='slug')requestProducts(form);
      if(['slug','product','quantity','requestPackSize'].includes(el.name))showPackTotal(form,el.name==='slug'||el.name==='product');
    }
    if(form?.dataset.form==='product'&&el.name==='category'){
      const control=form.elements.packSize;
      const choices=packOptions[el.value]||[];
      control.innerHTML=choices.length?choices.map(key=>opt(key,packLabel(key)||tr('Not specified','غير محدد'))).join(''):
        opt('',tr('Not applicable','لا ينطبق'));
      control.required=choices.length>0&&!choices.includes('');
    }
    if(form?.dataset.form==='assortedBox'&&el.name==='slug'){
      const list=form.querySelector('[data-assortment-items]');
      if(list)list.innerHTML=assortmentFields(assortmentSellers().find(s=>s.slug===el.value));
    }
    if(form?.dataset.form==='product'&&el.name==='photoFiles')beginPhotoDraft(form);
  });
  const format = form => Object.fromEntries(new FormData(form));
  function setBusy(el, yes){
    if(el) {el.disabled=yes;el.setAttribute('aria-busy',String(yes));}
  }
  root.addEventListener('submit',async event=>{
    const form=event.target, mode=form.dataset.form;
    if(!mode)return;
    event.preventDefault();
    const values=format(form), button=form.querySelector('button[type=submit]');
    if(button?.disabled)return;
    setBusy(button,true);
    try {
      if(mode==='assortedBox'){
        const assortedItems=Object.entries(values).filter(([key,val])=>key.startsWith('assortment-')&&Number(val)>0)
          .map(([key,val])=>({product:key.slice('assortment-'.length),quantity:Number(val)}));
        await api('requests','POST',{kind:'box',slug:values.slug,city:values.city,quantity:1,consent:values.consent==='yes',assortedItems});
        await viewData();render();flash(tr('Mixed box request saved. Nothing was booked or paid.','حُفظ طلب بوكس التشكيلة، بدون حجز أو دفع.'));
      } else if(mode==='request'){
        await api('requests','POST',{kind:form.dataset.kind,slug:values.slug,product:values.product,city:values.city,quantity:Number(values.quantity),packSize:values.requestPackSize||undefined,consent:values.consent==='yes',...(form.dataset.kind==='order'?{
         customerName:values.customerName,customerPhone:values.customerPhone,customerAddress:values.customerAddress,shareOrderDetails:values.shareOrderDetails==='yes'}:{})});
        st.openedRequest=null;st.boxDraft=null;st.demandDraft=null; await viewData(); render();
        flash(tr('Demo request saved. No real order or payment made.','حُفظ الطلب التجريبي دون طلب حقيقي أو دفع.'));
      } else if(mode==='register'||mode==='login'){
        await api('sellers/'+mode,'POST',values); await getSession(); await getMarket(); await viewData(); render();
        flash(tr('Welcome to your seller workspace.','أهلًا بك في مساحة البائع.'));
      } else if(mode==='product'){
        const photos=await orderedProductPhotos(form);
        await api('products','POST',{name:values.name,arabic:values.arabic,price:Number(values.price),category:values.category,availability:values.availability,description:values.description,descriptionAr:values.descriptionAr,packSize:values.packSize||undefined,stockPacks:values.stockPacks||undefined,...(photos.length?{photos}:{})}); await getMarket();form.reset();render();
        flash(tr('Product added to the storefront.','أُضيف المنتج إلى المتجر.'));
      } else if(mode==='crm'){
        await api('crm','POST',{name:values.name,consent:values.consent==='yes',note:values.note,followup:values.followup});
        st.crmDraft=null;await viewData();render();flash(tr('Fictional contact saved.','حُفظ سجل العميل الوهمي.'));
      } else if(mode==='crm-edit'){
        await api('crm/'+encodeURIComponent(form.dataset.id),'PATCH',{note:values.note,followup:values.followup});
        await viewData();render();flash(tr('Follow-up updated.','حُدّثت المتابعة.'));
      } else if(mode==='marketing'){
        const data=await api('marketing','POST',values);
        st.marketingDemo=null;st.marketing=data.text || data.draft || data.copy || data.content || '';
        render(); document.querySelector('#marketing-text')?.focus({preventScroll:true});
      }
    } catch(err) {flash(err.message,true);}
    finally {setBusy(button,false);}
  });
  root.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button || button.disabled)return;
    const d=button.dataset;
    if(d.showPhoto&&photoPath.test(d.showPhoto)){
      const card=button.closest('article'),cover=card?.querySelector('[data-cover-photo]');
      if(cover){cover.src=d.showPhoto;for(const thumb of card.querySelectorAll('[data-show-photo]'))thumb.setAttribute('aria-pressed',String(thumb===button));}
      return;
    }
    if(d.retry){await boot();return;}
    if(d.all){st.selection=null;st.selectedProduct=null;st.openedRequest=null;st.query='';st.category='all';history.replaceState({},'','/');render();document.querySelector('#catalog-search')?.focus();return;}
    if(d.tour){await openPage(d.tour);return;}
    if(d.requestExample){
      const shop=st.market.find(s=>s.slug==='oasis-dates'&&s.products?.some(p=>String(p.id)==='dates'&&requestable(p)));
      if(!shop){flash(tr('The example product is currently unavailable.','المنتج التجريبي غير متوفر حالياً.'),true);return;}
      const sample={slug:shop.slug,product:'dates',city:'Dubai',quantity:d.requestExample==='box'?1:2,example:true};
      if(d.requestExample==='box')st.boxDraft=sample;else st.demandDraft=sample;
      render();document.querySelector('form[data-form="request"] select[name="slug"]')?.focus();return;
    }
    if(d.crmExample){
      const next=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
      st.crmDraft={name:tr('Sample visitor','زائر تجريبي'),note:tr('Fictional example: interested in an Eid gift box.','مثال وهمي: مهتم بصندوق هدايا للعيد.'),followup:next};
      render();document.querySelector('form[data-form="crm"] input[name="name"]')?.focus();return;
    }
    if(d.category && Object.hasOwn(categories,d.category)){st.category=d.category;refreshCatalog();return;}
    if(d.resetFilters){st.category='all';st.query='';const search=document.querySelector('#catalog-search');if(search){search.value='';search.focus();}refreshCatalog();return;}
    if(d.closeOrder){const source=st.openedRequest;st.openedRequest=null;render();if(source)document.getElementById?.('product-'+source.product)?.querySelector('[data-order]')?.focus();return;}
    if(d.order){st.view='market';st.openedRequest={slug:d.order,product:d.product};render();const request=document.querySelector('#order-form');request?.scrollIntoView({block:'start'});request?.focus({preventScroll:true});return;}
    if(d.box){st.boxDraft={slug:d.box,product:d.product};await openPage('box');return;}
    if(d.copy||d.copyDraft){
      const copy=d.copyDraft?st.marketingDemo?.[d.copyDraft]:st.marketing;
      if(!copy)return;
      try {await navigator.clipboard.writeText(copy);flash(tr('Draft copied.','نُسخت المسودة.'));}
      catch {flash(tr('Select and copy the draft text manually.','حدّد نص المسودة وانسخه يدويًا.'),true);}
      return;
    }
    setBusy(button,true);
    try {
      if(d.sellerDemo){
        const data=await api('sellers/demo','POST',{});
        await getSession();
        if(!st.seller&&data.seller)st.seller=data.seller;
        st.demoSeller=Boolean(st.demoSeller||data.demo||st.seller?.demo);
        await viewData();render();root.focus({preventScroll:true});window.scrollTo(0,0);
        flash(tr('Private seller demo opened.','فُتحت مساحة البائع التجريبية الخاصة.'));
      } else if(d.marketingExample){
        const inputs=[['en','Khalas dates'],['ar','تمر خلاص']];
        const drafts=await Promise.all(inputs.map(async ([language,product])=>{
          const data=await api('marketing','POST',{product,tone:'warm',language});
          return [language,data.text||data.draft||data.copy||data.content||''];
        }));
        st.marketing='';st.marketingDemo=Object.fromEntries(drafts);render();
        flash(tr('Both draft examples are ready.','المسودتان التجريبيتان جاهزتان.'));
      } else if(d.favorite){
        const enable=!st.favorites.includes(d.favorite);
        await api('favorites','POST',{slug:d.favorite,enabled:enable}); await getSession();render();
        flash(enable?tr('Seller saved to your passport.','حُفظ البائع في جواز أثر.'):tr('Seller removed from your passport.','أُزيل البائع من جواز أثر.'));
      } else if(d.logout){
        await api('sellers/logout','POST',{}); st.contactRows=[];st.sellerRows=[];st.orderContacts=[];st.crmDraft=null;await getSession();render();flash(tr('Signed out.','تم تسجيل الخروج.'));
      } else if(d.withdraw){
        if(!confirm(tr('Withdraw this demo request and its consent?','هل تسحب هذا الطلب التجريبي والموافقة المرتبطة به؟')))return;
        await api('requests/'+encodeURIComponent(d.withdraw),'PATCH',{revoke:true});await viewData();render();flash(tr('Request consent withdrawn.','سُحبت الموافقة على الطلب.'));
      } else if(d.revoke){
        if(!confirm(tr('Withdraw this fictional contact’s consent?','هل تسحب موافقة هذا السجل الوهمي؟')))return;
        await api('crm/'+encodeURIComponent(d.revoke),'PATCH',{revoke:true});await viewData();render();flash(tr('Consent withdrawn.','سُحبت الموافقة.'));
      } else if(d.requestId){
        await api('request-status','POST',{id:d.requestId,status:d.status});await viewData();render();
        flash(tr('Demo request status updated.','حُدّثت حالة الطلب التجريبي.'));
      }
    } catch(err){flash(err.message,true);}
    finally{setBusy(button,false);}
  });
  const editedForms=new WeakSet();
  const markEdited=event=>{const form=event.target.closest?.('form');if(form)editedForms.add(form);};
  const savingForm=()=>Boolean(root.querySelector('button[aria-busy="true"]'));
  const hasEdits=()=>[...root.querySelectorAll('form')].some(form=>editedForms.has(form));
  if(refreshButton||backButton||sellerEntry){
    root.addEventListener('input',markEdited);
    root.addEventListener('change',markEdited);
  }
  if(refreshButton){
    refreshButton.addEventListener('click',()=>{
      if(savingForm())return;
      if(hasEdits()&&
        !window.confirm(tr('Refresh and discard unsaved changes?','تحديث الصفحة والتخلي عن التغييرات غير المحفوظة؟')))return;
      window.location.reload();
    });
  }
  if(backButton)backButton.addEventListener('click',async()=>{
    if(backPending||savingForm()||!canGoBack())return;
    if(hasEdits()&&!window.confirm(tr('Go back and discard unsaved changes?','الرجوع والتخلي عن التغييرات غير المحفوظة؟')))return;
    if(st.openedRequest){st.openedRequest=null;render();return;}
    const prev=backStack.pop();
    if(!prev&&hasAppReferrer()){history.back();return;}
    backPending=true;
    backButton.disabled=true;
    try{
      Object.assign(st,prev?{selection:prev.selection,selectedProduct:prev.selectedProduct,query:prev.query,category:prev.category}:
       {selection:null,selectedProduct:null,query:'',category:'all'});
      await openPage(prev?.view||'market',{remember:false});
      if(prev)window.scrollTo(0,prev.scroll);
    }finally{backPending=false;backButton.disabled=!canGoBack();}
  });
  if(sellerEntry)sellerEntry.addEventListener('click',e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button>0)return;
    e.preventDefault();
    if(!savingForm()&&(!hasEdits()||window.confirm(tr('Leave this page and discard unsaved changes?','مغادرة الصفحة والتخلي عن التغييرات غير المحفوظة؟'))))void openPage('crm');
  });
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)void openPage(b.dataset.view);});
  langBtn.addEventListener('click',()=>{
    st.lang=tr('ar','en');
    try{localStorage.setItem('athar-language',st.lang);}catch{}
    render();
  });
  void boot();
})();
