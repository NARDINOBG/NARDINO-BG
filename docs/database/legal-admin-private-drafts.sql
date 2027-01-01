-- REVIEW ONLY. No public policy or registration acceptance changes.
begin;
create table if not exists nardino_internal.legal_admin_draft_revisions(
 revision bigint primary key, actor uuid not null, policy_version text not null,
 source_locale text not null check(source_locale in ('en','fa')),
 documents jsonb not null, status text not null check(status in ('draft','review')),
 created_at timestamptz not null default now()
);
alter table nardino_internal.legal_admin_draft_revisions enable row level security;
revoke all on nardino_internal.legal_admin_draft_revisions from public,anon,authenticated;
create or replace function public.nardino_legal_draft_read()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d nardino_internal.legal_admin_draft_revisions%rowtype;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 select * into d from nardino_internal.legal_admin_draft_revisions order by revision desc limit 1;
 if not found then return null;end if;
 return jsonb_build_object('revision',d.revision,'locale',d.source_locale,'documents',d.documents,'status',d.status,'policy_version',d.policy_version);
end $$;
revoke all on function public.nardino_legal_draft_read() from public,anon,authenticated;
grant execute on function public.nardino_legal_draft_read() to authenticated;
create or replace function public.nardino_legal_draft_save(p_base_revision bigint,p_locale text,p_documents jsonb,p_review boolean,p_policy_version text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_revision bigint; new_revision bigint; d jsonb;b jsonb;k text;
 allowed constant text[]:=array['terms','privacy','financial','identity','fair-play','responsible','tournaments','complaints','security','termination'];
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_base_revision is null or p_base_revision<0 or p_locale is null or p_locale not in ('en','fa') or p_review is null
 or p_policy_version is null or length(p_policy_version)>40
 or jsonb_typeof(p_documents) is distinct from 'array' or octet_length(p_documents::text)>512000 then raise invalid_parameter_value;end if;
 if jsonb_array_length(p_documents)<>10 or (select count(distinct x->>'id') from jsonb_array_elements(p_documents) x)<>10 then raise invalid_parameter_value;end if;
 for d in select value from jsonb_array_elements(p_documents) loop
  if jsonb_typeof(d) is distinct from 'object' or not coalesce(d->>'id'=any(allowed),false) or jsonb_typeof(d->'title') is distinct from 'string' or char_length(d->>'title')>300 or length(trim(d->>'title'))=0 or jsonb_typeof(d->'blocks') is distinct from 'array' then raise invalid_parameter_value;end if;
  if jsonb_array_length(d->'blocks')>100 or (select count(distinct x->>'id') from jsonb_array_elements(d->'blocks') x)<>jsonb_array_length(d->'blocks') then raise invalid_parameter_value;end if;
  for b in select value from jsonb_array_elements(d->'blocks') loop
   if jsonb_typeof(b) is distinct from 'object' or jsonb_typeof(b->'id') is distinct from 'string' or b->>'id' !~ '^[a-zA-Z0-9-]{1,100}$' or jsonb_typeof(b->'hidden') is distinct from 'boolean' then raise invalid_parameter_value;end if;
   foreach k in array array['title1','title2','body'] loop
    if jsonb_typeof(b->k) is distinct from 'string' or char_length(b->>k)>(case when k='body' then 12000 else 500 end) then raise invalid_parameter_value;end if;
   end loop;
   if length(trim(b->>'title1'))=0 and length(trim(b->>'body'))=0 then raise invalid_parameter_value;end if;
  end loop;
 end loop;
 perform pg_advisory_xact_lock(193204819);
 select coalesce(max(revision),0) into current_revision from nardino_internal.legal_admin_draft_revisions;
 if current_revision<>p_base_revision then raise exception 'Legal draft revision changed';end if;
 new_revision:=current_revision+1;
 insert into nardino_internal.legal_admin_draft_revisions(revision,actor,policy_version,source_locale,documents,status)
 values(new_revision,auth.uid(),p_policy_version,p_locale,p_documents,case when p_review then 'review' else 'draft' end);
 return jsonb_build_object('revision',new_revision,'status',case when p_review then 'review' else 'draft' end);
end $$;
revoke all on function public.nardino_legal_draft_save(bigint,text,jsonb,boolean,text) from public,anon,authenticated;
grant execute on function public.nardino_legal_draft_save(bigint,text,jsonb,boolean,text) to authenticated;
commit;
