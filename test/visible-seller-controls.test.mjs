import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const read=f=>readFile(new URL('../public/'+f,import.meta.url),'utf8');
const [html,js,css]=await Promise.all(['index.html','app.js','styles.css'].map(read));
test('seller management and refresh are visible header controls with a direct URL',()=>{
 assert.match(html,/<header>[\s\S]*id="seller-entry"[^>]*href="\/\?view=crm"[\s\S]*id="athar-refresh"[\s\S]*<\/header>/);
 assert.match(js,/includes\(qs.get\('view'\)\)/);
 assert.match(js,/if\(st.view!=='market'\)await viewData\(\)/);
 assert.match(css,/grid-template-areas:"logo" "lang" "nav"/);
 assert.match(js,/Seller management','إدارة البائعين'/);
});
const start=js.indexOf('  const editedForms=new WeakSet'); 
const end=js.indexOf("  if(backButton)backButton.addEventListener('click'",start);
const refresh=js.slice(start,end);
test('refresh blocks saves and protects unsaved form data',()=>{
 for(const [busy,dirty,allow,reloads,prompt] of [[false,false,false,1,0],[false,true,false,0,1],[false,true,true,1,1],[true,true,true,0,0]]){
  const f={},listeners={},button={};let got=0,asked=0;
  runInNewContext(refresh,{tr:(en,ar)=>en,root:{
   addEventListener:(kind,fn)=>listeners[kind]=fn,querySelector:()=>busy?button:null,querySelectorAll:()=>[f]
  },refreshButton:{addEventListener:(kind,fn)=>listeners[kind]=fn},
  window:{location:{reload:()=>got++},confirm:()=>{asked++;return allow;}}});
  if(dirty)listeners.input({target:{closest:()=>f}});
  listeners.click();
  assert.deepEqual([got,asked],[reloads,prompt]);
 }
});
