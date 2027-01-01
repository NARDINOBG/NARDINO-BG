import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const db=new PGlite(),a='11111111-1111-4111-8111-111111111111',u='22222222-2222-4222-8222-222222222222',sid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
await db.exec(`
create role anon;create role authenticated;create schema auth;create schema nardino_internal;
grant usage on schema auth,nardino_internal to authenticated,anon;
create table auth.users(id uuid primary key,created_at timestamptz,email_confirmed_at timestamptz,email text,is_anonymous boolean,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('test.sid',true))$$;
create function nardino_internal.is_nardino_admin() returns boolean language sql stable security definer as $$select auth.uid()='${a}' and current_setting('test.fresh',true)='true'$$;
create function nardino_internal.moderation_ref(uuid) returns text language sql stable as $$ select 'testref' $$;
create function nardino_internal.moderation_protected(uuid) returns boolean language sql stable as $$ select $1='${a}'::uuid $$;
create table public.nardino_card_player_profiles(user_id uuid primary key,username text,public_player_id text,country_code text);
create table nardino_internal.site_player_presence(user_id uuid primary key,last_seen timestamptz);
create table nardino_internal.analytics_coverage(deployment text,first_seen timestamptz);
create table nardino_internal.analytics_daily_visitors(deployment text,visit_day date);
create table nardino_internal.analytics_activity_buckets(user_id uuid,deployment text,bucket_start timestamptz,playing boolean);
create table nardino_internal.backgammon_progress_matches(user_id uuid,finished_at timestamptz);
insert into auth.users values ('${a}',now(),now(),'admin@example.invalid',false,null),('${u}',now()-interval '1 year',now(),'hidden@example.invalid',false,null);
insert into auth.sessions values ('${sid}','${a}',null);
insert into public.nardino_card_player_profiles values ('${u}','MixedCasePlayer','A1TARGET','AU');
insert into auth.users select gen_random_uuid(),now()-(n||' day')::interval,now(),'ordinary@example.invalid',false,null from generate_series(1,48)n;
insert into auth.users values ('33333333-3333-4333-8333-333333333333',now(),null,'guest@example.invalid',true,null),('44444444-4444-4444-8444-444444444444',now(),now(),'deleted@example.invalid',false,now()),('55555555-5555-4555-8555-555555555555',now(),null,'pending@example.invalid',false,null);
insert into public.nardino_card_player_profiles values ('44444444-4444-4444-8444-444444444444','MixedCasePlayerDeleted','D1DELETE','AU');
`);
await db.exec(readFileSync(new URL('./admin-account-search.sql',import.meta.url),'utf8'));
const q=async(s,p=[])=> (await db.query(s,p)).rows;
async function identity(role,id='',fresh=false,session=''){
 await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false),set_config('test.fresh',$2,false),set_config('test.sid',$3,false)",[id,String(fresh),session]);await db.exec('set role '+role);
}
const search=(s='',filter='all',offset=0,limit=40)=>q('select public.nardino_admin_analytics_account_search(p_search=>$1,p_filter=>$2,p_offset=>$3,p_limit=>$4) x',[s,filter,offset,limit]).then(r=>r[0].x);
test('search is fresh admin-only including a live auth session',async()=>{
 await identity('anon');await assert.rejects(search('mixed'));
 await identity('authenticated',u,true,sid);await assert.rejects(search('mixed'));
 await identity('authenticated',a,false,sid);await assert.rejects(search('mixed'));
 await identity('authenticated',a,true,'bad');await assert.rejects(search('mixed'));
 await identity('authenticated',a,true,sid);assert.equal((await search('mixed')).total,1);
});
test('search across pages, literal partial name or exact case-insensitive ID, masked output',async()=>{
 const first=await search();assert.equal(first.total,51);assert.equal(first.items.length,40);assert.ok(!first.items.some(x=>x.username==='MixedCasePlayer'));
 let r=await search('  mIXedcase  ');assert.equal(r.total,1);assert.equal(r.items[0].username,'MixedCasePlayer');assert.equal(r.items[0].player_id,'A1TARGET');assert.equal(r.items[0].email_masked,'h•••@example.invalid');assert.ok(!('id' in r.items[0]));
 assert.equal((await search('a1target')).total,1);assert.equal((await search('A1TAR')).total,0);assert.equal((await search('%')).total,0);assert.equal((await search('hidden@example.invalid')).total,0);
 assert.equal((await search('mixed','verified')).total,1);assert.equal((await search('mixed','unconfirmed')).total,0);assert.equal((await search('mixed','profiles')).total,1);
 assert.equal((await search('mixed','all',1)).items.length,0);await assert.rejects(search('x'.repeat(81)));
});
test('updated profile is immediately searchable; blank reset and sorting intact',async()=>{
 await db.exec('reset role');await q("update public.nardino_card_player_profiles set username='RenamedPlayer' where user_id=$1",[u]);
 await identity('authenticated',a,true,sid);assert.equal((await search('mixed')).total,0);assert.equal((await search('RENAMED')).total,1);assert.equal((await search('   ')).total,51);assert.equal((await search('','all',40)).items.at(-1).username,'RenamedPlayer');await db.close();
});
