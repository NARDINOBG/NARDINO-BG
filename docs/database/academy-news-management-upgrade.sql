-- Additive visual News administration; does not change existing news content.
begin;
alter table nardino_internal.academy_note_jobs add column if not exists news_id uuid;
alter table nardino_internal.academy_note_jobs add column if not exists base_version text;
alter table nardino_internal.academy_note_jobs add column if not exists detected_source text;
create table if not exists nardino_internal.news_revision_archive(
 id uuid primary key default gen_random_uuid(),news_id uuid not null,action text not null check(action in ('edit','unpublish','restore')),
 actor uuid not null,snapshot jsonb not null,archived_at timestamptz not null default now()
);
alter table nardino_internal.news_revision_archive enable row level security;
revoke all on nardino_internal.news_revision_archive from public,anon,authenticated;
create or replace function public.nardino_news_edit_reserve(p_request uuid,p_news uuid,p_version text,p_text text,p_title text,p_source text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing nardino_internal.academy_note_jobs%rowtype; current_version text; p_page constant text:='news:backgammon'; cost integer; now_at timestamptz:=clock_timestamp(); actor_id uuid:=auth.uid();
begin
 if actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null or p_news is null or p_version is null or p_page is null or p_page !~ '^(articles|learning|news):(backgammon|hokm|shelem|blackjack|poker)$'
 or p_text is null or char_length(p_text)>4000 or p_title is null or char_length(p_title)>200 or ((length(trim(p_title))=0)<>(length(trim(p_text))=0)) or (p_source is not null and p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
 if p_page like 'news:%' and (p_page<>'news:backgammon' or char_length(p_title)>140 or char_length(p_text)>3000 or length(trim(p_title))=0 or length(trim(p_text))=0) then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if existing.actor<>actor_id or existing.page_prefix<>p_page or existing.news_id is distinct from p_news or existing.base_version is distinct from p_version or existing.source_text<>p_text or existing.source_title<>p_title or existing.source_hint is distinct from p_source then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 select md5(row_to_json(n)::text) into current_version from public.nardino_news n where n.id=p_news for update;
 if current_version is null or current_version<>p_version then raise exception 'News changed; reload before editing';end if;
 if exists(select 1 from nardino_internal.academy_note_jobs j where j.page_prefix=p_page and j.status='pending' and j.created_at>now_at-interval '5 minutes') then
  raise exception 'Publication already in progress';
 end if;
 cost:=(char_length(p_text)+char_length(p_title)+1)*12; -- conservative: 11 destinations plus detection, no refund on failure.
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now_at at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now_at-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,source_title,source_hint,reserved_chars,news_id,base_version) values(p_request,p_page,actor_id,p_text,p_title,p_source,cost,p_news,p_version);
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
 if not found then raise invalid_parameter_value;end if;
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
end $$;
revoke all on function public.nardino_note_publish_commit_v2(uuid,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_commit_v2(uuid,text,jsonb,jsonb) to service_role;




create or replace function public.nardino_news_manage_list(p_offset integer default 0,p_limit integer default 40)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb; total bigint;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_offset is null or p_offset<0 or p_limit is null or p_limit<1 or p_limit>100 then raise invalid_parameter_value;end if;
 select count(*) into total from public.nardino_news;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',n.id,'title_en',n.title_en,'title_fa',n.title_fa,'body_en',n.body_en,'body_fa',n.body_fa,'translations',n.translations,
  'category',n.category,'location',n.location,'starts_at',n.starts_at,'created_at',n.created_at,'published',n.published,
  'version',md5(row_to_json(n)::text),'original_title',j.source_title,'original_body',j.source_text,'original_language',j.source_language
 ) order by n.created_at desc,n.id),'[]'::jsonb) into items
 from (select * from public.nardino_news order by created_at desc,id limit p_limit offset p_offset)n
 left join lateral (select x.source_title,x.source_text,coalesce(x.detected_source,x.source_hint,case when x.source_title=n.title_en and x.source_text=n.body_en then 'en' when x.source_title=n.title_fa and x.source_text=n.body_fa then 'fa' end) as source_language
 from nardino_internal.academy_note_jobs x where x.page_prefix='news:backgammon' and x.status='published' and (x.news_id=n.id or x.request_id=n.id)
 order by x.completed_at desc limit 1) j on true;
 return jsonb_build_object('total',total,'items',items);
end $$;
revoke all on function public.nardino_news_manage_list(integer,integer) from public,anon,authenticated;
grant execute on function public.nardino_news_manage_list(integer,integer) to authenticated;

create or replace function public.nardino_news_set_published(p_news uuid,p_version text,p_published boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare current_version text; current_published boolean;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_news is null or p_version is null or p_published is null then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select md5(row_to_json(n)::text),n.published into current_version,current_published from public.nardino_news n where n.id=p_news for update;
 if current_version is null or current_version<>p_version then raise exception 'News changed; reload';end if;
 if current_published=p_published then return true;end if;
 insert into nardino_internal.news_revision_archive(news_id,action,actor,snapshot)
  select n.id,case when p_published then 'restore' else 'unpublish' end,auth.uid(),to_jsonb(n) from public.nardino_news n where n.id=p_news;
 update public.nardino_news set published=p_published where id=p_news;
 return true;
end $$;
revoke all on function public.nardino_news_set_published(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.nardino_news_set_published(uuid,text,boolean) to authenticated;
commit;
