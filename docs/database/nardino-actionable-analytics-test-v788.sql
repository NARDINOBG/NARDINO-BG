
begin;
create table if not exists nardino_internal.analytics_section_daily(
 deployment text not null check(deployment='test'), visit_day date not null,
 section text not null check(section in ('main_menu','play_now','play_online','private_match','tournament','shop','account','friends','library','articles','learning','news','legal','feedback','contact','match_history','help','game_board','other')),
 views bigint not null default 0 check(views>=0),primary key(deployment,visit_day,section));
create table if not exists nardino_internal.analytics_country_hour_archive(
 deployment text not null check(deployment='test'), hour_start timestamptz not null,
 country text not null check(country ~ '^[A-Z]{2}$'), active_seconds bigint not null check(active_seconds>=0),
 playing_seconds bigint not null check(playing_seconds>=0 and playing_seconds<=active_seconds),
 primary key(deployment,hour_start,country));
create table if not exists nardino_internal.analytics_page_archive(
 deployment text not null check(deployment='test'),visit_day date not null,page_views bigint not null check(page_views>=0),
 primary key(deployment,visit_day));
alter table nardino_internal.analytics_section_daily enable row level security;
alter table nardino_internal.analytics_country_hour_archive enable row level security;
alter table nardino_internal.analytics_page_archive enable row level security;
revoke all on nardino_internal.analytics_section_daily,nardino_internal.analytics_country_hour_archive,nardino_internal.analytics_page_archive from public,anon,authenticated;
create or replace function public.nardino_analytics_section_view(p_section text)
returns void language plpgsql security definer set search_path='' as $$
declare stamp timestamptz:=clock_timestamp(); request_origin text:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'origin';
begin
 if request_origin is distinct from 'https://nardinobg.github.io' or p_section is null or p_section not in ('main_menu','play_now','play_online','private_match','tournament','shop','account','friends','library','articles','learning','news','legal','feedback','contact','match_history','help','game_board','other') then return;end if;
 update nardino_internal.analytics_collection_settings c
 set rate_count=case when c.rate_minute=date_trunc('minute',stamp) then c.rate_count+1 else 1 end,
     rate_minute=date_trunc('minute',stamp)
 where c.deployment='test' and c.enabled is true and (c.rate_minute is distinct from date_trunc('minute',stamp) or c.rate_count<600);
 if not found then return;end if;
 insert into nardino_internal.analytics_section_daily(deployment,visit_day,section,views)
 values('test',(stamp at time zone 'Australia/Melbourne')::date,p_section,1)
 on conflict(deployment,visit_day,section) do update set views=nardino_internal.analytics_section_daily.views+1;
end $$;
revoke all on function public.nardino_analytics_section_view(text) from public,anon,authenticated;
grant execute on function public.nardino_analytics_section_view(text) to anon,authenticated;
-- Existing daily cron continues removing raw telemetry; first retain only anonymous test aggregates.
create or replace function nardino_internal.analytics_purge_expired()
returns void language plpgsql security invoker set search_path='' as $$
begin
 with gone as (
  delete from nardino_internal.analytics_daily_visitors where visit_day < (now() at time zone 'Australia/Melbourne')::date-89 returning deployment,visit_day,page_views
 )
 insert into nardino_internal.analytics_page_archive(deployment,visit_day,page_views)
 select deployment,visit_day,sum(page_views) from gone where deployment='test' group by 1,2
 on conflict(deployment,visit_day) do update set page_views=nardino_internal.analytics_page_archive.page_views+excluded.page_views;
 with gone as (
  delete from nardino_internal.analytics_activity_buckets where bucket_start < now()-interval '90 days' returning deployment,user_id,bucket_start,playing
 )
 insert into nardino_internal.analytics_country_hour_archive(deployment,hour_start,country,active_seconds,playing_seconds)
 select g.deployment,date_trunc('hour',g.bucket_start at time zone 'UTC') at time zone 'UTC',
  case when upper(p.country_code) ~ '^[A-Z]{2}$' then upper(p.country_code) else 'ZZ' end,count(*)*30,count(*) filter(where g.playing)*30
 from gone g left join public.nardino_card_player_profiles p on p.user_id=g.user_id where g.deployment='test' group by 1,2,3
 on conflict(deployment,hour_start,country) do update set active_seconds=nardino_internal.analytics_country_hour_archive.active_seconds+excluded.active_seconds,
 playing_seconds=nardino_internal.analytics_country_hour_archive.playing_seconds+excluded.playing_seconds;
 delete from nardino_internal.analytics_section_daily where visit_day<(now() at time zone 'Australia/Melbourne')::date-729;
 delete from nardino_internal.analytics_page_archive where visit_day<(now() at time zone 'Australia/Melbourne')::date-729;
 delete from nardino_internal.analytics_country_hour_archive where hour_start<now()-interval '730 days';
end $$;
revoke all on function nardino_internal.analytics_purge_expired() from public,anon,authenticated;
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
 'page_views',case when page_totals.n is not null or archived_page_totals.n is not null then coalesce(page_totals.n,0)+coalesce(archived_page_totals.n,0) end,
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
revoke all on function public.nardino_admin_insights(date,date,text) from public,anon,authenticated;
grant execute on function public.nardino_admin_insights(date,date,text) to authenticated;
commit;
