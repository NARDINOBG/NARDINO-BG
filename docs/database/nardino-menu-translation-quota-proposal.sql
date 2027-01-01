-- REVIEW ONLY: menu translations share existing private academy ledger, no public note/menu writes.
-- Run after nardino-menu-management-proposal.sql. Same lock/key and caps as current note/shop reserves.
begin;
create table nardino_internal.nardino_menu_translation_results(
 request_id uuid primary key references nardino_internal.academy_note_jobs(request_id) on delete cascade,
 result jsonb not null
);
alter table nardino_internal.nardino_menu_translation_results enable row level security;
revoke all on nardino_internal.nardino_menu_translation_results from public,anon,authenticated;
create or replace function public.nardino_menu_translation_reserve(p_request uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid();job nardino_internal.academy_note_jobs%rowtype;item jsonb;seen text[]:='{}';id text;cost integer:=0;stamp timestamptz;cached jsonb;sub_ids text[]:=array['play-now','play-online','private-match','tournament','shop-launcher'];all_ids text[]:=array['play-now','play-online','private-match','tournament','shop-launcher','main-menu','account','friends','shop','board','dice','history','learning','news','feedback','contact','share','legal','sounds','language'];
begin
 if actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) or not coalesce(nardino_internal.confirmed_card_email(),false) then raise insufficient_privilege;end if;
 -- Require a recent real password-authenticated admin session; browser refresh/old bearer does not renew AMR.
 if not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr')='array' then auth.jwt()->'amr' else '[]'::jsonb end) a where a->>'method'='password' and case when coalesce(a->>'timestamp','')~'^[0-9]{1,16}$' then (a->>'timestamp')::numeric between extract(epoch from now())-1800 and extract(epoch from now())+60 else false end) then raise insufficient_privilege;end if;
 if p_request is null or jsonb_typeof(p_items) is distinct from 'array' or octet_length(p_items::text)>30000 then raise invalid_parameter_value;end if;
 if jsonb_array_length(p_items) not between 1 and 20 then raise invalid_parameter_value;end if;
 for item in select value from jsonb_array_elements(p_items) loop
  id:=item->>'id';
  if jsonb_typeof(item) is distinct from 'object' or (select count(*) from jsonb_object_keys(item))<>4 or not(item?'id' and item?'source' and item?'title' and item?'subtitle') or id is null or not(id=any(all_ids)) or id=any(seen)
    or item->>'source' is null or item->>'source' not in ('en','fa','ar','tr','de','fr','es','it','ru','zh','pt')
    or jsonb_typeof(item->'title') is distinct from 'string' or length(btrim(item->>'title'))=0 or char_length(item->>'title')>80 or item->>'title' ~ '[[:cntrl:]]' then raise invalid_parameter_value;end if;
  if id=any(sub_ids) then
   if jsonb_typeof(item->'subtitle') is distinct from 'string' or length(btrim(item->>'subtitle'))=0 or char_length(item->>'subtitle')>120 or item->>'subtitle' ~ '[[:cntrl:]]' then raise invalid_parameter_value;end if;
  elsif item->'subtitle' is distinct from 'null'::jsonb then raise invalid_parameter_value;end if;
  seen:=array_append(seen,id);cost:=cost+(char_length(item->>'title')+coalesce(char_length(item->>'subtitle'),0)+1)*12;
 end loop;
 perform pg_advisory_xact_lock(193204816);
 stamp:=clock_timestamp();
 select * into job from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if job.actor<>actor_id or job.page_prefix<>'menu:translation' or job.source_text<>p_items::text then raise invalid_parameter_value;end if;
  if job.status='published' then
   select result into cached from nardino_internal.nardino_menu_translation_results where request_id=p_request;
   if cached is null then raise exception 'Translation receipt missing';end if;
   return jsonb_build_object('state','translated','new',false,'result',cached);
  end if;
  if job.status='pending' and job.created_at<=stamp-interval '5 minutes' then
   update nardino_internal.academy_note_jobs set status='failed',completed_at=stamp where request_id=p_request;
   return jsonb_build_object('state','failed','new',false);
  end if;
  return jsonb_build_object('state',job.status,'new',false);
 end if;
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',stamp at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',stamp at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>stamp-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars) values(p_request,'menu:translation',actor_id,p_items::text,cost);
 return jsonb_build_object('state','pending','new',true);
