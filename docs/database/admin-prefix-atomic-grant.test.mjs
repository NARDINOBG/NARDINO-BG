import {PGlite} from '@electric-sql/pglite';import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const db=new PGlite(),main='11111111-1111-4111-8111-111111111111',ordinary='22222222-2222-4222-8222-222222222222',target='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444',sid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',oid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',tid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
await db.exec(`
create role anon;create role authenticated;create schema auth;create schema nardino_internal;grant usage on schema auth,nardino_internal to authenticated,anon;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean,created_at timestamptz default now());create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.nardino_admins(user_id uuid primary key,email text,role text default 'admin' check(role in ('admin','super_admin')));create table public.admin_users(user_id uuid);
create table public.nardino_card_player_profiles(user_id uuid primary key,username text,public_player_id text,country_code text);create table nardino_internal.admin_bootstrap(email text);
create table nardino_internal.tournament_permissions(user_id uuid,schedule boolean,results boolean);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('test.sid',true))$$;
create function nardino_internal.is_nardino_admin() returns boolean language sql stable security definer as $$select current_setting('test.fresh',true)='true' and exists(select 1 from public.nardino_admins where user_id=auth.uid())$$;
insert into auth.users(id,email,email_confirmed_at,is_anonymous) values ('${main}','main@invalid.example',now(),false),('${ordinary}','ordinary@invalid.example',now(),false),('${target}','candidate@invalid.example',now(),false),('${other}','other@invalid.example',now(),false);
insert into auth.sessions values ('${sid}','${main}',null),('${oid}','${ordinary}',null),('${tid}','${target}',null);
insert into public.nardino_admins values ('${main}','main@invalid.example','super_admin'),('${ordinary}','ordinary@invalid.example','admin');insert into public.admin_users values ('${ordinary}');
create table public.nardino_feedback(user_id uuid);create table public.nardino_support_messages(user_id uuid);
create table public.nardino_chess_tournaments(id int);create table public.nardino_academy_notes(page text primary key,note text not null check(char_length(note)<=12000));
create table public.nardino_news(id uuid primary key,title_en text not null check(length(title_en)<=140),title_fa text not null check(length(title_fa)<=140),body_en text not null check(length(body_en)<=3000),body_fa text not null check(length(body_fa)<=3000),category text,published bool,created_by uuid,created_at timestamptz default now(),location text,starts_at timestamptz);
create role service_role;
create function nardino_internal.confirmed_card_email() returns boolean language sql stable as $$select true$$;
create function nardino_internal.moderation_scope(text) returns boolean language sql stable as $$select true$$;
create function nardino_internal.moderation_super_admin() returns boolean language sql stable as $$select auth.uid()='${main}'$$;
create table nardino_internal.tournament_preview_items(id uuid primary key default gen_random_uuid(),preset text,title text,starts_at timestamptz,ends_at timestamptz,registration_opens_at timestamptz,registration_closes_at timestamptz,revision int default 1,updated_at timestamptz default now());
insert into public.nardino_feedback values ('${ordinary}'),('${other}');insert into public.nardino_support_messages values ('${other}');
alter table public.nardino_admins enable row level security;alter table public.nardino_feedback enable row level security;alter table public.nardino_support_messages enable row level security;
alter table public.nardino_chess_tournaments enable row level security;alter table public.nardino_academy_notes enable row level security;alter table public.nardino_news enable row level security;
grant select on public.nardino_admins,public.nardino_feedback,public.nardino_support_messages to authenticated;
create policy admins_read on public.nardino_admins for select to authenticated using(true);create policy feedback_read on public.nardino_feedback for select to authenticated using(true);create policy support_admin_read on public.nardino_support_messages for select to authenticated using(true);
create policy chess_tournaments_admin_create on public.nardino_chess_tournaments for insert to authenticated with check(true);create policy chess_tournaments_admin_update on public.nardino_chess_tournaments for update to authenticated using(true);
create policy academy_insert on public.nardino_academy_notes for insert to authenticated with check(true);create policy academy_update on public.nardino_academy_notes for update to authenticated using(true);
create policy "Admins manage NARDINO news" on public.nardino_news for all to authenticated using(true);
create table nardino_internal.account_moderation_actions("request_id" uuid,"actor_id" uuid,"target_id" uuid,"action" text,"reason" text,"status" text,"created_at" timestamp with time zone,"finished_at" timestamp with time zone);
create table nardino_internal.legal_admin_draft_revisions("revision" bigint,"actor" uuid,"policy_version" text,"source_locale" text,"documents" jsonb,"status" text,"created_at" timestamp with time zone);
create table nardino_internal.nardino_menu_publication("singleton" boolean,"draft" jsonb,"published" jsonb,"draft_pending" jsonb,"draft_revision" bigint,"published_revision" bigint,"draft_by" uuid,"published_by" uuid,"draft_at" timestamp with time zone,"published_at" timestamp with time zone);
create table nardino_internal.nardino_menu_translation_results("request_id" uuid,"result" jsonb);
create table nardino_internal.shop_copy_manifest("anchor" text,"revision" uuid,"blocks" jsonb);
create table nardino_internal.tournament_paid_drafts("id" uuid,"title" text,"entry_cents" integer,"commission_percent" integer,"first_percent" integer,"second_percent" integer,"updated_at" timestamp with time zone);
create table nardino_internal.analytics_activity_buckets("deployment" text,"user_id" uuid,"bucket_start" timestamp with time zone,"playing" boolean);
create table nardino_internal.analytics_collection_settings("deployment" text,"enabled" boolean,"rate_minute" timestamp with time zone,"rate_count" integer);
create table nardino_internal.analytics_coverage("deployment" text,"first_seen" timestamp with time zone);
create table nardino_internal.analytics_daily_visitors("deployment" text,"visit_day" date,"visitor_id" uuid,"first_seen" timestamp with time zone,"last_seen" timestamp with time zone,"last_page_view" timestamp with time zone,"page_views" integer);
create table nardino_internal.backgammon_progress_matches("user_id" uuid,"kind" text,"match_id" uuid,"mode" text,"won" boolean,"score_for" integer,"score_against" integer,"ranked" boolean,"difficulty" text,"target" integer,"cube_enabled" boolean,"finished_at" timestamp with time zone,"xp" smallint);
create table nardino_internal.site_player_presence("user_id" uuid,"last_seen" timestamp with time zone);
create function nardino_internal.shop_copy_valid_anchor(a text) returns boolean language sql immutable set search_path='' as $$ select a=any(array['hero','collection','category-boards','category-gifts','category-dice','category-extras','product-persian','product-international','product-leather','product-gift-single','product-gift-pair','product-gift-loose','product-precision','product-kit']) $$;
create function nardino_internal.moderation_ref(uuid) returns text language sql stable as $$ select 'opaque-synthetic-ref' $$;
create function nardino_internal.moderation_protected(uuid) returns boolean language sql stable as $$select false$$;
create table nardino_internal.tournament_program("key" text,"title" text,"weekday" integer,"start_time" time without time zone,"days" integer,"end_time" time without time zone,"enabled" boolean);
`);
for(const f of ['academy-atomic-translation.sql','academy-note-title-upgrade.sql','academy-news-translation-upgrade.sql','academy-news-management-upgrade.sql','academy-visual-articles.sql','academy-visual-learning.sql','academy-test-isolation.sql'])await db.exec(readFileSync(new URL('./'+f,import.meta.url),'utf8'));
await db.exec(readFileSync(new URL('./admin-role-candidates.sql',import.meta.url),'utf8'));
// PGlite schema stub: compile every actual SQL migration definition with body checking off.
// Scope helpers, role management, RLS and tournament guards below execute real bodies;
// full gameplay/CMS fixture execution remains a separate mandatory staging gate.
await db.exec('set check_function_bodies=off');
await db.exec(readFileSync(new URL('./admin-granular-permissions.sql',import.meta.url),'utf8'));
await db.exec('set check_function_bodies=on');
await db.exec(readFileSync(new URL('./admin-prefix-atomic-grant.sql',import.meta.url),'utf8'));
const q=async(s,p=[])=> (await db.query(s,p)).rows;
async function ident(id,session,fresh=true){await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false),set_config('test.sid',$2,false),set_config('test.fresh',$3,false),set_config('request.headers',$4,false)",[id,session,String(fresh),JSON.stringify({origin:'https://nardinobg.github.io'})]);await db.exec('set role authenticated');}
const m=()=>ident(main,sid),o=()=>ident(ordinary,oid);
const allow=scope=>q('select nardino_internal.admin_scope_allowed($1) x',[scope]).then(r=>r[0].x);
const toggle=(id,scope,flag)=>q('select public.nardino_admin_permission_set($1,$2,$3) x',[id,scope,flag]).then(r=>r[0].x);
test('prepared but disabled preserves existing ordinary access; new UI grant gated; legacy access preserved',async()=>{
 await o();assert.equal(await allow('analytics'),true);await assert.rejects(toggle(ordinary,'analytics',true));
 await m();assert.equal(await toggle(ordinary,'analytics',true),false);
 await assert.rejects(q("select public.nardino_admin_add_with_permissions('candidate@invalid.example',array['messages'],true)"),error=>error.code==='42501');
 await db.exec('reset role');await db.exec('update nardino_internal.admin_role_config set granular_enforcement_ready=true');
});
test('activation deny default, Main implicit full, ordinary section isolated, fresh auth',async()=>{
 await m();assert.equal(await allow('account_moderation'),true);assert.equal(await allow('analytics'),true);
 await assert.rejects(toggle(main,'messages',true));await assert.rejects(toggle(ordinary,'administrators',true));
 await o();assert.equal(await allow('analytics'),false);assert.equal(await allow('messages'),false);
 assert.equal((await q('select * from public.nardino_admins')).length,0);
 assert.equal((await q('select * from public.nardino_support_messages')).length,0);
 assert.equal((await q('select * from public.nardino_feedback')).length,1);
 await m();assert.equal(await toggle(ordinary,'analytics',true),true);
 await o();assert.equal(await allow('analytics'),true);assert.equal(await allow('messages'),false);assert.equal(await allow('account_moderation'),false);
 await ident(ordinary,oid,false);assert.equal(await allow('analytics'),false);
});
test('messages and tournament scope, revoke takes effect, no implicit legacy tournament bypass',async()=>{
 await m();await toggle(ordinary,'messages',true);await toggle(ordinary,'tournament',true);
 await o();assert.equal((await q('select * from public.nardino_support_messages')).length,1);
 assert.equal((await q('select public.nardino_tournament_is_admin() x'))[0].x,false);assert.equal((await q('select nardino_internal.program_allowed(\'schedule\') x'))[0].x,false);assert.equal((await q('select public.nardino_tournament_preview_access() x'))[0].x,true);const p=(await q("select public.nardino_tournament_preview_publish(null,null,'saturday','Synthetic preview',now()+interval '10 days',now()+interval '11 days') x"))[0].x;assert.ok(p);
 await m();await toggle(ordinary,'messages',false);await toggle(ordinary,'tournament',false);
 await o();assert.equal((await q('select * from public.nardino_support_messages')).length,0);assert.equal((await q('select public.nardino_tournament_is_admin() x'))[0].x,false);assert.equal((await q('select public.nardino_tournament_preview_access() x'))[0].x,false);
});
test('new grant has no privileges, role revoke cascades scope grants, retains user',async()=>{
 await m();assert.equal((await q("select public.nardino_admin_add('candidate@invalid.example') x"))[0].x,true);
 await ident(target,tid);assert.equal(await allow('analytics'),false);
 await m();await toggle(target,'legal',true);await ident(target,tid);assert.equal(await allow('legal'),true);assert.equal(await allow('news'),false);
 await m();assert.equal((await q('select public.nardino_admin_revoke($1) x',[target]))[0].x,true);
 await ident(target,tid);assert.equal(await allow('legal'),false);
 await db.exec('reset role');assert.equal((await q('select count(*)::int n from nardino_internal.admin_section_permissions where user_id=$1',[target]))[0].n,0);assert.equal((await q('select count(*)::int n from auth.users where id=$1',[target]))[0].n,1);
});

