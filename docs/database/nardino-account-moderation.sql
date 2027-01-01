-- REVIEW ONLY. Shared NARDINO project moderation; default disabled. No account deletion in migration.
begin;
create table nardino_internal.account_moderation_config(
 singleton boolean primary key default true check(singleton), secret text not null default encode(extensions.gen_random_bytes(32),'hex'),
 notice_enabled boolean not null default false, delete_enabled boolean not null default false,
 allow_test_shared_actions boolean not null default false
);
insert into nardino_internal.account_moderation_config(singleton) values(true);
create table nardino_internal.account_moderation_actions(
 request_id uuid primary key, actor_id uuid not null, target_id uuid not null, action text not null check(action in ('notice','delete')),
 reason text not null check(char_length(btrim(reason)) between 1 and 3000),
 status text not null check(status in ('pending','claimed','sent','deleted','failed','unknown')),
 created_at timestamptz not null default now(), finished_at timestamptz
);
alter table nardino_internal.account_moderation_config enable row level security;
alter table nardino_internal.account_moderation_actions enable row level security;
revoke all on nardino_internal.account_moderation_config,nardino_internal.account_moderation_actions from public,anon,authenticated;
create or replace function nardino_internal.moderation_super_admin()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(nardino_internal.is_nardino_admin(),false) and exists(select 1 from public.nardino_admins where user_id=auth.uid() and role='super_admin')
$$;
create or replace function nardino_internal.moderation_ref(p_id uuid)
returns text language sql stable security definer set search_path='' as $$
 select encode(extensions.hmac(p_id::text,c.secret,'sha256'),'hex') from nardino_internal.account_moderation_config c where singleton
$$;
create or replace function nardino_internal.moderation_target(p_ref text)
returns uuid language sql stable security definer set search_path='' as $$
 select u.id from auth.users u where u.deleted_at is null and not coalesce(u.is_anonymous,false) and nardino_internal.moderation_ref(u.id)=p_ref
