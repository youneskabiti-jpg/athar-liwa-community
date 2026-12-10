import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
export async function createD1(){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 const dir = new URL('../drizzle/',import.meta.url);
 for(const f of (await readdir(dir)).filter(x=>x.endsWith('.sql')).sort()) db.exec(await readFile(new URL(f,dir),'utf8'));
 const wrap=(sql,args=[])=>({
  bind:(...values)=>wrap(sql,values),
  first:async column=>{const a=db.prepare(sql).get(...args);return a?(column===undefined?a:a[column]):null},
  all:async()=>({success:true,results:db.prepare(sql).all(...args),meta:{}}),
  run:async()=>{const r=db.prepare(sql).run(...args);return {success:true,meta:{changes:r.changes,last_row_id:r.lastInsertRowid},results:[]}},
  raw:async()=>db.prepare(sql).all(...args).map(Object.values)
 });
 return {close:()=>db.close(),prepare:wrap,async batch(xs){db.exec('BEGIN');try{const out=[];for(const x of xs)out.push(await x.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
}
