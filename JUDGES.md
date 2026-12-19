# ATHAR 365 | Tatweer Community Track

**One visit. Lasting impact.** A storefront QR brings visitors back to the local makers they met in Liwa; the seller workspace helps makers manage products, repeat interest and consented follow-up after the festival.

[Open the working demo](https://athar-365-production.up.railway.app/) · [Open the public sample QR destination](https://athar-365-production.up.railway.app/?seller=oasis-dates) · [Try the seller workspace](https://athar-365-production.up.railway.app/?view=crm)

## What to try
1. Open Oasis Dates, expand **Share store by QR**, and save the seller. Reopen the storefront from **Passport**.
2. Try a repeat-purchase request, a monthly box estimate or the Dubai group-demand example. Examples fill forms without submitting. Turn on consent only if you wish to save a fictional request.
3. In **Seller CRM**, select **Try seller demo**. Add a fictional product, inspect the seeded repeat request, and select **Accept**. The private workspace is separate: do not expect the public sample catalog or your own visitor request to appear in its seeded inbox.
4. Try **Marketing templates** for Arabic/English drafts, **ATHAR AI** for catalog matching, and **Impact** for demo activity. Nothing is sent externally.

## Data flow and structure
```text
Public storefront QR → seller profile → catalog (seller → products)
Visitor session → Passport (saved seller) or consented demo request
Demo request → seller + product + city + quantity + status
Private seller demo session → own listings and contacts → follow-up / seeded request decision
Public Impact → aggregate public demo activity, excluding private seller exercises
Browser UI → Node API on Railway → SQLite volume
```

## Technical notes
At the [deployed source revision](https://github.com/youneskabiti-jpg/athar-liwa-community/tree/6de73bd2352bb33f600411b53547193ddc876f95), use Node 24: `npm ci --ignore-scripts`, `npm test`, then `npm run dev` for a disposable browser demo with in-memory SQLite. The hosted [Railway Dockerfile](https://github.com/youneskabiti-jpg/athar-liwa-community/blob/6de73bd2352bb33f600411b53547193ddc876f95/railway/Dockerfile) runs the separate persistent adapter. [ATHAR AI implementation and limits](https://github.com/youneskabiti-jpg/athar-liwa-community/blob/6de73bd2352bb33f600411b53547193ddc876f95/ATHAR-AI.md).

## What is new, and what is real
The QR links to a maker, not just a festival landing page. Passport gives visitors a way back, and city-based requests let makers see repeat interest. The web demo, QR, request forms, private CRM and listing save all work, but seller identities, illustrations and sample requests are fictional; an accepted sample is not a purchase. No real payment, order, message, delivery or revenue is claimed. The local marketing template does not need a generative model.

[Open the full-size walkthrough](docs/judges/walkthrough.webp)

![ATHAR 365: storefront QR and CRM first, then the visitor and seller workflows](docs/judges/walkthrough.webp)

---

## الشرح بالعربية

أثر 365 يساعد زائر ليوا على العودة إلى المنتج المحلي بعد انتهاء المهرجان. يمسح الزائر رمز QR الخاص بالمتجر، يحفظ البائع في «جواز أثر»، ثم يعود إليه لطلب شراء متكرر أو إبداء الاهتمام بصندوق شهري أو طلب جماعي حسب المدينة. في المقابل، تعرض لوحة البائع منتجاته وطلباته ومتابعات العملاء المصرّح بها.

للتجربة: افتح السوق، امسح رمز متجر الواحة، واحفظه ثم افتح «جواز أثر». جرّب نموذج دبي، وبعدها افتح لوحة البائع التجريبية، أضف منتجًا وهميًا وراجع طلبًا جاهزًا. يعمل الموقع وتُحفظ البيانات التجريبية، لكن مساحة البائع الخاصة منفصلة عن السوق العام، والطلبات ليست عمليات شراء ولا تُرسل رسائل ولا تُخصم مبالغ. طريقة تشغيل النسخة المحلية ومخطط البيانات مبيّنان أعلاه.
