-- Proposal only. Apply after explicit approval; affects only the isolated preview schema/table.
begin;
create table if not exists nardino_internal.tournament_preview_items (
 id uuid primary key default gen_random_uuid(),
 preset text not null check (preset in ('two-day','three-day','saturday','sunday','monthly')),
 title text not null check (char_length(btrim(title)) between 3 and 100),
 starts_at timestamptz not null,
 ends_at timestamptz not null check (ends_at>starts_at),
 registration_opens_at timestamptz not null,
 registration_closes_at timestamptz not null,
 revision integer not null default 1 check (revision>0),
 updated_at timestamptz not null default now(),
 check(registration_opens_at<registration_closes_at and registration_closes_at<=starts_at)
);
alter table nardino_internal.tournament_preview_items enable row level security;
revoke all on nardino_internal.tournament_preview_items from public,anon,authenticated;

-- Only deliberately published preview content; no identities, registration or real tournament data.
create or replace function public.nardino_tournament_preview_list()
returns jsonb language sql stable security definer set search_path=''
as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',id,'preset',preset,'title',title,'starts_at',starts_at,'ends_at',ends_at,
  'registration_opens_at',registration_opens_at,'registration_closes_at',registration_closes_at,
  'revision',revision) order by starts_at,id),'[]'::jsonb)
 from nardino_internal.tournament_preview_items;
$$;
revoke all on function public.nardino_tournament_preview_list() from public;
grant execute on function public.nardino_tournament_preview_list() to anon,authenticated;

create or replace function public.nardino_tournament_preview_publish(
 p_id uuid,p_revision integer,p_preset text,p_title text,p_start timestamptz,p_end timestamptz)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
 if not coalesce(nardino_internal.is_nardino_admin() and nardino_internal.program_owner(),false) then
  raise insufficient_privilege;
 end if;
 -- Serialize preview publications so capacity is enforced under concurrent requests.
 perform pg_catalog.pg_advisory_xact_lock(16930983,769);
 if p_preset is null or p_preset not in ('two-day','three-day','saturday','sunday','monthly')
  or p_title is null or char_length(btrim(p_title)) not between 3 and 100
  or p_start is null or p_end is null or p_end<=p_start
  or p_start<=now() or p_start>now()+interval '2 years' or p_end>p_start+interval '32 days' then
  raise exception 'Invalid tournament preview';
 end if;
 if p_id is null then
  if (select count(*) from nardino_internal.tournament_preview_items)>=100 then
   raise exception 'Preview capacity reached';
  end if;
  insert into nardino_internal.tournament_preview_items(
   preset,title,starts_at,ends_at,registration_opens_at,registration_closes_at)
  values(p_preset,btrim(p_title),p_start,p_end,p_start-interval '7 days',p_start)
  returning id into v_id;
 else
  update nardino_internal.tournament_preview_items
   set preset=p_preset,title=btrim(p_title),starts_at=p_start,ends_at=p_end,
       registration_opens_at=p_start-interval '7 days',registration_closes_at=p_start,
       revision=revision+1,updated_at=now()
   where id=p_id and revision=p_revision
   returning id into v_id;
  if v_id is null then raise exception 'Preview changed; refresh'; end if;
 end if;
 return v_id;
end;
$$;
revoke all on function public.nardino_tournament_preview_publish(uuid,integer,text,text,timestamptz,timestamptz) from public,anon;
grant execute on function public.nardino_tournament_preview_publish(uuid,integer,text,text,timestamptz,timestamptz) to authenticated;
commit;
