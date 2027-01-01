-- REVIEW ONLY: install with editor and Edge Function, not before. No translation is sent here.
begin;
create table if not exists nardino_internal.academy_note_jobs(
 request_id uuid primary key, page_prefix text not null, actor uuid not null,
 source_text text not null, source_hint text, reserved_chars integer not null,
 created_at timestamptz not null default now(), completed_at timestamptz,
 status text not null default 'pending' check(status in ('pending','published','failed'))
);
create index if not exists academy_note_job_created on nardino_internal.academy_note_jobs(created_at);
create index if not exists academy_note_job_page on nardino_internal.academy_note_jobs(page_prefix,created_at desc);
create table if not exists nardino_internal.academy_note_sources(
 page_prefix text primary key, source_text text not null, source_language text not null, revision uuid not null, published_at timestamptz not null default now()
);
create table if not exists nardino_internal.academy_note_archive(
 revision uuid not null, page text not null, note text not null, archived_at timestamptz not null default now(), primary key(revision,page)
);
alter table nardino_internal.academy_note_jobs enable row level security;
alter table nardino_internal.academy_note_sources enable row level security;
alter table nardino_internal.academy_note_archive enable row level security;
revoke all on nardino_internal.academy_note_jobs,nardino_internal.academy_note_sources,nardino_internal.academy_note_archive from public,anon,authenticated;
-- Prevent older editors bypassing atomic publication once deployed. Existing public reads remain unchanged.
revoke insert,update,delete on public.nardino_academy_notes from public,anon,authenticated;

create or replace function public.nardino_note_publish_reserve(p_request uuid,p_page text,p_text text,p_source text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing nardino_internal.academy_note_jobs%rowtype; cost integer; now_at timestamptz:=clock_timestamp(); actor_id uuid:=auth.uid();
begin
 if actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null or p_page is null or p_page !~ '^(articles|learning):(backgammon|hokm|shelem|blackjack|poker)$'
 or p_text is null or char_length(p_text)>4000 or (p_source is not null and p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if existing.actor<>actor_id or existing.page_prefix<>p_page or existing.source_text<>p_text or existing.source_hint is distinct from p_source then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 if exists(select 1 from nardino_internal.academy_note_jobs j where j.page_prefix=p_page and j.status='pending' and j.created_at>now_at-interval '5 minutes') then
  raise exception 'Publication already in progress';
 end if;
 cost:=char_length(p_text)*12; -- conservative: 11 destinations plus detection, no refund on failure.
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now_at at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now_at-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,source_hint,reserved_chars) values(p_request,p_page,actor_id,p_text,p_source,cost);
 return jsonb_build_object('state','pending','new',true);
end $$;
revoke all on function public.nardino_note_publish_reserve(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_reserve(uuid,text,text,text) to authenticated;

create or replace function public.nardino_note_publish_check(p_request uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(nardino_internal.is_nardino_admin(),false) and exists(select 1 from nardino_internal.academy_note_jobs where request_id=p_request and actor=auth.uid() and status='pending' and created_at>now()-interval '5 minutes')
$$;
revoke all on function public.nardino_note_publish_check(uuid) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_check(uuid) to authenticated;

create or replace function public.nardino_note_source(p_page text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s nardino_internal.academy_note_sources%rowtype;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_page is null or p_page !~ '^(articles|learning):(backgammon|hokm|shelem|blackjack|poker)$' then raise invalid_parameter_value;end if;
 select * into s from nardino_internal.academy_note_sources where page_prefix=p_page;
 if not found then return null;end if;
 return jsonb_build_object('text',s.source_text,'source',s.source_language,'revision',s.revision);
end $$;
revoke all on function public.nardino_note_source(text) from public,anon,authenticated;
grant execute on function public.nardino_note_source(text) to authenticated;

create or replace function public.nardino_note_publish_commit(p_request uuid,p_source text,p_translations jsonb)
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
end $$;
revoke all on function public.nardino_note_publish_commit(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_commit(uuid,text,jsonb) to service_role;

create or replace function public.nardino_note_publish_fail(p_request uuid)
returns void language sql security definer set search_path='' as $$
 update nardino_internal.academy_note_jobs set status='failed',completed_at=now() where request_id=p_request and status='pending'
$$;
revoke all on function public.nardino_note_publish_fail(uuid) from public,anon,authenticated;
grant execute on function public.nardino_note_publish_fail(uuid) to service_role;
-- Fixed-text provider probe: separate audit rows, no public note/source changes.
create table if not exists nardino_internal.academy_translation_probes(
 request_id uuid primary key, actor uuid not null, created_at timestamptz not null default now(),
 status text not null default 'pending' check(status in ('pending','passed','failed')), completed_at timestamptz
);
alter table nardino_internal.academy_translation_probes enable row level security;
revoke all on nardino_internal.academy_translation_probes from public,anon,authenticated;
create or replace function public.nardino_note_probe_reserve(p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing nardino_internal.academy_translation_probes%rowtype; actor_id uuid:=auth.uid();
begin
 if actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204817);
 select * into existing from nardino_internal.academy_translation_probes where request_id=p_request;
 if found then
  if existing.actor<>actor_id then raise insufficient_privilege;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 -- Maximum 3 distinct fixed-text probes globally each UTC day (~31k source chars/month worst case).
 if (select count(*) from nardino_internal.academy_translation_probes where created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=3 then raise exception 'Probe quota reached';end if;
 insert into nardino_internal.academy_translation_probes(request_id,actor) values(p_request,actor_id);
 return jsonb_build_object('state','pending','new',true);
end $$;
revoke all on function public.nardino_note_probe_reserve(uuid) from public,anon,authenticated;
grant execute on function public.nardino_note_probe_reserve(uuid) to authenticated;
create or replace function public.nardino_note_probe_check(p_request uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(nardino_internal.is_nardino_admin(),false) and exists(select 1 from nardino_internal.academy_translation_probes where request_id=p_request and actor=auth.uid() and status='pending' and created_at>now()-interval '5 minutes')
$$;
revoke all on function public.nardino_note_probe_check(uuid) from public,anon,authenticated;
grant execute on function public.nardino_note_probe_check(uuid) to authenticated;
create or replace function public.nardino_note_probe_finish(p_request uuid,p_passed boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update nardino_internal.academy_translation_probes set status=case when p_passed then 'passed' else 'failed' end,completed_at=now()
 where request_id=p_request and status='pending' and created_at>now()-interval '5 minutes';
 return found;
end $$;
revoke all on function public.nardino_note_probe_finish(uuid,boolean) from public,anon,authenticated;
grant execute on function public.nardino_note_probe_finish(uuid,boolean) to service_role;

commit;
