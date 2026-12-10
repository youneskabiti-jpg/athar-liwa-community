(() => {
  'use strict';
  const root = document.querySelector('#main'), nav = document.querySelector('#nav');
  const langBtn = document.querySelector('#lang'), toast = document.querySelector('#notice');
  const qs = new URLSearchParams(location.search);
  const names = {
    market:['Market','السوق'], passport:['Passport','جواز أثر'], box:['Box','صندوق أثر'],
    demand:['Demand','طلبات المدن'], crm:['Seller CRM','علاقات العملاء'], marketing:['AI assistant','مساعد التسويق'],
    impact:['Impact','الأثر']
  };
  let storedLanguage;
  try { storedLanguage = localStorage.getItem('athar-language'); } catch {}
  const st = {view:'market',cities:['Liwa','Mezairaa','Madinat Zayed','Ghayathi','Ruwais','Mirfa','Sila','Abu Dhabi','Dubai','Al Ain','Sharjah','Other'],lang:storedLanguage === 'ar' ? 'ar' : 'en',market:[],seller:null,
              favorites:[],contactRows:[],sellerRows:[],requests:[],impact:{},selection:qs.get('seller'),
              selectedProduct:qs.get('product'),marketing:'',fatal:false,detailError:'',openedRequest:null};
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
    if (!res.ok) {if (res.status===401&&path==='crm') {st.seller=null;st.contactRows=[];st.sellerRows=[];} throw Error(payload.error || tr('Try again in a moment.','حاول مرة أخرى بعد قليل.'));}
    return payload;
  }
  async function getSession() {
    const s = await api('session');
    st.seller=s.seller || null; st.favorites=Array.isArray(s.favorites)?s.favorites:[];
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
      case 'impact': st.impact=await api('impact'); break;
      case 'crm': if(st.seller) {
        const data=await api('crm'); st.contactRows=data.contacts || []; st.sellerRows=data.requests || [];
      } break;
    }
  }
  const demo = () => `<div class="demobar"><b>${tr('DEMO','تجريبي')}</b><span>${tr('Use fictional seller and buyer details only. No payments, messages or orders are sent.','استخدم بيانات وهمية للبائع والمشتري فقط. لا تُرسل مدفوعات أو رسائل أو طلبات فعلية.')}</span></div>`;
  const art = `<div class="art" aria-hidden="true"><svg viewBox="0 0 520 370" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sun-grad" x2="1" y2="1"><stop stop-color="#ffdc95"/><stop offset="1" stop-color="#b8793c"/></linearGradient><pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#faf0cb" opacity=".18"/></pattern></defs><path fill="url(#dots)" d="M0 0h520v370H0z"/><circle cx="342" cy="124" r="65" fill="url(#sun-grad)"/><circle cx="342" cy="124" r="84" fill="none" stroke="#efcb87" opacity=".45"/><path fill="#b07d48" d="M0 252c116-31 163 65 269 22 97-40 179-25 251 12v84H0Z"/><path fill="#8a744e" d="M0 295c94-33 220-21 310 10 74 25 130 30 210-9v74H0Z"/><path fill="#476048" d="M0 330c150 22 259-44 387-22 51 8 88 22 133 29v33H0Z"/><path fill="#244b3c" d="M0 357c195-34 303-13 520 1v12H0Z"/><g fill="none" stroke="#243e32" stroke-width="5" stroke-linecap="round"><path d="M175 303q9-62 4-115m0 0q-36-4-49 23m49-23q-22-21-48-13m48 13q2-27 22-36m-22 36q28-14 48 10m-48-10q30 4 32 28"/><path d="M141 302q9-38 1-66m0 0q-24 1-30 18m30-18q-6-19-26-17m26 17q15-17 29-13m-29 13q19 1 27 17" stroke-width="3"/></g></svg></div>`;
  function sellerTile(s, focused=false) {
    const saved=st.favorites.includes(s.slug), id=html(s.slug), uri='/?seller='+encodeURIComponent(s.slug);
    const products=s.products || [];
    const rows=products.map(p=>`<div class="product${String(p.id)===st.selectedProduct?' highlight':''}"><strong><a href="${uri}&amp;product=${encodeURIComponent(p.id)}">${html(display(p))}</a></strong><span class="price">${currency(p.price)}</span>${btn(tr('Request this product','اطلب هذا المنتج'),'alt small',`data-order="${id}" data-product="${html(p.id)}"` )}</div>`).join('');
    return `<article class="seller${focused?' highlight':''}" id="seller-${id}"><div class="cover"><p>${tr('Al Dhafra makers','منتجو الظفرة')}</p><span class="icon" aria-hidden="true">✦</span></div><div class="inside"><h3>${html(display(s))}</h3><p><span class="loc">${html(cit(s.city))}</span></p>${rows || empty(tr('No products listed yet.','لا توجد منتجات معروضة بعد.'))}<div class="inline">${btn(saved?tr('♥ Saved','♥ محفوظ'):tr('♡ Save seller','♡ احفظ البائع'),'outline small',`data-favorite="${id}" aria-pressed="${saved}"`)}<a class="btn outline small" href="${uri}">${tr('Store link','رابط المتجر')}</a></div><details class="reveal"><summary>${tr('Share this store by QR','شارك المتجر برمز QR')}</summary><div class="qs"><img class="qr" loading="lazy" width="145" height="145" src="/qr?slug=${encodeURIComponent(s.slug)}" alt="${tr('Store QR code','رمز المتجر')}"><a href="${uri}">${tr('Open the same store link','افتح رابط المتجر نفسه')}</a></div></details></div></article>`;
  }
  function marketView(){
    const selected=st.market.find(s=>s.slug===st.selection);
    const content = `<section class="hero"><div class="hero-copy"><div class="kicker">${tr('Al Dhafra • Community marketplace','الظفرة • سوق مجتمعي')}</div><h1>${tr('One visit.<br><span>Lasting impact.</span>','زيارة واحدة.<br><span>أثر يدوم.</span>')}</h1><p>${tr('Discover local makers in Liwa and keep buying from them after the festival.','اكتشف منتجي ليوا المحليين وتواصل معهم بعد انتهاء المهرجان.')}</p><a class="hero-link" href="#market-stores">${tr('Explore storefronts','تصفّح المتاجر')} ↘</a></div>${art}</section>${demo()}`;
    const shop = selected
      ? `<div class="inline">${btn(tr('← All storefronts','كل المتاجر'),'outline small','data-all="1"')}</div><div class="grid">${sellerTile(selected,true)}</div>`
      : `<div class="grid">${st.market.map(s=>sellerTile(s)).join('')||empty(tr('No storefronts yet.','لا توجد متاجر بعد.'))}</div>`;
    const order=st.openedRequest?`<section class="panel" id="order-form"><h2>${tr('Request a repeat purchase','اطلب شراءً جديدًا')}</h2><p class="muted">${tr('Log an expression of interest. It is not a sale or a payment.','سجّل اهتمامك. لا يُعد هذا بيعًا أو دفعًا.')}</p>${requestForm('order',st.openedRequest)}</section>`:'';
    return content+`<div id="market-stores">${header(tr('01 · Market','٠١ · السوق'),selected?display(selected):tr('Meet the makers','تعرّف على المنتجين'),tr('Choose a storefront, save a seller or send a demo request.','اختر متجرًا أو احفظ بائعًا أو سجّل طلبًا تجريبيًا.'),'h2')}${shop}</div>${order}`;
  }
  const status = x => ({
    pending:tr('Pending','قيد المراجعة'), new:tr('New','جديد'), accepted:tr('Accepted','مقبول'), contacted:tr('Contacted','تم التواصل'),
    confirmed:tr('Confirmed demo request','تم تأكيد الطلب التجريبي'), closed:tr('Closed','مغلق'), declined:tr('Declined','مرفوض'),
    rejected:tr('Rejected','مرفوض'), completed:tr('Completed demo request','اكتمل الطلب التجريبي'), cancelled:tr('Cancelled','ملغى'), withdrawn:tr('Consent withdrawn','سُحبت الموافقة')
  }[x] || String(x || tr('Pending','قيد المراجعة')));
  const datePart = s => {const match=String(s||'').match(/^\d{4}-\d{2}-\d{2}/);return match?match[0]:'';};
  function requestLabel(r) {
    const seller=st.market.find(s=>s.slug===(r.slug || r.seller_slug));
    const p=seller?.products?.find(p=>String(p.id)===String(r.product));
    return p?display(p):(r.product_name || r.productName || r.product || tr('General request','طلب عام'));
  }
  function requestRows(requests, isSeller=false){
    return requests.map(r=>`<article class="record"><strong>${html(requestLabel(r))}</strong> <span class="badge ${html(r.status||'pending')}">${html(status(r.status))}</span><p>${html(tr(r.kind==='box'?'Monthly box':r.kind==='demand'?'City demand':'Repeat order',r.kind==='box'?'صندوق شهري':r.kind==='demand'?'طلب جماعي':'شراء متكرر'))} · ${html(cit(r.city))} · ${number(r.quantity||1)} ${tr('unit(s)','وحدة')}${datePart(r.created)?' · '+html(datePart(r.created)):''}</p>${isSeller&&['pending','new','contacted','accepted','confirmed'].includes(r.status||'pending')?`<div class="inline">${btn(tr('Accept','قبول'),'alt small',`data-request-id="${html(r.id)}" data-status="accepted"`)}${btn(tr('Decline','رفض'),'danger small',`data-request-id="${html(r.id)}" data-status="declined"`)}</div>`:!isSeller&&r.status!=='withdrawn'?`<div class="inline">${btn(tr('Withdraw consent','اسحب الموافقة'),'outline small',`data-withdraw="${html(r.id)}"`)}</div>`:''}</article>`).join('');
  }
  const requestSection=(rows, seller=false) => rows.length?requestRows(rows,seller):empty(tr('No requests yet.','لا توجد طلبات حتى الآن.'));
  function passport(){
    const favorites=st.market.filter(s=>st.favorites.includes(s.slug));
    return header(tr('02 · Passport','٠٢ · جواز أثر'),tr('Your Liwa passport','جوازك في ليوا'),tr('Keep the producers you want to return to. QR links always open the same storefront.','احتفظ بمنتجيك المفضلين. رمز QR يفتح صفحة المتجر نفسها.'))+demo()+
      `<div class="sectionhead"><h2>${tr('Favorite sellers','البائعون المفضلون')}</h2></div><div class="grid">${favorites.map(s=>sellerTile(s)).join('')||empty(tr('Save a seller from the market first.','احفظ بائعًا من السوق أولًا.'))}</div><div class="sectionhead"><h2>${tr('Your demo requests','طلباتك التجريبية')}</h2></div>`+box(tr('History','السجل'),requestSection(st.requests));
  }
  function opt(value,text, selected) {return `<option value="${html(value)}"${selected?' selected':''}>${html(text)}</option>`;}
  function input(label,name,params='',type='text',value='') {return `<label>${html(label)}<input type="${html(type)}" name="${html(name)}" ${params} value="${html(value)}"></label>`;}
  function checkbox(label) {return `<label class="check"><input type="checkbox" name="consent" value="yes" required><span>${html(label)}</span></label>`;}
  function textarea(label,name,params='',value='') {return `<label>${html(label)}<textarea name="${html(name)}" ${params}>${html(value)}</textarea></label>`;}
  function select(label,name,content) {return `<label>${html(label)}<select name="${html(name)}" required>${content}</select></label>`;}
  function requestForm(kind, init={}){
    const sellers=st.market.filter(s=>s.products?.length);
    let selected=sellers.find(s=>s.slug===init.slug)||sellers[0];
    if(!selected) return empty(tr('No seller products are listed yet.','لم تُطرح منتجات بعد.'));
    const cities=st.cities;
    const products=s=>s.products.map(p=>opt(p.id,display(p),String(init.product)===String(p.id))).join('');
    return `<form data-form="request" data-kind="${html(kind)}">${select(tr('Seller','البائع'),'slug',sellers.map(s=>opt(s.slug,display(s),s.slug===selected.slug)).join(''))}${select(tr('Product','المنتج'),'product',products(selected))}${select(tr('Your city','مدينتك'),'city',cities.map(c=>opt(c,cit(c))).join(''))}${input(kind==='box'?tr('Boxes per month','عدد الصناديق شهريًا'):tr('Quantity','الكمية'),'quantity','required min="1" max="100" step="1"','number','1')}${checkbox(tr('I consent to storing this anonymous demo request on this site. No payment or message.','أوافق على حفظ الطلب التجريبي المجهول على هذا الموقع، بدون دفع أو إرسال رسالة.'))}${submit(tr('Save demo request','احفظ الطلب التجريبي'))}</form>`;
  }
  function demandGroups() {
    const rows=st.impact.byCity || st.impact.demandByCity || st.impact.demand_by_city || st.impact.cities || [];
    if (!Array.isArray(rows)) return '';
    return rows.length?`<div>${rows.map(r=>`<p class="record"><strong>${html(cit(r.city))}</strong> · ${number(r.quantity ?? r.units ?? r.total ?? r.count)} ${tr('units requested','وحدة مطلوبة')}</p>`).join('')}</div>`:empty(tr('No collective demand yet.','لا توجد طلبات جماعية بعد.'));
  }
  function requestsPage(kind) {
    const isBox = kind==='box';
    return header(isBox?tr('03 · Box','٠٣ · الصندوق'):tr('04 · Demand','٠٤ · طلبات المدن'),isBox?tr('Monthly maker box','صندوق المنتجين الشهري'):tr('Collective orders by city','طلبات جماعية حسب المدينة'),
      isBox?tr('Tell one maker how many boxes interest you each month. Requests are not subscriptions or charges.','أبلغ المنتج بعدد الصناديق المطلوبة شهريًا. الطلب مجرد اهتمام وليس اشتراكًا أو دفعة.')
      :tr('Group demand by city, so makers can decide if a local batch makes sense.','تجميع الطلبات حسب المدينة يساعد المنتج على اتخاذ قرار تخصيص دفعة للمنطقة.'))+demo()+
      `<div class="pair">${box(tr('New demo request','طلب تجريبي جديد'),requestForm(kind))}${box(tr('Your requests','طلباتك'),requestSection(st.requests.filter(r=>r.kind===kind))+(isBox?'':`<h3>${tr('Collective demand','إجمالي الطلب الجماعي')}</h3>${demandGroups()}`))}</div>`;
  }
  const sellerFields=() => input(tr('Demo email','بريد تجريبي'),'email','required maxlength="150" autocomplete="username" placeholder="seller@example.test"','email')+
    input(tr('Password','كلمة المرور'),'password','required minlength="12" maxlength="100" autocomplete="current-password"','password');
  function sellerLogin(){
    return `<div class="pair">${box(tr('Seller sign in','دخول البائع'),`<form data-form="login">${sellerFields()}${submit(tr('Sign in','سجّل الدخول'))}</form>`)}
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
      return `<article class="record"><strong>${html(c.name)}</strong> <span class="badge ${isRevoked?'declined':'accepted'}">${isRevoked?tr('Consent withdrawn','سُحبت الموافقة'):tr('Consent recorded','الموافقة مسجّلة')}</span>${contactHistory(c)}${isRevoked?'':`<details class="reveal"><summary>${tr('Edit follow-up','عدّل المتابعة')}</summary><form data-form="crm-edit" data-id="${html(c.id)}">${input(tr('Follow-up date','تاريخ المتابعة'),'followup','','date',datePart(c.followup||c.followup_date))}${textarea(tr('Note (fictional only)','ملاحظة وهمية فقط'),'note','maxlength="300"',c.note||'')}${submit(tr('Update','حدّث'),'alt small')}</form></details>${btn(tr('Withdraw consent','اسحب الموافقة'),'danger small',`data-revoke="${html(c.id)}"`) }`}</article>`;
    }).join('');
  }
  function crm(){
    const intro=header(tr('05 · CRM','٠٥ · علاقات العملاء'),tr('Seller workspace','مساحة البائع'),tr('Manage your storefront, requests, fictional contacts and follow-up. Only this seller can access its records.','أدر متجرك، طلباتك، والعملاء الوهميين ومتابعتهم. لا يصل إلى سجلاتك إلا بائع هذا المتجر.'))+demo();
    if(!st.seller) return intro+sellerLogin();
    return intro+`<div class="panel inline between"><div><strong>${html(display(st.seller))}</strong><span class="loc">${html(cit(st.seller.city))}</span></div>${btn(tr('Sign out','سجّل الخروج'),'outline','data-logout="1"')}</div><br><div class="pair">${box(tr('Add storefront product','أضف منتجًا للمتجر'),`<form data-form="product">${input(tr('Product name (English)','اسم المنتج بالإنجليزي'),'name','required maxlength="100"')}${input(tr('Product name (Arabic)','اسم المنتج بالعربي'),'arabic','required maxlength="100" lang="ar"')}${input(tr('Price (AED)','السعر بالدرهم'),'price','required min="0.01" max="100000" step="0.01"','number')}${submit(tr('Publish example product','اعرض المنتج التجريبي'))}</form>`)}${box(tr('Incoming demo requests','الطلبات التجريبية الواردة'),requestSection(st.sellerRows,true))}</div><br><div class="pair">${box(tr('New customer record','سجل عميل جديد'),`<form data-form="crm">${input(tr('Fictional display name','اسم عرض وهمي'),'name','required maxlength="70"')}${input(tr('Follow-up date','تاريخ المتابعة'),'followup','','date')}${textarea(tr('Note (no personal details)','ملاحظة بدون بيانات شخصية'),'note','maxlength="300"')}${checkbox(tr('This fictional record is approved for CRM follow-up.','هذه موافقة تسجيل ومتابعة للسجل الوهمي.'))}${submit(tr('Save contact','احفظ السجل'))}</form>`)}${box(tr('Customer consent and follow-up','موافقة العملاء ومتابعتهم'),crmContacts())}</div>`;
  }
  function marketing(){
    return header(tr('06 · Marketing','٠٦ · التسويق'),tr('Marketing assistant','مساعد التسويق'),tr('Draft a bilingual-friendly announcement to promote a local product after the festival.','جهّز مسودة إعلان لمنتج محلي بعد انتهاء المهرجان.'))+demo()+
      `<div class="pair">${box(tr('Make a draft','أنشئ مسودة'),`<p class="muted">${tr('A rules-based drafting assistant, not a generative AI service. It does not post or send messages.','مساعد صياغة يعمل بقواعد ثابتة، وليس نموذج ذكاء اصطناعي توليديًا. لا ينشر ولا يرسل رسائل.')}</p><form data-form="marketing">${input(tr('Product name','اسم المنتج'),'product','required maxlength="100"')}${select(tr('Tone','أسلوب الصياغة'),'tone',[['warm',tr('Warm','ودّي')],['professional',tr('Professional','رسمي')]].map(([k,v])=>opt(k,v)).join(''))}${select(tr('Output language','لغة المسودة'),'language',opt('en','English',st.lang==='en')+opt('ar','العربية',st.lang==='ar'))}${submit(tr('Generate draft','ولّد المسودة'))}</form>`)}${box(tr('Your draft','المسودة'),st.marketing?`<div class="result" id="marketing-text" dir="auto" tabindex="-1">${html(st.marketing)}</div><br>${btn(tr('Copy text','انسخ النص'),'alt','data-copy="1"')}`:empty(tr('Draft text will appear here.','سيظهر نص المسودة هنا.')))}</div>`;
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
    return header(tr('07 · Impact','٠٧ · الأثر'),tr('What lasts after the visit','ما يبقى بعد الزيارة'),tr('Live counts of observed demo activity. No actual revenue or verified community benefit is included.','أعداد فعلية لنشاط النسخة التجريبية، ولا تمثّل إيرادات حقيقية أو أثرًا مجتمعيًا مثبتًا.'))+demo()+
      `<div class="grid">${metrics.map(([label,n])=>`<article class="metric"><span>${html(label)}</span><b>${number(n)}</b></article>`).join('')}</div><br>`+
      box(tr('Collective demand by city','إجمالي الطلب حسب المدينة'),demandGroups());
  }
  const views={market:marketView,passport,box:()=>requestsPage('box'),demand:()=>requestsPage('demand'),crm,marketing,impact};
  function render() {
    document.documentElement.lang=st.lang;
    document.documentElement.dir=tr('ltr','rtl');
    langBtn.textContent=tr('العربية','English');
    langBtn.setAttribute('aria-label',tr('Switch to Arabic','اعرض بالإنجليزية'));
    nav.setAttribute('aria-label',tr('Primary navigation','التنقل الرئيسي'));
    document.querySelector('#footer-note').textContent=tr('Demo data only • Al Dhafra, UAE','بيانات تجريبية فقط • الظفرة، الإمارات');
    nav.innerHTML=Object.entries(names).map(([k,n])=>`<button type="button" data-view="${k}"${st.view===k?' aria-current="page"':''}>${html(title(n))}</button>`).join('');
    if(st.fatal) {
      root.innerHTML=`<div class="panel"><p class="error">${tr('Could not load ATHAR data.','تعذّر تحميل بيانات أثر.')}</p>${btn(tr('Retry','حاول مجددًا'),'','data-retry="1"')}</div>`;return;
    }
    root.innerHTML=(st.detailError?`<p class="empty error" role="alert">${html(st.detailError)}</p>`:'')+views[st.view]();
  }
  async function boot(){
    try {
      await getSession(); await getMarket(); st.fatal=false; render();
      if(st.selection) requestAnimationFrame(()=>document.querySelector('#market-stores')?.scrollIntoView({block:'start',behavior:'instant'}));
    } catch(error) { st.fatal=true; render(); flash(error.message,true); }
  }
  async function openPage(v){
    if (!views[v])return;
    st.view=v; st.detailError=''; st.openedRequest=null; render();
    if(v==='market'&&st.selection)history.replaceState({},'', '/?seller='+encodeURIComponent(st.selection));
    else if(location.search)history.replaceState({},'', '/');
    try {await viewData();} catch(err) {st.detailError=err.message;}
    render(); root.focus({preventScroll:true}); window.scrollTo(0,0);
  }
  function requestProducts(form) {
    const s=st.market.find(x=>x.slug===form.elements.slug.value);
    form.elements.product.innerHTML=(s?.products||[]).map(p=>opt(p.id, display(p))).join('');
  }
  root.addEventListener('change',ev=>{
    const el=ev.target, form=el.closest('form');
    if (form?.dataset.form==='request' && el.name==='slug')requestProducts(form);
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
      if(mode==='request'){
        await api('requests','POST',{kind:form.dataset.kind,slug:values.slug,product:values.product,city:values.city,quantity:Number(values.quantity),consent:values.consent==='yes'});
        st.openedRequest=null; await viewData(); render();
        flash(tr('Demo request saved. No real order or payment made.','حُفظ الطلب التجريبي دون طلب حقيقي أو دفع.'));
      } else if(mode==='register'||mode==='login'){
        await api('sellers/'+mode,'POST',values); await getSession(); await getMarket(); await viewData(); render();
        flash(tr('Welcome to your seller workspace.','أهلًا بك في مساحة البائع.'));
      } else if(mode==='product'){
        await api('products','POST',{name:values.name,arabic:values.arabic,price:Number(values.price)}); await getMarket();form.reset();render();
        flash(tr('Product added to the storefront.','أُضيف المنتج إلى المتجر.'));
      } else if(mode==='crm'){
        await api('crm','POST',{name:values.name,consent:values.consent==='yes',note:values.note,followup:values.followup});
        await viewData();render();flash(tr('Fictional contact saved.','حُفظ سجل العميل الوهمي.'));
      } else if(mode==='crm-edit'){
        await api('crm/'+encodeURIComponent(form.dataset.id),'PATCH',{note:values.note,followup:values.followup});
        await viewData();render();flash(tr('Follow-up updated.','حُدّثت المتابعة.'));
      } else if(mode==='marketing'){
        const data=await api('marketing','POST',values);
        st.marketing=data.text || data.draft || data.copy || data.content || '';
        render(); document.querySelector('#marketing-text')?.focus({preventScroll:true});
      }
    } catch(err) {flash(err.message,true);}
    finally {setBusy(button,false);}
  });
  root.addEventListener('click',async event=>{
    const button=event.target.closest('button');if(!button || button.disabled)return;
    const d=button.dataset;
    if(d.retry){await boot();return;}
    if(d.all){st.selection=null;st.selectedProduct=null;history.replaceState({},'','/');render();document.querySelector('#market-stores')?.scrollIntoView({block:'start'});return;}
    if(d.order){st.view='market';st.openedRequest={slug:d.order,product:d.product};render();document.querySelector('#order-form')?.scrollIntoView({block:'start'});return;}
    if(d.copy){
      try {await navigator.clipboard.writeText(st.marketing);flash(tr('Draft copied.','نُسخت المسودة.'));}
      catch {flash(tr('Select and copy the draft text manually.','حدّد نص المسودة وانسخه يدويًا.'),true);}
      return;
    }
    setBusy(button,true);
    try {
      if(d.favorite){
        const enable=!st.favorites.includes(d.favorite);
        await api('favorites','POST',{slug:d.favorite,enabled:enable}); await getSession();render();
        flash(enable?tr('Seller saved to your passport.','حُفظ البائع في جواز أثر.'):tr('Seller removed from your passport.','أُزيل البائع من جواز أثر.'));
      } else if(d.logout){
        await api('sellers/logout','POST',{}); st.contactRows=[];st.sellerRows=[];await getSession();render();flash(tr('Signed out.','تم تسجيل الخروج.'));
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
  nav.addEventListener('click',e=>{const b=e.target.closest('[data-view]');if(b)void openPage(b.dataset.view);});
  langBtn.addEventListener('click',()=>{
    st.lang=tr('ar','en');
    try{localStorage.setItem('athar-language',st.lang);}catch{}
    render();
  });
  void boot();
})();
