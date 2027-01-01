import test from 'node:test';import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';import {readFileSync} from 'node:fs';
const db=new PGlite(),a='11111111-1111-4111-8111-111111111111',u='22222222-2222-4222-8222-222222222222',v='33333333-3333-4333-8333-333333333333',sid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
await db.exec(`
create role anon;create role authenticated;create schema auth;create schema nardino_internal;grant usage on schema auth,nardino_internal to authenticated,anon;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean,created_at timestamptz default now());
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.nardino_admins(user_id uuid primary key,email text,role text default 'admin' check(role in ('admin','super_admin')));
create table public.nardino_card_player_profiles(user_id uuid primary key,username text);
create table nardino_internal.admin_bootstrap(email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('test.sid',true))$$;
create function nardino_internal.is_nardino_admin() returns boolean language sql stable security definer as $$select current_setting('test.fresh',true)='true' and exists(select 1 from public.nardino_admins where user_id=auth.uid())$$;
insert into auth.users(id,email,email_confirmed_at,deleted_at,is_anonymous) values
 ('${a}','main@example.invalid',now(),null,false),('${u}','delegate@example.invalid',now(),null,false),('${v}','candidate@example.invalid',now(),null,false),
 ('44444444-4444-4444-8444-444444444444','unconfirmed@example.invalid',null,null,false),('55555555-5555-4555-8555-555555555555','deleted@example.invalid',now(),now(),false),('66666666-6666-4666-8666-666666666666','guest@example.invalid',now(),null,true),
 ('77777777-7777-4777-8777-777777777777','othermain@example.invalid',now(),null,false),('88888888-8888-4888-8888-888888888888',null,now(),null,false);
insert into public.nardino_admins values ('${a}','main@example.invalid','super_admin'),('${u}','delegate@example.invalid','admin'),('77777777-7777-4777-8777-777777777777','othermain@example.invalid','super_admin');
insert into auth.sessions values ('${sid}','${a}',null),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','${u}',null);
`);
await db.exec(readFileSync(new URL('./admin-role-candidates.sql',import.meta.url),'utf8'));
const q=async(s,p=[])=> (await db.query(s,p)).rows;
async function identity(role,id='',fresh=false,session=''){await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false),set_config('test.fresh',$2,false),set_config('test.sid',$3,false)",[id,String(fresh),session]);await db.exec('set role '+role);}
const candidates=(s='')=>q('select public.nardino_admin_add_candidates($1) x',[s]).then(r=>r[0].x);
const grant=email=>q('select public.nardino_admin_add($1) x',[email]).then(r=>r[0].x);
const revoke=id=>q('select public.nardino_admin_revoke($1) x',[id]).then(r=>r[0].x);
const main=()=>identity('authenticated',a,true,sid);
test('candidate list fresh MAIN only; verified incomplete account included, other accounts excluded',async()=>{
 await identity('anon');await assert.rejects(candidates());
 await identity('authenticated',u,true,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');await assert.rejects(candidates());await assert.rejects(revoke(a));
 await identity('authenticated',a,false,sid);await assert.rejects(candidates());
 await identity('authenticated',a,true,'stale');await assert.rejects(candidates());
 await main();let c=await candidates();assert.equal(c.total,1);assert.equal(c.items[0].email,'candidate@example.invalid');assert.equal(c.items[0].profile_complete,false);assert.equal(c.items[0].confirmed,true);assert.equal(c.missing_email_count,1);assert.equal(c.grant_enabled,false);assert.equal((await candidates('unconfirmed')).total,0);

});
test('revoke only delegated role; Main protected, account retained, candidate reappears, audit retained',async()=>{
 await main();assert.equal(await revoke(a),false);assert.equal(await revoke('77777777-7777-4777-8777-777777777777'),false);assert.equal(await revoke(u),true);assert.equal(await revoke(u),false);
 let c=await candidates();assert.equal(c.total,2);assert.ok(c.items.find(x=>x.email==='delegate@example.invalid'));
 await identity('authenticated',u,true,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');await assert.rejects(candidates());
 await db.exec('reset role');assert.equal((await q('select count(*)::int n from auth.users where id=$1',[u]))[0].n,1);assert.equal((await q("select count(*)::int n from nardino_internal.admin_role_audit where action='revoke'"))[0].n,1);
 await db.close();
});
