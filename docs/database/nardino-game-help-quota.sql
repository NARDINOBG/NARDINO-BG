-- Install only before enabling the AI provider. No account, room, board or ticket access.
begin;
create schema if not exists nardino_help_private;
revoke all on schema nardino_help_private from public, anon, authenticated;
grant usage on schema nardino_help_private to service_role;
create table if not exists nardino_help_private.daily_counts (
  quota_day date not null,
  bucket uuid not null,
  calls integer not null check (calls > 0),
  primary key (quota_day,bucket)
);
alter table nardino_help_private.daily_counts enable row level security;
revoke all on nardino_help_private.daily_counts from public, anon, authenticated;
grant select,insert,update,delete on nardino_help_private.daily_counts to service_role;

create or replace function public.nardino_help_take_quota_v1(p_account uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  global_bucket constant uuid := '00000000-0000-0000-0000-000000000000';
  n integer;
begin
  if p_account is null or p_account=global_bucket then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(748221115, today - date '2000-01-01');
  select calls into n from nardino_help_private.daily_counts where quota_day=today and bucket=global_bucket;
  if coalesce(n,0)>=250 then return false; end if;
  select calls into n from nardino_help_private.daily_counts where quota_day=today and bucket=p_account;
  if coalesce(n,0)>=12 then return false; end if;
  insert into nardino_help_private.daily_counts as t values (today,global_bucket,1),(today,p_account,1)
    on conflict(quota_day,bucket) do update set calls=t.calls+1;
  delete from nardino_help_private.daily_counts where quota_day<today-2;
  return true;
end;
$$;
revoke all on function public.nardino_help_take_quota_v1(uuid) from public, anon, authenticated;
grant execute on function public.nardino_help_take_quota_v1(uuid) to service_role;
commit;
