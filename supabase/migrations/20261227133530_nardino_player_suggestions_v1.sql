-- Only verified players can look up a bounded set of public handles.
create table if not exists nardino_internal.player_suggestion_quota (
 user_id uuid primary key references auth.users(id) on delete cascade,
 window_start timestamptz not null,
 hits smallint not null check (hits between 1 and 36)
);
alter table nardino_internal.player_suggestion_quota enable row level security;
revoke all on nardino_internal.player_suggestion_quota from public, anon, authenticated;
create or replace function nardino_internal.find_public_player_suggestions(p_prefix text)
returns table(username text, public_player_id text)
language plpgsql volatile security definer set search_path = ''
as $$
declare
 me uuid:=auth.uid();
 q text:=lower(btrim(coalesce(p_prefix,'')));
 t timestamptz:=date_trunc('minute',statement_timestamp());
 admitted smallint;
begin
 if me is null or not exists (
  select 1 from auth.users u join public.nardino_card_player_profiles p on p.user_id=u.id
  where u.id=me and u.email_confirmed_at is not null and not u.is_anonymous
 ) then raise insufficient_privilege; end if;
 if q !~ '^[a-z0-9][a-z0-9_.-]{2,23}$' then return; end if;
 insert into nardino_internal.player_suggestion_quota as quota(user_id,window_start,hits)
 values (me,t,1) on conflict (user_id) do update set
  window_start=excluded.window_start,
  hits=case when quota.window_start=excluded.window_start then quota.hits+1 else 1 end
 where quota.window_start<>excluded.window_start or quota.hits<36
 returning hits into admitted;
 if admitted is null then raise sqlstate 'PT429' using message='Too many player searches. Try again in a minute.'; end if;
 return query
 select p.username,p.public_player_id
 from public.nardino_card_player_profiles p
 join auth.users u on u.id=p.user_id
 where p.user_id<>me and u.email_confirmed_at is not null and not u.is_anonymous
  and starts_with(lower(p.username),q)
 order by (lower(p.username)=q) desc,lower(p.username)
 limit 8;
end;
$$;
revoke all on function nardino_internal.find_public_player_suggestions(text) from public, anon, authenticated;
grant execute on function nardino_internal.find_public_player_suggestions(text) to authenticated;
create or replace function public.nardino_player_suggestions_v1(p_prefix text)
returns table(username text, public_player_id text)
language sql volatile security invoker set search_path = ''
as $$ select * from nardino_internal.find_public_player_suggestions(p_prefix) $$;
revoke all on function public.nardino_player_suggestions_v1(text) from public, anon, authenticated;
grant execute on function public.nardino_player_suggestions_v1(text) to authenticated;
notify pgrst,'reload schema';
