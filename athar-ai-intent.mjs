// Small supervised bilingual model. Dataset consists of authored, fictional phrases.
// Character n-gram multinomial Naive Bayes, add-one smoothing; no remote inference/fees.
const intentTraining = {
 dates:['dates','fresh dates for guests','pitted khalas dates','dark sticky fruit','date fruit for iftar','a box of dates','soft caramel fruit','sweet date palms','تمور','أبغى تمر طري','تمر خلاص للضيافة','رطب طازج من المزرعة','بلح حلو','صندوق تمر للإفطار','تمرات مع الحليب','التمر للضيوف'],
 honey:['honey','jar of wild honey','raw honey for breakfast','honey for my tea','bee honey as a gift','floral nectar sweetener','local honeycomb','natural honey spread','عسل','أبغى عسل للشاي','عسل السدر','مرطبان عسل للفطور','شهد النحل','قرص شمع عسل','عسل طبيعي من المنتج','عسل الزهور'],
 coffee:['coffee','ground arabic coffee','coffee beans for guests','a cardamom brew','roasted coffee as a gift','spiced coffee to serve in a dallah','morning coffee beans','coffee for visitors','قهوة','قهوة عربية بالهيل','بن محمص','بن مطحون للدلة','أبي قهوة للضيوف','مشروب هيل للدلّة','قهوة عربية للضيافة','حبوب البن'],
 other:['ceramic pottery','woven basket for home','handmade soap','fresh vegetables','bakery bread','handmade craft','picture frame','lavender candle','فخار مزخرف','سلة منسوجة','صابون طبيعي','خضار طازجة','خبز للمائدة','شموع عطرية','نسيج يدوي','إطار للصور'],
 neutral:['hello hello','shop local for gifts','surprise me with a product','shopping choices','please help me shop','budget friendly gift','what do you recommend','show my favorites','ابحث عن هدية','أريد التسوق','اقترح شيئاً من السوق','ماذا تنصح','هدية ضمن الميزانية','أرني مفضلاتي','أعطني خيارات متنوعة','منتجات محلية'],
};
function intentFeatures(text){
 const normalized=String(text??'').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه');
 const set=new Set();
 for(const w of normalized.match(/\p{L}{2,}/gu)??[]){
  const word='^'+w+'$';
  for(let k=2;k<=4;k++)for(let i=0;i<=word.length-k;i++)set.add(word.slice(i,i+k));
 }
 return [...set];
}
const intentVocab=new Set(), intentWeights=Object.entries(intentTraining).map(([label,examples])=>{
 const counts=new Map();let n=0;
 for(const x of examples)for(const f of intentFeatures(x)){intentVocab.add(f);counts.set(f,(counts.get(f)??0)+1);n++;}
 return {label,counts,n};
});
export function predictAtharIntent(text){
 const features=intentFeatures(String(text??'').slice(0,280)).filter(x=>intentVocab.has(x));
 if(features.length<5)return null;
 const scores=intentWeights.map(({label,counts,n})=>({label,score:features.reduce((s,f)=>s+Math.log((1+(counts.get(f)??0))/(n+intentVocab.size)),0)})).sort((a,b)=>b.score-a.score);
 const gap=(scores[0].score-scores[1].score)/Math.sqrt(features.length);
 return gap>=0.42&&scores[0].label!=='neutral'?{category:scores[0].label,engine:'athar-bilingual-naive-bayes-v1'}:null;
}
