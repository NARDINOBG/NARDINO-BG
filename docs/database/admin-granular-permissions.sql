-- Review-only granular permissions. Requires admin-role-candidates migration first.
-- Flag remains FALSE until explicit owner approval and a fully tested deployment.
begin;
create table if not exists nardino_internal.admin_section_permissions(
 user_id uuid not null references public.nardino_admins(user_id) on delete cascade,
 section text not null check(section in ('analytics','tournament','messages','ratings','articles','learning','news','legal','shop','menus')),
 granted_by uuid not null, granted_at timestamptz not null default now(),
 primary key(user_id,section)
);
create table if not exists nardino_internal.admin_section_audit(
 id uuid primary key default gen_random_uuid(),user_id uuid not null,actor_id uuid not null,
 section text not null,enabled boolean not null,created_at timestamptz not null default now()
);
alter table nardino_internal.admin_section_permissions enable row level security;
alter table nardino_internal.admin_section_audit enable row level security;
revoke all on nardino_internal.admin_section_permissions,nardino_internal.admin_section_audit from public,anon,authenticated;
create or replace function nardino_internal.granular_admin_ready() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select granular_enforcement_ready from nardino_internal.admin_role_config where singleton),false)
$$;
create or replace function nardino_internal.admin_scope_actor_allowed(p_actor uuid,p_section text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.nardino_admins a join auth.users u on u.id=a.user_id
 where a.user_id=p_actor and (not nardino_internal.granular_admin_ready() or (u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null))
 and (not nardino_internal.granular_admin_ready() or a.role='super_admin' or
 (p_section in ('analytics','tournament','messages','ratings','articles','learning','news','legal','shop','menus') and exists(select 1 from nardino_internal.admin_section_permissions p where p.user_id=a.user_id and p.section=p_section))))
$$;
create or replace function nardino_internal.admin_scope_allowed(p_section text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(nardino_internal.is_nardino_admin(),false) and
 (not nardino_internal.granular_admin_ready() or (nardino_internal.admin_scope_actor_allowed(auth.uid(),p_section) and
 exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now()))))
$$;
create or replace function nardino_internal.admin_translation_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select nardino_internal.admin_scope_allowed('articles') or nardino_internal.admin_scope_allowed('learning') or nardino_internal.admin_scope_allowed('news') or nardino_internal.admin_scope_allowed('shop') or nardino_internal.admin_scope_allowed('menus')
$$;
create or replace function nardino_internal.admin_job_scope(p_page text) returns text language sql immutable set search_path='' as $$
 select case split_part(p_page,':',1) when 'articles' then 'articles' when 'learning' then 'learning' when 'news' then 'news' when 'shop' then 'shop' when 'menu' then 'menus' else 'restricted' end
$$;
revoke all on function nardino_internal.granular_admin_ready(),nardino_internal.admin_scope_actor_allowed(uuid,text),nardino_internal.admin_scope_allowed(text),nardino_internal.admin_translation_allowed(),nardino_internal.admin_job_scope(text) from public,anon,authenticated;
grant execute on function nardino_internal.admin_scope_allowed(text),nardino_internal.granular_admin_ready() to authenticated;
create or replace function public.nardino_admin_scope_snapshot() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare main boolean; scopes text[]:=array['analytics','tournament','messages','ratings','articles','learning','news','legal','shop','menus']; ready boolean:=nardino_internal.granular_admin_ready();
begin
 if not coalesce(nardino_internal.is_nardino_admin(),false) or not exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())) then raise insufficient_privilege;end if;
 main:=exists(select 1 from public.nardino_admins where user_id=auth.uid() and role='super_admin');
 return jsonb_build_object('ready',ready,'main_admin',main,'sections',case when main or not ready then to_jsonb(scopes) else coalesce((select jsonb_agg(section order by section) from nardino_internal.admin_section_permissions where user_id=auth.uid()),'[]'::jsonb) end);
end $$;
create or replace function public.nardino_admin_permission_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not nardino_internal.fresh_main_admin() then raise insufficient_privilege;end if;
 return jsonb_build_object('ready',nardino_internal.granular_admin_ready(),'items',coalesce((select jsonb_agg(jsonb_build_object('user_id',a.user_id,'sections',coalesce((select jsonb_agg(p.section order by p.section) from nardino_internal.admin_section_permissions p where p.user_id=a.user_id),'[]'::jsonb))) from public.nardino_admins a where a.role='admin'),'[]'::jsonb));
end $$;
create or replace function public.nardino_admin_permission_set(p_target uuid,p_section text,p_enabled boolean) returns boolean language plpgsql security definer set search_path='' as $$
declare changed boolean;
begin
 if not nardino_internal.fresh_main_admin() then raise insufficient_privilege;end if;
 if not nardino_internal.granular_admin_ready() then return false;end if;
 if p_target is null or p_target=auth.uid() or p_enabled is null or p_section not in ('analytics','tournament','messages','ratings','articles','learning','news','legal','shop','menus') then raise invalid_parameter_value;end if;
 perform 1 from public.nardino_admins where user_id=p_target and role='admin' for update;
 if not found then return false;end if;
 if p_enabled then insert into nardino_internal.admin_section_permissions(user_id,section,granted_by) values(p_target,p_section,auth.uid()) on conflict do nothing;changed:=found;
 else delete from nardino_internal.admin_section_permissions where user_id=p_target and section=p_section;changed:=found;end if;
 if changed then insert into nardino_internal.admin_section_audit(user_id,actor_id,section,enabled) values(p_target,auth.uid(),p_section,p_enabled);end if;
 return true;
end $$;
revoke all on function public.nardino_admin_scope_snapshot(),public.nardino_admin_permission_list(),public.nardino_admin_permission_set(uuid,text,boolean) from public,anon;
grant execute on function public.nardino_admin_scope_snapshot(),public.nardino_admin_permission_list(),public.nardino_admin_permission_set(uuid,text,boolean) to authenticated;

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
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('analytics'),false) or not exists(select 1 from auth.sessions a where a.user_id=auth.uid() and a.id::text=auth.jwt()->>'session_id' and (a.not_after is null or a.not_after>now())) then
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
   (p_filter='profiles' and u.email_confirmed_at is not null and exists(select 1 from public.nardino_card_player_profiles pp where pp.user_id=u.id))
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
   (p_filter='profiles' and u.email_confirmed_at is not null and exists(select 1 from public.nardino_card_player_profiles pp where pp.user_id=u.id))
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

