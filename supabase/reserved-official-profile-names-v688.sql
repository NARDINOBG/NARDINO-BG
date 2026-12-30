-- Reserve official profile names across account creation and profile updates.
-- Admin status is read solely from the existing server-owned admin membership.
create or replace function nardino_internal.is_reserved_player_name(p_name text)
returns boolean language sql immutable set search_path='' as $$
 select lower(regexp_replace(coalesce(p_name,''),'[^A-Za-z0-9]','','g')) ~ '(admin|nardino)'
$$;
revoke all on function nardino_internal.is_reserved_player_name(text) from public,anon,authenticated;
create or replace function nardino_internal.profile_reserved_name_allowed()
returns boolean language sql stable security definer set search_path='' as $$
 select nardino_internal.confirmed_card_email() and exists(select 1 from public.nardino_admins a where a.user_id=auth.uid())
$$;
revoke all on function nardino_internal.profile_reserved_name_allowed() from public,anon;
grant execute on function nardino_internal.profile_reserved_name_allowed() to authenticated;
create or replace function public.nardino_profile_can_use_reserved_name()
returns boolean language sql stable set search_path='' as $$
 select nardino_internal.profile_reserved_name_allowed()
$$;
revoke all on function public.nardino_profile_can_use_reserved_name() from public,anon;
grant execute on function public.nardino_profile_can_use_reserved_name() to authenticated;
create or replace function nardino_internal.reserve_official_player_names()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='UPDATE' and new.username is not distinct from old.username then return new;end if;
 if nardino_internal.is_reserved_player_name(new.username) and not exists(
  select 1 from public.nardino_admins a join auth.users u on u.id=a.user_id
  where a.user_id=new.user_id and u.email_confirmed_at is not null and not u.is_anonymous
  and (coalesce(u.raw_app_meta_data->>'provider','') not in('apple','google')
    or exists(select 1 from nardino_internal.registration_acceptance x where x.user_id=u.id))
 ) then
  raise exception 'This username is reserved for NARDINO administrators.' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function nardino_internal.reserve_official_player_names() from public,anon,authenticated;
create trigger nardino_reserve_official_player_names before insert or update of username on public.nardino_card_player_profiles
 for each row execute function nardino_internal.reserve_official_player_names();
create unique index nardino_official_single_names_ci on public.nardino_card_player_profiles(lower(username))
 where lower(username) in ('admin','nardino');