end $$;
-- Service-only completion. Ledger 'published' is legacy accounting status for a completed provider job;
-- no publication API called, no academy note/news/menu draft or public config updated.
create or replace function public.nardino_menu_translation_finish(p_request uuid,p_result jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job nardino_internal.academy_note_jobs%rowtype;item jsonb;translated jsonb;id text;source text;items jsonb;cached jsonb;
begin
 perform pg_advisory_xact_lock(193204816);
 select * into job from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or job.page_prefix<>'menu:translation' then raise invalid_parameter_value;end if;
 if job.status='published' then select result into cached from nardino_internal.nardino_menu_translation_results where request_id=p_request;return jsonb_build_object('state','translated','result',cached);end if;
 if job.status<>'pending' then return jsonb_build_object('state','failed');end if;
 if p_result is null then update nardino_internal.academy_note_jobs set status='failed',completed_at=clock_timestamp() where request_id=p_request;return jsonb_build_object('state','failed');end if;
 items:=job.source_text::jsonb;
 if jsonb_typeof(p_result) is distinct from 'object' or octet_length(p_result::text)>100000 or (select count(*) from jsonb_object_keys(p_result))<>jsonb_array_length(items) then raise invalid_parameter_value;end if;
 for item in select value from jsonb_array_elements(items) loop
  id:=item->>'id';source:=item->>'source';translated:=p_result->id;
  if jsonb_typeof(translated) is distinct from 'object' or (select count(*) from jsonb_object_keys(translated))<>2 or not nardino_internal.nardino_menu_valid_localized(translated->'titles',80) or translated->'titles'->>source is distinct from item->>'title' then raise invalid_parameter_value;end if;
  if item->'subtitle'='null'::jsonb then if translated->'subtitles' is distinct from 'null'::jsonb then raise invalid_parameter_value;end if;
  elsif not nardino_internal.nardino_menu_valid_localized(translated->'subtitles',120) or translated->'subtitles'->>source is distinct from item->>'subtitle' then raise invalid_parameter_value;end if;
 end loop;
 insert into nardino_internal.nardino_menu_translation_results(request_id,result) values(p_request,p_result);
 update nardino_internal.academy_note_jobs set status='published',completed_at=clock_timestamp() where request_id=p_request;
 return jsonb_build_object('state','translated','result',p_result);
end $$;
revoke all on function public.nardino_menu_translation_reserve(uuid,jsonb),public.nardino_menu_translation_finish(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_menu_translation_reserve(uuid,jsonb) to authenticated;
grant execute on function public.nardino_menu_translation_finish(uuid,jsonb) to service_role;
-- Prevent note commits from processing non-note accounting entries.
CREATE OR REPLACE FUNCTION public.nardino_note_publish_commit(p_request uuid, p_source text, p_translations jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j nardino_internal.academy_note_jobs%rowtype; target text;
 targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.page_prefix !~ '^(articles|learning|news):(backgammon|hokm|shelem|blackjack|poker)$' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 if j.status<>'pending' or j.created_at<now()-interval '5 minutes' or not exists(select 1 from public.nardino_admins a where a.user_id=j.actor)
 or exists(select 1 from nardino_internal.academy_note_jobs x where x.page_prefix=j.page_prefix and x.created_at>j.created_at) then raise invalid_parameter_value;end if;
 if p_source is null or p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$' or jsonb_typeof(p_translations) is distinct from 'object'
 or (select count(*) from jsonb_object_keys(p_translations))<>11 then raise invalid_parameter_value;end if;
 foreach target in array targets loop
  if jsonb_typeof(p_translations->target) is distinct from 'string' or char_length(p_translations->>target)>12000
   or (length(trim(j.source_text))>0 and length(trim(p_translations->>target))=0)
   or (length(trim(j.source_text))=0 and p_translations->>target<>'') then raise invalid_parameter_value;end if;
  if (target=p_source or (target='zh' and p_source in ('zh-CN','zh-TW'))) and p_translations->>target<>j.source_text then raise invalid_parameter_value;end if;
 end loop;
 -- Archive existing public rows, including pre-feature legacy versions, in same transaction.
 insert into nardino_internal.academy_note_archive(revision,page,note)
  select p_request,page,note from public.nardino_academy_notes where page like j.page_prefix||':%' on conflict do nothing;
 foreach target in array targets loop
  insert into public.nardino_academy_notes(page,note) values(j.page_prefix||':'||target,p_translations->>target)
   on conflict(page) do update set note=excluded.note;
 end loop;
 insert into nardino_internal.academy_note_sources(page_prefix,source_text,source_language,revision)
 values(j.page_prefix,j.source_text,p_source,p_request)
 on conflict(page_prefix) do update set source_text=excluded.source_text,source_language=excluded.source_language,revision=excluded.revision,published_at=now();
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $function$
;
CREATE OR REPLACE FUNCTION public.nardino_note_publish_commit_v2(p_request uuid, p_source text, p_translations jsonb, p_titles jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j nardino_internal.academy_note_jobs%rowtype; target text; current_version text;
 targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.page_prefix !~ '^(articles|learning|news):(backgammon|hokm|shelem|blackjack|poker)$' then raise invalid_parameter_value;end if;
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
 if j.page_prefix='news:backgammon' then
  if char_length(p_titles->>'en')>140 or char_length(p_titles->>'fa')>140 or char_length(p_translations->>'en')>3000 or char_length(p_translations->>'fa')>3000 then raise invalid_parameter_value;end if;
  if j.news_id is not null then
   select md5(row_to_json(n)::text) into current_version from public.nardino_news n where n.id=j.news_id for update;
   if current_version is null or current_version<>j.base_version then raise exception 'News changed; reload before editing';end if;
   insert into nardino_internal.news_revision_archive(news_id,action,actor,snapshot)
    select n.id,'edit',j.actor,to_jsonb(n) from public.nardino_news n where n.id=j.news_id;
   update public.nardino_news set title_en=p_titles->>'en',title_fa=p_titles->>'fa',body_en=p_translations->>'en',body_fa=p_translations->>'fa',
    translations=(select jsonb_object_agg(t,jsonb_build_object('title',p_titles->>t,'body',p_translations->>t)) from unnest(targets) t)
    where id=j.news_id;
  else
   insert into public.nardino_news(id,title_en,title_fa,body_en,body_fa,category,published,created_by,translations)
    values(p_request,p_titles->>'en',p_titles->>'fa',p_translations->>'en',p_translations->>'fa','news',true,j.actor,
     (select jsonb_object_agg(t,jsonb_build_object('title',p_titles->>t,'body',p_translations->>t)) from unnest(targets) t));
  end if;
  update nardino_internal.academy_note_jobs set status='published',completed_at=now(),detected_source=p_source where request_id=p_request;
  return true;
 end if;
 -- Archive existing public rows, including pre-feature legacy versions, in same transaction.
 insert into nardino_internal.academy_note_archive(revision,page,note,title)
  select p_request,page,note,title from public.nardino_academy_notes where page like j.page_prefix||':%' on conflict do nothing;
 foreach target in array targets loop
  insert into public.nardino_academy_notes(page,note,title) values(j.page_prefix||':'||target,p_translations->>target,p_titles->>target)
   on conflict(page) do update set note=excluded.note,title=excluded.title;
 end loop;
 insert into nardino_internal.academy_note_sources(page_prefix,source_text,source_title,source_language,revision)
 values(j.page_prefix,j.source_text,j.source_title,p_source,p_request)
 on conflict(page_prefix) do update set source_text=excluded.source_text,source_title=excluded.source_title,source_language=excluded.source_language,revision=excluded.revision,published_at=now();
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $function$
;
commit;
