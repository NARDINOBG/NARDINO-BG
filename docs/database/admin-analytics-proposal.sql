-- REVIEW ONLY. Do not apply against the shared production Supabase project
-- until the user approves and the privacy disclosure and isolated tests pass.
-- This script does not backfill historical visitors or historical playing time.
begin;

-- Independent kill switch. Installing this migration is NOT permission to
-- collect. A reviewed, separately authorized server action must enable each
-- deployment. Missing settings also fail closed.
create table if not exists nardino_internal.analytics_collection_settings (
  deployment text primary key check (deployment in ('test','production')),
  enabled boolean not null default false,
  rate_minute timestamptz,
  rate_count integer not null default 0 check(rate_count between 0 and 600)
);
insert into nardino_internal.analytics_collection_settings(deployment)
values ('test'),('production') on conflict do nothing;
alter table nardino_internal.analytics_collection_settings enable row level security;
revoke all on nardino_internal.analytics_collection_settings from public,anon,authenticated;

create table if not exists nardino_internal.analytics_coverage (
  deployment text primary key check (deployment in ('test','production')),
  first_seen timestamptz not null default now()
);
create table if not exists nardino_internal.analytics_daily_visitors (
  deployment text not null check (deployment in ('test','production')),
  visit_day date not null,
  visitor_id uuid not null,
  first_seen timestamptz not null,
  last_seen timestamptz not null,
  last_page_view timestamptz,
  page_views integer not null default 0 check (page_views between 0 and 86400),
  primary key(deployment,visit_day,visitor_id)
);
create table if not exists nardino_internal.analytics_activity_buckets (
  deployment text not null check (deployment in ('test','production')),
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket_start timestamptz not null,
  playing boolean not null default false,
  primary key(deployment,user_id,bucket_start)
);
create index if not exists analytics_activity_bucket_time
  on nardino_internal.analytics_activity_buckets(deployment,bucket_start,user_id);

alter table nardino_internal.analytics_coverage enable row level security;
alter table nardino_internal.analytics_daily_visitors enable row level security;
alter table nardino_internal.analytics_activity_buckets enable row level security;
revoke all on nardino_internal.analytics_coverage,nardino_internal.analytics_daily_visitors,nardino_internal.analytics_activity_buckets
  from public,anon,authenticated;

-- One bounded, write-only RPC; no user-id parameter. Uses server time; never
-- accepts a timestamp, IP, raw URL, account details or a fingerprint.
-- Public SECURITY DEFINER wrapper is intentional because anon has no USAGE
-- on nardino_internal. It has no data-returning path or dynamic SQL.
create or replace function public.nardino_analytics_ping(
  p_deployment text,p_visitor uuid,p_page_view boolean default false,
  p_active boolean default false,p_playing boolean default false
) returns void language plpgsql security definer set search_path='' as $$
declare
  stamp timestamptz:=clock_timestamp();
  d date:=(stamp at time zone 'Australia/Melbourne')::date;
  uid uuid:=auth.uid();
  request_origin text:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'origin';
begin
  if p_deployment not in ('test','production') or p_deployment is null
    or p_visitor is null then return; end if;
  -- CORS origin is used only as an allowlist check; it is not captured.
  -- A direct non-browser client can spoof it: counts remain estimates.
  if not coalesce((p_deployment='test' and request_origin='https://nardinobg.github.io')
          or (p_deployment='production' and request_origin in ('https://nardino.games','https://www.nardino.games')),false) then return; end if;
  -- Fail closed on the server even if a modified client calls the RPC.
  if not exists(select 1 from nardino_internal.analytics_collection_settings s
    where s.deployment=p_deployment and s.enabled is true) then return; end if;
  -- One hard ceiling per deployed cohort (including untrusted anonymous IDs).
  -- UTC server minute, no IP/device fingerprint. Fail closed above the cap.
  update nardino_internal.analytics_collection_settings c
  set rate_count=case when c.rate_minute=date_trunc('minute',stamp) then c.rate_count+1 else 1 end,
      rate_minute=date_trunc('minute',stamp)
  where c.deployment=p_deployment and c.enabled is true
    and (c.rate_minute is distinct from date_trunc('minute',stamp) or c.rate_count<600);
  if not found then return; end if;
  -- Only count email-verified account time. Anonymous and unverified
  -- visitors still contribute to aggregate browser counts.
  insert into nardino_internal.analytics_coverage(deployment,first_seen)
  values(p_deployment,stamp) on conflict do nothing;

  insert into nardino_internal.analytics_daily_visitors(deployment,visit_day,visitor_id,first_seen,last_seen,last_page_view,page_views)
  values(p_deployment,d,p_visitor,stamp,stamp,case when p_page_view then stamp end,case when p_page_view then 1 else 0 end)
  on conflict(deployment,visit_day,visitor_id) do update
  set last_seen=excluded.last_seen,
      last_page_view=case when coalesce(p_page_view,false) and
        (nardino_internal.analytics_daily_visitors.last_page_view is null or nardino_internal.analytics_daily_visitors.last_page_view <= stamp-interval '1 second')
        then stamp else nardino_internal.analytics_daily_visitors.last_page_view end,
      page_views=least(86400,nardino_internal.analytics_daily_visitors.page_views +
        case when coalesce(p_page_view,false) and
          (nardino_internal.analytics_daily_visitors.last_page_view is null or nardino_internal.analytics_daily_visitors.last_page_view <= stamp-interval '1 second') then 1 else 0 end);
  if coalesce(p_active,false) and uid is not null
    and exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then
    -- A single 30-second server bucket per account even on multiple tabs.
    -- These are coarse telemetry estimates, not a game timer or billing data.
    insert into nardino_internal.analytics_activity_buckets(deployment,user_id,bucket_start,playing)
    values(p_deployment,uid,date_bin(interval '30 seconds',stamp,'1970-01-01 00:00:00+00'::timestamptz),coalesce(p_playing,false))
    on conflict(deployment,user_id,bucket_start) do update
      set playing=nardino_internal.analytics_activity_buckets.playing or excluded.playing;
  end if;
