import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {PGlite} from '@electric-sql/pglite';
test('admin changes signal only the affected user, revoke keeps player and own signal visible',async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema nardino_internal;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.actor',true),'')::uuid$$;create table public.nardino_admins(user_id uuid primary key references auth.users(id),role text);create table nardino_internal.admin_section_permissions(user_id uuid references public.nardino_admins(user_id) on delete cascade,section text,primary key(user_id,section));create publication supabase_realtime;`);
 const a='11111111-1111-1111-1111-111111111111',b='22222222-2222-2222-2222-222222222222';
 await db.exec(`insert into auth.users values('${a}'),('${b}');insert into public.nardino_admins values('${a}','super_admin');`);
 await db.exec(readFileSync(new URL('./admin-access-revocation-790.sql',import.meta.url),'utf8'));
 await db.exec(`insert into public.nardino_admins values('${b}','admin');insert into nardino_internal.admin_section_permissions values('${b}','messages');`);
 assert.equal(Number((await db.query('select revision from public.nardino_admin_access_signals where user_id=$1',[b])).rows[0].revision),2);
 await db.exec(`delete from public.nardino_admins where user_id='${b}';`);
 assert.equal(Number((await db.query('select revision from public.nardino_admin_access_signals where user_id=$1',[b])).rows[0].revision),4);
 assert.equal((await db.query('select id from auth.users where id=$1',[b])).rows.length,1);
 await db.exec(`set request.actor='${b}';set role authenticated;`);
 assert.equal((await db.query('select * from public.nardino_admin_access_signals')).rows.length,1);
 await assert.rejects(db.exec(`update public.nardino_admin_access_signals set revision=99`));
 await db.exec(`reset role;set request.actor='${a}';set role authenticated;`);
 assert.equal((await db.query('select * from public.nardino_admin_access_signals')).rows.length,0);
 await db.exec('reset role;set role anon');await assert.rejects(db.query('select * from public.nardino_admin_access_signals'));await db.close();
});