$$;
create or replace function nardino_internal.moderation_protected(p_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_id is null or coalesce(p_id=auth.uid(),false) or
 exists(select 1 from public.nardino_admins where user_id=p_id) or
 exists(select 1 from public.admin_users where user_id=p_id) or
 exists(select 1 from nardino_internal.tournament_permissions where user_id=p_id) or
 exists(select 1 from nardino_internal.admin_bootstrap b join auth.users u on lower(u.email)=b.email where u.id=p_id)
$$;
create or replace function nardino_internal.moderation_scope(p_action text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((case p_action when 'notice' then c.notice_enabled when 'delete' then c.delete_enabled else false end) and (
   (coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'origin') in ('https://nardino.games','https://www.nardino.games')
   or (c.allow_test_shared_actions and (coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb->>'origin')='https://nardinobg.github.io')
 ),false) from nardino_internal.account_moderation_config c where singleton
$$;
-- Conservative read only scan: any linked non-auth row blocks automatic delete.
-- Includes every UUID column on NARDINO public/private/storage tables and common text IDs.
create or replace function nardino_internal.moderation_delete_eligible(p_id uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare c record; room record; linked boolean;
begin
 if nardino_internal.moderation_protected(p_id) or not exists(select 1 from auth.users where id=p_id and deleted_at is null and not coalesce(is_anonymous,false)) then return false;end if;
 if exists(select 1 from public.nardino_card_player_profiles where user_id=p_id) then return false;end if;
 -- No unexpired Auth session, no fresh site heartbeat. Soft-delete retains history only.
 if exists(select 1 from auth.sessions where user_id=p_id and (not_after is null or not_after>now()))
 or exists(select 1 from nardino_internal.site_player_presence where user_id=p_id and last_seen>now()-interval '24 hours') then return false;end if;
 -- Registration/welcome rows are retained. Only clearly stale, isolated unfinished
 -- rooms qualify; no unlink, no cascade, no state changes. Fail closed on activity.
 for room in select * from public.nardino_lobby_rooms where p_id in (host_id,guest_id,pending_guest_id,waiting_paused_by) loop
  if room.expires_at is null or room.expires_at>=now()-interval '24 hours' or room.last_result is not null or room.tournament_match_id is not null
   or exists(select 1 from public.nardino_live_matches m where m.room_id=room.id and (m.updated_at is null or m.updated_at>=now()-interval '24 hours'))
   or exists(select 1 from public.nardino_match_results m where m.room_id=room.id)
   or exists(select 1 from public.nardino_quick_chat_messages m where m.room_id=room.id)
   or exists(select 1 from nardino_internal.backgammon_device_presence m where m.room_id=room.id)
   or exists(select 1 from nardino_internal.backgammon_match_presence m where m.room_id=room.id)
   or exists(select 1 from nardino_internal.backgammon_spectator_seats m where m.room_id=room.id)
   or exists(select 1 from nardino_internal.friendly_bookings m where m.room_id=room.id)
   or exists(select 1 from nardino_internal.friendly_voice_notes m where m.room_id=room.id)
   or exists(select 1 from nardino_internal.friendly_voice_tickets m where m.room_id=room.id)
   or exists(select 1 from nardino_internal.backgammon_rematch_preview_v1 m where m.new_room=room.id or m.source_room=room.id)
   or exists(select 1 from public.nardino_tournament_bracket m where m.online_room_id=room.id)
   or exists(select 1 from nardino_internal.backgammon_quick_queue m where m.room_id=room.id)
   or exists(select 1 from unnest(array[room.host_id,room.guest_id,room.pending_guest_id]) as other(uid)
      where other.uid is not null and other.uid<>p_id and
      (nardino_internal.moderation_protected(other.uid)
       or exists(select 1 from public.nardino_card_player_profiles p where p.user_id=other.uid)
       or exists(select 1 from auth.sessions a where a.user_id=other.uid and (a.not_after is null or a.not_after>now()))
       or exists(select 1 from nardino_internal.site_player_presence p where p.user_id=other.uid and p.last_seen>now()-interval '24 hours'))) then return false;end if;
 end loop;
 for c in select ns.nspname,cl.relname,att.attname,typ.typname from pg_class cl join pg_namespace ns on ns.oid=cl.relnamespace join pg_attribute att on att.attrelid=cl.oid join pg_type typ on typ.oid=att.atttypid
 where ns.nspname in ('public','nardino_internal','storage') and cl.relkind in ('r','p') and att.attnum>0 and not att.attisdropped
 and cl.relname not in ('account_moderation_config','account_moderation_actions','registration_acceptance','nardino_welcome_delivery','nardino_lobby_rooms','site_player_presence')
 and (typ.typname='uuid' or (typ.typname in ('text','varchar') and att.attname in ('user_id','owner_id','owner','recipient_id','player_id','created_by','actor_id','sender_id')))
 loop
  execute format('select exists(select 1 from %I.%I where %I::text=$1)',c.nspname,c.relname,c.attname) into linked using p_id::text;
  if linked then return false;end if;
 end loop;
 if to_regclass('storage.objects') is not null then
  execute 'select exists(select 1 from storage.objects where name like $1)' into linked using p_id::text||'/%';
  if linked then return false;end if;
 end if;
 return true;
end $$;
revoke all on function nardino_internal.moderation_super_admin(),nardino_internal.moderation_ref(uuid),nardino_internal.moderation_target(text),nardino_internal.moderation_protected(uuid),nardino_internal.moderation_scope(text),nardino_internal.moderation_delete_eligible(uuid) from public,anon,authenticated;

create or replace function public.nardino_moderation_capabilities()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then raise insufficient_privilege;end if;
 return jsonb_build_object('notice_enabled',nardino_internal.moderation_scope('notice'),'delete_enabled',nardino_internal.moderation_super_admin() and nardino_internal.moderation_scope('delete'),'ban_enabled',false,'scope','Shared NARDINO accounts');
end $$;
revoke all on function public.nardino_moderation_capabilities() from public,anon,authenticated;
grant execute on function public.nardino_moderation_capabilities() to authenticated;

create or replace function public.nardino_moderation_notice(p_request uuid,p_ref text,p_title text,p_message text,p_confirmed boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid; existing nardino_internal.account_moderation_actions%rowtype;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) or not nardino_internal.moderation_scope('notice') then raise insufficient_privilege;end if;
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
end $$;
revoke all on function public.nardino_moderation_notice(uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.nardino_moderation_notice(uuid,text,text,text,boolean) to authenticated;

create or replace function public.nardino_moderation_delete_eligibility(p_ref text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare target uuid;
begin
 if not nardino_internal.moderation_super_admin() then raise insufficient_privilege;end if;
 target:=nardino_internal.moderation_target(p_ref);
 return jsonb_build_object('eligible',nardino_internal.moderation_delete_eligible(target),'enabled',nardino_internal.moderation_scope('delete'));
end $$;
revoke all on function public.nardino_moderation_delete_eligibility(text) from public,anon,authenticated;
grant execute on function public.nardino_moderation_delete_eligibility(text) to authenticated;

create or replace function public.nardino_moderation_delete_prepare(p_request uuid,p_ref text,p_reason text,p_ack text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid; existing nardino_internal.account_moderation_actions%rowtype;
begin
 if not nardino_internal.moderation_super_admin() or not nardino_internal.moderation_scope('delete') then raise insufficient_privilege;end if;
 if p_request is null or p_ref !~ '^[0-9a-f]{64}$' or p_ack is distinct from 'DELETE NARDINO ACCOUNT' or char_length(btrim(coalesce(p_reason,''))) not between 1 and 3000 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(99114412);
 select * into existing from nardino_internal.account_moderation_actions where request_id=p_request;
 if found then
  if existing.actor_id<>auth.uid() or existing.action<>'delete' or nardino_internal.moderation_ref(existing.target_id)<>p_ref or existing.reason<>btrim(p_reason) then raise invalid_parameter_value;end if;
  return jsonb_build_object('state',existing.status);
 end if;
 target:=nardino_internal.moderation_target(p_ref);
 if not nardino_internal.moderation_delete_eligible(target) then return jsonb_build_object('state','blocked');end if;
 if exists(select 1 from nardino_internal.account_moderation_actions where target_id=target and action='delete' and status in ('pending','claimed','unknown')) then return jsonb_build_object('state','blocked');end if;
 if (select count(*) from nardino_internal.account_moderation_actions where actor_id=auth.uid() and action='delete' and created_at>now()-interval '1 day')>=10 then raise exception 'Deletion rate limit';end if;
 insert into nardino_internal.account_moderation_actions(request_id,actor_id,target_id,action,reason,status) values(p_request,auth.uid(),target,'delete',btrim(p_reason),'pending');
 return jsonb_build_object('state','pending');
end $$;
revoke all on function public.nardino_moderation_delete_prepare(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.nardino_moderation_delete_prepare(uuid,text,text,text) to authenticated;
create or replace function public.nardino_moderation_delete_check(p_request uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select nardino_internal.moderation_super_admin() and nardino_internal.moderation_scope('delete') and exists(select 1 from nardino_internal.account_moderation_actions where request_id=p_request and actor_id=auth.uid() and action='delete' and status='pending' and created_at>now()-interval '2 minutes')
$$;
revoke all on function public.nardino_moderation_delete_check(uuid) from public,anon,authenticated;
grant execute on function public.nardino_moderation_delete_check(uuid) to authenticated;

-- Only Edge/service can receive the actual target UUID, immediately before official Auth Admin API.
create or replace function public.nardino_moderation_delete_claim(p_request uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare j nardino_internal.account_moderation_actions%rowtype;
begin
 perform pg_advisory_xact_lock(99114412);
 select * into j from nardino_internal.account_moderation_actions where request_id=p_request for update;
 if not found or j.action<>'delete' or j.status<>'pending' or j.created_at<now()-interval '2 minutes'
 or j.actor_id=j.target_id or not exists(select 1 from public.nardino_admins where user_id=j.actor_id and role='super_admin')
 or not (select delete_enabled from nardino_internal.account_moderation_config where singleton) then return null;end if;
 if not nardino_internal.moderation_delete_eligible(j.target_id) then
  update nardino_internal.account_moderation_actions set status='failed',finished_at=now() where request_id=p_request;return null;
 end if;
 update nardino_internal.account_moderation_actions set status='claimed' where request_id=p_request;
 return j.target_id;
end $$;
revoke all on function public.nardino_moderation_delete_claim(uuid) from public,anon,authenticated;
grant execute on function public.nardino_moderation_delete_claim(uuid) to service_role;
create or replace function public.nardino_moderation_delete_finish(p_request uuid,p_state text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_state not in ('deleted','failed','unknown') then raise invalid_parameter_value;end if;
 update nardino_internal.account_moderation_actions set status=p_state,finished_at=now() where request_id=p_request and status='claimed';
end $$;
revoke all on function public.nardino_moderation_delete_finish(uuid,text) from public,anon,authenticated;
grant execute on function public.nardino_moderation_delete_finish(uuid,text) to service_role;
create or replace function nardino_internal.admin_analytics_accounts(
 p_filter text default 'all',p_offset integer default 0,p_limit integer default 40,
 p_deployment text default 'test',p_from date default null,p_to date default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 items jsonb; total bigint; guest_auth_count bigint;
 metric_lo timestamptz; metric_hi timestamptz; coverage timestamptz;
begin
 if auth.uid() is null or not coalesce(nardino_internal.is_nardino_admin(),false) then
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
   where not coalesce(u.is_anonymous,false) and u.deleted_at is null and (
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
end $$;
revoke all on function nardino_internal.admin_analytics_accounts(text,integer,integer,text,date,date) from public,anon,authenticated;
grant execute on function nardino_internal.admin_analytics_accounts(text,integer,integer,text,date,date) to authenticated;
create or replace function public.nardino_admin_analytics_accounts(
 p_filter text default 'all',p_offset integer default 0,p_limit integer default 40,
 p_deployment text default 'test',p_from date default null,p_to date default null
) returns jsonb language sql stable security invoker set search_path='' as $$
 select nardino_internal.admin_analytics_accounts(p_filter,p_offset,p_limit,p_deployment,p_from,p_to)
$$;
revoke all on function public.nardino_admin_analytics_accounts(text,integer,integer,text,date,date) from public,anon,authenticated;
grant execute on function public.nardino_admin_analytics_accounts(text,integer,integer,text,date,date) to authenticated;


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
    from auth.users u where not coalesce(u.is_anonymous,false) and u.deleted_at is null;
  select count(*) into profiles_count from public.nardino_card_player_profiles p join auth.users u on u.id=p.user_id
    where not coalesce(u.is_anonymous,false) and u.deleted_at is null;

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
 select count(*) into total from auth.users u where not coalesce(u.is_anonymous,false) and u.deleted_at is null and u.created_at>=lo and u.created_at<hi;
 with page as (
   select u.id,u.created_at,u.email_confirmed_at is not null confirmed,
     case when strpos(coalesce(u.email,''),'@')>0 then
       left(split_part(u.email,'@',1),1)||'•••@'||split_part(u.email,'@',2)
       else null end as email_masked,
     p.username,p.public_player_id,p.country_code
   from auth.users u left join public.nardino_card_player_profiles p on p.user_id=u.id
   where not coalesce(u.is_anonymous,false) and u.deleted_at is null and u.created_at>=lo and u.created_at<hi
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


commit;
