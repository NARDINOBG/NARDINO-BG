-- REVIEW ONLY. Admin-only aggregate report; no telemetry schema changes.
begin;
create or replace function nardino_internal.admin_analytics_country_hours(
 p_from date,p_to date,p_deployment text default 'test',p_zone text default 'Australia/Melbourne',
 p_country text default 'ALL',p_hour integer default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare lo timestamptz;hi timestamptz;countries jsonb;hours jsonb;days jsonb;measured bool;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then
   raise insufficient_privilege using message='Admin authentication required';
 end if;
 if p_from is null or p_to is null or p_from>p_to or p_to-p_from>89
   or p_to>(now() at time zone 'Australia/Melbourne')::date
   or p_deployment is null or p_deployment not in ('test','production')
   or p_zone is null or p_zone not in ('Australia/Melbourne','UTC')
   or p_country is null or (p_country<>'ALL' and p_country !~ '^[A-Z]{2}$')
   or (p_hour is not null and p_hour not between 0 and 23)
 then raise invalid_parameter_value; end if;
 lo:=p_from::timestamp at time zone 'Australia/Melbourne';
 hi:=(p_to+1)::timestamp at time zone 'Australia/Melbourne';
 with sample as (
   select b.user_id,case when upper(p.country_code) ~ '^[A-Z]{2}$' then upper(p.country_code) else 'ZZ' end as country,
   extract(hour from b.bucket_start at time zone p_zone)::int as hr,(b.bucket_start at time zone p_zone)::date as dy,b.playing
   from nardino_internal.analytics_activity_buckets b
   join auth.users u on u.id=b.user_id
   left join public.nardino_card_player_profiles p on p.user_id=b.user_id
   where b.deployment=p_deployment and b.bucket_start>=lo and b.bucket_start<hi
    and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 ), country_counts as (
   select country,count(distinct user_id) accounts from sample group by country
 ), filtered as (
   select * from sample where p_country='ALL' or country=p_country
 ), hcounts as (
   select hr,count(distinct user_id) accounts,count(*)*30 active_seconds,
     nullif(count(*) filter(where playing)*30,0) playing_seconds
   from filtered group by hr
 ), dcounts as (
   select dy,count(distinct user_id) accounts,count(*)*30 active_seconds,
     nullif(count(*) filter(where playing)*30,0) playing_seconds
   from filtered where p_hour is not null and hr=p_hour group by dy
 )
 select exists(select 1 from filtered),
  coalesce((select jsonb_agg(jsonb_build_object('country',country,'accounts',accounts) order by accounts desc,country) from country_counts),'[]'::jsonb),
  coalesce((select jsonb_agg(jsonb_build_object('hour',h.hr,'accounts',c.accounts,'active_seconds',c.active_seconds,'playing_seconds',c.playing_seconds) order by h.hr)
   from generate_series(0,23) h(hr) left join hcounts c on c.hr=h.hr),'[]'::jsonb),
  coalesce((select jsonb_agg(jsonb_build_object('day',dy,'accounts',accounts,'active_seconds',active_seconds,'playing_seconds',playing_seconds) order by dy) from dcounts),'[]'::jsonb)
 into measured,countries,hours,days;
 return jsonb_build_object('measured',measured,'timezone',p_zone,'date_window_timezone','Australia/Melbourne',
  'country_source','current player profile selection','countries',countries,'hours',hours,'days',days);
end $$;
revoke all on function nardino_internal.admin_analytics_country_hours(date,date,text,text,text,integer) from public,anon,authenticated;
grant execute on function nardino_internal.admin_analytics_country_hours(date,date,text,text,text,integer) to authenticated;
create or replace function public.nardino_admin_analytics_country_hours(
 p_from date,p_to date,p_deployment text default 'test',p_zone text default 'Australia/Melbourne',p_country text default 'ALL',p_hour integer default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select nardino_internal.admin_analytics_country_hours(p_from,p_to,p_deployment,p_zone,p_country,p_hour)
$$;
revoke all on function public.nardino_admin_analytics_country_hours(date,date,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.nardino_admin_analytics_country_hours(date,date,text,text,text,integer) to authenticated;
commit;
