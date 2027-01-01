-- Shared-project hard isolation: staging publication only. Existing main tables never updated.
begin;
create or replace function nardino_internal.is_test_origin()
returns boolean language sql stable set search_path='' as $$
 select coalesce((coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'origin')='https://nardinobg.github.io',false)
$$;
revoke all on function nardino_internal.is_test_origin() from public,anon,authenticated;
-- Staging snapshot of public news only; no private drafts copied. No production write.
create table public.nardino_news_stage (like public.nardino_news including defaults including constraints including indexes);
insert into public.nardino_news_stage select * from public.nardino_news where published=true;
alter table public.nardino_news_stage enable row level security;
revoke all on public.nardino_news_stage from public,anon,authenticated;
grant select on public.nardino_news_stage to anon,authenticated;
create policy stage_news_public_read on public.nardino_news_stage for select to anon,authenticated using(published=true);
create table public.nardino_articles_publication_stage (like public.nardino_articles_publication including defaults including constraints including indexes);
-- Prior visual manifests deliberately not copied: no confirmed public staging rows. Legacy static reader unchanged.
alter table public.nardino_articles_publication_stage enable row level security;
revoke all on public.nardino_articles_publication_stage from public,anon,authenticated;
grant select on public.nardino_articles_publication_stage to anon,authenticated;
create policy stage_visual_public_read on public.nardino_articles_publication_stage for select to anon,authenticated using(true);
alter table nardino_internal.academy_note_jobs add column if not exists deployment text not null default 'legacy' check(deployment in ('legacy','test'));
alter table nardino_internal.news_revision_archive add column if not exists deployment text not null default 'legacy' check(deployment in ('legacy','test'));
create or replace function public.nardino_note_publish_reserve_v2(p_request uuid,p_page text,p_text text,p_title text,p_source text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing nardino_internal.academy_note_jobs%rowtype; cost integer; now_at timestamptz:=clock_timestamp(); actor_id uuid:=auth.uid();
begin
 if not nardino_internal.is_test_origin() or actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null or p_page is null or p_page<>'news:backgammon'
 or p_text is null or char_length(p_text)>4000 or p_title is null or char_length(p_title)>200 or ((length(trim(p_title))=0)<>(length(trim(p_text))=0)) or (p_source is not null and p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
 if p_page like 'news:%' and (p_page<>'news:backgammon' or char_length(p_title)>140 or char_length(p_text)>3000 or length(trim(p_title))=0 or length(trim(p_text))=0) then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if existing.deployment<>'test' or existing.actor<>actor_id or existing.page_prefix<>p_page or existing.source_text<>p_text or existing.source_title<>p_title or existing.source_hint is distinct from p_source then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 if exists(select 1 from nardino_internal.academy_note_jobs j where j.page_prefix=p_page and j.status='pending' and j.created_at>now_at-interval '5 minutes') then
  raise exception 'Publication already in progress';
 end if;
 cost:=(char_length(p_text)+char_length(p_title)+1)*12; -- conservative: 11 destinations plus detection, no refund on failure.
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now_at at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now_at-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,source_title,source_hint,reserved_chars,deployment) values(p_request,p_page,actor_id,p_text,p_title,p_source,cost,'test');
 return jsonb_build_object('state','pending','new',true);
end $$;
revoke all on function public.nardino_note_publish_reserve_v2(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_reserve_v2(uuid,text,text,text,text) to authenticated;




create or replace function public.nardino_news_edit_reserve(p_request uuid,p_news uuid,p_version text,p_text text,p_title text,p_source text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing nardino_internal.academy_note_jobs%rowtype; current_version text; p_page constant text:='news:backgammon'; cost integer; now_at timestamptz:=clock_timestamp(); actor_id uuid:=auth.uid();
begin
 if not nardino_internal.is_test_origin() or actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null or p_news is null or p_version is null or p_page is null or p_page !~ '^(articles|learning|news):(backgammon|hokm|shelem|blackjack|poker)$'
 or p_text is null or char_length(p_text)>4000 or p_title is null or char_length(p_title)>200 or ((length(trim(p_title))=0)<>(length(trim(p_text))=0)) or (p_source is not null and p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
 if p_page like 'news:%' and (p_page<>'news:backgammon' or char_length(p_title)>140 or char_length(p_text)>3000 or length(trim(p_title))=0 or length(trim(p_text))=0) then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if existing.deployment<>'test' or existing.actor<>actor_id or existing.page_prefix<>p_page or existing.news_id is distinct from p_news or existing.base_version is distinct from p_version or existing.source_text<>p_text or existing.source_title<>p_title or existing.source_hint is distinct from p_source then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 select md5(row_to_json(n)::text) into current_version from public.nardino_news_stage n where n.id=p_news for update;
 if current_version is null or current_version<>p_version then raise exception 'News changed; reload before editing';end if;
 if exists(select 1 from nardino_internal.academy_note_jobs j where j.page_prefix=p_page and j.status='pending' and j.created_at>now_at-interval '5 minutes') then
  raise exception 'Publication already in progress';
 end if;
 cost:=(char_length(p_text)+char_length(p_title)+1)*12; -- conservative: 11 destinations plus detection, no refund on failure.
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now_at at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now_at-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,source_title,source_hint,reserved_chars,news_id,base_version,deployment) values(p_request,p_page,actor_id,p_text,p_title,p_source,cost,p_news,p_version,'test');
 return jsonb_build_object('state','pending','new',true);
end $$;
revoke all on function public.nardino_news_edit_reserve(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.nardino_news_edit_reserve(uuid,uuid,text,text,text,text) to authenticated;




create or replace function public.nardino_note_publish_commit_v2(p_request uuid,p_source text,p_translations jsonb,p_titles jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare j nardino_internal.academy_note_jobs%rowtype; target text; current_version text;
 targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.deployment<>'test' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 if j.status<>'pending' or j.created_at<now()-interval '5 minutes' or not exists(select 1 from public.nardino_admins a where a.user_id=j.actor)
 or exists(select 1 from nardino_internal.academy_note_jobs x where x.page_prefix=j.page_prefix and x.created_at>j.created_at) then raise invalid_parameter_value;end if;
 if p_source is null or p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$' or jsonb_typeof(p_translations) is distinct from 'object'
 or jsonb_typeof(p_titles) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_titles))<>11 or (select count(*) from jsonb_object_keys(p_translations))<>11 then raise invalid_parameter_value;end if;
 foreach target in array targets loop
  if jsonb_typeof(p_titles->target) is distinct from 'string' or char_length(p_titles->>target)>500 or (length(trim(j.source_title))>0 and length(trim(p_titles->>target))=0) or (length(trim(j.source_title))=0 and p_titles->>target<>'') or jsonb_typeof(p_translations->target) is distinct from 'string' or char_length(p_translations->>target)>12000
   or (length(trim(j.source_text))>0 and length(trim(p_translations->>target))=0)
   or (length(trim(j.source_text))=0 and p_translations->>target<>'') then raise invalid_parameter_value;end if;
  if (target=p_source or (target='zh' and p_source in ('zh-CN','zh-TW'))) and (p_translations->>target<>j.source_text or p_titles->>target<>j.source_title) then raise invalid_parameter_value;end if;
 end loop;
 -- News is a separate public feed, not a Library row; append once per request.
 if j.page_prefix<>'news:backgammon' then raise invalid_parameter_value;end if;
 if j.page_prefix='news:backgammon' then
  if char_length(p_titles->>'en')>140 or char_length(p_titles->>'fa')>140 or char_length(p_translations->>'en')>3000 or char_length(p_translations->>'fa')>3000 then raise invalid_parameter_value;end if;
  if j.news_id is not null then
   select md5(row_to_json(n)::text) into current_version from public.nardino_news_stage n where n.id=j.news_id for update;
   if current_version is null or current_version<>j.base_version then raise exception 'News changed; reload before editing';end if;
   insert into nardino_internal.news_revision_archive(news_id,action,actor,snapshot,deployment)
    select n.id,'edit',j.actor,to_jsonb(n),'test' from public.nardino_news_stage n where n.id=j.news_id;
   update public.nardino_news_stage set title_en=p_titles->>'en',title_fa=p_titles->>'fa',body_en=p_translations->>'en',body_fa=p_translations->>'fa',
    translations=(select jsonb_object_agg(t,jsonb_build_object('title',p_titles->>t,'body',p_translations->>t)) from unnest(targets) t)
    where id=j.news_id;
  else
   insert into public.nardino_news_stage(id,title_en,title_fa,body_en,body_fa,category,published,created_by,translations)
    values(p_request,p_titles->>'en',p_titles->>'fa',p_translations->>'en',p_translations->>'fa','news',true,j.actor,
     (select jsonb_object_agg(t,jsonb_build_object('title',p_titles->>t,'body',p_translations->>t)) from unnest(targets) t));
  end if;
  update nardino_internal.academy_note_jobs set status='published',completed_at=now(),detected_source=p_source where request_id=p_request;
  return true;
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function public.nardino_note_publish_commit_v2(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_commit_v2(uuid,text,jsonb,jsonb) to service_role;




create or replace function public.nardino_news_manage_list(p_offset integer default 0,p_limit integer default 40)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; total bigint;
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_offset is null or p_offset<0 or p_limit is null or p_limit<1 or p_limit>100 then raise invalid_parameter_value;end if;
 select count(*) into total from public.nardino_news_stage;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',n.id,'title_en',n.title_en,'title_fa',n.title_fa,'body_en',n.body_en,'body_fa',n.body_fa,'translations',n.translations,
  'category',n.category,'location',n.location,'starts_at',n.starts_at,'created_at',n.created_at,'published',n.published,
  'version',md5(row_to_json(n)::text),'original_title',j.source_title,'original_body',j.source_text,'original_language',j.source_language
 ) order by n.created_at desc,n.id),'[]'::jsonb) into items
 from (select * from public.nardino_news_stage order by created_at desc,id limit p_limit offset p_offset)n
 left join lateral (select x.source_title,x.source_text,coalesce(x.detected_source,x.source_hint,case when x.source_title=n.title_en and x.source_text=n.body_en then 'en' when x.source_title=n.title_fa and x.source_text=n.body_fa then 'fa' end) as source_language
 from nardino_internal.academy_note_jobs x where x.page_prefix='news:backgammon' and x.deployment='test' and x.status='published' and (x.news_id=n.id or x.request_id=n.id)
 order by x.completed_at desc limit 1) j on true;
 return jsonb_build_object('total',total,'items',items);
end $$;
revoke all on function public.nardino_news_manage_list(integer,integer) from public,anon,authenticated;
grant execute on function public.nardino_news_manage_list(integer,integer) to authenticated;

create or replace function public.nardino_news_set_published(p_news uuid,p_version text,p_published boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_version text; current_published boolean;
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_news is null or p_version is null or p_published is null then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select md5(row_to_json(n)::text),n.published into current_version,current_published from public.nardino_news_stage n where n.id=p_news for update;
 if current_version is null or current_version<>p_version then raise exception 'News changed; reload';end if;
 if current_published=p_published then return true;end if;
 insert into nardino_internal.news_revision_archive(news_id,action,actor,snapshot,deployment)
  select n.id,case when p_published then 'restore' else 'unpublish' end,auth.uid(),to_jsonb(n),'test' from public.nardino_news_stage n where n.id=p_news;
 update public.nardino_news_stage set published=p_published where id=p_news;
 return true;
end $$;
revoke all on function public.nardino_news_set_published(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.nardino_news_set_published(uuid,text,boolean) to authenticated;

create or replace function public.nardino_articles_admin_get()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.nardino_articles_publication_stage%rowtype; source jsonb;
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 select * into p from public.nardino_articles_publication_stage where page='backgammon';
 if not found then return null;end if;
 select draft into source from nardino_internal.article_publication_sources where revision=p.revision;
 return jsonb_build_object('revision',p.revision,'manifest',p.manifest,'draft',source);
end $$;
revoke all on function public.nardino_articles_admin_get() from public,anon,authenticated;
grant execute on function public.nardino_articles_admin_get() to authenticated;

create or replace function public.nardino_articles_reserve(p_request uuid,p_base uuid,p_draft jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); current_revision uuid; prior jsonb; existing nardino_internal.academy_note_jobs%rowtype;
 job nardino_internal.article_publication_jobs%rowtype; b jsonb; item jsonb; cost integer:=0; text_count integer; ids text[]:=array[]::text[];
begin
 if not nardino_internal.is_test_origin() or actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null or jsonb_typeof(p_draft) is distinct from 'array' or jsonb_array_length(p_draft)>50 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
  if not found or existing.deployment<>'test' or existing.actor<>actor_id or job.draft<>p_draft or job.base_revision is distinct from p_base then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication_stage where page='backgammon';
 if current_revision is distinct from p_base then raise exception 'Page changed; reload before publishing';end if;
 if exists(select 1 from nardino_internal.academy_note_jobs where page_prefix='articles:backgammon:visual' and status='pending' and created_at>now()-interval '5 minutes') then raise exception 'Publication in progress';end if;
 for b in select value from jsonb_array_elements(p_draft) loop
  if jsonb_typeof(b) is distinct from 'object' or b->>'id' is null or b->>'id' !~ '^[a-zA-Z0-9_-]{1,64}$' or b->>'id'=any(ids) or jsonb_typeof(b->'hidden') is distinct from 'boolean' then raise invalid_parameter_value;end if;
  ids:=array_append(ids,b->>'id');
  if b->>'kind'='static' then
   if b->>'id' not in ('history','culture','federations','events','sources') then raise invalid_parameter_value;end if;
  elsif b->>'kind'='reuse' then
   if prior is null or not exists(select 1 from jsonb_array_elements(prior) x where x->>'id'=b->>'id' and x->>'kind'='translated') then raise invalid_parameter_value;end if;
  elsif b->>'kind'='edit' then
   if jsonb_typeof(b->'title1') is distinct from 'string' or char_length(b->>'title1')>500
    or jsonb_typeof(b->'title2') is distinct from 'string' or char_length(b->>'title2')>500
    or jsonb_typeof(b->'sections') is distinct from 'array' or jsonb_array_length(b->'sections')>60
    or (b->>'source' is not null and b->>'source' !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
   text_count:=char_length(b->>'title1')+char_length(b->>'title2')+2;
   for item in select value from jsonb_array_elements(b->'sections') loop
    if item->>'type' is null or item->>'type' not in ('paragraph','heading','caption','link','image') or jsonb_typeof(item->'text') is distinct from 'string' or char_length(item->>'text')>4000 then raise invalid_parameter_value;end if;
    if item->>'type'='link' and (item->>'url' is null or item->>'url' !~ '^https://[^[:space:]]+$') then raise invalid_parameter_value;end if;
    if item->>'type'='image' and (item->>'url' is null or item->>'url' !~ '^[A-Za-z0-9_/-]+[.](webp|png|jpg|jpeg|svg)$') then raise invalid_parameter_value;end if;
    text_count:=text_count+char_length(item->>'text')+1;
   end loop;
   if text_count>5000 then raise exception 'One changed block exceeds 5000 characters; split it';end if;
   cost:=cost+text_count*12;
  else raise invalid_parameter_value;end if;
 end loop;
 if cost>96000 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now()-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars,deployment) values(p_request,'articles:backgammon:visual',actor_id,'',cost,'test');
 insert into nardino_internal.article_publication_jobs(request_id,base_revision,draft) values(p_request,p_base,p_draft);
 return jsonb_build_object('state','pending','new',true,'prior',coalesce(prior,'[]'::jsonb));
end $$;
revoke all on function public.nardino_articles_reserve(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_articles_reserve(uuid,uuid,jsonb) to authenticated;

create or replace function public.nardino_articles_commit(p_request uuid,p_manifest jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare j nardino_internal.academy_note_jobs%rowtype; job nardino_internal.article_publication_jobs%rowtype; current_revision uuid; prior jsonb;
 b jsonb; result jsonb; original jsonb; tr jsonb; item jsonb; target text; i int; k int; targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.deployment<>'test' or j.page_prefix<>'articles:backgammon:visual' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication_stage where page='backgammon';
 if job.base_revision is distinct from current_revision or j.status<>'pending' or j.created_at<now()-interval '5 minutes'
 or not exists(select 1 from public.nardino_admins a where a.user_id=j.actor)
 or jsonb_typeof(p_manifest) is distinct from 'array' or jsonb_array_length(p_manifest)<>jsonb_array_length(job.draft) then raise invalid_parameter_value;end if;
 for i in 0..jsonb_array_length(job.draft)-1 loop
  b:=job.draft->i; result:=p_manifest->i;
  if result->>'id' is distinct from b->>'id' then raise invalid_parameter_value;end if;
  if b->>'kind'='static' then
   if result<>b then raise invalid_parameter_value;end if;
  elsif b->>'kind'='reuse' then
   select value into original from jsonb_array_elements(prior) x where x->>'id'=b->>'id';
   if (result-'hidden') is distinct from (original-'hidden') or result->'hidden' is distinct from b->'hidden' then raise invalid_parameter_value;end if;
  else
   if result->>'kind'<>'translated' or result->'hidden' is distinct from b->'hidden' or result->'source' is distinct from b
    or jsonb_typeof(result->'translations') is distinct from 'object' or (select count(*) from jsonb_object_keys(result->'translations'))<>11 then raise invalid_parameter_value;end if;
   foreach target in array targets loop
    tr:=result->'translations'->target;
    if jsonb_typeof(tr) is distinct from 'object' or jsonb_typeof(tr->'title1') is distinct from 'string' or jsonb_typeof(tr->'title2') is distinct from 'string'
     or (length(trim(b->>'title1'))>0 and length(trim(tr->>'title1'))=0) or (length(trim(b->>'title2'))>0 and length(trim(tr->>'title2'))=0)
     or char_length(tr->>'title1')>1200 or char_length(tr->>'title2')>1200
     or jsonb_typeof(tr->'sections') is distinct from 'array' or jsonb_array_length(tr->'sections')<>jsonb_array_length(b->'sections') then raise invalid_parameter_value;end if;
    for k in 0..jsonb_array_length(b->'sections')-1 loop
     item:=tr->'sections'->k;original:=b->'sections'->k;
     if item->>'type' is distinct from original->>'type' or item->>'url' is distinct from original->>'url' or jsonb_typeof(item->'text') is distinct from 'string'
      or char_length(item->>'text')>12000 or (length(trim(original->>'text'))>0 and length(trim(item->>'text'))=0) then raise invalid_parameter_value;end if;
    end loop;
   end loop;
  end if;
 end loop;
 insert into nardino_internal.article_publication_sources(revision,draft,archived_manifest) values(p_request,job.draft,prior);
 insert into public.nardino_articles_publication_stage(page,revision,manifest) values('backgammon',p_request,p_manifest)
 on conflict(page) do update set revision=excluded.revision,manifest=excluded.manifest,published_at=now();
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $$;
revoke all on function public.nardino_articles_commit(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_articles_commit(uuid,jsonb) to service_role;

create or replace function public.nardino_learning_admin_get(p_format text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.nardino_articles_publication_stage%rowtype; source jsonb;
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_format is null or p_format not in ('international','traditional') then raise invalid_parameter_value;end if;
 select * into p from public.nardino_articles_publication_stage where page='learning-'||p_format;
 if not found then return null;end if;
 select draft into source from nardino_internal.article_publication_sources where revision=p.revision;
 return jsonb_build_object('revision',p.revision,'manifest',p.manifest,'draft',source);
end $$;
revoke all on function public.nardino_learning_admin_get(text) from public,anon,authenticated;
grant execute on function public.nardino_learning_admin_get(text) to authenticated;


create or replace function public.nardino_learning_reserve(p_format text,p_request uuid,p_base uuid,p_draft jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); current_revision uuid; prior jsonb; existing nardino_internal.academy_note_jobs%rowtype;
 job nardino_internal.article_publication_jobs%rowtype; page_key text; allowed_ids text[]; b jsonb; item jsonb; cost integer:=0; text_count integer; ids text[]:=array[]::text[];
begin
 if not nardino_internal.is_test_origin() or actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_format is null or p_format not in ('international','traditional') then raise invalid_parameter_value;end if;
 page_key:='learning-'||p_format;
 allowed_ids:=array['setup','physical-dice','moves','bar-entry','bearing-off','game-and-match','sources']||case when p_format='international' then array['opening-wbgf','cube','scoring-wbgf','event-play'] else array['opening-irn','home-hit','last-checker','iran-six-five','scoring-irn','touch-move'] end;
 if p_request is null or jsonb_typeof(p_draft) is distinct from 'array' or jsonb_array_length(p_draft)>50 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
  if not found or existing.deployment<>'test' or existing.actor<>actor_id or job.page is distinct from page_key or job.draft<>p_draft or job.base_revision is distinct from p_base then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication_stage where page=page_key;
 if current_revision is distinct from p_base then raise exception 'Page changed; reload before publishing';end if;
 if exists(select 1 from nardino_internal.academy_note_jobs where page_prefix='learning:backgammon:'||p_format||':visual' and status='pending' and created_at>now()-interval '5 minutes') then raise exception 'Publication in progress';end if;
 for b in select value from jsonb_array_elements(p_draft) loop
  if jsonb_typeof(b) is distinct from 'object' or b->>'id' is null or b->>'id' !~ '^[a-zA-Z0-9_-]{1,64}$' or b->>'id'=any(ids) or jsonb_typeof(b->'hidden') is distinct from 'boolean' then raise invalid_parameter_value;end if;
  ids:=array_append(ids,b->>'id');
  if b->>'kind'='static' then
   if not (b->>'id'=any(allowed_ids)) then raise invalid_parameter_value;end if;
  elsif b->>'kind'='reuse' then
   if prior is null or not exists(select 1 from jsonb_array_elements(prior) x where x->>'id'=b->>'id' and x->>'kind'='translated') then raise invalid_parameter_value;end if;
  elsif b->>'kind'='edit' then
   if not(b->>'id'=any(allowed_ids)) and b->>'id' !~ '^block-[0-9a-f-]{36}$' then raise invalid_parameter_value;end if;
   if jsonb_typeof(b->'title1') is distinct from 'string' or char_length(b->>'title1')>500
    or jsonb_typeof(b->'title2') is distinct from 'string' or char_length(b->>'title2')>500
    or jsonb_typeof(b->'sections') is distinct from 'array' or jsonb_array_length(b->'sections')>60
    or (b->>'source' is not null and b->>'source' !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
   text_count:=char_length(b->>'title1')+char_length(b->>'title2')+2;
   for item in select value from jsonb_array_elements(b->'sections') loop
    if item->>'type' is null or item->>'type' not in ('paragraph','heading','caption','link','image') or jsonb_typeof(item->'text') is distinct from 'string' or char_length(item->>'text')>4000 then raise invalid_parameter_value;end if;
    if item->>'type'='link' and (item->>'url' is null or item->>'url' !~ '^https://[^[:space:]]+$') then raise invalid_parameter_value;end if;
    if item->>'type'='image' and (item->>'url' is null or item->>'url' !~ '^[A-Za-z0-9_/-]+[.](webp|png|jpg|jpeg|svg)$') then raise invalid_parameter_value;end if;
    text_count:=text_count+char_length(item->>'text')+1;
   end loop;
   if text_count>5000 then raise exception 'One changed block exceeds 5000 characters; split it';end if;
   cost:=cost+text_count*12;
  else raise invalid_parameter_value;end if;
 end loop;
 if cost>96000 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now()-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars,deployment) values(p_request,'learning:backgammon:'||p_format||':visual',actor_id,'',cost,'test');
 insert into nardino_internal.article_publication_jobs(request_id,base_revision,draft,page) values(p_request,p_base,p_draft,page_key);
 return jsonb_build_object('state','pending','new',true,'prior',coalesce(prior,'[]'::jsonb));
end $$;
revoke all on function public.nardino_learning_reserve(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_learning_reserve(text,uuid,uuid,jsonb) to authenticated;


create or replace function public.nardino_learning_commit(p_request uuid,p_manifest jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare j nardino_internal.academy_note_jobs%rowtype; job nardino_internal.article_publication_jobs%rowtype; current_revision uuid; prior jsonb;
 b jsonb; result jsonb; original jsonb; tr jsonb; item jsonb; target text; i int; k int; targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.deployment<>'test' or j.page_prefix not in ('learning:backgammon:international:visual','learning:backgammon:traditional:visual') then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication_stage where page=job.page;
 if job.page not in ('learning-international','learning-traditional') or job.base_revision is distinct from current_revision or j.status<>'pending' or j.created_at<now()-interval '5 minutes'
 or not exists(select 1 from public.nardino_admins a where a.user_id=j.actor)
 or jsonb_typeof(p_manifest) is distinct from 'array' or jsonb_array_length(p_manifest)<>jsonb_array_length(job.draft) then raise invalid_parameter_value;end if;
 for i in 0..jsonb_array_length(job.draft)-1 loop
  b:=job.draft->i; result:=p_manifest->i;
  if result->>'id' is distinct from b->>'id' then raise invalid_parameter_value;end if;
  if b->>'kind'='static' then
   if result<>b then raise invalid_parameter_value;end if;
  elsif b->>'kind'='reuse' then
   select value into original from jsonb_array_elements(prior) x where x->>'id'=b->>'id';
   if (result-'hidden') is distinct from (original-'hidden') or result->'hidden' is distinct from b->'hidden' then raise invalid_parameter_value;end if;
  else
   if result->>'kind'<>'translated' or result->'hidden' is distinct from b->'hidden' or result->'source' is distinct from b
    or jsonb_typeof(result->'translations') is distinct from 'object' or (select count(*) from jsonb_object_keys(result->'translations'))<>11 then raise invalid_parameter_value;end if;
   foreach target in array targets loop
    tr:=result->'translations'->target;
    if jsonb_typeof(tr) is distinct from 'object' or jsonb_typeof(tr->'title1') is distinct from 'string' or jsonb_typeof(tr->'title2') is distinct from 'string'
     or (length(trim(b->>'title1'))>0 and length(trim(tr->>'title1'))=0) or (length(trim(b->>'title2'))>0 and length(trim(tr->>'title2'))=0)
     or char_length(tr->>'title1')>1200 or char_length(tr->>'title2')>1200
     or jsonb_typeof(tr->'sections') is distinct from 'array' or jsonb_array_length(tr->'sections')<>jsonb_array_length(b->'sections') then raise invalid_parameter_value;end if;
    for k in 0..jsonb_array_length(b->'sections')-1 loop
     item:=tr->'sections'->k;original:=b->'sections'->k;
     if item->>'type' is distinct from original->>'type' or item->>'url' is distinct from original->>'url' or jsonb_typeof(item->'text') is distinct from 'string'
      or char_length(item->>'text')>12000 or (length(trim(original->>'text'))>0 and length(trim(item->>'text'))=0) then raise invalid_parameter_value;end if;
    end loop;
   end loop;
  end if;
 end loop;
 insert into nardino_internal.article_publication_sources(revision,draft,archived_manifest) values(p_request,job.draft,prior);
 insert into public.nardino_articles_publication_stage(page,revision,manifest) values(job.page,p_request,p_manifest)
 on conflict(page) do update set revision=excluded.revision,manifest=excluded.manifest,published_at=now();
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $$;
revoke all on function public.nardino_learning_commit(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_learning_commit(uuid,jsonb) to service_role;


create or replace function public.nardino_note_publish_check(p_request uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select nardino_internal.is_test_origin() and coalesce(nardino_internal.is_nardino_admin(),false) and exists(select 1 from nardino_internal.academy_note_jobs where request_id=p_request and actor=auth.uid() and deployment='test' and status='pending' and created_at>now()-interval '5 minutes')
$$;
revoke all on function public.nardino_note_publish_check(uuid) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_check(uuid) to authenticated;
create or replace function public.nardino_note_publish_fail(p_request uuid)
returns void language sql security definer set search_path='' as $$
 update nardino_internal.academy_note_jobs set status='failed',completed_at=now() where request_id=p_request and deployment='test' and status='pending'
$$;
revoke all on function public.nardino_note_publish_fail(uuid) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_fail(uuid) to service_role;
create or replace function public.nardino_stage_event_create(p_title_en text,p_title_fa text,p_body_en text,p_body_fa text,p_location text,p_starts_at timestamptz,p_published boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_location is null or p_starts_at is null or p_published is null then raise invalid_parameter_value;end if;
 insert into public.nardino_news_stage(title_en,title_fa,body_en,body_fa,category,location,starts_at,published,created_by)
 values(p_title_en,p_title_fa,p_body_en,p_body_fa,'in_person',p_location,p_starts_at,p_published,auth.uid());return true;
end $$;
revoke all on function public.nardino_stage_event_create(text,text,text,text,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.nardino_stage_event_create(text,text,text,text,text,timestamptz,boolean) to authenticated;
commit;