test('actual scoped endpoints deny an ordinary admin without assigned scope (SQLSTATE 42501)',async()=>{
 await m();await toggle(ordinary,'analytics',false);await o();
 const denied=[
 "select nardino_internal.admin_analytics_accounts('all',0,0,'test',null,null)",
 "select nardino_internal.admin_analytics_account_search('all',0,0,'test',null,null,'test')",
 "select nardino_internal.admin_analytics_summary(null,null,'test')",
 "select nardino_internal.admin_analytics_signups(current_date,0,0,'test',null,null)",
 "select nardino_internal.admin_analytics_country_hours(null,null,'test','UTC','ALL',null)",
 "select public.nardino_articles_admin_get()",
 "select public.nardino_articles_reserve(null,null,null)",
 "select public.nardino_learning_admin_get('international')",
 "select public.nardino_learning_reserve('international',null,null,null)",
 "select public.nardino_legal_draft_read()",
 "select public.nardino_legal_draft_save(null,'en',null,false,'1')",
 "select public.nardino_news_manage_list(0,40)",
 "select public.nardino_news_edit_reserve(null,null,null,'a','b','en')",
 "select public.nardino_news_set_published(null,null,true)",
 "select public.nardino_note_publish_reserve_v2(null,'news:backgammon','hello','title','en')",
 "select public.nardino_shop_copy_admin('shop')",
 "select public.nardino_shop_copy_reserve(null,'shop',null,null)",
 "select nardino_internal.nardino_menu_assert_admin()",
 "select public.nardino_menu_translation_reserve(null,null)",
 "select public.nardino_moderation_notice(null,null,'title','message',true)",
 "select nardino_internal.send_account_notice('x@invalid.example','title','message')",
 "select public.nardino_note_probe_reserve(null)",
 "select public.nardino_note_publish_reserve(null,'articles:backgammon','hello','en')",
 "select public.nardino_note_source('articles:backgammon')",
 "select public.nardino_stage_event_create('x','x','x','x','x',now(),false)"
 ];
 // Owner-role direct internal invocation is fixture-only for those helpers whose real
 // public wrappers are tracked separately. All authenticated endpoint outcomes use
 // the real replaced function definitions, not fake guard results.
 for(const statement of denied)await assert.rejects(q(statement),error=>error.code==='42501',statement);
 assert.equal((await q('select public.nardino_note_translation_status() x'))[0].x,false);
 assert.equal((await q('select public.nardino_chess_admin_v301() x'))[0].x,false);
});
test('positive isolated Articles, Learning and News endpoint reads; service publication revocation',async()=>{
 await m();await toggle(ordinary,'articles',true);await toggle(ordinary,'learning',true);await toggle(ordinary,'news',true);
 await o();assert.equal((await q('select public.nardino_articles_admin_get() x'))[0].x,null);
 assert.equal((await q("select public.nardino_learning_admin_get('international') x"))[0].x,null);
 assert.equal((await q('select public.nardino_news_manage_list(0,40) x'))[0].x.total,0);
 const request='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 const draft=[{id:'synthetic1',kind:'new',title1:'Synthetic test',title2:'',sections:[{type:'p',text:'Example only'}],hidden:false}];
 // actual reserve schema validates the draft; use a fixture job and manifest to exercise
 // service-role recheck exactly at commit without contacting translation provider.
 await db.exec('reset role');
 await q("insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars,deployment) values($1,'articles:backgammon:visual',$2,'[]',0,'test')",[request,ordinary]);
 await q("insert into nardino_internal.article_publication_jobs(request_id,page,base_revision,draft) values($1,'backgammon',null,'[]'::jsonb)",[request]);
 await m();await toggle(ordinary,'articles',false);
 await db.exec('reset role');
 await assert.rejects(q("select public.nardino_articles_commit($1,'[]'::jsonb)",[request]),error=>error.code==='22023');
 assert.equal((await q('select count(*)::int n from public.nardino_articles_publication_stage'))[0].n,0);
 await m();await toggle(ordinary,'articles',true);
 await db.exec('reset role');
 assert.equal((await q("select public.nardino_articles_commit($1,'[]'::jsonb) x",[request]))[0].x,true);
 });