end $$;
revoke all on function public.nardino_analytics_ping(text,uuid,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.nardino_analytics_ping(text,uuid,boolean,boolean,boolean) to anon,authenticated;

create or replace function nardino_internal.admin_analytics_summary(
  p_from date,p_to date,p_deployment text default 'test'
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  lo timestamptz; hi timestamptz; coverage timestamptz;
  accounts_count bigint; confirmed_count bigint; profiles_count bigint;
  visits_count bigint; views_count bigint; active_count bigint; play_count bigint;
  total_seconds bigint; playing_seconds bigint; history_players bigint; history_participations bigint;
  days jsonb; eligible_count bigint;
begin
  if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then
    raise insufficient_privilege using message='Admin authentication required';
  end if;
  if p_from is null or p_to is null or p_from>p_to or p_to-p_from>89
    or p_to>(now() at time zone 'Australia/Melbourne')::date
    or p_deployment not in ('test','production') or p_deployment is null then
    raise invalid_parameter_value;
  end if;
  lo:=p_from::timestamp at time zone 'Australia/Melbourne';
  hi:=(p_to+1)::timestamp at time zone 'Australia/Melbourne';
  select first_seen into coverage from nardino_internal.analytics_coverage c where c.deployment=p_deployment;
  select count(*),count(*) filter(where u.email_confirmed_at is not null),
    count(*) filter(where u.created_at<hi and u.email_confirmed_at is not null and u.email_confirmed_at<hi)
    into accounts_count,confirmed_count,eligible_count
    from auth.users u where not coalesce(u.is_anonymous,false);
  select count(*) into profiles_count from public.nardino_card_player_profiles p join auth.users u on u.id=p.user_id
    where not coalesce(u.is_anonymous,false);

  -- Only emit telemetry numbers when coverage actually exists in the range.
  if coverage is not null and coverage<hi and exists(
    select 1 from nardino_internal.analytics_daily_visitors v where v.deployment=p_deployment and v.visit_day between p_from and p_to
  ) then
    select count(distinct visitor_id),coalesce(sum(page_views),0) into visits_count,views_count
      from nardino_internal.analytics_daily_visitors v where v.deployment=p_deployment and v.visit_day between p_from and p_to;
    select count(distinct b.user_id),count(distinct b.user_id) filter(where b.playing),
      count(*)*30,count(*) filter(where b.playing)*30
      into active_count,play_count,total_seconds,playing_seconds
      from nardino_internal.analytics_activity_buckets b where b.deployment=p_deployment and b.bucket_start>=lo and b.bucket_start<hi;
    if play_count=0 then play_count:=null;playing_seconds:=null;end if;
  end if;

  -- Historical results exist: they are participation rows for completed
  -- backgammon matches (one row/player/match), not measured activity minutes.
  select count(distinct m.user_id),count(*) into history_players,history_participations
    from nardino_internal.backgammon_progress_matches m join auth.users u on u.id=m.user_id
    where m.finished_at>=lo and m.finished_at<hi and not coalesce(u.is_anonymous,false);

  with dates as (
    select p_from+i as day from generate_series(0,p_to-p_from) i
  ), signup_counts as (
    select (u.created_at at time zone 'Australia/Melbourne')::date as day,
      count(*) signups,count(*) filter(where u.email_confirmed_at is not null) confirmed_signups
    from auth.users u where u.created_at>=lo and u.created_at<hi and not coalesce(u.is_anonymous,false) group by 1
  ), vcounts as (
    select v.visit_day as day,count(*) visitors,coalesce(sum(v.page_views),0) page_views
    from nardino_internal.analytics_daily_visitors v where v.deployment=p_deployment and v.visit_day between p_from and p_to group by 1
  ), acounts as (
    select (b.bucket_start at time zone 'Australia/Melbourne')::date as day,
      count(distinct b.user_id) active_players,count(*)*30 active_seconds,count(*) filter(where b.playing)*30 playing_seconds
    from nardino_internal.analytics_activity_buckets b where b.deployment=p_deployment and b.bucket_start>=lo and b.bucket_start<hi group by 1
  ), hcounts as (
    select (m.finished_at at time zone 'Australia/Melbourne')::date as day,count(distinct m.user_id) completed_players,count(*) participations
    from nardino_internal.backgammon_progress_matches m join auth.users u on u.id=m.user_id
    where m.finished_at>=lo and m.finished_at<hi and not coalesce(u.is_anonymous,false) group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('day',d.day,
    'signups',coalesce(s.signups,0),'confirmed_signups',coalesce(s.confirmed_signups,0),
    'visitors',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date then coalesce(v.visitors,0) end,
    'page_views',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date then coalesce(v.page_views,0) end,
    'active_players',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date then coalesce(a.active_players,0) end,
    'active_seconds',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date then coalesce(a.active_seconds,0) end,
    'playing_seconds',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date and a.playing_seconds>0 then a.playing_seconds end,
    'completed_players',coalesce(h.completed_players,0),'participations',coalesce(h.participations,0)) order by d.day),'[]'::jsonb)
    into days from dates d left join signup_counts s on d.day=s.day left join vcounts v on d.day=v.day left join acounts a on d.day=a.day left join hcounts h on d.day=h.day;

  return jsonb_build_object('timezone','Australia/Melbourne','deployment',p_deployment,'coverage_start',coverage,
    'collection_enabled',coalesce((select c.enabled from nardino_internal.analytics_collection_settings c where c.deployment=p_deployment),false),
    'registered_accounts',accounts_count,'confirmed_accounts',confirmed_count,'completed_profiles',profiles_count,
    'eligible_verified_accounts',eligible_count,'visitors',visits_count,'page_views',views_count,
    'active_players',active_count,'playing_players',play_count,'active_rate',
      case when eligible_count>0 and active_count is not null then round(100.0*active_count/eligible_count,1) end,
    'active_seconds',total_seconds,'playing_seconds',playing_seconds,
    'historical_completed_players',history_players,'historical_participations',history_participations,'days',days);
end $$;
revoke all on function nardino_internal.admin_analytics_summary(date,date,text) from public,anon,authenticated;
grant execute on function nardino_internal.admin_analytics_summary(date,date,text) to authenticated;

create or replace function public.nardino_admin_analytics_summary(p_from date,p_to date,p_deployment text default 'test')
returns jsonb language sql stable security invoker set search_path='' as $$
 select nardino_internal.admin_analytics_summary(p_from,p_to,p_deployment)
$$;
revoke all on function public.nardino_admin_analytics_summary(date,date,text) from public,anon,authenticated;
grant execute on function public.nardino_admin_analytics_summary(date,date,text) to authenticated;

create index if not exists analytics_activity_user_time
 on nardino_internal.analytics_activity_buckets(user_id,bucket_start desc);

create or replace function nardino_internal.admin_analytics_signups(
 p_day date,p_offset integer default 0,p_limit integer default 40,
 p_deployment text default 'test',p_from date default null,p_to date default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 items jsonb; total bigint; lo timestamptz; hi timestamptz;
 metric_lo timestamptz; metric_hi timestamptz; coverage timestamptz;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then
   raise insufficient_privilege using message='Admin authentication required';
 end if;
 p_from:=coalesce(p_from,p_day);p_to:=coalesce(p_to,p_day);
 if p_day is null or p_offset is null or p_limit is null or p_offset<0 or p_offset>100000
   or p_limit<1 or p_limit>100 or p_from>p_to or p_to-p_from>89
   or p_day<p_from or p_day>p_to or p_to>(now() at time zone 'Australia/Melbourne')::date
   or p_deployment is null or p_deployment not in ('test','production') then
   raise invalid_parameter_value;
 end if;
 lo:=p_day::timestamp at time zone 'Australia/Melbourne';
 hi:=(p_day+1)::timestamp at time zone 'Australia/Melbourne';
 metric_lo:=p_from::timestamp at time zone 'Australia/Melbourne';
 metric_hi:=(p_to+1)::timestamp at time zone 'Australia/Melbourne';
 select first_seen into coverage from nardino_internal.analytics_coverage c where c.deployment=p_deployment;
 select count(*) into total from auth.users u where not coalesce(u.is_anonymous,false) and u.created_at>=lo and u.created_at<hi;
 with page as (
   select u.id,u.created_at,u.email_confirmed_at is not null confirmed,
     case when strpos(coalesce(u.email,''),'@')>0 then
       left(split_part(u.email,'@',1),1)||'•••@'||split_part(u.email,'@',2)
       else null end as email_masked,
     p.username,p.public_player_id,p.country_code
   from auth.users u left join public.nardino_card_player_profiles p on p.user_id=u.id
   where not coalesce(u.is_anonymous,false) and u.created_at>=lo and u.created_at<hi
   order by u.created_at,u.id limit p_limit offset p_offset
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'created_at',r.created_at,'confirmed',r.confirmed,'email_masked',r.email_masked,'username',r.username,
   'player_id',r.public_player_id,'country',r.country_code,
   'last_seen',greatest(pres.last_seen,all_activity.last_seen),
   'last_gameplay',greatest(history.last_gameplay,all_activity.last_playing),
   'last_completed_backgammon',history.last_gameplay,
   'active_seconds',case when coverage is not null and coverage<metric_hi and exists(select 1 from nardino_internal.analytics_daily_visitors v where v.deployment=p_deployment and v.visit_day between p_from and p_to) then selected_activity.active_seconds end,
   'playing_seconds',case when coverage is not null and coverage<metric_hi and exists(select 1 from nardino_internal.analytics_daily_visitors v where v.deployment=p_deployment and v.visit_day between p_from and p_to) and selected_activity.playing_seconds>0 then selected_activity.playing_seconds end
 ) order by r.created_at,r.id),'[]'::jsonb)
 into items from page r
 left join nardino_internal.site_player_presence pres on pres.user_id=r.id
 left join lateral (
   select max(b.bucket_start) last_seen,max(b.bucket_start) filter(where b.playing) last_playing
   from nardino_internal.analytics_activity_buckets b where b.user_id=r.id
 ) all_activity on true
 left join lateral (
   select max(m.finished_at) last_gameplay from nardino_internal.backgammon_progress_matches m where m.user_id=r.id
 ) history on true
 left join lateral (
   select count(*)*30 active_seconds,count(*) filter(where b.playing)*30 playing_seconds
   from nardino_internal.analytics_activity_buckets b
   where b.user_id=r.id and b.deployment=p_deployment and b.bucket_start>=metric_lo and b.bucket_start<metric_hi
 ) selected_activity on true;
 return jsonb_build_object('day',p_day,'total',total,'offset',p_offset,'limit',p_limit,'items',items);
