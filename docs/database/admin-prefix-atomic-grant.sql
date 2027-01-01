-- Additive, after admin-role-candidates and admin-granular-permissions.
-- No changes to existing roles or config; verified prefix search only.
begin;
create or replace function public.nardino_admin_add_candidates(p_search text default '',p_offset integer default 0,p_limit integer default 40) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
 declare q text:=btrim(coalesce(p_search,''));total bigint;items jsonb;missing_email_count bigint;
 begin
  if not nardino_internal.fresh_main_admin() then raise insufficient_privilege;end if;
  if char_length(q)>254 or p_offset is null or p_offset<0 or p_offset>100000 or p_limit is null or p_limit<1 or p_limit>100 then raise invalid_parameter_value;end if;
  with eligible as (
   select u.email,p.username,p.user_id is not null as profile_complete,u.email_confirmed_at is not null as confirmed,u.created_at,u.id
   from auth.users u left join public.nardino_card_player_profiles p on p.user_id=u.id
   where u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
    and u.email is not null and btrim(u.email)<>'' and u.id<>auth.uid()
    and not exists(select 1 from public.nardino_admins a where a.user_id=u.id)
    and (q='' or strpos(lower(u.email),lower(q))=1 or strpos(lower(coalesce(p.username,'')),lower(q))=1)
  ), page as (select * from eligible order by lower(email),id offset p_offset limit p_limit)
  select (select count(*) from eligible),coalesce((select jsonb_agg(jsonb_build_object('email',email,'username',username,'profile_complete',profile_complete,'confirmed',confirmed) order by lower(email),id) from page),'[]'::jsonb)
   into total,items;
  select count(*) into missing_email_count from auth.users u where u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and u.id<>auth.uid()
   and not exists(select 1 from public.nardino_admins a where a.user_id=u.id) and (u.email is null or btrim(u.email)='');
  return jsonb_build_object('total',total,'offset',p_offset,'limit',p_limit,'items',items,'missing_email_count',missing_email_count,'grant_enabled',coalesce((select granular_enforcement_ready from nardino_internal.admin_role_config where singleton),false));
 end $$;
revoke all on function public.nardino_admin_add_candidates(text,integer,integer) from public,anon;
grant execute on function public.nardino_admin_add_candidates(text,integer,integer) to authenticated;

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
 select count(*) into total from auth.users u left join public.nardino_card_player_profiles p on p.user_id=u.id where not coalesce(u.is_anonymous,false) and u.deleted_at is null and (p_search='' or strpos(lower(coalesce(p.username,'')),lower(p_search))=1 or strpos(lower(coalesce(p.public_player_id,'')),lower(p_search))=1) and (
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
   where not coalesce(u.is_anonymous,false) and u.deleted_at is null and (p_search='' or strpos(lower(coalesce(p.username,'')),lower(p_search))=1 or strpos(lower(coalesce(p.public_player_id,'')),lower(p_search))=1) and (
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
end $function$;
create or replace function public.nardino_admin_add_with_permissions(email_address text,p_sections text[],p_confirmed boolean) returns boolean
 language plpgsql security definer set search_path='' as $$
 declare target uuid; inserted uuid; scope text;
 begin
 if not nardino_internal.fresh_main_admin() or not nardino_internal.granular_admin_ready() then raise insufficient_privilege;end if;
 if p_confirmed is distinct from true or char_length(btrim(coalesce(email_address,''))) not between 3 and 254
  or p_sections is null or cardinality(p_sections)>10
  or exists(select 1 from unnest(p_sections) as x(v) where v is null or v not in ('analytics','tournament','messages','ratings','articles','learning','news','legal','shop','menus'))
  or cardinality(p_sections)<>(select count(distinct v) from unnest(p_sections) as x(v)) then raise invalid_parameter_value;end if;
 select u.id into target from auth.users u where lower(u.email)=lower(btrim(email_address))
  and u.deleted_at is null and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
  and u.id<>auth.uid() and not exists(select 1 from public.nardino_admins a where a.user_id=u.id)
 for update;
 if target is null then return false;end if;
 insert into public.nardino_admins(user_id,email,role)
 select id,email,'admin' from auth.users where id=target
 on conflict do nothing returning user_id into inserted;
 if inserted is null then return false;end if;
 insert into nardino_internal.admin_role_audit(actor_id,target_id,action) values(auth.uid(),target,'grant');
 foreach scope in array p_sections loop
  insert into nardino_internal.admin_section_permissions(user_id,section,granted_by) values(target,scope,auth.uid());
  insert into nardino_internal.admin_section_audit(user_id,actor_id,section,enabled) values(target,auth.uid(),scope,true);
 end loop;
 return true;
 end $$;
revoke all on function public.nardino_admin_add_with_permissions(text,text[],boolean) from public,anon;
grant execute on function public.nardino_admin_add_with_permissions(text,text[],boolean) to authenticated;
commit;