test('positive actual Analytics, Legal, Shop and Menus reads for exactly assigned scopes',async()=>{
 await m();for(const scope of ['analytics','legal','shop','menus'])await toggle(ordinary,scope,true);
 await db.exec('reset role');await db.exec("insert into auth.users(id,email,email_confirmed_at,is_anonymous) values ('55555555-5555-4555-8555-555555555555','pending@invalid.example',null,false)");
 await o();
 const summary=(await q("select nardino_internal.admin_analytics_summary((now() at time zone 'Australia/Melbourne')::date,(now() at time zone 'Australia/Melbourne')::date,'test') x"))[0].x;
 assert.equal(summary.registered_accounts,4);assert.equal(summary.all_signup_records,5);assert.equal(summary.days[0].signups,4);assert.equal(summary.days[0].all_signup_records,5);
 const roster=(await q("select nardino_internal.admin_analytics_accounts('verified',0,40,'test',null,null) x"))[0].x;assert.equal(roster.total,4);assert.ok(roster.items.every(x=>!('id' in x)&&!('email' in x)&&x.confirmed));
 const day=(await q("select nardino_internal.admin_analytics_signups((now() at time zone 'Australia/Melbourne')::date,0,40,'test',null,null) x"))[0].x;assert.equal(day.total,4);assert.ok(day.items.every(x=>x.confirmed));
 assert.equal((await q('select public.nardino_legal_draft_read() x'))[0].x,null);
 assert.deepEqual((await q("select public.nardino_shop_copy_admin('hero') x"))[0].x.blocks,[]);
 await q('select nardino_internal.nardino_menu_assert_admin()');
 const cap=(await q('select public.nardino_moderation_capabilities() x'))[0].x;assert.equal(cap.can_moderate,false);assert.equal(cap.notice_enabled,false);assert.equal(cap.delete_enabled,false);

});

