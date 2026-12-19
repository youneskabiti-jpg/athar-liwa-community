const translations={
 en:{market:'Market',seller:'Seller management',kicker:'Al Dhafra · Community marketplace',hero:'Take Liwa home.',intro:'Discover participating local producers. This release is a catalogue and seller-account pilot; no orders, payments, or messages are sent.',loading:'Loading…',signin:'Seller sign in',handle:'Username',password:'Password',register:'Activate seller account',inviteIntro:'Approved sellers receive a private, one-time invitation and a username from the ATHAR operator.',invite:'Invitation code',privacy:'Account privacy',privacyText:'ATHAR stores your username, a protected password verifier, your seller-account link, and limited account and session records to authenticate approved sellers and protect their accounts. Do not enter customer contact or payment details.',accept:'I have read the account privacy notice.',signedIn:'Seller account active. Catalogue publishing and commerce are not available from this screen.',logout:'Sign out',inventory:'Your inventory',grams:'g',emptyInventory:'No stock records to show.',empty:'No approved products are published yet.',failed:'Unable to complete this request. Check your details and try again.',limited:'Please wait before trying again.',signedOut:'Signed out.',catalogueUnavailable:'The catalogue could not be loaded.',rendering:'Working…'},
 ar:{market:'السوق',seller:'إدارة البائع',kicker:'الظفرة · سوق مجتمعي',hero:'خذ من ليوا أثرًا يبقى.',intro:'تعرّف إلى المنتجين المحليين المشاركين. هذه النسخة لعرض المنتجات وحسابات البائعين؛ لا ترسل طلبات أو مدفوعات أو رسائل.',loading:'جارٍ التحميل…',signin:'دخول البائع',handle:'اسم المستخدم',password:'كلمة المرور',register:'تفعيل حساب البائع',inviteIntro:'يحصل البائع المعتمد على دعوة خاصة تُستخدم مرة واحدة واسم مستخدم من مشغّل أثر.',invite:'رمز الدعوة',privacy:'خصوصية الحساب',privacyText:'يحفظ أثر اسم المستخدم وقيمة تحقق محمية لكلمة المرور وربط حسابك بالبائع وسجلات محدودة للحساب والجلسة للتحقق من البائعين المعتمدين وحماية حساباتهم. لا تدخل بيانات اتصال العملاء أو معلومات الدفع.',accept:'اطّلعت على إشعار خصوصية الحساب.',signedIn:'حساب البائع مفعّل. نشر المنتجات والطلبات غير متاحين من هذه الشاشة.',logout:'تسجيل الخروج',inventory:'مخزونك',grams:'غ',emptyInventory:'لا توجد سجلات مخزون لعرضها.',empty:'لم تُنشر منتجات معتمدة بعد.',failed:'تعذّر إكمال العملية. تحقّق من البيانات وحاول مجددًا.',limited:'انتظر قليلًا قبل المحاولة مجددًا.',signedOut:'تم تسجيل الخروج.',catalogueUnavailable:'تعذّر تحميل المنتجات.',rendering:'جارٍ التنفيذ…'}
};
const id=x=>document.getElementById(x);
let inventory=[];
let lang=localStorage.getItem('athar-main-language')==='ar'?'ar':'en',records=[],catalogueError=false,busy=false;
function showCatalogue(){
 const grid=id('catalogue');grid.replaceChildren();
 for(const item of records){
  const card=document.createElement('article');card.className='panel';
  const h=document.createElement('h3');h.textContent=lang==='ar'?item.titleAr:item.titleEn;
  const seller=document.createElement('p');seller.textContent=item.sellerName;card.append(h,seller);grid.append(card);
 }
 id('catalogue-status').textContent=catalogueError?translations[lang].catalogueUnavailable:records.length?'':translations[lang].empty;
}
function layout(){
 document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';
 id('lang').textContent=lang==='ar'?'English':'العربية';
 for(const el of document.querySelectorAll('[data-message]'))el.textContent=translations[lang][el.dataset.message];
 showCatalogue();showInventory();
}
async function api(action,data){
 const response=await fetch('/api/commerce/main/'+action,{credentials:'same-origin',cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)})});
 if(!response.ok)throw Object.assign(Error('Request failed'),{status:response.status});
 return response.json();
}
function showInventory(){
 const el=id('seller-inventory');el.replaceChildren();
 for(const item of inventory){const li=document.createElement('li');li.textContent=item.sku+' · '+new Intl.NumberFormat(lang).format(item.stockGrams)+' '+translations[lang].grams;el.append(li);}
 if(!inventory.length){const li=document.createElement('li');li.textContent=translations[lang].emptyInventory;el.append(li);}
}
async function signedIn(on){
 id('signed-in').hidden=!on;id('signed-out').hidden=on;inventory=[];showInventory();
 if(on)try{const result=await api('seller-panel');inventory=Array.isArray(result.inventory)?result.inventory:[];showInventory();}catch(error){if(error.status===401)await signedIn(false);}
}
id('lang').addEventListener('click',()=>{lang=lang==='ar'?'en':'ar';localStorage.setItem('athar-main-language',lang);layout();});
for(const key of ['login','redeem','logout'])id(key).addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;
 busy=true;id('public-status').textContent=translations[lang].rendering;
 const form=e.currentTarget,data=Object.fromEntries(new FormData(form));const button=form.querySelector('button');
 button.disabled=true;
 try{
  if(key==='redeem')data.noticeAccepted=data.noticeAccepted==='yes';
  await api(key,data);form.reset();signedIn(key!=='logout');
  id('public-status').textContent=key==='logout'?translations[lang].signedOut:'';
 }catch(error){id('public-status').textContent=translations[lang][error.status===429?'limited':'failed'];}
 finally{button.disabled=false;busy=false;}
});
layout();
api('session').then(()=>signedIn(true),()=>signedIn(false));
api('catalogue').then(result=>{records=Array.isArray(result.products)?result.products:[];},()=>{catalogueError=true;}).finally(showCatalogue);
