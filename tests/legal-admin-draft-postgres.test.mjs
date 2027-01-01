import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {baseline} from '../legal-editor-model.mjs';import {nardinoDraft} from '../legal-nardino.mjs';
test('private legal draft RLS, role and optimistic revision', async()=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
 const db=new PGlite();try{
 await db.exec("create schema auth; create schema nardino_internal; create role anon; create role authenticated; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$; create function nardino_internal.is_nardino_admin() returns boolean language sql stable as $$select coalesce(current_setting('test.admin',true)='yes',false)$$;");
 await db.exec(await fs.readFile(new URL('../docs/database/legal-admin-private-drafts.sql',import.meta.url),'utf8'));
 await db.exec("set role authenticated;select set_config('test.uid','aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',false);select set_config('test.admin','no',false);");
 await assert.rejects(db.query('select public.nardino_legal_draft_read()'));
 await db.exec("select set_config('test.admin','yes',false)");
 const docs=JSON.stringify(baseline(nardinoDraft));
 const save=await db.query('select public.nardino_legal_draft_save($1,$2,$3::jsonb,$4,$5) as result',[0,'en',docs,false,'1.0']);assert.equal(save.rows[0].result.revision,1);
 const read=await db.query('select public.nardino_legal_draft_read() as result');assert.equal(read.rows[0].result.documents.length,10);
 await assert.rejects(db.query('select public.nardino_legal_draft_save($1,$2,$3::jsonb,$4,$5)',[0,'en',docs,true,'1.0']));
 await assert.rejects(db.query('select * from nardino_internal.legal_admin_draft_revisions'));
 await db.exec('reset role;set role anon'); await assert.rejects(db.query('select public.nardino_legal_draft_read()'));
 }finally{await db.close();}
});