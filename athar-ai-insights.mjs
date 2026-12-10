// First-party analytics for ATHAR 365. "Accepted" is a request status, not a purchase.
const DAY=86_400_000, WEEK=7*DAY, DUBAI_OFFSET=4*60*60*1000;
const REQUIRED_WEEKS=8, REQUIRED_REQUESTS=24, PUBLIC_COHORT=3;
const asIso=t=>new Date(t).toISOString();
const dubaiDay=t=>asIso(t+DUBAI_OFFSET).slice(0,10);
const goodSlug=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,89}$/.test(s);
const all=async(db,sql,...params)=>(await db.prepare(sql).bind(...params).all()).results??[];
const n=value=>Number(value??0);
const mode='observed_demo_activity';
const valid="r.consent_version IS NOT NULL AND r.status NOT IN ('withdrawn','declined')";
const actualCommerce=()=>({verifiedSales:null,verifiedRevenueAed:null,repeatPurchases:null,customerSatisfaction:null,reason:'not_measured_in_demo'});

function period(now) {
 const time=+new Date(now);
 if(!Number.isFinite(time))throw new TypeError('Invalid measurement date.');
 const local=new Date(time+DUBAI_OFFSET), midnight=Math.floor(+local/DAY)*DAY-DUBAI_OFFSET;
 const end=midnight-((local.getUTCDay()+6)%7)*DAY;
 return {time, start:end-REQUIRED_WEEKS*WEEK,end,today:dubaiDay(time)};
}
function series(rows,start) {
 const byIndex=new Map(rows.map(x=>[n(x.bucket),x]));
 return Array.from({length:REQUIRED_WEEKS},(_,i)=>{
  const r=byIndex.get(i);
  return {weekOf:dubaiDay(start+i*WEEK),requests:n(r?.requests),unitsRequested:n(r?.unitsRequested)};
 });
}
function demandForecast(weeks, firstObserved, start,end) {
 const requestCount=weeks.reduce((total,w)=>total+w.requests,0);
 // First request no later than the chosen window start substantiates full observation.
 // Having multiple active weeks prevents a one-off campaign from looking like a trend.
 const evidence={weeksRequired:REQUIRED_WEEKS,requestsRequired:REQUIRED_REQUESTS,requestsObserved:requestCount,
  activeWeeks:weeks.filter(x=>x.requests).length};
 if(!firstObserved||Date.parse(firstObserved)>start||requestCount<REQUIRED_REQUESTS||evidence.activeWeeks<4){
  return {status:'insufficient_data',estimate:null,evidence};
 }
 const recent=weeks.slice(-4).map(x=>x.requests), estimate=Math.round(recent.reduce((s,r)=>s+r,0)/4);
 return {status:'estimate',label:'demo_request_volume_not_sales',targetWeekOf:dubaiDay(end),estimate,
  recentObservedRange:{min:Math.min(...recent),max:Math.max(...recent)},method:'mean_previous_four_complete_weeks',evidence};
}
function sellerActions(actual){
 const out=[];
 if(actual.newRequests)out.push({code:'respond_to_new_requests',count:actual.newRequests,en:'Review new requests before offering a promotion.',ar:'راجع الطلبات الجديدة قبل تقديم عرض.'});
 if(actual.crmDue)out.push({code:'review_consented_followups',count:actual.crmDue,en:'Review due follow-ups and confirm current consent before contacting anyone.',ar:'راجع المتابعات المستحقة وتحقق من استمرار الموافقة قبل التواصل.'});
 if(actual.repeatRequestVisitors>=2)out.push({code:'explore_recurring_demand',en:'Test a small recurring offer. Repeat requests do not prove purchases.',ar:'جرّب عرضًا دوريًا صغيرًا. تكرار الطلبات لا يثبت حدوث شراء.'});
 if(!out.length)out.push({code:'collect_baseline',en:'Collect more requests and record fulfilment before changing prices or stock.',ar:'اجمع طلبات أكثر وسجّل تنفيذها قبل تغيير الأسعار أو المخزون.'});
 return out;
}
/** Only call with a verified session-derived seller.slug. Never accept a slug from HTTP input. */
export async function sellerInsights(db, authenticatedSellerSlug, {now=Date.now()}={}) {
 if(!goodSlug(authenticatedSellerSlug))throw new TypeError('Verified seller scope required.');
 const p=period(now), slug=authenticatedSellerSlug, asOf=asIso(p.time), begin=asIso(p.start), end=asIso(p.end);
 const [weeks,[summary],[repeat],followups,[crm],requests,products]=await Promise.all([
  all(db,`SELECT CAST((julianday(r.created)-julianday(?))/7 AS INTEGER) AS bucket,
       COUNT(*) AS requests,SUM(r.quantity) AS unitsRequested
       FROM requests r WHERE r.slug=? AND ${valid} AND r.created>=? AND r.created<?
       GROUP BY bucket`,begin,slug,begin,end),
  all(db,`SELECT MIN(r.created) firstObserved,COUNT(*) requests,
       COUNT(CASE WHEN r.status='new' THEN 1 END) newRequests,
       COUNT(CASE WHEN r.status='accepted' THEN 1 END) acceptedRequests,
       COUNT(DISTINCT r.visitor) engagedVisitors
       FROM requests r WHERE r.slug=? AND ${valid} AND r.created<=?`,slug,asOf),
  all(db,`SELECT COUNT(*) AS repeatVisitors FROM (
       SELECT r.visitor FROM requests r WHERE r.slug=? AND r.kind='order' AND r.visitor IS NOT NULL
       AND ${valid} AND r.created<=? GROUP BY r.visitor HAVING COUNT(*)>=2
       )`,slug,asOf),
  all(db,`SELECT id, followup FROM crm WHERE slug=? AND consent_version IS NOT NULL AND revoked_at IS NULL
       AND followup<>'' AND followup<=? ORDER BY followup,id LIMIT 20`,slug,p.today),
  all(db,`SELECT COUNT(*) active,
       COUNT(CASE WHEN followup<>'' AND followup<=? THEN 1 END) due
       FROM crm WHERE slug=? AND consent_version IS NOT NULL AND revoked_at IS NULL`,p.today,slug),
  all(db,`SELECT r.id, r.product, r.kind, r.status FROM requests r
       WHERE r.slug=? AND ${valid} AND r.created<=? AND r.status IN ('new','contacted')
       ORDER BY CASE r.status WHEN 'new' THEN 0 ELSE 1 END,r.created,r.id LIMIT 20`,slug,asOf),
  all(db,`SELECT r.product AS productId, COUNT(*) AS requests, SUM(r.quantity) AS unitsRequested
       FROM requests r JOIN products p ON p.id=r.product AND p.slug=r.slug
       WHERE r.slug=? AND ${valid} AND r.created<=?
       GROUP BY r.product ORDER BY requests DESC,productId LIMIT 5`,slug,asOf)
 ]);
 const weekly=series(weeks,p.start);
 const observed={requests:n(summary?.requests),newRequests:n(summary?.newRequests),acceptedRequests:n(summary?.acceptedRequests),
  engagedVisitors:n(summary?.engagedVisitors),repeatRequestVisitors:n(repeat?.repeatVisitors),
  activeConsentedContacts:n(crm?.active),crmDue:n(crm?.due)};
 return {mode,asOf,observed,weekly,verifiedCommerce:actualCommerce(),
  forecast:demandForecast(weekly,summary?.firstObserved,p.start,p.end),recommendations:sellerActions(observed),
  privateWorklist:{contacts:followups.map(row=>({id:row.id,followup:row.followup,action:'review_consent_before_followup'})),
   requests:requests.map(row=>({id:row.id,productId:row.product,kind:row.kind,status:row.status,
    action:row.status==='new'?'review_new_request':'check_contacted_request'}))},
  requestedProducts:products.map(x=>({productId:x.productId,requests:n(x.requests),unitsRequested:n(x.unitsRequested)}))};
}
/** Public aggregate only; exclude private sellers and suppress small city-demand groups. */
export async function publicInsights(db, {now=Date.now()}={}) {
 const p=period(now), asOf=asIso(p.time),begin=asIso(p.start),end=asIso(p.end);
 const [weekly,[counts],[listings],cityDemand]=await Promise.all([
  all(db,`SELECT CAST((julianday(r.created)-julianday(?))/7 AS INTEGER) AS bucket,
       COUNT(*) requests,SUM(r.quantity) unitsRequested FROM requests r JOIN sellers s ON s.slug=r.slug
       WHERE s.demo_private=0 AND ${valid} AND r.created>=? AND r.created<? GROUP BY bucket`,begin,begin,end),
  all(db,`SELECT COUNT(*) requests,
       COUNT(CASE WHEN r.kind='order' THEN 1 END) orderRequests,
       COUNT(CASE WHEN r.kind='box' THEN 1 END) boxRequests,
       COUNT(CASE WHEN r.kind='demand' THEN 1 END) demandRequests
       FROM requests r JOIN sellers s ON s.slug=r.slug WHERE s.demo_private=0 AND ${valid} AND r.created<=?`,asOf),
  all(db,`SELECT COUNT(*) sellers,
       COUNT(CASE WHEN created>=? THEN 1 END) sellersAddedDuringWindow,
       (SELECT COUNT(*) FROM products p JOIN sellers q ON q.slug=p.slug
        WHERE q.demo_private=0 AND q.created<=?) products
       FROM sellers WHERE demo_private=0 AND created<=?`,begin,asOf,asOf),
  all(db,`SELECT r.city,COUNT(*) requests,SUM(r.quantity) unitsRequested
       FROM requests r JOIN sellers s ON s.slug=r.slug
       WHERE s.demo_private=0 AND r.kind='demand' AND r.visitor IS NOT NULL AND ${valid} AND r.created<=?
       GROUP BY r.city HAVING COUNT(DISTINCT r.visitor)>=? ORDER BY requests DESC,r.city LIMIT 12`,asOf,PUBLIC_COHORT)
 ]);
 return {mode,asOf,observed:{sellers:n(listings?.sellers),products:n(listings?.products),
  sellersAddedDuringWindow:n(listings?.sellersAddedDuringWindow),requests:n(counts?.requests),orderRequests:n(counts?.orderRequests),
  boxRequests:n(counts?.boxRequests),demandRequests:n(counts?.demandRequests)},
  weekly:series(weekly,p.start),cityDemand:cityDemand.map(x=>({city:x.city,requests:n(x.requests),unitsRequested:n(x.unitsRequested)})),
  verifiedCommerce:actualCommerce(),estimates:null};
}
/** Safe model input: allowlisted aggregate facts only, never CRM data, browser tokens, city or customer IDs. */
export function modelFacts(insights) {
 const o=insights.observed??{}, f=insights.forecast;
 // Omit small seller cohorts rather than disclose an individual's pattern to any model integration.
 const cohort=n(o.engagedVisitors);
 const useSellerAggregates=!Object.hasOwn(o,'engagedVisitors')||cohort>=PUBLIC_COHORT;
 const metrics=['sellers','products','sellersAddedDuringWindow','requests','orderRequests','boxRequests','demandRequests',
  'newRequests','acceptedRequests'];
 return {source:mode,verifiedCommerce:actualCommerce(),observed:useSellerAggregates?
   Object.fromEntries(metrics.filter(k=>Number.isSafeInteger(o[k])&&o[k]>=0).map(k=>[k,o[k]])):{},
  requestEstimate:useSellerAggregates&&f?.status==='estimate'&&Number.isSafeInteger(f.estimate)?
   {estimate:f.estimate,unit:'demo requests per week',method:'mean_previous_four_complete_weeks'}:null};
}
