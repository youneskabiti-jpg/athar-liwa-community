import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {lstatSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

function applyMigrations(db,folder){
 const files=readdirSync(folder).filter(f=>/^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
 if(!files.length)throw Error('No packaged migrations found.');
 db.exec('CREATE TABLE IF NOT EXISTS athar_railway_migrations (name TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_utc TEXT NOT NULL)');
 const existing=db.prepare('SELECT name,sha256 FROM athar_railway_migrations ORDER BY name').all();
 if(existing.some((r,i)=>files[i]!==r.name))throw Error('Railway SQLite migration sequence does not match packaged schema.');
 for(const f of files){
  const source=readFileSync(join(folder,f),'utf8');
  const checksum=createHash('sha256').update(source).digest('hex');
  db.exec('BEGIN IMMEDIATE');
  try{
   const old=db.prepare('SELECT sha256 FROM athar_railway_migrations WHERE name=?').get(f);
   if(old && old.sha256!==checksum)throw Error('Railway SQLite migration checksum changed.');
   if(!old){
    for(const statement of source.split(/^\s*--> statement-breakpoint\s*$/m)) {
     if(statement.trim())db.exec(statement);
    }
    db.prepare('INSERT INTO athar_railway_migrations(name,sha256,applied_utc) VALUES(?,?,?)').run(f,checksum,new Date().toISOString());
   }
   if(db.prepare('PRAGMA foreign_key_check').get())throw Error('Railway SQLite migration violated foreign keys.');
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
}
export function openDb(path,migrations,{nativeOnly=false}={}){
 try{if(!lstatSync(path).isFile())throw Error('SQLite database path must be a regular file.');}
 catch(e){if(e.code!=='ENOENT')throw e;}
 const db=new DatabaseSync(path);
 try{
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  applyMigrations(db,migrations);
 }catch(e){db.close();throw e;}
 if(nativeOnly)return db;
 const runners=new WeakMap();
 const wrap=(sql,args=[])=>{
  const run=()=>{
   const r=db.prepare(sql).run(...args);
   return {success:true,meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)},results:[]};
  };
  const api={
   bind:(...values)=>wrap(sql,values),
   first:async column=>{const row=db.prepare(sql).get(...args);return row?(column===undefined?row:(row[column]??null)):null;},
   run:async()=>run(),
   all:async()=>({success:true,meta:{},results:db.prepare(sql).all(...args)})
  };
  runners.set(api,run);return api;
 };
 return {
  prepare:wrap,
  async batch(statements){
   db.exec('BEGIN IMMEDIATE');
   try{
    const results=statements.map(x=>{
     const run=runners.get(x);
     if(!run)throw Error('Invalid SQLite statement binding.');
     return run();
    });
    db.exec('COMMIT');return results;
   }catch(e){db.exec('ROLLBACK');throw e;}
  },
  close(){db.close();}
 };
}