test('candidate and account search literal prefix, exact public ID, verified-only',async()=>{
 await m();
 const lookup=s=>q('select public.nardino_admin_add_candidates($1,0,40) x',[s]).then(r=>r[0].x);
 assert.ok((await lookup('CAN')).items.some(x=>x.email==='candidate@invalid.example'));assert.equal((await lookup('didate')).total,0);assert.equal((await lookup('%')).total,0);assert.equal((await lookup('pending')).total,0);
 await db.exec('reset role');await q("insert into public.nardino_card_player_profiles(user_id,username,public_player_id,country_code) values($1,'Mehrad31','A1TEST','AU')",[target]);
 await m();const search=s=>q("select nardino_internal.admin_analytics_account_search('verified',0,40,'test',null,null,$1) x",[s]).then(r=>r[0].x);
 assert.equal((await search('ME')).total,1);assert.equal((await search('hrad')).total,0);assert.equal((await search('A1TEST')).items[0].username,'Mehrad31');assert.equal((await search('a1')).total,1);
});
test('atomic role grant plus exact selected scopes, fresh Main guard, rollback on mid-transaction failure',async()=>{
 await o();const grant=(email,scopes)=>q("select public.nardino_admin_add_with_permissions($1,$2::text[],true) x",[email,scopes]).then(r=>r[0].x);
 await assert.rejects(grant('candidate@invalid.example',['messages']),error=>error.code==='42501');
 await m();await assert.rejects(grant('candidate@invalid.example',['messages','messages']),error=>error.code==='22023');
 await assert.rejects(grant('candidate@invalid.example',['administrators']),error=>error.code==='22023');
 assert.equal(await grant('pending@invalid.example',['messages']),false);assert.equal(await grant('main@invalid.example',['messages']),false);
 assert.equal(await grant('candidate@invalid.example',['messages','articles']),true);
 await ident(target,tid);assert.equal(await allow('messages'),true);assert.equal(await allow('articles'),true);assert.equal(await allow('analytics'),false);
 await db.exec('reset role');await db.exec("create function nardino_internal.test_fail_scope() returns trigger language plpgsql as $$begin if new.section='shop' then raise exception 'synthetic insert failure';end if;return new;end$$;create trigger fail_scope before insert on nardino_internal.admin_section_permissions for each row execute function nardino_internal.test_fail_scope()");
 await m();await assert.rejects(grant('other@invalid.example',['messages','shop']));
 await db.exec('reset role');assert.equal((await q('select count(*)::int n from public.nardino_admins where user_id=$1',[other]))[0].n,0);
 assert.equal((await q('select count(*)::int n from nardino_internal.admin_section_permissions where user_id=$1',[other]))[0].n,0);
 assert.equal((await q('select count(*)::int n from nardino_internal.admin_role_audit where target_id=$1',[other]))[0].n,0);
 assert.equal((await q('select count(*)::int n from nardino_internal.admin_section_permissions where user_id=$1',[target]))[0].n,2);await db.close();
});