end $$;
revoke all on function nardino_internal.admin_analytics_signups(date,integer,integer,text,date,date) from public,anon,authenticated;
grant execute on function nardino_internal.admin_analytics_signups(date,integer,integer,text,date,date) to authenticated;
create or replace function public.nardino_admin_analytics_signups(
 p_day date,p_offset integer default 0,p_limit integer default 40,
 p_deployment text default 'test',p_from date default null,p_to date default null
) returns jsonb language sql stable security invoker set search_path='' as $$
 select nardino_internal.admin_analytics_signups(p_day,p_offset,p_limit,p_deployment,p_from,p_to)
$$;
revoke all on function public.nardino_admin_analytics_signups(date,integer,integer,text,date,date) from public,anon,authenticated;
grant execute on function public.nardino_admin_analytics_signups(date,integer,integer,text,date,date) to authenticated;

-- Retention job is installed by the separate activation script; this only
-- purges new telemetry tables, never source account or match history.
create or replace function nardino_internal.analytics_purge_expired()
returns void language plpgsql security invoker set search_path='' as $$
begin
  delete from nardino_internal.analytics_daily_visitors where visit_day < (now() at time zone 'Australia/Melbourne')::date-89;
  delete from nardino_internal.analytics_activity_buckets where bucket_start < now()-interval '90 days';
end $$;
revoke all on function nardino_internal.analytics_purge_expired() from public,anon,authenticated;

commit;
