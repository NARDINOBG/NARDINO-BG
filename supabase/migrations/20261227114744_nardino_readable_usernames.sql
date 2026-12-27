-- Extend accepted format without renaming rows or changing authentication, grants, or search.
-- Unmarked signup requests from the current live UI retain the legacy rule.
set local lock_timeout = '3s';
alter table public.nardino_card_player_profiles
 drop constraint nardino_card_player_profiles_username_check,
 add constraint nardino_card_player_profiles_username_check check ((username ~ '^[A-Za-z0-9_]{3,24}$' or (char_length(username) between 3 and 24 and username ~ '[A-Za-z]' and username ~ '[0-9.-]' and username ~ '^[A-Za-z0-9]+([.-][A-Za-z0-9]+)*$')));

CREATE OR REPLACE FUNCTION nardino_internal.save_registration_acceptance(p_user uuid, m jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 expected jsonb:='["terms","privacy","financial","identity","fair-play","responsible","tournaments","complaints","security","termination"]';
 given_name text:=m->>'first_name';
 family_name text:=m->>'last_name';
 birth date;
begin
 if coalesce(given_name,'') !~ '^[A-Za-z]+([ ''-][A-Za-z]+)*$'
    or coalesce(family_name,'') !~ '^[A-Za-z]+([ ''-][A-Za-z]+)*$'
    or length(given_name)>60 or length(family_name)>60
    or not (case when m->>'nardino_username_format'='readable-v1' then (char_length(coalesce(m->>'nardino_username','')) between 3 and 24 and coalesce(m->>'nardino_username','') ~ '[A-Za-z]' and coalesce(m->>'nardino_username','') ~ '[0-9.-]' and coalesce(m->>'nardino_username','') ~ '^[A-Za-z0-9]+([.-][A-Za-z0-9]+)*$') else (coalesce(m->>'nardino_username','') ~ '^[A-Za-z0-9_]{3,24}$' or (char_length(coalesce(m->>'nardino_username','')) between 3 and 24 and coalesce(m->>'nardino_username','') ~ '[A-Za-z]' and coalesce(m->>'nardino_username','') ~ '[0-9.-]' and coalesce(m->>'nardino_username','') ~ '^[A-Za-z0-9]+([.-][A-Za-z0-9]+)*$')) end)
    or (m->>'legal_version') is distinct from '1.0'
    or (m->'legal_documents') is distinct from expected
    or coalesce(m->>'legal_language','') not in ('en','fa')
    or lower(m->>'signature') is distinct from lower(given_name||' '||family_name) then
  raise exception 'NARDINO_REGISTRATION_REQUIREMENTS';
 end if;
 birth:=nardino_internal.validate_registration_birth_date(m->>'birth_date');
 insert into nardino_internal.registration_acceptance(user_id,first_name,last_name,birth_date,signature,version,documents,language)
 values(p_user,given_name,family_name,birth,m->>'signature','1.0',expected,m->>'legal_language');
end $function$;

CREATE OR REPLACE FUNCTION public.nardino_finish_social_registration(p_details jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 me uuid:=auth.uid();
 email_address text;
 display_name text;
 existing_profile boolean;
begin
 select u.email,u.raw_user_meta_data->>'nardino_username' into email_address,display_name
 from auth.users u
 where u.id=me and u.email_confirmed_at is not null and not u.is_anonymous
  and exists(select 1 from auth.identities i where i.user_id=u.id and i.provider in ('google','apple'))
 for update;
 if email_address is null then raise insufficient_privilege; end if;
 if not exists(select 1 from nardino_internal.registration_acceptance a where a.user_id=me) then
  perform nardino_internal.save_registration_acceptance(me,coalesce(p_details,'{}'::jsonb));
  display_name:=p_details->>'nardino_username';
 end if;
 select exists(select 1 from public.nardino_card_player_profiles p where p.user_id=me) into existing_profile;
 if existing_profile then return; end if;
 if p_details is not null and (coalesce(display_name,'') ~ '^[A-Za-z0-9_]{3,24}$' or (char_length(coalesce(display_name,'')) between 3 and 24 and coalesce(display_name,'') ~ '[A-Za-z]' and coalesce(display_name,'') ~ '[0-9.-]' and coalesce(display_name,'') ~ '^[A-Za-z0-9]+([.-][A-Za-z0-9]+)*$')) then
  insert into public.nardino_card_player_profiles(user_id,username) values(me,display_name);
  return;
 end if;
 if (coalesce(display_name,'') ~ '^[A-Za-z0-9_]{3,24}$' or (char_length(coalesce(display_name,'')) between 3 and 24 and coalesce(display_name,'') ~ '[A-Za-z]' and coalesce(display_name,'') ~ '[0-9.-]' and coalesce(display_name,'') ~ '^[A-Za-z0-9]+([.-][A-Za-z0-9]+)*$')) then
  insert into public.nardino_card_player_profiles(user_id,username) values(me,display_name) on conflict do nothing;
  if found then return; end if;
 end if;
 insert into public.nardino_card_player_profiles(user_id,username)
 values(me,'Player'||substr(replace(gen_random_uuid()::text,'-',''),1,16));
end $function$;
