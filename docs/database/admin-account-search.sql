begin;
CREATE OR REPLACE FUNCTION nardino_internal.admin_analytics_account_search(p_filter text DEFAULT 'all'::text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 40, p_deployment text DEFAULT 'test'::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_search text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 items jsonb; total bigint; guest_auth_count bigint;
 metric_lo timestamptz; metric_hi timestamptz; coverage timestamptz;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) or not exists(select 1 from auth.sessions a where a.user_id=auth.uid() and a.id::text=auth.jwt()->>'session_id' and (a.not_after is null or a.not_after>now())) then
   raise insufficient_privilege using message='Admin authentication required';
 end if;
 p_search:=btrim(coalesce(p_search,''));
 if char_length(p_search)>80 then raise invalid_parameter_value;end if;
 p_to:=coalesce(p_to,(now() at time zone 'Australia/Melbourne')::date);p_from:=coalesce(p_from,p_to-29);
 if p_filter is null or p_filter not in ('all','verified','unconfirmed','profiles') or p_offset is null or p_limit is null or p_offset<0 or p_offset>100000
   or p_limit<0 or p_limit>100 or p_from>p_to or p_to-p_from>89
   or p_to>(now() at time zone 'Australia/Melbourne')::date
   or p_deployment is null or p_deployment not in ('test','production') then
   raise invalid_parameter_value;
 end if;
 metric_lo:=p_from::timestamp at time zone 'Australia/Melbourne';
 metric_hi:=(p_to+1)::timestamp at time zone 'Australia/Melbourne';
 select first_seen into coverage from nardino_internal.analytics_coverage c where c.deployment=p_deployment;
 select count(*) into total from auth.users u left join public.nardino_card_player_profiles p on p.user_id=u.id where not coalesce(u.is_anonymous,false) and u.deleted_at is null and (p_search='' or strpos(lower(coalesce(p.username,'')),lower(p_search))>0 or lower(coalesce(p.public_player_id,''))=lower(p_search)) and (
   p_filter='all' or (p_filter='verified' and u.email_confirmed_at is not null) or
   (p_filter='unconfirmed' and u.email_confirmed_at is null) or
   (p_filter='profiles' and exists(select 1 from public.nardino_card_player_profiles pp where pp.user_id=u.id))
 );
 select count(*) into guest_auth_count from auth.users u where coalesce(u.is_anonymous,false) and u.deleted_at is null;
 if p_limit=0 then
   return jsonb_build_object('filter',p_filter,'total',total,'guest_auth_count',guest_auth_count,'offset',p_offset,'limit',p_limit,'items','[]'::jsonb);
 end if;
 with page as (
   select u.id,u.created_at,u.email_confirmed_at is not null confirmed,
     case when strpos(coalesce(u.email,''),'@')>0 then
       left(split_part(u.email,'@',1),1)||'•••@'||split_part(u.email,'@',2)
       else null end as email_masked,
     p.username,p.public_player_id,p.country_code
   from auth.users u left join public.nardino_card_player_profiles p on p.user_id=u.id
   where not coalesce(u.is_anonymous,false) and u.deleted_at is null and (p_search='' or strpos(lower(coalesce(p.username,'')),lower(p_search))>0 or lower(coalesce(p.public_player_id,''))=lower(p_search)) and (
   p_filter='all' or (p_filter='verified' and u.email_confirmed_at is not null) or
   (p_filter='unconfirmed' and u.email_confirmed_at is null) or
   (p_filter='profiles' and exists(select 1 from public.nardino_card_player_profiles pp where pp.user_id=u.id))
 )
   order by u.created_at desc,u.id limit p_limit offset p_offset
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'action_ref',nardino_internal.moderation_ref(r.id),'protected',nardino_internal.moderation_protected(r.id),'created_at',r.created_at,'confirmed',r.confirmed,'email_masked',r.email_masked,'username',r.username,
   'player_id',r.public_player_id,'country',r.country_code,
   'last_seen',greatest(pres.last_seen,all_activity.last_seen),
   'last_gameplay',greatest(history.last_gameplay,all_activity.last_playing),
   'last_completed_backgammon',history.last_gameplay,
   'active_seconds',case when coverage is not null and coverage<metric_hi and exists(select 1 from nardino_internal.analytics_daily_visitors v where v.deployment=p_deployment and v.visit_day between p_from and p_to) then selected_activity.active_seconds end,
   'playing_seconds',case when coverage is not null and coverage<metric_hi and exists(select 1 from nardino_internal.analytics_daily_visitors v where v.deployment=p_deployment and v.visit_day between p_from and p_to) and selected_activity.playing_seconds>0 then selected_activity.playing_seconds end
 ) order by r.created_at desc,r.id),'[]'::jsonb)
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
 return jsonb_build_object('filter',p_filter,'total',total,'guest_auth_count',guest_auth_count,'offset',p_offset,'limit',p_limit,'items',items);
end $function$
;
create or replace function public.nardino_admin_analytics_account_search(p_filter text default 'all',p_offset integer default 0,p_limit integer default 40,p_deployment text default 'test',p_from date default null,p_to date default null,p_search text default '') returns jsonb language sql stable set search_path='' as $$ select nardino_internal.admin_analytics_account_search(p_filter,p_offset,p_limit,p_deployment,p_from,p_to,p_search) $$;
revoke all on function nardino_internal.admin_analytics_account_search(text,integer,integer,text,date,date,text),public.nardino_admin_analytics_account_search(text,integer,integer,text,date,date,text) from public,anon;
grant execute on function nardino_internal.admin_analytics_account_search(text,integer,integer,text,date,date,text),public.nardino_admin_analytics_account_search(text,integer,integer,text,date,date,text) to authenticated;
commit;
