-- Review-only visual Articles publication. No baseline data inserted or replaced.
begin;
create table if not exists public.nardino_articles_publication(
 page text primary key check(page='backgammon'), revision uuid not null, manifest jsonb not null, published_at timestamptz not null default now()
);
alter table public.nardino_articles_publication enable row level security;
revoke all on public.nardino_articles_publication from public,anon,authenticated;
grant select on public.nardino_articles_publication to anon,authenticated;
create policy articles_public_read on public.nardino_articles_publication for select to anon,authenticated using(true);
create table if not exists nardino_internal.article_publication_jobs(
 request_id uuid primary key references nardino_internal.academy_note_jobs(request_id), base_revision uuid, draft jsonb not null
);
create table if not exists nardino_internal.article_publication_sources(
 revision uuid primary key, draft jsonb not null, archived_manifest jsonb
);
alter table nardino_internal.article_publication_jobs enable row level security;
alter table nardino_internal.article_publication_sources enable row level security;
revoke all on nardino_internal.article_publication_jobs,nardino_internal.article_publication_sources from public,anon,authenticated;
create or replace function public.nardino_articles_admin_get()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.nardino_articles_publication%rowtype; source jsonb;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 select * into p from public.nardino_articles_publication where page='backgammon';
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
 if actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null or jsonb_typeof(p_draft) is distinct from 'array' or jsonb_array_length(p_draft)>50 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
  if not found or existing.actor<>actor_id or job.draft<>p_draft or job.base_revision is distinct from p_base then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication where page='backgammon';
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
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars) values(p_request,'articles:backgammon:visual',actor_id,'',cost);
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
 if not found or j.page_prefix<>'articles:backgammon:visual' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication where page='backgammon';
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
 insert into public.nardino_articles_publication(page,revision,manifest) values('backgammon',p_request,p_manifest)
 on conflict(page) do update set revision=excluded.revision,manifest=excluded.manifest,published_at=now();
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $$;
revoke all on function public.nardino_articles_commit(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.nardino_articles_commit(uuid,jsonb) to service_role;
commit;
