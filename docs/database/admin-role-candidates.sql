-- MAIN-admin verified account picker and explicit delegated role grant/revoke.
begin;
create table if not exists nardino_internal.admin_role_config(singleton boolean primary key default true check(singleton),granular_enforcement_ready boolean not null default false);
insert into nardino_internal.admin_role_config(singleton) values(true) on conflict do nothing;
alter table nardino_internal.admin_role_config enable row level security;
revoke all on nardino_internal.admin_role_config from public,anon,authenticated;
create table if not exists nardino_internal.admin_role_audit(
 id uuid primary key default gen_random_uuid(),actor_id uuid not null,target_id uuid not null,
 action text not null check(action in ('grant','revoke')),created_at timestamptz not null default now()
);
alter table nardino_internal.admin_role_audit enable row level security;
revoke all on nardino_internal.admin_role_audit from public,anon,authenticated;
create or replace function nardino_internal.fresh_main_admin() returns boolean
 language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(nardino_internal.is_nardino_admin(),false)
 and exists(select 1 from public.nardino_admins where user_id=auth.uid() and role='super_admin')
 and exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))
 $$;
revoke all on function nardino_internal.fresh_main_admin() from public,anon,authenticated;
create or replace function public.nardino_admin_add_candidates(p_search text default '',p_offset integer default 0,p_limit integer default 40) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
 declare q text:=btrim(coalesce(p_search,''));total bigint;items jsonb;missing_email_count bigint;
 begin
  if not nardino_internal.fresh_main_admin() then raise insufficient_privilege;end if;
  if char_length(q)>254 or p_offset is null or p_offset<0 or p_offset>100000 or p_limit is null or p_limit<1 or p_limit>100 then raise invalid_parameter_value;end if;
  with eligible as (
   select u.email,p.username,p.user_id is not null as profile_complete,u.email_confirmed_at is not null as confirmed,u.created_at,u.id
   from auth.users u left join public.nardino_card_player_profiles p on p.user_id=u.id
   where u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
    and u.email is not null and btrim(u.email)<>'' and u.id<>auth.uid()
    and not exists(select 1 from public.nardino_admins a where a.user_id=u.id)
    and (q='' or strpos(lower(u.email),lower(q))>0 or strpos(lower(coalesce(p.username,'')),lower(q))>0)
  ), page as (select * from eligible order by lower(email),id offset p_offset limit p_limit)
  select (select count(*) from eligible),coalesce((select jsonb_agg(jsonb_build_object('email',email,'username',username,'profile_complete',profile_complete,'confirmed',confirmed) order by lower(email),id) from page),'[]'::jsonb)
   into total,items;
  select count(*) into missing_email_count from auth.users u where u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and u.id<>auth.uid()
   and not exists(select 1 from public.nardino_admins a where a.user_id=u.id) and (u.email is null or btrim(u.email)='');
  return jsonb_build_object('total',total,'offset',p_offset,'limit',p_limit,'items',items,'missing_email_count',missing_email_count,'grant_enabled',coalesce((select granular_enforcement_ready from nardino_internal.admin_role_config where singleton),false));
 end $$;
revoke all on function public.nardino_admin_add_candidates(text,integer,integer) from public,anon;
grant execute on function public.nardino_admin_add_candidates(text,integer,integer) to authenticated;
-- Remove only NARDINO delegated admin privileges; never delete the account or other roles.
create or replace function public.nardino_admin_revoke(p_target uuid) returns boolean
 language plpgsql security definer set search_path='' as $$
 declare removed uuid;
 begin
 if not nardino_internal.fresh_main_admin() then raise insufficient_privilege;end if;
 if p_target is null or p_target=auth.uid() then return false;end if;
 delete from public.nardino_admins a where a.user_id=p_target and a.role='admin'
 and not exists(select 1 from nardino_internal.admin_bootstrap b join auth.users u on lower(u.email)=b.email where u.id=p_target)
 returning a.user_id into removed;
 if removed is null then return false;end if;
 insert into nardino_internal.admin_role_audit(actor_id,target_id,action) values(auth.uid(),removed,'revoke');
 return true;
 end $$;
revoke all on function public.nardino_admin_revoke(uuid) from public,anon;
grant execute on function public.nardino_admin_revoke(uuid) to authenticated;
commit;
