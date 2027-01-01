-- REVIEW ONLY: additive public news translations; does not insert or modify existing news.
begin;
alter table public.nardino_news add column if not exists translations jsonb;
alter table public.nardino_news add constraint nardino_news_translations_object check(translations is null or jsonb_typeof(translations)='object');
create or replace function public.nardino_note_publish_reserve_v2(p_request uuid,p_page text,p_text text,p_title text,p_source text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing nardino_internal.academy_note_jobs%rowtype; cost integer; now_at timestamptz:=clock_timestamp(); actor_id uuid:=auth.uid();
begin
 if actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null or p_page is null or p_page !~ '^(articles|learning|news):(backgammon|hokm|shelem|blackjack|poker)$'
 or p_text is null or char_length(p_text)>4000 or p_title is null or char_length(p_title)>200 or ((length(trim(p_title))=0)<>(length(trim(p_text))=0)) or (p_source is not null and p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
 if p_page like 'news:%' and (p_page<>'news:backgammon' or char_length(p_title)>140 or char_length(p_text)>3000 or length(trim(p_title))=0 or length(trim(p_text))=0) then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if existing.actor<>actor_id or existing.page_prefix<>p_page or existing.source_text<>p_text or existing.source_title<>p_title or existing.source_hint is distinct from p_source then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 if exists(select 1 from nardino_internal.academy_note_jobs j where j.page_prefix=p_page and j.status='pending' and j.created_at>now_at-interval '5 minutes') then
  raise exception 'Publication already in progress';
 end if;
 cost:=(char_length(p_text)+char_length(p_title)+1)*12; -- conservative: 11 destinations plus detection, no refund on failure.
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now_at at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now_at-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,source_title,source_hint,reserved_chars) values(p_request,p_page,actor_id,p_text,p_title,p_source,cost);
 return jsonb_build_object('state','pending','new',true);
end $$;
revoke all on function public.nardino_note_publish_reserve_v2(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_reserve_v2(uuid,text,text,text,text) to authenticated;



create or replace function public.nardino_note_publish_commit_v2(p_request uuid,p_source text,p_translations jsonb,p_titles jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare j nardino_internal.academy_note_jobs%rowtype; target text;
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
  insert into public.nardino_news(id,title_en,title_fa,body_en,body_fa,category,published,created_by,translations)
  values(p_request,p_titles->>'en',p_titles->>'fa',p_translations->>'en',p_translations->>'fa','news',true,j.actor,
   (select jsonb_object_agg(t,jsonb_build_object('title',p_titles->>t,'body',p_translations->>t)) from unnest(targets) t));
  update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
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



commit;
