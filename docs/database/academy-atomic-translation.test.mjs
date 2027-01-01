// Run in disposable PostgreSQL via @electric-sql/pglite. No real data.
import {PGlite} from '@electric-sql/pglite';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import test from 'node:test';
const db=new PGlite();const admin='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',id2='33333333-3333-4333-8333-333333333333';
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema nardino_internal;
create table public.nardino_admins(user_id uuid primary key);
insert into public.nardino_admins values ('${admin}');
create table public.nardino_academy_notes(page text primary key,note text not null check(char_length(note)<=12000));
grant select,insert,update,delete on public.nardino_academy_notes to authenticated;
grant select on public.nardino_academy_notes to anon;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function nardino_internal.is_nardino_admin() returns boolean language sql stable security definer as $$ select auth.uid()='${admin}'::uuid and current_setting('test.fresh',true)='true' $$;
insert into public.nardino_academy_notes values ('articles:backgammon:fa','legacy');
`);
await db.exec(readFileSync(new URL('./academy-atomic-translation.sql',import.meta.url),'utf8'));
const q=async(s,p=[])=> (await db.query(s,p)).rows;
async function role(r,uid='',fresh=false){await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false),set_config('test.fresh',$2,false)",[uid,String(fresh)]);await db.exec('set role '+r);}
const reserve=(request=id,text='hello')=>q("select public.nardino_note_publish_reserve($1,'articles:backgammon',$2,'en') x",[request,text]);
const commit=(request=id,translations={en:'hello'})=>q("select public.nardino_note_publish_commit($1,'en',$2::jsonb) x",[request,JSON.stringify(translations)]);
const translations=Object.fromEntries(['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'].map(x=>[x,x==='en'?'hello':'synthetic '+x]));
test('fresh admin only reserves; service-only commit; atomic incomplete rollback, legacy archival; retry no extra charge',async()=>{
 await role('anon');await assert.rejects(reserve());await role('authenticated',admin,false);await assert.rejects(reserve());
 await role('authenticated',admin,true);assert.equal((await reserve())[0].x.new,true);assert.equal((await reserve())[0].x.new,false);
 await assert.rejects(reserve(id2));await assert.rejects(commit(id,translations));await assert.rejects(q("update public.nardino_academy_notes set note='bad'"));
 await role('service_role');await assert.rejects(commit());await db.exec('reset role');
 assert.deepEqual(await q('select page,note from public.nardino_academy_notes'),[{page:'articles:backgammon:fa',note:'legacy'}]);
 await role('service_role');assert.equal((await commit(id,translations))[0].x,true);assert.equal((await commit(id,translations))[0].x,true);await db.exec('reset role');
 assert.equal((await q('select count(*)::int n from public.nardino_academy_notes'))[0].n,11);
 assert.deepEqual(await q('select page,note from nardino_internal.academy_note_archive'),[{page:'articles:backgammon:fa',note:'legacy'}]);
 assert.equal((await q('select sum(reserved_chars)::int n from nardino_internal.academy_note_jobs'))[0].n,60);
 await role('authenticated',admin,true);let source=(await q("select public.nardino_note_source('articles:backgammon') x"))[0].x;assert.equal(source.text,'hello');await role('anon');await assert.rejects(q("select public.nardino_note_source('articles:backgammon')"));
});

test('probe fresh-admin guard, three daily trials, service-only result, no public writes',async()=>{
 const request=(id)=>q('select public.nardino_note_probe_reserve($1) x',[id]);
 const ids=['aaaa1111-1111-4111-8111-111111111111','bbbb2222-2222-4222-8222-222222222222','cccc3333-3333-4333-8333-333333333333','dddd4444-4444-4444-8444-444444444444'];
 await db.exec('reset role');const before=await q('select page,note from public.nardino_academy_notes order by page');
 await role('anon');await assert.rejects(request(ids[0]));
 await role('authenticated',admin,false);await assert.rejects(request(ids[0]));
 await role('authenticated',admin,true);assert.equal((await request(ids[0]))[0].x.new,true);assert.equal((await request(ids[0]))[0].x.new,false);
 await assert.rejects(q('select public.nardino_note_probe_finish($1,true)',[ids[0]]));
 await request(ids[1]);await request(ids[2]);await assert.rejects(request(ids[3]));
 await role('service_role');assert.equal((await q('select public.nardino_note_probe_finish($1,true) x',[ids[0]]))[0].x,true);
 await role('authenticated',admin,true);assert.equal((await request(ids[0]))[0].x.state,'passed');await db.exec('reset role');
 assert.deepEqual(await q('select page,note from public.nardino_academy_notes order by page'),before);
});

test('additive title upgrade preserves original 11 rows and archives title/body atomically',async()=>{
 await db.exec('reset role');const before=await q('select page,note from public.nardino_academy_notes order by page');
 await db.exec(readFileSync(new URL('./academy-note-title-upgrade.sql',import.meta.url),'utf8'));
 assert.deepEqual(await q('select page,note from public.nardino_academy_notes order by page'),before);
 assert.ok((await q('select title from public.nardino_academy_notes')).every(x=>x.title===''));
 const request='eeee5555-5555-4555-8555-555555555555';
 await role('authenticated',admin,true);
 await assert.rejects(reserve(request));
 const v2=()=>q("select public.nardino_note_publish_reserve_v2($1,'articles:backgammon','new body','new title','en') x",[request]);
 assert.equal((await v2())[0].x.new,true);assert.equal((await v2())[0].x.new,false);
 assert.equal((await q('select public.nardino_note_translation_status() x'))[0].x,true);
 await role('authenticated',admin,false);assert.equal((await q('select public.nardino_note_translation_status() x'))[0].x,false);
 const body=Object.fromEntries(['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'].map(x=>[x,x==='en'?'new body':'body '+x]));
 const titles=Object.fromEntries(Object.keys(body).map(x=>[x,x==='en'?'new title':'title '+x]));
 const v2commit=(t)=>q('select public.nardino_note_publish_commit_v2($1,$2,$3::jsonb,$4::jsonb) x',[request,'en',JSON.stringify(body),JSON.stringify(t)]);
 await role('service_role');await assert.rejects(v2commit({en:'new title'}));await db.exec('reset role');
 assert.deepEqual(await q('select page,note from public.nardino_academy_notes order by page'),before);
 await role('service_role');assert.equal((await v2commit(titles))[0].x,true);await db.exec('reset role');
 assert.equal((await q("select count(*)::int n from public.nardino_academy_notes where title<>''"))[0].n,11);
 assert.equal((await q("select reserved_chars from nardino_internal.academy_note_jobs where request_id=$1",[request]))[0].reserved_chars,216);
 await role('authenticated',admin,true);const source=(await q("select public.nardino_note_source('articles:backgammon') x"))[0].x;assert.equal(source.title,'new title');
});

test('news upgrade uses actual public feed, creates once without changing existing notes',async()=>{
 await db.exec('reset role');
 await db.exec("create table public.nardino_news(id uuid primary key,title_en text not null check(length(title_en)<=140),title_fa text not null check(length(title_fa)<=140),body_en text not null check(length(body_en)<=3000),body_fa text not null check(length(body_fa)<=3000),category text,published bool,created_by uuid,created_at timestamptz default now(),location text,starts_at timestamptz);");
 await db.exec(readFileSync(new URL('./academy-news-translation-upgrade.sql',import.meta.url),'utf8'));
 const before=await q('select * from public.nardino_academy_notes order by page');
 const request='ffff6666-6666-4666-8666-666666666666';
 // The earlier note tests consumed three jobs in the current minute; reset only synthetic timestamps.
 await db.exec("update nardino_internal.academy_note_jobs set created_at=created_at-interval '2 minutes'");
 await role('authenticated',admin,true);
 assert.equal((await q("select public.nardino_note_publish_reserve_v2($1,'news:backgammon','news text','news title','en') x",[request]))[0].x.new,true);
 const body=Object.fromEntries(['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'].map(x=>[x,x==='en'?'news text':'body '+x]));
 const title=Object.fromEntries(Object.keys(body).map(x=>[x,x==='en'?'news title':'title '+x]));
 const commitNews=(titles)=>q('select public.nardino_note_publish_commit_v2($1,$2,$3::jsonb,$4::jsonb) x',[request,'en',JSON.stringify(body),JSON.stringify(titles)]);
 await role('service_role');await assert.rejects(commitNews({en:'news title'}));await db.exec('reset role');assert.equal((await q('select count(*)::int n from public.nardino_news'))[0].n,0);
 await role('service_role');assert.equal((await commitNews(title))[0].x,true);assert.equal((await commitNews(title))[0].x,true);
 await db.exec('reset role');const items=await q('select * from public.nardino_news');assert.equal(items.length,1);assert.equal(Object.keys(items[0].translations).length,11);assert.equal(items[0].translations.fa.title,'title fa');assert.equal(items[0].published,true);
 assert.deepEqual(await q('select * from public.nardino_academy_notes order by page'),before);
});

test('visual news management: admin-only list/edit/archive, atomic edit, stable identity, reversible visibility',async()=>{
 await db.exec('reset role');
 await db.exec(readFileSync(new URL('./academy-news-management-upgrade.sql',import.meta.url),'utf8'));
 const news=(await q('select * from public.nardino_news'))[0];
 // Synthetic prior jobs age, no effect on user data.
 await db.exec("update nardino_internal.academy_note_jobs set created_at=created_at-interval '2 minutes'");
 const list=()=>q('select public.nardino_news_manage_list(0,40) x').then(r=>r[0].x);
 await role('anon');await assert.rejects(list());await role('authenticated',admin,false);await assert.rejects(list());
 await role('authenticated',admin,true);const item=(await list()).items[0];assert.equal(item.id,news.id);
 const editId='abcd6666-6666-4666-8666-666666666666';
 const editReserve=(version=item.version)=>q("select public.nardino_news_edit_reserve($1,$2,$3,'edited body','edited title','en') x",[editId,news.id,version]);
 await assert.rejects(editReserve('bad'));assert.equal((await editReserve())[0].x.new,true);assert.equal((await editReserve())[0].x.new,false);
 const body=Object.fromEntries(['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'].map(x=>[x,x==='en'?'edited body':'edit body '+x]));
 const title=Object.fromEntries(Object.keys(body).map(x=>[x,x==='en'?'edited title':'edit title '+x]));
 const commitEdit=(titles)=>q('select public.nardino_note_publish_commit_v2($1,$2,$3::jsonb,$4::jsonb) x',[editId,'en',JSON.stringify(body),JSON.stringify(titles)]);
 await role('service_role');await assert.rejects(commitEdit({en:'edited title'}));await db.exec('reset role');
 assert.deepEqual((await q('select * from public.nardino_news'))[0],news);
 await role('service_role');assert.equal((await commitEdit(title))[0].x,true);assert.equal((await commitEdit(title))[0].x,true);
 await db.exec('reset role');const edited=(await q('select * from public.nardino_news'))[0];assert.equal(edited.id,news.id);assert.equal(edited.title_en,'edited title');assert.equal(edited.created_by,news.created_by);assert.equal(edited.published,true);assert.equal(Object.keys(edited.translations).length,11);
 await role('authenticated',admin,true);const newer=(await list()).items[0];assert.notEqual(newer.version,item.version);assert.equal(newer.original_title,'edited title');
 const visibility=(version,visible)=>q('select public.nardino_news_set_published($1,$2,$3) x',[news.id,version,visible]);
 await assert.rejects(visibility(item.version,false));assert.equal((await visibility(newer.version,false))[0].x,true);
 const archived=(await list()).items[0];assert.equal(archived.published,false);
 assert.equal((await visibility(archived.version,true))[0].x,true);
 await db.exec('reset role');assert.equal((await q('select count(*)::int n from public.nardino_news'))[0].n,1);assert.equal((await q("select count(*)::int n from nardino_internal.news_revision_archive"))[0].n,3);
});

test('visual Articles publication: baseline preserved, admin-only draft, atomic revision, hide/show without extra reserved chars',async()=>{
 await db.exec('reset role');await db.exec(readFileSync(new URL('./academy-visual-articles.sql',import.meta.url),'utf8'));
 await db.exec("update nardino_internal.academy_note_jobs set created_at=created_at-interval '2 minutes'");
 const original=await q('select * from public.nardino_academy_notes order by page');
 const reserveV=(id,base,draft)=>q('select public.nardino_articles_reserve($1,$2,$3::jsonb) x',[id,base,JSON.stringify(draft)]);
 const commitV=(id,manifest)=>q('select public.nardino_articles_commit($1,$2::jsonb) x',[id,JSON.stringify(manifest)]);
 const id='12345678-1234-4234-8234-123456789abc',id2='22345678-1234-4234-8234-123456789abc';
 const staticBlock={id:'history',kind:'static',hidden:false};const edit={id:'newblock',kind:'edit',hidden:false,title1:'Title',title2:'Subtitle',source:'en',sections:[{type:'paragraph',text:'Body'},{type:'link',text:'Source',url:'https://example.invalid'}]};
 const translations=Object.fromEntries(['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'].map(x=>[x,{title1:'Title',title2:'Subtitle',sections:edit.sections}]));
 const result={id:edit.id,kind:'translated',hidden:false,source:edit,translations};
 await role('anon');await assert.rejects(reserveV(id,null,[staticBlock,edit]));await role('authenticated',admin,false);await assert.rejects(reserveV(id,null,[staticBlock,edit]));
 await role('authenticated',admin,true);assert.equal((await reserveV(id,null,[staticBlock,edit]))[0].x.new,true);assert.equal((await reserveV(id,null,[staticBlock,edit]))[0].x.new,false);
 await role('service_role');await assert.rejects(commitV(id,[staticBlock,{...result,translations:{en:translations.en}}]));await db.exec('reset role');assert.equal((await q('select count(*)::int n from public.nardino_articles_publication'))[0].n,0);
 await role('service_role');assert.equal((await commitV(id,[staticBlock,result]))[0].x,true);
 await role('authenticated',admin,true);await assert.rejects(reserveV(id2,null,[staticBlock]));let draft=[{kind:'reuse',id:'newblock',hidden:true},{...staticBlock,hidden:true}];
 assert.equal((await reserveV(id2,id,draft))[0].x.new,true);await role('service_role');assert.equal((await commitV(id2,[{...result,hidden:true},{...staticBlock,hidden:true}]))[0].x,true);
 await db.exec('reset role');assert.equal((await q('select reserved_chars from nardino_internal.academy_note_jobs where request_id=$1',[id2]))[0].reserved_chars,0);
 assert.equal((await q('select count(*)::int n from nardino_internal.article_publication_sources'))[0].n,2);assert.deepEqual(await q('select * from public.nardino_academy_notes order by page'),original);
 await role('anon');assert.equal((await q('select manifest from public.nardino_articles_publication'))[0].manifest[0].hidden,true);await assert.rejects(q('select public.nardino_articles_admin_get()'));
});

test('learning visual revisions independent by format, actual chapter references and visibility',async()=>{
 await db.exec('reset role');await db.exec(readFileSync(new URL('./academy-visual-learning.sql',import.meta.url),'utf8'));
 await db.exec("update nardino_internal.academy_note_jobs set created_at=created_at-interval '2 minutes'");
 const articlesBefore=(await q("select manifest from public.nardino_articles_publication where page='backgammon'"))[0].manifest;
 const id='32345678-1234-4234-8234-123456789abc',id2='42345678-1234-4234-8234-123456789abc',id3='52345678-1234-4234-8234-123456789abc';
 const staticBlock={id:'setup',kind:'static',hidden:false};const edit={id:'scoring-wbgf',kind:'edit',hidden:false,title1:'Title',title2:'Subtitle',source:'en',sections:[{type:'paragraph',text:'Body'}]};
 const translations=Object.fromEntries(['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'].map(x=>[x,{title1:'Title',title2:'Subtitle',sections:edit.sections}]));
 const result={id:edit.id,kind:'translated',hidden:false,source:edit,translations};
 const reserveL=(f,id,base,draft)=>q('select public.nardino_learning_reserve($1,$2,$3,$4::jsonb) x',[f,id,base,JSON.stringify(draft)]);
 const commitL=(id,manifest)=>q('select public.nardino_learning_commit($1,$2::jsonb) x',[id,JSON.stringify(manifest)]);
 await role('anon');await assert.rejects(reserveL('international',id,null,[staticBlock]));await role('authenticated',admin,false);await assert.rejects(reserveL('international',id,null,[staticBlock]));
 await role('authenticated',admin,true);await assert.rejects(reserveL('traditional',id,null,[edit]));assert.equal((await reserveL('international',id,null,[staticBlock,edit]))[0].x.new,true);
 await role('service_role');await assert.rejects(commitL(id,[staticBlock,{...result,translations:{en:translations.en}}]));assert.equal((await commitL(id,[staticBlock,result]))[0].x,true);
 await role('authenticated',admin,true);assert.equal((await reserveL('traditional',id2,null,[{id:'opening-irn',kind:'static',hidden:false},staticBlock]))[0].x.new,true);
 await role('service_role');assert.equal((await commitL(id2,[{id:'opening-irn',kind:'static',hidden:false},staticBlock]))[0].x,true);
 await role('authenticated',admin,true);const reuse=[{id:'scoring-wbgf',kind:'reuse',hidden:true},staticBlock];
 assert.equal((await reserveL('international',id3,id,reuse))[0].x.new,true);await role('service_role');assert.equal((await commitL(id3,[{...result,hidden:true},staticBlock]))[0].x,true);
 await db.exec('reset role');assert.deepEqual((await q("select manifest from public.nardino_articles_publication where page='backgammon'"))[0].manifest,articlesBefore);assert.equal((await q('select reserved_chars from nardino_internal.academy_note_jobs where request_id=$1',[id3]))[0].reserved_chars,0);
 assert.equal((await q("select manifest from public.nardino_articles_publication where page='learning-traditional'"))[0].manifest[0].id,'opening-irn');
});

test('test-site isolation: private production drafts are not copied, staging edits never touch production',async()=>{
 await db.exec('reset role');await db.exec("update nardino_internal.academy_note_jobs set created_at=created_at-interval '2 minutes'");
 await db.exec("insert into public.nardino_news(id,title_en,title_fa,body_en,body_fa,category,published,created_by) values('cccc6666-1111-4111-8111-111111111111','private draft','private draft','private draft','private draft','news',false,'11111111-1111-4111-8111-111111111111')");
 const mainNews=await q('select * from public.nardino_news order by id');const mainVisual=await q('select * from public.nardino_articles_publication order by page');
 await db.exec(readFileSync(new URL('./academy-test-isolation.sql',import.meta.url),'utf8'));
 assert.equal((await q('select count(*)::int n from public.nardino_news_stage'))[0].n,1);
 assert.equal((await q('select count(*)::int n from public.nardino_articles_publication_stage'))[0].n,0);
 const request='12345678-2222-4222-8222-222222222222',articleId='22345678-2222-4222-8222-222222222222';
 const reserveN=()=>q("select public.nardino_note_publish_reserve_v2($1,'news:backgammon','stage body','stage title','en') x",[request]);
 const header=host=>q("select set_config('request.headers',$1,false)",[JSON.stringify({origin:host})]);
 await role('authenticated',admin,true);await header('https://nardino.games');await assert.rejects(reserveN());await assert.rejects(q('select public.nardino_news_manage_list(0,40)'));
 await header('https://nardinobg.github.io');assert.equal((await reserveN())[0].x.new,true);
 const titles=Object.fromEntries(['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'].map(x=>[x,x==='en'?'stage title':'title '+x]));
 const bodies=Object.fromEntries(Object.keys(titles).map(x=>[x,x==='en'?'stage body':'body '+x]));
 await role('service_role');assert.equal((await q('select public.nardino_note_publish_commit_v2($1,$2,$3::jsonb,$4::jsonb) x',[request,'en',JSON.stringify(bodies),JSON.stringify(titles)]))[0].x,true);
 await role('authenticated',admin,true);await header('https://nardinobg.github.io');
 const stage=(await q('select public.nardino_news_manage_list(0,40) x'))[0].x;assert.equal(stage.total,2);
 const article=[{id:'history',kind:'static',hidden:false}];assert.equal((await q('select public.nardino_articles_reserve($1,null,$2::jsonb) x',[articleId,JSON.stringify(article)]))[0].x.new,true);
 await role('service_role');assert.equal((await q('select public.nardino_articles_commit($1,$2::jsonb) x',[articleId,JSON.stringify(article)]))[0].x,true);
 await db.exec('reset role');assert.deepEqual(await q('select * from public.nardino_news order by id'),mainNews);assert.deepEqual(await q('select * from public.nardino_articles_publication order by page'),mainVisual);
 assert.equal((await q("select count(*)::int n from public.nardino_articles_publication_stage where page='backgammon'"))[0].n,1);
 await db.close();
});
