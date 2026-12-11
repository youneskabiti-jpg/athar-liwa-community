import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const r=f=>readFile(new URL('../public/'+f,import.meta.url),'utf8');
const [html,app]=await Promise.all(['index.html','app.js'].map(r));
const control=app.slice(app.indexOf("  if(backButton)backButton.addEventListener('click'"),app.indexOf('  if(sellerEntry)sellerEntry.addEventListener'));
test('Back sits in the header beside Refresh and receives the Arabic label',()=>{
 assert.match(html,/<header>[\s\S]*id="athar-back"[\s\S]*id="athar-refresh"[\s\S]*<\/header>/);
 assert.match(app,/backButton.textContent=tr\('Back','رجوع'\)/);
});
async function tap(o={}){
 const st={view:'crm',selection:null,openedRequest:o.order?{}:null};
 const result={rendered:0,backs:0,asked:0,scroll:null,page:null};
 const prev={view:'box',selection:'demo',selectedProduct:'a',query:'keyword',category:'honey',scroll:192};
 let click;
 runInNewContext(control,{Object,st,backStack:o.prev?[prev]:[],backPending:false,canGoBack:()=>true,
  savingForm:()=>!!o.saving,hasEdits:()=>!!o.dirty,tr:(en,ar)=>en,hasAppReferrer:()=>!!o.local,
  window:{confirm:()=>{result.asked++;return !!o.allow;},scrollTo:(_x,y)=>result.scroll=y},
  history:{back:()=>result.backs++},render:()=>result.rendered++,
  openPage:async(page,params)=>{result.page=page;assert.equal(params.remember,false);},
  backButton:{addEventListener:(event,cb)=>click=cb}});
 await click();return {result,st};
}
test('Back closes open requests, restores in-app state, uses app-only referrer and falls back to Market',async()=>{
 assert.equal((await tap({order:true})).result.rendered,1);
 const r=await tap({prev:true});assert.deepEqual([r.result.page,r.result.scroll,r.st.query,r.st.selection],['box',192,'keyword','demo']);
 assert.equal((await tap({local:true})).result.backs,1);
 assert.equal((await tap()).result.page,'market');
});
test('Back protects unsaved input and does not interrupt saving',async()=>{
 assert.equal((await tap({dirty:true})).result.page,null);
 assert.equal((await tap({dirty:true,allow:true})).result.page,'market');
 assert.equal((await tap({saving:true})).result.page,null);
});