CREATE OR REPLACE FUNCTION nardino_internal.admin_analytics_accounts(p_filter text DEFAULT 'all'::text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 40, p_deployment text DEFAULT 'test'::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 items jsonb; total bigint; guest_auth_count bigint;
 metric_lo timestamptz; metric_hi timestamptz; coverage timestamptz;
begin
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('analytics'),false) then
   raise insufficient_privilege using message='Admin authentication required';
 end if;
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
 select count(*) into total from auth.users u where not coalesce(u.is_anonymous,false) and u.deleted_at is null and (
   p_filter='all' or (p_filter='verified' and u.email_confirmed_at is not null) or
   (p_filter='unconfirmed' and u.email_confirmed_at is null) or
   (p_filter='profiles' and u.email_confirmed_at is not null and exists(select 1 from public.nardino_card_player_profiles pp where pp.user_id=u.id))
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
   where not coalesce(u.is_anonymous,false) and u.deleted_at is null and (
   p_filter='all' or (p_filter='verified' and u.email_confirmed_at is not null) or
   (p_filter='unconfirmed' and u.email_confirmed_at is null) or
   (p_filter='profiles' and u.email_confirmed_at is not null and exists(select 1 from public.nardino_card_player_profiles pp where pp.user_id=u.id))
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

CREATE OR REPLACE FUNCTION nardino_internal.admin_analytics_country_hours(p_from date, p_to date, p_deployment text DEFAULT 'test'::text, p_zone text DEFAULT 'Australia/Melbourne'::text, p_country text DEFAULT 'ALL'::text, p_hour integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare lo timestamptz;hi timestamptz;countries jsonb;hours jsonb;days jsonb;measured bool;
begin
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('analytics'),false) then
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
end $function$
;

CREATE OR REPLACE FUNCTION nardino_internal.admin_analytics_signups(p_day date, p_offset integer DEFAULT 0, p_limit integer DEFAULT 40, p_deployment text DEFAULT 'test'::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 items jsonb; total bigint; lo timestamptz; hi timestamptz;
 metric_lo timestamptz; metric_hi timestamptz; coverage timestamptz;
begin
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('analytics'),false) then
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
 select count(*) into total from auth.users u where not coalesce(u.is_anonymous,false) and u.deleted_at is null and u.email_confirmed_at is not null and u.created_at>=lo and u.created_at<hi;
 with page as (
   select u.id,u.created_at,u.email_confirmed_at is not null confirmed,
     case when strpos(coalesce(u.email,''),'@')>0 then
       left(split_part(u.email,'@',1),1)||'•••@'||split_part(u.email,'@',2)
       else null end as email_masked,
     p.username,p.public_player_id,p.country_code
   from auth.users u left join public.nardino_card_player_profiles p on p.user_id=u.id
   where not coalesce(u.is_anonymous,false) and u.deleted_at is null and u.email_confirmed_at is not null and u.created_at>=lo and u.created_at<hi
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
end $function$
;

CREATE OR REPLACE FUNCTION nardino_internal.admin_analytics_summary(p_from date, p_to date, p_deployment text DEFAULT 'test'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  lo timestamptz; hi timestamptz; coverage timestamptz;
  accounts_count bigint; confirmed_count bigint; profiles_count bigint;
  visits_count bigint; views_count bigint; active_count bigint; play_count bigint;
  total_seconds bigint; playing_seconds bigint; history_players bigint; history_participations bigint;
  days jsonb; eligible_count bigint;
begin
  if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('analytics'),false) then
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
    from auth.users u where not coalesce(u.is_anonymous,false) and u.deleted_at is null;
  select count(*) into profiles_count from public.nardino_card_player_profiles p join auth.users u on u.id=p.user_id
    where not coalesce(u.is_anonymous,false) and u.deleted_at is null and u.email_confirmed_at is not null;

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
    from auth.users u where u.created_at>=lo and u.created_at<hi and not coalesce(u.is_anonymous,false) and u.deleted_at is null group by 1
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
    'signups',coalesce(s.confirmed_signups,0),'confirmed_signups',coalesce(s.confirmed_signups,0),'all_signup_records',coalesce(s.signups,0),
    'visitors',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date then coalesce(v.visitors,0) end,
    'page_views',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date then coalesce(v.page_views,0) end,
    'active_players',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date then coalesce(a.active_players,0) end,
    'active_seconds',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date then coalesce(a.active_seconds,0) end,
    'playing_seconds',case when coverage is not null and v.day is not null and d.day>=(coverage at time zone 'Australia/Melbourne')::date and a.playing_seconds>0 then a.playing_seconds end,
    'completed_players',coalesce(h.completed_players,0),'participations',coalesce(h.participations,0)) order by d.day),'[]'::jsonb)
    into days from dates d left join signup_counts s on d.day=s.day left join vcounts v on d.day=v.day left join acounts a on d.day=a.day left join hcounts h on d.day=h.day;

  return jsonb_build_object('timezone','Australia/Melbourne','deployment',p_deployment,'coverage_start',coverage,
    'collection_enabled',coalesce((select c.enabled from nardino_internal.analytics_collection_settings c where c.deployment=p_deployment),false),
    'registered_accounts',confirmed_count,'confirmed_accounts',confirmed_count,'all_signup_records',accounts_count,'completed_profiles',profiles_count,
    'eligible_verified_accounts',eligible_count,'visitors',visits_count,'page_views',views_count,
    'active_players',active_count,'playing_players',play_count,'active_rate',
      case when eligible_count>0 and active_count is not null then round(100.0*active_count/eligible_count,1) end,
    'active_seconds',total_seconds,'playing_seconds',playing_seconds,
    'historical_completed_players',history_players,'historical_participations',history_participations,'days',days);
end $function$
;

CREATE OR REPLACE FUNCTION nardino_internal.nardino_menu_assert_admin()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin if auth.uid() is null or not nardino_internal.confirmed_card_email() or not nardino_internal.admin_scope_allowed('menus') then raise insufficient_privilege;end if;if nardino_internal.granular_admin_ready() and not nardino_internal.is_test_origin() then raise insufficient_privilege;end if;end $function$
;

