// Synthetic Postgres test; use npm install --no-save @electric-sql/pglite
// Run from repo root: node --test docs/database/admin-analytics-runtime.test.mjs
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const db=new PGlite();
const sql=readFileSync(new URL('./admin-analytics-proposal.sql',import.meta.url),'utf8');
const a='11111111-1111-4111-8111-111111111111',u='22222222-2222-4222-8222-222222222222',v1='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',v2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
await db.exec(`
create role anon; create role authenticated;
create schema auth; create schema nardino_internal;
grant usage on schema auth to anon,authenticated;
grant usage on schema nardino_internal to authenticated;
create table auth.users(id uuid primary key, created_at timestamptz, email_confirmed_at timestamptz, is_anonymous bool, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function nardino_internal.is_nardino_admin() returns bool language sql stable security definer as $$ select auth.uid()='${a}'::uuid and current_setting('test.password_fresh',true)='true' $$;
create table public.nardino_card_player_profiles(user_id uuid primary key,username text,public_player_id text,country_code text);
create table nardino_internal.site_player_presence(user_id uuid primary key,last_seen timestamptz);
create table nardino_internal.backgammon_progress_matches(user_id uuid,finished_at timestamptz);
insert into auth.users values ('${a}',now(),now(),false,'admin@invalid.example'),('${u}',now(),now(),false,'player@invalid.example');
insert into public.nardino_card_player_profiles values ('${u}','sample','U1SAMPLE','AU');
insert into nardino_internal.backgammon_progress_matches values ('${u}',now());
`);
await db.exec(sql);
await db.exec(readFileSync(new URL('./admin-analytics-country-hours.sql',import.meta.url),'utf8'));
await db.exec(readFileSync(new URL('./admin-analytics-accounts.sql',import.meta.url),'utf8'));
const day=(await db.query("select (now() at time zone 'Australia/Melbourne')::date::text as day")).rows[0].day;
const query=async(s,p=[])=> (await db.query(s,p)).rows;
async function identity(role,id='',fresh=false,origin='https://nardinobg.github.io'){
 await db.exec('reset role');
 await query("select set_config('request.jwt.claim.sub',$1,false),set_config('test.password_fresh',$2,false),set_config('request.headers',$3,false)",[id,String(fresh),JSON.stringify({origin})]);
 await db.exec('set role '+role);
}
const summary=(dep='test')=>query('select public.nardino_admin_analytics_summary($1::date,$1::date,$2) result',[day,dep]).then(r=>r[0].result);
const ping=(id,active=true,playing=false,dep='test')=>query('select public.nardino_analytics_ping($1,$2::uuid,true,$3,$4)',[dep,id,active,playing]);
const owner=()=>db.exec('reset role');
test('Admin is restricted to password-fresh admin and raw tables stay denied',async()=>{
 await identity('anon');await assert.rejects(summary());await assert.rejects(query('select * from nardino_internal.analytics_daily_visitors'));
 await identity('authenticated',u,true);await assert.rejects(summary());
 await identity('authenticated',a,false);await assert.rejects(summary());
 await identity('authenticated',a,true);let r=await summary();assert.equal(r.registered_accounts,2);assert.equal(r.visitors,null);assert.equal(r.collection_enabled,false);
 await assert.rejects(query('select * from nardino_internal.analytics_collection_settings'));
 const details=(await query('select public.nardino_admin_analytics_signups($1::date) x',[day]))[0].x;
 assert.equal(details.total,2);assert.ok(details.items.every(x=>x.email_masked.includes('•••')&&!('id' in x)));
 await owner();
});
test('Disabled collector cannot write; enabled test merges two devices; prod remains off',async()=>{
 await identity('authenticated',u,true);await ping(v1);await owner();
 assert.equal((await query('select count(*)::int n from nardino_internal.analytics_daily_visitors'))[0].n,0);
 await db.exec("update nardino_internal.analytics_collection_settings set enabled=true where deployment='test'");
 await identity('authenticated',u,true);await ping(v1,true,false);await ping(v2,true,true);await owner();
 const bucket=(await query('select count(*)::int n,bool_or(playing) playing from nardino_internal.analytics_activity_buckets'))[0];assert.equal(bucket.n,1);assert.equal(bucket.playing,true);
 await identity('anon','','false','https://nardino.games');await ping(v1,false,false,'production');await owner();
 assert.equal((await query("select count(*)::int n from nardino_internal.analytics_daily_visitors where deployment='production'"))[0].n,0);
 await identity('authenticated',a,true);const r=await summary();assert.equal(r.visitors,2);assert.equal(r.active_players,1);assert.equal(r.active_seconds,30);assert.equal(r.playing_seconds,30);assert.equal((await summary('production')).visitors,null);
 await owner();
});
test('Country-hour report is admin-only, uses profile-selected country, distinct accounts and daily drilldown',async()=>{
 const call=(country='ALL',hour=null)=>query('select public.nardino_admin_analytics_country_hours($1::date,$1::date,$2,$3,$4,$5) x',[day,'test','Australia/Melbourne',country,hour]).then(r=>r[0].x);
 await identity('anon');await assert.rejects(call());
 await identity('authenticated',u,true);await assert.rejects(call());
 await identity('authenticated',a,false);await assert.rejects(call());
 await identity('authenticated',a,true);let r=await call();
 assert.equal(r.measured,true);assert.deepEqual(r.countries,[{country:'AU',accounts:1}]);
 const measured=r.hours.find(h=>h.accounts!==null);assert.equal(measured.accounts,1);assert.equal(measured.active_seconds,30);
 const drill=await call('AU',measured.hour);assert.equal(drill.days[0].accounts,1);assert.equal(drill.days[0].playing_seconds,30);
 assert.equal((await call('IR')).measured,false);
 await owner();
});
test('Account KPI list is admin-only, paginated, filters guests and masks fields',async()=>{
 const list=(filter='all',offset=0,limit=40)=>query('select public.nardino_admin_analytics_accounts($1,$2,$3) x',[filter,offset,limit]).then(r=>r[0].x);
 const guest='33333333-3333-4333-8333-333333333333',pending='44444444-4444-4444-8444-444444444444';
 await db.exec(`insert into auth.users values ('${guest}',now(),null,true,null),('${pending}',now(),null,false,'pending@invalid.example')`);
 await identity('anon');await assert.rejects(list());
 await identity('authenticated',u,true);await assert.rejects(list());
 await identity('authenticated',a,false);await assert.rejects(list());
 await identity('authenticated',a,true);const all=await list();
 assert.equal(all.total,3);assert.equal(all.guest_auth_count,1);assert.equal(all.items.length,3);
 assert.ok(all.items.every(x=>!('id' in x)&&!('email' in x)&&!('password' in x)&&x.email_masked.includes('•••')));
 const page1=await list('all',0,1),page2=await list('all',1,1);assert.equal(page1.total,3);assert.notEqual(page1.items[0].email_masked,page2.items[0].email_masked);
 assert.equal((await list('verified')).total,2);assert.equal((await list('profiles')).total,1);assert.equal((await list('unconfirmed')).total,1);
 const totals=await list('all',0,0);assert.equal(totals.total,3);assert.deepEqual(totals.items,[]);
 await assert.rejects(list('guest'));await assert.rejects(list('all',0,101));
 await owner();await db.exec(`delete from auth.users where id in ('${guest}','${pending}')`);
});
test('Global rate ceiling and retention job remove only old telemetry',async()=>{
 await db.exec("update nardino_internal.analytics_collection_settings set rate_minute=date_trunc('minute',now()),rate_count=600 where deployment='test'");
 await identity('anon');await ping('cccccccc-cccc-4ccc-8ccc-cccccccccccc',false);await owner();
 assert.equal((await query("select count(*)::int n from nardino_internal.analytics_daily_visitors where visitor_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'"))[0].n,0);
 await db.exec(`insert into nardino_internal.analytics_daily_visitors(deployment,visit_day,visitor_id,first_seen,last_seen) values('test',current_date-100,'${v1}',now()-interval '100 days',now()-interval '100 days'); select nardino_internal.analytics_purge_expired();`);
 assert.equal((await query("select count(*)::int n from nardino_internal.analytics_daily_visitors where visit_day<current_date-95"))[0].n,0);
 assert.equal((await query("select count(*)::int n from auth.users"))[0].n,2);
 await db.close();
});
