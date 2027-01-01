begin;
CREATE OR REPLACE FUNCTION public.nardino_analytics_ping(p_deployment text, p_visitor uuid, p_page_view boolean DEFAULT false, p_active boolean DEFAULT false, p_playing boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  stamp timestamptz:=clock_timestamp();
  d date:=(stamp at time zone 'Australia/Melbourne')::date;
  uid uuid:=auth.uid();
  request_origin text:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'origin';
begin
  -- Test uses anonymous aggregate section counters only; legacy browser identifiers and heartbeats are off.
  if p_deployment='test' then return; end if;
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
end $function$
;
create or replace function public.nardino_admin_insights(p_from date,p_to date,p_deployment text default 'test')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare lo timestamptz;hi timestamptz;coverage timestamptz;raw_complete boolean;outcome jsonb;
begin
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('analytics'),false) then raise insufficient_privilege using message='Analytics access required';end if;
 if p_from is null or p_to is null or p_from>p_to or p_to-p_from>365 or p_to>(now() at time zone 'Australia/Melbourne')::date or p_deployment not in ('test','production') or p_deployment is null then raise invalid_parameter_value;end if;
 lo:=p_from::timestamp at time zone 'Australia/Melbourne';hi:=(p_to+1)::timestamp at time zone 'Australia/Melbourne';
 select first_seen into coverage from nardino_internal.analytics_coverage c where c.deployment=p_deployment;
 raw_complete:=coalesce(greatest(lo,coverage)>=(((now() at time zone 'Australia/Melbourne')::date-89)::timestamp at time zone 'Australia/Melbourne'),false);
 with history as (
   select m.user_id,m.match_id,m.kind,m.mode,m.finished_at,
    case when upper(p.country_code) ~ '^[A-Z]{2}$' then upper(p.country_code) else 'ZZ' end country,
    case when m.kind='computer' then 'cpu' when m.ranked or r.tournament_match_id is not null then 'tournament'
     when m.kind='human' and r.id is null then 'unknown'
     when m.kind='human' and (r.friendly_private or r.app_friendly) then 'private_match'
     when m.kind='human' and r.id is not null then 'play_online' else 'unknown' end game_type
   from nardino_internal.backgammon_progress_matches m
   join auth.users u on u.id=m.user_id and not coalesce(u.is_anonymous,false)
   left join public.nardino_card_player_profiles p on p.user_id=m.user_id
   left join public.nardino_lobby_rooms r on m.kind='human' and r.id=m.match_id
   where m.finished_at>=lo and m.finished_at<hi
 ), per_country as (
   select country,count(distinct user_id) players,count(distinct(kind,match_id)) matches from history where country<>'ZZ' group by country
 ), styles as (
   select case when mode='traditional' then 'traditional' when mode='modern' then 'international' else 'unknown' end label,count(distinct(kind,match_id)) value from history group by 1
 ), types as (
   select game_type label,count(distinct(kind,match_id)) value from history group by game_type
 ), style_country_counts as (
   select case when mode='traditional' then 'traditional' when mode='modern' then 'international' else 'unknown' end as label,country,count(distinct(kind,match_id)) as value from history where country<>'ZZ' group by 1,2
 ), style_country as (select *,row_number() over(partition by label order by value desc,country) as rn from style_country_counts),
 mode_country_counts as (select game_type as label,country,count(distinct(kind,match_id)) as value from history where country<>'ZZ' group by 1,2),
 mode_country as (select *,row_number() over(partition by label order by value desc,country) as rn from mode_country_counts),
 activity as (
   select date_trunc('hour',b.bucket_start at time zone 'UTC') at time zone 'UTC' hour_start,
    case when upper(p.country_code) ~ '^[A-Z]{2}$' then upper(p.country_code) else 'ZZ' end country,
    count(*)*30 active_seconds,count(*) filter(where b.playing)*30 playing_seconds
   from nardino_internal.analytics_activity_buckets b left join public.nardino_card_player_profiles p on p.user_id=b.user_id
   where b.deployment=p_deployment and b.bucket_start>=lo and b.bucket_start<hi group by 1,2
   union all select a.hour_start,a.country,a.active_seconds,a.playing_seconds from nardino_internal.analytics_country_hour_archive a
   where a.deployment=p_deployment and a.hour_start>=lo and a.hour_start<hi
 ), country_time as (
   select country,sum(active_seconds) active_seconds,sum(playing_seconds) playing_seconds from activity where country<>'ZZ' group by country
 ), heat as (
   select extract(isodow from hour_start at time zone 'Australia/Melbourne')::int dow,
    extract(hour from hour_start at time zone 'Australia/Melbourne')::int as hr,sum(active_seconds) active_seconds,sum(playing_seconds) playing_seconds from activity group by 1,2
 ), hours as (
   select hr,sum(active_seconds) active_seconds,sum(playing_seconds) playing_seconds from heat group by hr
 ), dates as (select generate_series(p_from::timestamp,p_to::timestamp,interval '1 day')::date as day_key),
 daily_activity as (select (hour_start at time zone 'Australia/Melbourne')::date as day_key,sum(active_seconds) active_seconds,sum(playing_seconds) playing_seconds from activity group by 1),
 daily_history as (select (finished_at at time zone 'Australia/Melbourne')::date as day_key,count(distinct(kind,match_id)) matches from history group by 1),
 daily_sections as (select visit_day as day_key,sum(views) views from nardino_internal.analytics_section_daily where deployment=p_deployment and visit_day between p_from and p_to group by 1),
 trend as (select d.day_key,a.active_seconds,a.playing_seconds,coalesce(h.matches,0) as matches,s.views as section_views from dates d left join daily_activity a using(day_key) left join daily_history h using(day_key) left join daily_sections s using(day_key)),
 pages as (
   select section label,sum(views) value from nardino_internal.analytics_section_daily v where v.deployment=p_deployment and v.visit_day between p_from and p_to group by 1
 ), accounts as (
   select count(*) filter(where email_confirmed_at is not null and not coalesce(is_anonymous,false)) confirmed,
   count(*) filter(where email_confirmed_at is not null and email_confirmed_at<hi and created_at<hi and not coalesce(is_anonymous,false)) eligible,
   count(*) filter(where coalesce(is_anonymous,false)) guests from auth.users
 ), page_totals as (
  select sum(v.page_views) n,count(distinct v.visitor_id) browsers from nardino_internal.analytics_daily_visitors v where v.deployment=p_deployment and v.visit_day between p_from and p_to
 ), archived_page_totals as (
  select sum(a.page_views) n from nardino_internal.analytics_page_archive a where a.deployment=p_deployment and a.visit_day between p_from and p_to
 ), active_users as (
  select count(distinct b.user_id) n,count(*) buckets from nardino_internal.analytics_activity_buckets b where b.deployment=p_deployment and b.bucket_start>=lo and b.bucket_start<hi
 )
 select jsonb_build_object(
 'coverage_start',coverage,'section_coverage',(select min(visit_day) from nardino_internal.analytics_section_daily where deployment=p_deployment),
 'collection_enabled',coalesce((select enabled from nardino_internal.analytics_collection_settings where deployment=p_deployment),false),
 'raw_complete',raw_complete,'confirmed_accounts',accounts.confirmed,'guest_auth_count',accounts.guests,
 'completed_profiles',(select count(*) from public.nardino_card_player_profiles p join auth.users u on u.id=p.user_id where u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)),
 'visitors',case when raw_complete and page_totals.n is not null then page_totals.browsers end,
 'page_views',(select sum(views) from nardino_internal.analytics_section_daily where deployment=p_deployment and visit_day between p_from and p_to),
 'legacy_browser_last_seen',(select max(last_seen) from nardino_internal.analytics_daily_visitors where deployment=p_deployment),
 'legacy_browser_collection_enabled',false,
 'active_players',case when raw_complete and active_users.buckets>0 then active_users.n end,
 'active_rate',case when raw_complete and active_users.buckets>0 and accounts.eligible>0 then round(100.0*active_users.n/accounts.eligible,1) end,
 'active_seconds',(select sum(active_seconds) from activity),'playing_seconds',(select sum(playing_seconds) from activity),
 'historical_completed_players',(select count(distinct user_id) from history),'historical_participations',(select count(*) from history),
 'completed_matches',(select count(distinct(kind,match_id)) from history),
 'top_players',coalesce((select jsonb_agg(to_jsonb(x) order by x.players desc,x.country) from (select country,players value,players from per_country order by players desc,country limit 3)x),'[]'::jsonb),
 'top_matches',coalesce((select jsonb_agg(to_jsonb(x) order by x.value desc,x.country) from (select country,matches value from per_country order by matches desc,country limit 3)x),'[]'::jsonb),
 'top_active_time',coalesce((select jsonb_agg(to_jsonb(x) order by x.value desc,x.country) from (select country,active_seconds value from country_time where active_seconds>0 order by active_seconds desc,country limit 3)x),'[]'::jsonb),
 'top_play_time',coalesce((select jsonb_agg(to_jsonb(x) order by x.value desc,x.country) from (select country,playing_seconds value from country_time where playing_seconds>0 order by playing_seconds desc,country limit 3)x),'[]'::jsonb),
 'styles',coalesce((select jsonb_agg(to_jsonb(styles) order by value desc,label) from styles),'[]'::jsonb),
 'game_types',coalesce((select jsonb_agg(to_jsonb(types) order by value desc,label) from types),'[]'::jsonb),
 'pages',coalesce((select jsonb_agg(to_jsonb(x) order by x.value desc,x.label) from (select * from pages order by value desc,label limit 5)x),'[]'::jsonb),
 'hours',coalesce((select jsonb_agg(jsonb_build_object('hour',hr,'active_seconds',active_seconds,'playing_seconds',playing_seconds) order by hr) from hours),'[]'::jsonb),
 'heat',coalesce((select jsonb_agg(jsonb_build_object('dow',dow,'hour',hr,'active_seconds',active_seconds,'playing_seconds',playing_seconds) order by dow,hr) from heat),'[]'::jsonb),
 'trend',coalesce((select jsonb_agg(jsonb_build_object('day',day_key,'active_seconds',active_seconds,'playing_seconds',playing_seconds,'matches',matches,'section_views',section_views) order by day_key) from trend),'[]'::jsonb),
 'style_country',coalesce((select jsonb_agg(to_jsonb(q) order by q.label,q.value desc,q.country) from style_country q where q.rn<=3),'[]'::jsonb),
 'mode_country',coalesce((select jsonb_agg(to_jsonb(q) order by q.label,q.value desc,q.country) from mode_country q where q.rn<=3),'[]'::jsonb)
 ) into outcome from accounts cross join page_totals cross join archived_page_totals cross join active_users;
 return outcome;
end $$;

commit;