CREATE OR REPLACE FUNCTION nardino_internal.send_account_notice(recipient_email text, notice_title text, notice_message text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target uuid;
begin
 if nardino_internal.granular_admin_ready() then raise insufficient_privilege;end if;
 if auth.uid() is null or not nardino_internal.is_nardino_admin() then
  raise exception 'Administrator permission required' using errcode='42501';
 end if;
 if char_length(btrim(coalesce(notice_title,''))) not between 1 and 140 or char_length(btrim(coalesce(notice_message,''))) not between 1 and 3000 then
  raise exception 'Invalid notice length' using errcode='22023';
 end if;
 select id into target from auth.users where lower(email)=lower(btrim(recipient_email))
   and email_confirmed_at is not null and not coalesce(is_anonymous,false) limit 1;
 if target is null then return false; end if;
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message)
 values(target,auth.uid(),btrim(notice_title),btrim(notice_message));
 return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_articles_admin_get()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.nardino_articles_publication_stage%rowtype; source jsonb;
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('articles'),false) then raise insufficient_privilege;end if;
 select * into p from public.nardino_articles_publication_stage where page='backgammon';
 if not found then return null;end if;
 select draft into source from nardino_internal.article_publication_sources where revision=p.revision;
 return jsonb_build_object('revision',p.revision,'manifest',p.manifest,'draft',source);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_articles_reserve(p_request uuid, p_base uuid, p_draft jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor_id uuid:=auth.uid(); current_revision uuid; prior jsonb; existing nardino_internal.academy_note_jobs%rowtype;
 job nardino_internal.article_publication_jobs%rowtype; b jsonb; item jsonb; cost integer:=0; text_count integer; ids text[]:=array[]::text[];
begin
 if not nardino_internal.is_test_origin() or actor_id is null or not coalesce(nardino_internal.admin_scope_allowed('articles'),false) then raise insufficient_privilege;end if;
 if p_request is null or jsonb_typeof(p_draft) is distinct from 'array' or jsonb_array_length(p_draft)>50 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
  if not found or existing.deployment<>'test' or existing.actor<>actor_id or job.draft<>p_draft or job.base_revision is distinct from p_base then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication_stage where page='backgammon';
 if current_revision is distinct from p_base then raise exception 'Page changed; reload before publishing';end if;
 if exists(select 1 from nardino_internal.academy_note_jobs where page_prefix='articles:backgammon:visual' and status='pending' and created_at>now()-interval '5 minutes') then raise exception 'Publication in progress';end if;
 for b in select value from jsonb_array_elements(p_draft) loop
  if jsonb_typeof(b) is distinct from 'object' or b->>'id' is null or b->>'id' !~ '^[a-zA-Z0-9_-]{1,64}$' or b->>'id'=any(ids) or jsonb_typeof(b->'hidden') is distinct from 'boolean' then raise invalid_parameter_value;end if;
  ids:=array_append(ids,b->>'id');
  if b->>'kind'='static' then
   if b->>'id' not in ('history','culture','federations','events','sources') then raise invalid_parameter_value;end if;
  elsif b->>'kind'='reuse' then
   if prior is null or not exists(select 1 from jsonb_array_elements(prior) x where x->>'id'=b->>'id' and x->>'kind'='translated') then raise invalid_parameter_value;end if;
  elsif b->>'kind'='edit' then
   if jsonb_typeof(b->'title1') is distinct from 'string' or char_length(b->>'title1')>500
    or jsonb_typeof(b->'title2') is distinct from 'string' or char_length(b->>'title2')>500
    or jsonb_typeof(b->'sections') is distinct from 'array' or jsonb_array_length(b->'sections')>60
    or (b->>'source' is not null and b->>'source' !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
   text_count:=char_length(b->>'title1')+char_length(b->>'title2')+2;
   for item in select value from jsonb_array_elements(b->'sections') loop
    if item->>'type' is null or item->>'type' not in ('paragraph','heading','caption','link','image') or jsonb_typeof(item->'text') is distinct from 'string' or char_length(item->>'text')>4000 then raise invalid_parameter_value;end if;
    if item->>'type'='link' and (item->>'url' is null or item->>'url' !~ '^https://[^[:space:]]+$') then raise invalid_parameter_value;end if;
    if item->>'type'='image' and (item->>'url' is null or item->>'url' !~ '^[A-Za-z0-9_/-]+[.](webp|png|jpg|jpeg|svg)$') then raise invalid_parameter_value;end if;
    text_count:=text_count+char_length(item->>'text')+1;
   end loop;
   if text_count>5000 then raise exception 'One changed block exceeds 5000 characters; split it';end if;
   cost:=cost+text_count*12;
  else raise invalid_parameter_value;end if;
 end loop;
 if cost>96000 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now()-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars,deployment) values(p_request,'articles:backgammon:visual',actor_id,'',cost,'test');
 insert into nardino_internal.article_publication_jobs(request_id,base_revision,draft) values(p_request,p_base,p_draft);
 return jsonb_build_object('state','pending','new',true,'prior',coalesce(prior,'[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_chess_admin_v301()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select nardino_internal.admin_scope_allowed('restricted') $function$
;

CREATE OR REPLACE FUNCTION public.nardino_learning_admin_get(p_format text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.nardino_articles_publication_stage%rowtype; source jsonb;
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('learning'),false) then raise insufficient_privilege;end if;
 if p_format is null or p_format not in ('international','traditional') then raise invalid_parameter_value;end if;
 select * into p from public.nardino_articles_publication_stage where page='learning-'||p_format;
 if not found then return null;end if;
 select draft into source from nardino_internal.article_publication_sources where revision=p.revision;
 return jsonb_build_object('revision',p.revision,'manifest',p.manifest,'draft',source);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_learning_reserve(p_format text, p_request uuid, p_base uuid, p_draft jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor_id uuid:=auth.uid(); current_revision uuid; prior jsonb; existing nardino_internal.academy_note_jobs%rowtype;
 job nardino_internal.article_publication_jobs%rowtype; page_key text; allowed_ids text[]; b jsonb; item jsonb; cost integer:=0; text_count integer; ids text[]:=array[]::text[];
begin
 if not nardino_internal.is_test_origin() or actor_id is null or not coalesce(nardino_internal.admin_scope_allowed('learning'),false) then raise insufficient_privilege;end if;
 if p_format is null or p_format not in ('international','traditional') then raise invalid_parameter_value;end if;
 page_key:='learning-'||p_format;
 allowed_ids:=array['setup','physical-dice','moves','bar-entry','bearing-off','game-and-match','sources']||case when p_format='international' then array['opening-wbgf','cube','scoring-wbgf','event-play'] else array['opening-irn','home-hit','last-checker','iran-six-five','scoring-irn','touch-move'] end;
 if p_request is null or jsonb_typeof(p_draft) is distinct from 'array' or jsonb_array_length(p_draft)>50 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
  if not found or existing.deployment<>'test' or existing.actor<>actor_id or job.page is distinct from page_key or job.draft<>p_draft or job.base_revision is distinct from p_base then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication_stage where page=page_key;
 if current_revision is distinct from p_base then raise exception 'Page changed; reload before publishing';end if;
 if exists(select 1 from nardino_internal.academy_note_jobs where page_prefix='learning:backgammon:'||p_format||':visual' and status='pending' and created_at>now()-interval '5 minutes') then raise exception 'Publication in progress';end if;
 for b in select value from jsonb_array_elements(p_draft) loop
  if jsonb_typeof(b) is distinct from 'object' or b->>'id' is null or b->>'id' !~ '^[a-zA-Z0-9_-]{1,64}$' or b->>'id'=any(ids) or jsonb_typeof(b->'hidden') is distinct from 'boolean' then raise invalid_parameter_value;end if;
  ids:=array_append(ids,b->>'id');
  if b->>'kind'='static' then
   if not (b->>'id'=any(allowed_ids)) then raise invalid_parameter_value;end if;
  elsif b->>'kind'='reuse' then
   if prior is null or not exists(select 1 from jsonb_array_elements(prior) x where x->>'id'=b->>'id' and x->>'kind'='translated') then raise invalid_parameter_value;end if;
  elsif b->>'kind'='edit' then
   if not(b->>'id'=any(allowed_ids)) and b->>'id' !~ '^block-[0-9a-f-]{36}$' then raise invalid_parameter_value;end if;
   if jsonb_typeof(b->'title1') is distinct from 'string' or char_length(b->>'title1')>500
    or jsonb_typeof(b->'title2') is distinct from 'string' or char_length(b->>'title2')>500
    or jsonb_typeof(b->'sections') is distinct from 'array' or jsonb_array_length(b->'sections')>60
    or (b->>'source' is not null and b->>'source' !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
   text_count:=char_length(b->>'title1')+char_length(b->>'title2')+2;
   for item in select value from jsonb_array_elements(b->'sections') loop
    if item->>'type' is null or item->>'type' not in ('paragraph','heading','caption','link','image') or jsonb_typeof(item->'text') is distinct from 'string' or char_length(item->>'text')>4000 then raise invalid_parameter_value;end if;
    if item->>'type'='link' and (item->>'url' is null or item->>'url' !~ '^https://[^[:space:]]+$') then raise invalid_parameter_value;end if;
    if item->>'type'='image' and (item->>'url' is null or item->>'url' !~ '^[A-Za-z0-9_/-]+[.](webp|png|jpg|jpeg|svg)$') then raise invalid_parameter_value;end if;
    text_count:=text_count+char_length(item->>'text')+1;
   end loop;
   if text_count>5000 then raise exception 'One changed block exceeds 5000 characters; split it';end if;
   cost:=cost+text_count*12;
  else raise invalid_parameter_value;end if;
 end loop;
 if cost>96000 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now()-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars,deployment) values(p_request,'learning:backgammon:'||p_format||':visual',actor_id,'',cost,'test');
 insert into nardino_internal.article_publication_jobs(request_id,base_revision,draft,page) values(p_request,p_base,p_draft,page_key);
 return jsonb_build_object('state','pending','new',true,'prior',coalesce(prior,'[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_legal_draft_read()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d nardino_internal.legal_admin_draft_revisions%rowtype;
begin
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('legal'),false) then raise insufficient_privilege;end if;
 select * into d from nardino_internal.legal_admin_draft_revisions order by revision desc limit 1;
 if not found then return null;end if;
 return jsonb_build_object('revision',d.revision,'locale',d.source_locale,'documents',d.documents,'status',d.status,'policy_version',d.policy_version);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_legal_draft_save(p_base_revision bigint, p_locale text, p_documents jsonb, p_review boolean, p_policy_version text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare current_revision bigint; new_revision bigint; d jsonb;b jsonb;k text;
 allowed constant text[]:=array['terms','privacy','financial','identity','fair-play','responsible','tournaments','complaints','security','termination'];
begin
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('legal'),false) then raise insufficient_privilege;end if;
 if p_base_revision is null or p_base_revision<0 or p_locale is null or p_locale not in ('en','fa') or p_review is null
 or p_policy_version is null or length(p_policy_version)>40
 or jsonb_typeof(p_documents) is distinct from 'array' or octet_length(p_documents::text)>512000 then raise invalid_parameter_value;end if;
 if jsonb_array_length(p_documents)<>10 or (select count(distinct x->>'id') from jsonb_array_elements(p_documents) x)<>10 then raise invalid_parameter_value;end if;
 for d in select value from jsonb_array_elements(p_documents) loop
  if jsonb_typeof(d) is distinct from 'object' or not coalesce(d->>'id'=any(allowed),false) or jsonb_typeof(d->'title') is distinct from 'string' or char_length(d->>'title')>300 or length(trim(d->>'title'))=0 or jsonb_typeof(d->'blocks') is distinct from 'array' then raise invalid_parameter_value;end if;
  if jsonb_array_length(d->'blocks')>100 or (select count(distinct x->>'id') from jsonb_array_elements(d->'blocks') x)<>jsonb_array_length(d->'blocks') then raise invalid_parameter_value;end if;
  for b in select value from jsonb_array_elements(d->'blocks') loop
   if jsonb_typeof(b) is distinct from 'object' or jsonb_typeof(b->'id') is distinct from 'string' or b->>'id' !~ '^[a-zA-Z0-9-]{1,100}$' or jsonb_typeof(b->'hidden') is distinct from 'boolean' then raise invalid_parameter_value;end if;
   foreach k in array array['title1','title2','body'] loop
    if jsonb_typeof(b->k) is distinct from 'string' or char_length(b->>k)>(case when k='body' then 12000 else 500 end) then raise invalid_parameter_value;end if;
   end loop;
   if length(trim(b->>'title1'))=0 and length(trim(b->>'body'))=0 then raise invalid_parameter_value;end if;
  end loop;
 end loop;
 perform pg_advisory_xact_lock(193204819);
 select coalesce(max(revision),0) into current_revision from nardino_internal.legal_admin_draft_revisions;
 if current_revision<>p_base_revision then raise exception 'Legal draft revision changed';end if;
 new_revision:=current_revision+1;
 insert into nardino_internal.legal_admin_draft_revisions(revision,actor,policy_version,source_locale,documents,status)
 values(new_revision,auth.uid(),p_policy_version,p_locale,p_documents,case when p_review then 'review' else 'draft' end);
 return jsonb_build_object('revision',new_revision,'status',case when p_review then 'review' else 'draft' end);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_menu_translation_reserve(p_request uuid, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor_id uuid:=auth.uid();job nardino_internal.academy_note_jobs%rowtype;item jsonb;seen text[]:='{}';id text;cost integer:=0;stamp timestamptz;cached jsonb;sub_ids text[]:=array['play-now','play-online','private-match','tournament','shop-launcher'];all_ids text[]:=array['play-now','play-online','private-match','tournament','shop-launcher','main-menu','account','friends','shop','board','dice','history','learning','news','feedback','contact','share','legal','sounds','language'];
begin
 if (nardino_internal.granular_admin_ready() and not nardino_internal.is_test_origin()) or actor_id is null or not coalesce(nardino_internal.admin_scope_allowed('menus'),false) or not coalesce(nardino_internal.confirmed_card_email(),false) then raise insufficient_privilege;end if;
 -- Require a recent real password-authenticated admin session; browser refresh/old bearer does not renew AMR.
 if not exists(select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr')='array' then auth.jwt()->'amr' else '[]'::jsonb end) a where a->>'method'='password' and case when coalesce(a->>'timestamp','')~'^[0-9]{1,16}$' then (a->>'timestamp')::numeric between extract(epoch from now())-1800 and extract(epoch from now())+60 else false end) then raise insufficient_privilege;end if;
 if p_request is null or jsonb_typeof(p_items) is distinct from 'array' or octet_length(p_items::text)>30000 then raise invalid_parameter_value;end if;
 if jsonb_array_length(p_items) not between 1 and 20 then raise invalid_parameter_value;end if;
 for item in select value from jsonb_array_elements(p_items) loop
  id:=item->>'id';
  if jsonb_typeof(item) is distinct from 'object' or (select count(*) from jsonb_object_keys(item))<>4 or not(item?'id' and item?'source' and item?'title' and item?'subtitle') or id is null or not(id=any(all_ids)) or id=any(seen)
    or item->>'source' is null or item->>'source' not in ('en','fa','ar','tr','de','fr','es','it','ru','zh','pt')
    or jsonb_typeof(item->'title') is distinct from 'string' or length(btrim(item->>'title'))=0 or char_length(item->>'title')>80 or item->>'title' ~ '[[:cntrl:]]' then raise invalid_parameter_value;end if;
  if id=any(sub_ids) then
   if jsonb_typeof(item->'subtitle') is distinct from 'string' or length(btrim(item->>'subtitle'))=0 or char_length(item->>'subtitle')>120 or item->>'subtitle' ~ '[[:cntrl:]]' then raise invalid_parameter_value;end if;
  elsif item->'subtitle' is distinct from 'null'::jsonb then raise invalid_parameter_value;end if;
  seen:=array_append(seen,id);cost:=cost+(char_length(item->>'title')+coalesce(char_length(item->>'subtitle'),0)+1)*12;
 end loop;
 perform pg_advisory_xact_lock(193204816);
 stamp:=clock_timestamp();
 select * into job from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if job.actor<>actor_id or job.page_prefix<>'menu:translation' or job.source_text<>p_items::text then raise invalid_parameter_value;end if;
  if job.status='published' then
   select result into cached from nardino_internal.nardino_menu_translation_results where request_id=p_request;
   if cached is null then raise exception 'Translation receipt missing';end if;
   return jsonb_build_object('state','translated','new',false,'result',cached);
  end if;
  if job.status='pending' and job.created_at<=stamp-interval '5 minutes' then
   update nardino_internal.academy_note_jobs set status='failed',completed_at=stamp where request_id=p_request;
   return jsonb_build_object('state','failed','new',false);
  end if;
  return jsonb_build_object('state',job.status,'new',false);
 end if;
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',stamp at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',stamp at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>stamp-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars) values(p_request,'menu:translation',actor_id,p_items::text,cost);
 return jsonb_build_object('state','pending','new',true);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_moderation_capabilities()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 return jsonb_build_object('can_moderate',nardino_internal.admin_scope_allowed('account_moderation'),'notice_enabled',nardino_internal.admin_scope_allowed('account_moderation') and nardino_internal.moderation_scope('notice'),'delete_enabled',nardino_internal.moderation_super_admin() and nardino_internal.moderation_scope('delete'),'ban_enabled',false,'scope','Shared NARDINO accounts');
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_moderation_notice(p_request uuid, p_ref text, p_title text, p_message text, p_confirmed boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target uuid; existing nardino_internal.account_moderation_actions%rowtype;
begin
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('account_moderation'),false) or not nardino_internal.moderation_scope('notice') then raise insufficient_privilege;end if;
 if p_request is null or p_confirmed is distinct from true or p_ref !~ '^[0-9a-f]{64}$' or char_length(btrim(coalesce(p_title,''))) not between 1 and 140 or char_length(btrim(coalesce(p_message,''))) not between 1 and 3000 then raise invalid_parameter_value;end if;
 target:=nardino_internal.moderation_target(p_ref);
 if nardino_internal.moderation_protected(target) or not exists(select 1 from auth.users where id=target and email_confirmed_at is not null) then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(99114412);
 select * into existing from nardino_internal.account_moderation_actions where request_id=p_request;
 if found then
  if existing.actor_id<>auth.uid() or existing.target_id<>target or existing.action<>'notice' or existing.reason<>btrim(p_message) then raise invalid_parameter_value;end if;
  return existing.status='sent';
 end if;
 if (select count(*) from nardino_internal.account_moderation_actions where actor_id=auth.uid() and action='notice' and created_at>now()-interval '1 minute')>=5 then raise exception 'Notice rate limit';end if;
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message) values(target,auth.uid(),btrim(p_title),btrim(p_message));
 insert into nardino_internal.account_moderation_actions(request_id,actor_id,target_id,action,reason,status,finished_at) values(p_request,auth.uid(),target,'notice',btrim(p_message),'sent',now());
 return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_news_edit_reserve(p_request uuid, p_news uuid, p_version text, p_text text, p_title text, p_source text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare existing nardino_internal.academy_note_jobs%rowtype; current_version text; p_page constant text:='news:backgammon'; cost integer; now_at timestamptz:=clock_timestamp(); actor_id uuid:=auth.uid();
begin
 if not nardino_internal.is_test_origin() or actor_id is null or not coalesce(nardino_internal.admin_scope_allowed('news'),false) then raise insufficient_privilege;end if;
 if p_request is null or p_news is null or p_version is null or p_page is null or p_page !~ '^(articles|learning|news):(backgammon|hokm|shelem|blackjack|poker)$'
 or p_text is null or char_length(p_text)>4000 or p_title is null or char_length(p_title)>200 or ((length(trim(p_title))=0)<>(length(trim(p_text))=0)) or (p_source is not null and p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
 if p_page like 'news:%' and (p_page<>'news:backgammon' or char_length(p_title)>140 or char_length(p_text)>3000 or length(trim(p_title))=0 or length(trim(p_text))=0) then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if existing.deployment<>'test' or existing.actor<>actor_id or existing.page_prefix<>p_page or existing.news_id is distinct from p_news or existing.base_version is distinct from p_version or existing.source_text<>p_text or existing.source_title<>p_title or existing.source_hint is distinct from p_source then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 select md5(row_to_json(n)::text) into current_version from public.nardino_news_stage n where n.id=p_news for update;
 if current_version is null or current_version<>p_version then raise exception 'News changed; reload before editing';end if;
 if exists(select 1 from nardino_internal.academy_note_jobs j where j.page_prefix=p_page and j.status='pending' and j.created_at>now_at-interval '5 minutes') then
  raise exception 'Publication already in progress';
 end if;
 cost:=(char_length(p_text)+char_length(p_title)+1)*12; -- conservative: 11 destinations plus detection, no refund on failure.
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now_at at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now_at-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,source_title,source_hint,reserved_chars,news_id,base_version,deployment) values(p_request,p_page,actor_id,p_text,p_title,p_source,cost,p_news,p_version,'test');
 return jsonb_build_object('state','pending','new',true);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_news_manage_list(p_offset integer DEFAULT 0, p_limit integer DEFAULT 40)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare items jsonb; total bigint;
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('news'),false) then raise insufficient_privilege;end if;
 if p_offset is null or p_offset<0 or p_limit is null or p_limit<1 or p_limit>100 then raise invalid_parameter_value;end if;
 select count(*) into total from public.nardino_news_stage;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',n.id,'title_en',n.title_en,'title_fa',n.title_fa,'body_en',n.body_en,'body_fa',n.body_fa,'translations',n.translations,
  'category',n.category,'location',n.location,'starts_at',n.starts_at,'created_at',n.created_at,'published',n.published,
  'version',md5(row_to_json(n)::text),'original_title',j.source_title,'original_body',j.source_text,'original_language',j.source_language
 ) order by n.created_at desc,n.id),'[]'::jsonb) into items
 from (select * from public.nardino_news_stage order by created_at desc,id limit p_limit offset p_offset)n
 left join lateral (select x.source_title,x.source_text,coalesce(x.detected_source,x.source_hint,case when x.source_title=n.title_en and x.source_text=n.body_en then 'en' when x.source_title=n.title_fa and x.source_text=n.body_fa then 'fa' end) as source_language
 from nardino_internal.academy_note_jobs x where x.page_prefix='news:backgammon' and x.deployment='test' and x.status='published' and (x.news_id=n.id or x.request_id=n.id)
 order by x.completed_at desc limit 1) j on true;
 return jsonb_build_object('total',total,'items',items);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_news_set_published(p_news uuid, p_version text, p_published boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare current_version text; current_published boolean;
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('news'),false) then raise insufficient_privilege;end if;
 if p_news is null or p_version is null or p_published is null then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select md5(row_to_json(n)::text),n.published into current_version,current_published from public.nardino_news_stage n where n.id=p_news for update;
 if current_version is null or current_version<>p_version then raise exception 'News changed; reload';end if;
 if current_published=p_published then return true;end if;
 insert into nardino_internal.news_revision_archive(news_id,action,actor,snapshot,deployment)
  select n.id,case when p_published then 'restore' else 'unpublish' end,auth.uid(),to_jsonb(n),'test' from public.nardino_news_stage n where n.id=p_news;
 update public.nardino_news_stage set published=p_published where id=p_news;
 return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_probe_check(p_request uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(nardino_internal.admin_translation_allowed(),false) and exists(select 1 from nardino_internal.academy_translation_probes where request_id=p_request and actor=auth.uid() and status='pending' and created_at>now()-interval '5 minutes')
$function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_probe_reserve(p_request uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare existing nardino_internal.academy_translation_probes%rowtype; actor_id uuid:=auth.uid();
begin
 if actor_id is null or not coalesce(nardino_internal.admin_translation_allowed(),false) then raise insufficient_privilege;end if;
 if p_request is null then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204817);
 select * into existing from nardino_internal.academy_translation_probes where request_id=p_request;
 if found then
  if existing.actor<>actor_id then raise insufficient_privilege;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 -- Maximum 3 distinct fixed-text probes globally each UTC day (~31k source chars/month worst case).
 if (select count(*) from nardino_internal.academy_translation_probes where created_at>=date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=3 then raise exception 'Probe quota reached';end if;
 insert into nardino_internal.academy_translation_probes(request_id,actor) values(p_request,actor_id);
 return jsonb_build_object('state','pending','new',true);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_publish_check(p_request uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select nardino_internal.is_test_origin() and exists(select 1 from nardino_internal.academy_note_jobs where request_id=p_request and actor=auth.uid() and nardino_internal.admin_scope_allowed(nardino_internal.admin_job_scope(page_prefix)) and deployment='test' and status='pending' and created_at>now()-interval '5 minutes')
$function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_publish_reserve(p_request uuid, p_page text, p_text text, p_source text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare existing nardino_internal.academy_note_jobs%rowtype; cost integer; now_at timestamptz:=clock_timestamp(); actor_id uuid:=auth.uid();
begin
 if nardino_internal.granular_admin_ready() then raise insufficient_privilege;end if;
 if actor_id is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 if p_request is null or p_page is null or p_page !~ '^(articles|learning):(backgammon|hokm|shelem|blackjack|poker)$'
 or p_text is null or char_length(p_text)>4000 or (p_source is not null and p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if existing.actor<>actor_id or existing.page_prefix<>p_page or existing.source_text<>p_text or existing.source_hint is distinct from p_source then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 if exists(select 1 from nardino_internal.academy_note_jobs j where j.page_prefix=p_page and j.status='pending' and j.created_at>now_at-interval '5 minutes') then
  raise exception 'Publication already in progress';
 end if;
 cost:=char_length(p_text)*12; -- conservative: 11 destinations plus detection, no refund on failure.
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now_at at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now_at-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,source_hint,reserved_chars) values(p_request,p_page,actor_id,p_text,p_source,cost);
 return jsonb_build_object('state','pending','new',true);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_publish_reserve_v2(p_request uuid, p_page text, p_text text, p_title text, p_source text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare existing nardino_internal.academy_note_jobs%rowtype; cost integer; now_at timestamptz:=clock_timestamp(); actor_id uuid:=auth.uid();
begin
 if not nardino_internal.is_test_origin() or actor_id is null or not coalesce(nardino_internal.admin_scope_allowed('news'),false) then raise insufficient_privilege;end if;
 if p_request is null or p_page is null or p_page<>'news:backgammon'
 or p_text is null or char_length(p_text)>4000 or p_title is null or char_length(p_title)>200 or ((length(trim(p_title))=0)<>(length(trim(p_text))=0)) or (p_source is not null and p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$') then raise invalid_parameter_value;end if;
 if p_page like 'news:%' and (p_page<>'news:backgammon' or char_length(p_title)>140 or char_length(p_text)>3000 or length(trim(p_title))=0 or length(trim(p_text))=0) then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into existing from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
  if existing.deployment<>'test' or existing.actor<>actor_id or existing.page_prefix<>p_page or existing.source_text<>p_text or existing.source_title<>p_title or existing.source_hint is distinct from p_source then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status,'new',false);
 end if;
 if exists(select 1 from nardino_internal.academy_note_jobs j where j.page_prefix=p_page and j.status='pending' and j.created_at>now_at-interval '5 minutes') then
  raise exception 'Publication already in progress';
 end if;
 cost:=(char_length(p_text)+char_length(p_title)+1)*12; -- conservative: 11 destinations plus detection, no refund on failure.
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',now_at at time zone 'UTC') at time zone 'UTC')+cost>450000
 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',now_at at time zone 'UTC') at time zone 'UTC')+cost>100000
 or (select count(*) from nardino_internal.academy_note_jobs where actor=actor_id and created_at>now_at-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,source_title,source_hint,reserved_chars,deployment) values(p_request,p_page,actor_id,p_text,p_title,p_source,cost,'test');
 return jsonb_build_object('state','pending','new',true);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_source(p_page text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s nardino_internal.academy_note_sources%rowtype;
begin
 if auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed(nardino_internal.admin_job_scope(p_page)),false) then raise insufficient_privilege;end if;
 if p_page is null or p_page !~ '^(articles|learning):(backgammon|hokm|shelem|blackjack|poker)$' then raise invalid_parameter_value;end if;
 select * into s from nardino_internal.academy_note_sources where page_prefix=p_page;
 if not found then return null;end if;
 return jsonb_build_object('text',s.source_text,'title',s.source_title,'source',s.source_language,'revision',s.revision);
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_translation_status()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() is not null and coalesce(nardino_internal.admin_translation_allowed(),false)
$function$
;

CREATE OR REPLACE FUNCTION public.nardino_shop_copy_admin(p_anchor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('shop'),false) then raise insufficient_privilege;end if;
 if not nardino_internal.shop_copy_valid_anchor(p_anchor) then raise invalid_parameter_value;end if;
 return coalesce((select jsonb_build_object('revision',revision,'blocks',blocks) from nardino_internal.shop_copy_manifest where anchor=p_anchor),jsonb_build_object('revision',null,'blocks','[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_shop_copy_reserve(p_request uuid, p_anchor text, p_base uuid, p_blocks jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare prior nardino_internal.shop_copy_manifest%rowtype;job nardino_internal.academy_note_jobs%rowtype;b jsonb;old jsonb;cost integer:=0;all_chars integer:=0;normalized jsonb;stamp timestamptz:=clock_timestamp();
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('shop'),false) then raise insufficient_privilege;end if;
 if p_request is null or not nardino_internal.shop_copy_valid_anchor(p_anchor) or jsonb_typeof(p_blocks) is distinct from 'array' or jsonb_array_length(p_blocks)>20 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into prior from nardino_internal.shop_copy_manifest where anchor=p_anchor for update;
 normalized:=jsonb_build_object('base',p_base,'blocks',p_blocks);
 select * into job from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
 if job.deployment<>'test' or job.actor<>auth.uid() or job.page_prefix<>'shop:'||p_anchor or job.source_text<>normalized::text then raise invalid_parameter_value;end if;
 return jsonb_build_object('state',job.status,'new',false);
 end if;
 if prior.revision is distinct from p_base then raise exception 'Copy changed; reload before publishing';end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(p_blocks)x)<>jsonb_array_length(p_blocks) then raise invalid_parameter_value;end if;
 for b in select value from jsonb_array_elements(p_blocks) loop
 if jsonb_typeof(b) is distinct from 'object' or coalesce(b->>'id','') !~ '^[0-9a-fA-F-]{36}$' or jsonb_typeof(b->'hidden') is distinct from 'boolean' or jsonb_typeof(b->'title1') is distinct from 'string' or jsonb_typeof(b->'title2') is distinct from 'string' or jsonb_typeof(b->'message') is distinct from 'string' or length(trim(b->>'title1'))=0 or char_length(b->>'title1')>200 or char_length(b->>'title2')>200 or char_length(b->>'message')>3000 or (select count(*) from jsonb_object_keys(b))<>5 then raise invalid_parameter_value;end if;
 all_chars:=all_chars+char_length(b->>'title1')+char_length(b->>'title2')+char_length(b->>'message');
 select x into old from jsonb_array_elements(coalesce(prior.blocks,'[]'::jsonb))x where x->>'id'=b->>'id';
 if old is null or old->>'title1' is distinct from b->>'title1' or old->>'title2' is distinct from b->>'title2' or old->>'message' is distinct from b->>'message' then cost:=cost+12*(char_length(b->>'title1')+char_length(b->>'title2')+char_length(b->>'message'));end if;
 end loop;
 if all_chars>6000 or cost>100000 then raise invalid_parameter_value;end if;
 if exists(select 1 from nardino_internal.academy_note_jobs where deployment='test' and page_prefix='shop:'||p_anchor and status='pending' and created_at>stamp-interval '5 minutes') then raise exception 'Publication already in progress';end if;
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',stamp at time zone 'UTC') at time zone 'UTC')+cost>450000 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',stamp at time zone 'UTC') at time zone 'UTC')+cost>100000 or (select count(*) from nardino_internal.academy_note_jobs where actor=auth.uid() and created_at>stamp-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars,deployment) values(p_request,'shop:'||p_anchor,auth.uid(),normalized::text,cost,'test');
 return jsonb_build_object('state','pending','new',true,'old',coalesce(prior.blocks,'[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_stage_event_create(p_title_en text, p_title_fa text, p_body_en text, p_body_fa text, p_location text, p_starts_at timestamp with time zone, p_published boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not nardino_internal.is_test_origin() or auth.uid() is null or not coalesce(nardino_internal.admin_scope_allowed('news'),false) then raise insufficient_privilege;end if;
 if p_location is null or p_starts_at is null or p_published is null then raise invalid_parameter_value;end if;
 insert into public.nardino_news_stage(title_en,title_fa,body_en,body_fa,category,location,starts_at,published,created_by)
 values(p_title_en,p_title_fa,p_body_en,p_body_fa,'in_person',p_location,p_starts_at,p_published,auth.uid());return true;
end $function$
;

CREATE OR REPLACE FUNCTION nardino_internal.program_allowed(p_permission text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when nardino_internal.granular_admin_ready() then p_permission in ('schedule','results') and nardino_internal.fresh_main_admin() else nardino_internal.program_owner() or exists (
  select 1 from nardino_internal.tournament_permissions p join auth.users u on u.id=p.user_id
  where p.user_id=auth.uid() and not u.is_anonymous and u.email_confirmed_at is not null
  and case p_permission when 'schedule' then p.schedule when 'results' then p.results else false end) end
$function$
;

CREATE OR REPLACE FUNCTION nardino_internal.program_owner()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when nardino_internal.granular_admin_ready() then nardino_internal.fresh_main_admin() else exists(select 1 from auth.users u
  where u.id=auth.uid() and not u.is_anonymous and u.email_confirmed_at is not null
  and (exists(select 1 from public.admin_users a where a.user_id=u.id)
    or exists(select 1 from public.nardino_admins a where a.user_id=u.id and a.role='super_admin')
    or exists(select 1 from nardino_internal.admin_bootstrap b where b.email=lower(u.email)))) end
$function$
;

CREATE OR REPLACE FUNCTION public.nardino_articles_commit(p_request uuid, p_manifest jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j nardino_internal.academy_note_jobs%rowtype; job nardino_internal.article_publication_jobs%rowtype; current_revision uuid; prior jsonb;
 b jsonb; result jsonb; original jsonb; tr jsonb; item jsonb; target text; i int; k int; targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.deployment<>'test' or j.page_prefix<>'articles:backgammon:visual' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication_stage where page='backgammon';
 if job.base_revision is distinct from current_revision or j.status<>'pending' or j.created_at<now()-interval '5 minutes'
 or not nardino_internal.admin_scope_actor_allowed(j.actor,'articles')
 or jsonb_typeof(p_manifest) is distinct from 'array' or jsonb_array_length(p_manifest)<>jsonb_array_length(job.draft) then raise invalid_parameter_value;end if;
 for i in 0..jsonb_array_length(job.draft)-1 loop
  b:=job.draft->i; result:=p_manifest->i;
  if result->>'id' is distinct from b->>'id' then raise invalid_parameter_value;end if;
  if b->>'kind'='static' then
   if result<>b then raise invalid_parameter_value;end if;
  elsif b->>'kind'='reuse' then
   select value into original from jsonb_array_elements(prior) x where x->>'id'=b->>'id';
   if (result-'hidden') is distinct from (original-'hidden') or result->'hidden' is distinct from b->'hidden' then raise invalid_parameter_value;end if;
  else
   if result->>'kind'<>'translated' or result->'hidden' is distinct from b->'hidden' or result->'source' is distinct from b
    or jsonb_typeof(result->'translations') is distinct from 'object' or (select count(*) from jsonb_object_keys(result->'translations'))<>11 then raise invalid_parameter_value;end if;
   foreach target in array targets loop
    tr:=result->'translations'->target;
    if jsonb_typeof(tr) is distinct from 'object' or jsonb_typeof(tr->'title1') is distinct from 'string' or jsonb_typeof(tr->'title2') is distinct from 'string'
     or (length(trim(b->>'title1'))>0 and length(trim(tr->>'title1'))=0) or (length(trim(b->>'title2'))>0 and length(trim(tr->>'title2'))=0)
     or char_length(tr->>'title1')>1200 or char_length(tr->>'title2')>1200
     or jsonb_typeof(tr->'sections') is distinct from 'array' or jsonb_array_length(tr->'sections')<>jsonb_array_length(b->'sections') then raise invalid_parameter_value;end if;
    for k in 0..jsonb_array_length(b->'sections')-1 loop
     item:=tr->'sections'->k;original:=b->'sections'->k;
     if item->>'type' is distinct from original->>'type' or item->>'url' is distinct from original->>'url' or jsonb_typeof(item->'text') is distinct from 'string'
      or char_length(item->>'text')>12000 or (length(trim(original->>'text'))>0 and length(trim(item->>'text'))=0) then raise invalid_parameter_value;end if;
    end loop;
   end loop;
  end if;
 end loop;
 insert into nardino_internal.article_publication_sources(revision,draft,archived_manifest) values(p_request,job.draft,prior);
 insert into public.nardino_articles_publication_stage(page,revision,manifest) values('backgammon',p_request,p_manifest)
 on conflict(page) do update set revision=excluded.revision,manifest=excluded.manifest,published_at=now();
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_learning_commit(p_request uuid, p_manifest jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j nardino_internal.academy_note_jobs%rowtype; job nardino_internal.article_publication_jobs%rowtype; current_revision uuid; prior jsonb;
 b jsonb; result jsonb; original jsonb; tr jsonb; item jsonb; target text; i int; k int; targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.deployment<>'test' or j.page_prefix not in ('learning:backgammon:international:visual','learning:backgammon:traditional:visual') then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 select * into job from nardino_internal.article_publication_jobs where request_id=p_request;
 select revision,manifest into current_revision,prior from public.nardino_articles_publication_stage where page=job.page;
 if job.page not in ('learning-international','learning-traditional') or job.base_revision is distinct from current_revision or j.status<>'pending' or j.created_at<now()-interval '5 minutes'
 or not nardino_internal.admin_scope_actor_allowed(j.actor,'learning')
 or jsonb_typeof(p_manifest) is distinct from 'array' or jsonb_array_length(p_manifest)<>jsonb_array_length(job.draft) then raise invalid_parameter_value;end if;
 for i in 0..jsonb_array_length(job.draft)-1 loop
  b:=job.draft->i; result:=p_manifest->i;
  if result->>'id' is distinct from b->>'id' then raise invalid_parameter_value;end if;
  if b->>'kind'='static' then
   if result<>b then raise invalid_parameter_value;end if;
  elsif b->>'kind'='reuse' then
   select value into original from jsonb_array_elements(prior) x where x->>'id'=b->>'id';
   if (result-'hidden') is distinct from (original-'hidden') or result->'hidden' is distinct from b->'hidden' then raise invalid_parameter_value;end if;
  else
   if result->>'kind'<>'translated' or result->'hidden' is distinct from b->'hidden' or result->'source' is distinct from b
    or jsonb_typeof(result->'translations') is distinct from 'object' or (select count(*) from jsonb_object_keys(result->'translations'))<>11 then raise invalid_parameter_value;end if;
   foreach target in array targets loop
    tr:=result->'translations'->target;
    if jsonb_typeof(tr) is distinct from 'object' or jsonb_typeof(tr->'title1') is distinct from 'string' or jsonb_typeof(tr->'title2') is distinct from 'string'
     or (length(trim(b->>'title1'))>0 and length(trim(tr->>'title1'))=0) or (length(trim(b->>'title2'))>0 and length(trim(tr->>'title2'))=0)
     or char_length(tr->>'title1')>1200 or char_length(tr->>'title2')>1200
     or jsonb_typeof(tr->'sections') is distinct from 'array' or jsonb_array_length(tr->'sections')<>jsonb_array_length(b->'sections') then raise invalid_parameter_value;end if;
    for k in 0..jsonb_array_length(b->'sections')-1 loop
     item:=tr->'sections'->k;original:=b->'sections'->k;
     if item->>'type' is distinct from original->>'type' or item->>'url' is distinct from original->>'url' or jsonb_typeof(item->'text') is distinct from 'string'
      or char_length(item->>'text')>12000 or (length(trim(original->>'text'))>0 and length(trim(item->>'text'))=0) then raise invalid_parameter_value;end if;
    end loop;
   end loop;
  end if;
 end loop;
 insert into nardino_internal.article_publication_sources(revision,draft,archived_manifest) values(p_request,job.draft,prior);
 insert into public.nardino_articles_publication_stage(page,revision,manifest) values(job.page,p_request,p_manifest)
 on conflict(page) do update set revision=excluded.revision,manifest=excluded.manifest,published_at=now();
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_publish_commit(p_request uuid, p_source text, p_translations jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j nardino_internal.academy_note_jobs%rowtype; target text;
 targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 if nardino_internal.granular_admin_ready() then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.page_prefix !~ '^(articles|learning|news):(backgammon|hokm|shelem|blackjack|poker)$' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 if j.status<>'pending' or j.created_at<now()-interval '5 minutes' or not exists(select 1 from public.nardino_admins a where a.user_id=j.actor)
 or exists(select 1 from nardino_internal.academy_note_jobs x where x.page_prefix=j.page_prefix and x.created_at>j.created_at) then raise invalid_parameter_value;end if;
 if p_source is null or p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$' or jsonb_typeof(p_translations) is distinct from 'object'
 or (select count(*) from jsonb_object_keys(p_translations))<>11 then raise invalid_parameter_value;end if;
 foreach target in array targets loop
  if jsonb_typeof(p_translations->target) is distinct from 'string' or char_length(p_translations->>target)>12000
   or (length(trim(j.source_text))>0 and length(trim(p_translations->>target))=0)
   or (length(trim(j.source_text))=0 and p_translations->>target<>'') then raise invalid_parameter_value;end if;
  if (target=p_source or (target='zh' and p_source in ('zh-CN','zh-TW'))) and p_translations->>target<>j.source_text then raise invalid_parameter_value;end if;
 end loop;
 -- Archive existing public rows, including pre-feature legacy versions, in same transaction.
 insert into nardino_internal.academy_note_archive(revision,page,note)
  select p_request,page,note from public.nardino_academy_notes where page like j.page_prefix||':%' on conflict do nothing;
 foreach target in array targets loop
  insert into public.nardino_academy_notes(page,note) values(j.page_prefix||':'||target,p_translations->>target)
   on conflict(page) do update set note=excluded.note;
 end loop;
 insert into nardino_internal.academy_note_sources(page_prefix,source_text,source_language,revision)
 values(j.page_prefix,j.source_text,p_source,p_request)
 on conflict(page_prefix) do update set source_text=excluded.source_text,source_language=excluded.source_language,revision=excluded.revision,published_at=now();
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_note_publish_commit_v2(p_request uuid, p_source text, p_translations jsonb, p_titles jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j nardino_internal.academy_note_jobs%rowtype; target text; current_version text;
 targets constant text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.deployment<>'test' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 if j.status<>'pending' or j.created_at<now()-interval '5 minutes' or not nardino_internal.admin_scope_actor_allowed(j.actor,'news')
 or exists(select 1 from nardino_internal.academy_note_jobs x where x.page_prefix=j.page_prefix and x.created_at>j.created_at) then raise invalid_parameter_value;end if;
 if p_source is null or p_source !~ '^[a-z]{2,3}(-[A-Za-z]{2,8})?$' or jsonb_typeof(p_translations) is distinct from 'object'
 or jsonb_typeof(p_titles) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_titles))<>11 or (select count(*) from jsonb_object_keys(p_translations))<>11 then raise invalid_parameter_value;end if;
 foreach target in array targets loop
  if jsonb_typeof(p_titles->target) is distinct from 'string' or char_length(p_titles->>target)>500 or (length(trim(j.source_title))>0 and length(trim(p_titles->>target))=0) or (length(trim(j.source_title))=0 and p_titles->>target<>'') or jsonb_typeof(p_translations->target) is distinct from 'string' or char_length(p_translations->>target)>12000
   or (length(trim(j.source_text))>0 and length(trim(p_translations->>target))=0)
   or (length(trim(j.source_text))=0 and p_translations->>target<>'') then raise invalid_parameter_value;end if;
  if (target=p_source or (target='zh' and p_source in ('zh-CN','zh-TW'))) and (p_translations->>target<>j.source_text or p_titles->>target<>j.source_title) then raise invalid_parameter_value;end if;
 end loop;
 -- News is a separate public feed, not a Library row; append once per request.
 if j.page_prefix<>'news:backgammon' then raise invalid_parameter_value;end if;
 if j.page_prefix='news:backgammon' then
  if char_length(p_titles->>'en')>140 or char_length(p_titles->>'fa')>140 or char_length(p_translations->>'en')>3000 or char_length(p_translations->>'fa')>3000 then raise invalid_parameter_value;end if;
  if j.news_id is not null then
   select md5(row_to_json(n)::text) into current_version from public.nardino_news_stage n where n.id=j.news_id for update;
   if current_version is null or current_version<>j.base_version then raise exception 'News changed; reload before editing';end if;
   insert into nardino_internal.news_revision_archive(news_id,action,actor,snapshot,deployment)
    select n.id,'edit',j.actor,to_jsonb(n),'test' from public.nardino_news_stage n where n.id=j.news_id;
   update public.nardino_news_stage set title_en=p_titles->>'en',title_fa=p_titles->>'fa',body_en=p_translations->>'en',body_fa=p_translations->>'fa',
    translations=(select jsonb_object_agg(t,jsonb_build_object('title',p_titles->>t,'body',p_translations->>t)) from unnest(targets) t)
    where id=j.news_id;
  else
   insert into public.nardino_news_stage(id,title_en,title_fa,body_en,body_fa,category,published,created_by,translations)
    values(p_request,p_titles->>'en',p_titles->>'fa',p_translations->>'en',p_translations->>'fa','news',true,j.actor,
     (select jsonb_object_agg(t,jsonb_build_object('title',p_titles->>t,'body',p_translations->>t)) from unnest(targets) t));
  end if;
  update nardino_internal.academy_note_jobs set status='published',completed_at=now(),detected_source=p_source where request_id=p_request;
  return true;
 end if;
 raise invalid_parameter_value;
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_shop_copy_commit(p_request uuid, p_blocks jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j nardino_internal.academy_note_jobs%rowtype; prior nardino_internal.shop_copy_manifest%rowtype; a text; draft jsonb; b jsonb; t text; tr jsonb; public_blocks jsonb; idx integer; targets text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.deployment<>'test' or not nardino_internal.is_test_origin() or j.page_prefix not like 'shop:%' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 a:=substring(j.page_prefix from 6);
 if j.status<>'pending' or j.created_at<now()-interval '5 minutes' or not nardino_internal.admin_scope_actor_allowed(j.actor,'shop') then raise invalid_parameter_value;end if;
 select * into prior from nardino_internal.shop_copy_manifest where anchor=a for update;
 draft:=j.source_text::jsonb;
 if prior.revision is distinct from (draft->>'base')::uuid or jsonb_typeof(p_blocks) is distinct from 'array' or jsonb_array_length(p_blocks)<>jsonb_array_length(draft->'blocks') then raise invalid_parameter_value;end if;
 for idx in 0..jsonb_array_length(p_blocks)-1 loop
 b:=p_blocks->idx;
 if (b-'translations') is distinct from draft->'blocks'->idx or jsonb_typeof(b->'translations') is distinct from 'object' or (select count(*) from jsonb_object_keys(b->'translations'))<>11 then raise invalid_parameter_value;end if;
 foreach t in array targets loop
 tr:=b->'translations'->t;
 if jsonb_typeof(tr) is distinct from 'object' or jsonb_typeof(tr->'title1') is distinct from 'string' or length(trim(tr->>'title1'))=0 or char_length(tr->>'title1')>500 or jsonb_typeof(tr->'title2') is distinct from 'string' or char_length(tr->>'title2')>500 or jsonb_typeof(tr->'message') is distinct from 'string' or char_length(tr->>'message')>12000 or ((length(trim(b->>'title2'))=0)<>(length(trim(tr->>'title2'))=0)) or ((length(trim(b->>'message'))=0)<>(length(trim(tr->>'message'))=0)) then raise invalid_parameter_value;end if;
 end loop;end loop;
 if prior.revision is not null then insert into nardino_internal.shop_copy_history values(a,prior.revision,prior.blocks,now()) on conflict do nothing;end if;
 insert into nardino_internal.shop_copy_manifest values(a,p_request,p_blocks) on conflict(anchor) do update set revision=excluded.revision,blocks=excluded.blocks;
 foreach t in array targets loop
 select coalesce(jsonb_agg((x->'translations'->t)||jsonb_build_object('id',x->>'id') order by ord),'[]'::jsonb) into public_blocks from jsonb_array_elements(p_blocks) with ordinality as v(x,ord) where not (x->>'hidden')::boolean;
 insert into public.nardino_shop_copy values(a,t,public_blocks) on conflict(anchor,locale) do update set blocks=excluded.blocks;
 end loop;
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $function$
;

CREATE OR REPLACE FUNCTION public.nardino_tournament_is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when nardino_internal.granular_admin_ready() then nardino_internal.fresh_main_admin() else auth.uid() is not null and exists(select 1 from public.admin_users where user_id=auth.uid()) end;
$function$
;

CREATE OR REPLACE FUNCTION public.nardino_menu_translation_finish(p_request uuid, p_result jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare job nardino_internal.academy_note_jobs%rowtype;item jsonb;translated jsonb;id text;source text;items jsonb;cached jsonb;
begin
 perform pg_advisory_xact_lock(193204816);
 select * into job from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or job.page_prefix<>'menu:translation' then raise invalid_parameter_value;end if;
 if job.status='published' then select result into cached from nardino_internal.nardino_menu_translation_results where request_id=p_request;return jsonb_build_object('state','translated','result',cached);end if;
 if nardino_internal.granular_admin_ready() and (not nardino_internal.is_test_origin() or job.created_at<now()-interval '5 minutes' or not nardino_internal.admin_scope_actor_allowed(job.actor,'menus')) then raise insufficient_privilege;end if;
 if job.status<>'pending' then return jsonb_build_object('state','failed');end if;
 if p_result is null then update nardino_internal.academy_note_jobs set status='failed',completed_at=clock_timestamp() where request_id=p_request;return jsonb_build_object('state','failed');end if;
 items:=job.source_text::jsonb;
 if jsonb_typeof(p_result) is distinct from 'object' or octet_length(p_result::text)>100000 or (select count(*) from jsonb_object_keys(p_result))<>jsonb_array_length(items) then raise invalid_parameter_value;end if;
 for item in select value from jsonb_array_elements(items) loop
  id:=item->>'id';source:=item->>'source';translated:=p_result->id;
  if jsonb_typeof(translated) is distinct from 'object' or (select count(*) from jsonb_object_keys(translated))<>2 or not nardino_internal.nardino_menu_valid_localized(translated->'titles',80) or translated->'titles'->>source is distinct from item->>'title' then raise invalid_parameter_value;end if;
  if item->'subtitle'='null'::jsonb then if translated->'subtitles' is distinct from 'null'::jsonb then raise invalid_parameter_value;end if;
  elsif not nardino_internal.nardino_menu_valid_localized(translated->'subtitles',120) or translated->'subtitles'->>source is distinct from item->>'subtitle' then raise invalid_parameter_value;end if;
 end loop;
 insert into nardino_internal.nardino_menu_translation_results(request_id,result) values(p_request,p_result);
 update nardino_internal.academy_note_jobs set status='published',completed_at=clock_timestamp() where request_id=p_request;
 return jsonb_build_object('state','translated','result',p_result);
end $function$
;
-- Existing role grants remain unchanged until the flag is enabled.
alter policy admins_read on public.nardino_admins using ((select nardino_internal.admin_scope_allowed('administrators')));
alter policy feedback_read on public.nardino_feedback using (user_id=(select auth.uid()) or (select nardino_internal.admin_scope_allowed('ratings')));
alter policy support_admin_read on public.nardino_support_messages using ((select nardino_internal.admin_scope_allowed('messages')));
alter policy chess_tournaments_admin_create on public.nardino_chess_tournaments with check ((select nardino_internal.admin_scope_allowed('restricted')));
alter policy chess_tournaments_admin_update on public.nardino_chess_tournaments using ((select nardino_internal.admin_scope_allowed('restricted'))) with check ((select nardino_internal.admin_scope_allowed('restricted')));
alter policy academy_insert on public.nardino_academy_notes with check ((select not nardino_internal.granular_admin_ready() and nardino_internal.admin_scope_allowed('restricted')));
alter policy academy_update on public.nardino_academy_notes using ((select not nardino_internal.granular_admin_ready() and nardino_internal.admin_scope_allowed('restricted'))) with check ((select not nardino_internal.granular_admin_ready() and nardino_internal.admin_scope_allowed('restricted')));
-- Prevent direct production news mutation once activated. Public published SELECT unaffected.
alter policy "Admins manage NARDINO news" on public.nardino_news to authenticated using ((select not nardino_internal.granular_admin_ready()) and exists(select 1 from public.nardino_admins a where a.user_id=(select auth.uid()))) with check ((select not nardino_internal.granular_admin_ready()) and exists(select 1 from public.nardino_admins a where a.user_id=(select auth.uid())));
-- Legacy news broad privilege revocation is in separate activation SQL, not applied here.
-- Keep the historical signature; independently authorize the target and caller.
create or replace function public.nardino_admin_add(email_address text) returns boolean
 language plpgsql security definer set search_path='' as $$
 declare target uuid;
 begin
 if not nardino_internal.fresh_main_admin() then raise insufficient_privilege;end if;
 if not coalesce((select granular_enforcement_ready from nardino_internal.admin_role_config where singleton),false) then
  -- During staged review, preserve historical Main-Admin grant semantics. New UI
  -- will not invoke this while grant_enabled is false.
  insert into public.nardino_admins(user_id,email)
   select id,email from auth.users where lower(email)=lower(trim(email_address)) and email_confirmed_at is not null and not is_anonymous
  on conflict do nothing;
  return found or exists(select 1 from public.nardino_admins where lower(email)=lower(trim(email_address)));
 end if;
 if char_length(btrim(coalesce(email_address,''))) not between 3 and 254 then raise invalid_parameter_value;end if;
 insert into public.nardino_admins(user_id,email)
 select u.id,u.email from auth.users u where lower(u.email)=lower(btrim(email_address))
  and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
  and u.id<>auth.uid() and not exists(select 1 from public.nardino_admins a where a.user_id=u.id)
 on conflict do nothing returning user_id into target;
 if target is null then return false;end if;
 insert into nardino_internal.admin_role_audit(actor_id,target_id,action) values(auth.uid(),target,'grant');
 return true;
 end $$;
revoke all on function public.nardino_admin_add(text) from public,anon;
grant execute on function public.nardino_admin_add(text) to authenticated;

-- v770 isolated preview authority. No real tournament schedule/paid data exposed.
create or replace function public.nardino_tournament_preview_access() returns boolean
 language sql stable security definer set search_path='' as $$
 select coalesce(case when nardino_internal.granular_admin_ready() then nardino_internal.admin_scope_allowed('tournament') and nardino_internal.is_test_origin() else nardino_internal.is_nardino_admin() and nardino_internal.program_owner() end,false)
 $$;
revoke all on function public.nardino_tournament_preview_access() from public,anon;
grant execute on function public.nardino_tournament_preview_access() to authenticated;
CREATE OR REPLACE FUNCTION public.nardino_tournament_preview_publish(p_id uuid, p_revision integer, p_preset text, p_title text, p_start timestamp with time zone, p_end timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
 if not coalesce(case when nardino_internal.granular_admin_ready() then nardino_internal.admin_scope_allowed('tournament') and nardino_internal.is_test_origin() else nardino_internal.is_nardino_admin() and nardino_internal.program_owner() end,false) then
  raise insufficient_privilege;
 end if;
 -- Serialize preview publications so capacity is enforced under concurrent requests.
 perform pg_catalog.pg_advisory_xact_lock(16930983,769);
 if p_preset is null or p_preset not in ('two-day','three-day','saturday','sunday','monthly')
  or p_title is null or char_length(btrim(p_title)) not between 3 and 100
  or p_start is null or p_end is null or p_end<=p_start
  or p_start<=now() or p_start>now()+interval '2 years' or p_end>p_start+interval '32 days' then
  raise exception 'Invalid tournament preview';
 end if;
 if p_id is null then
  if (select count(*) from nardino_internal.tournament_preview_items)>=100 then
   raise exception 'Preview capacity reached';
  end if;
  insert into nardino_internal.tournament_preview_items(
   preset,title,starts_at,ends_at,registration_opens_at,registration_closes_at)
  values(p_preset,btrim(p_title),p_start,p_end,p_start-interval '7 days',p_start)
  returning id into v_id;
 else
  update nardino_internal.tournament_preview_items
   set preset=p_preset,title=btrim(p_title),starts_at=p_start,ends_at=p_end,
       registration_opens_at=p_start-interval '7 days',registration_closes_at=p_start,
       revision=revision+1,updated_at=now()
   where id=p_id and revision=p_revision
   returning id into v_id;
  if v_id is null then raise exception 'Preview changed; refresh'; end if;
 end if;
 return v_id;
end;
$function$
;

commit;
