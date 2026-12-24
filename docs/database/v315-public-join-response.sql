-- Web public rooms: separate listing lifetime and host response time.
-- Native app, scheduled private play and tournament deadlines are unchanged.
CREATE OR REPLACE FUNCTION public.nardino_lobby_request_join(p_room_id uuid, p_guest_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r public.nardino_lobby_rooms%ROWTYPE; u uuid:=auth.uid(); ts timestamptz;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT * INTO r FROM public.nardino_lobby_rooms WHERE id=p_room_id FOR UPDATE;
 ts:=clock_timestamp();
 IF NOT FOUND OR r.status NOT IN ('waiting','requested') OR r.host_id=u OR r.expires_at<=ts THEN RAISE EXCEPTION 'Room unavailable'; END IF;
 IF (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) AND r.status='requested' AND r.requested_at+interval '15 seconds'>ts THEN
  IF r.pending_guest_id=u THEN RETURN; END IF;
  RAISE EXCEPTION 'Another request pending';
 END IF;
 IF (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) AND r.status='requested' THEN
  UPDATE public.nardino_lobby_rooms SET status='waiting',pending_guest_id=null,guest_name=null,requested_at=null WHERE id=p_room_id;
 END IF;
 IF r.app_friendly AND coalesce(p_guest_name,'') !~ '^[A-Za-z0-9]{2,12}$' THEN RAISE EXCEPTION 'Player name must contain 2–12 English letters or digits'; END IF;
 IF r.status='requested' AND r.requested_at>now()-(case when r.app_friendly then interval '60 seconds' else interval '12 seconds' end) AND r.pending_guest_id<>u THEN RAISE EXCEPTION 'Another request pending'; END IF;
 UPDATE public.nardino_lobby_rooms SET status='requested',pending_guest_id=u,guest_name=left(trim(coalesce(p_guest_name,'Guest')),60),requested_at=case when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then ts else now() end WHERE id=p_room_id;
END; $function$;

CREATE OR REPLACE FUNCTION nardino_internal.backgammon_guard_join()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare until_at timestamptz;
begin
 if new.status <> 'requested' or new.pending_guest_id is null
    or (new.pending_guest_id is not distinct from old.pending_guest_id
        and new.requested_at is not distinct from old.requested_at) then
  return new;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.host_id::text || ':' || new.pending_guest_id::text, 0));
 if (not new.app_friendly and not new.friendly_private and new.tournament_match_id is null) then
  if exists(select 1 from nardino_internal.backgammon_join_rejections where room_id=new.id and requester=new.pending_guest_id and rejection_count>=2) then
   raise exception 'NARDINO_JOIN_LIMIT';
  end if;
  return new;
 end if;
 select blocked_until into until_at
 from nardino_internal.backgammon_join_cooldowns
 where host = new.host_id and requester = new.pending_guest_id;
 if until_at > clock_timestamp() then
  raise exception using message = 'NARDINO_JOIN_COOLDOWN', detail = until_at::text;
 end if;
 return new;
end;
$function$;

CREATE OR REPLACE FUNCTION nardino_internal.backgammon_record_rejection()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rejected integer;
begin
 if old.status <> 'requested' or new.status <> 'waiting'
    or old.pending_guest_id is null or new.pending_guest_id is not null
    or old.requested_at is null
    or (not (not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) and (auth.uid() is distinct from old.host_id or old.requested_at <= statement_timestamp() - (case when old.app_friendly then interval '60 seconds' when (not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) then interval '15 seconds' else interval '12 seconds' end)))
    or ((not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) and auth.uid() is distinct from old.host_id and old.requested_at+interval '15 seconds'>clock_timestamp()) then
  return null;
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(old.host_id::text || ':' || old.pending_guest_id::text, 0));

 insert into nardino_internal.backgammon_join_rejections as history (room_id, requester)
 values (old.id, old.pending_guest_id)
 on conflict (room_id, requester)
 do update set rejection_count = history.rejection_count + 1
 returning rejection_count into rejected;

 if not (not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) and rejected >= 3 then
  insert into nardino_internal.backgammon_join_cooldowns as cooldown (host, requester, blocked_until)
  values (old.host_id, old.pending_guest_id, clock_timestamp() + interval '1 hour')
  on conflict (host, requester) do update
  set blocked_until = greatest(cooldown.blocked_until, excluded.blocked_until);
 end if;

 -- A normal public web offer stays open after a rejection, until its listing expires.
 if (old.app_friendly or old.friendly_private or old.tournament_match_id is not null)
    and (select count(*) from nardino_internal.backgammon_join_rejections where room_id = old.id) >= 3 then
  delete from public.nardino_lobby_rooms where id = old.id and status = 'waiting';
 end if;
 return null;
end;
$function$;

CREATE OR REPLACE FUNCTION nardino_internal.backgammon_save_join_outcome()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if old.status='requested' and old.pending_guest_id is not null and old.requested_at is not null
    and new.pending_guest_id is null and new.status in ('active','waiting')
    and (auth.uid()=old.host_id or ((not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) and old.requested_at+interval '15 seconds'<=clock_timestamp()) or (old.waiting_paused_at is null and new.waiting_paused_at is not null)) then
  insert into nardino_internal.backgammon_join_outcomes(room_id,requester,requested_at,accepted)
  values(old.id,old.pending_guest_id,old.requested_at,new.status='active')
  on conflict(room_id,requester) do update set requested_at=excluded.requested_at,accepted=excluded.accepted;
  delete from nardino_internal.backgammon_join_outcomes where requested_at<statement_timestamp()-interval '1 day';
 end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_respond(p_room uuid, p_accept boolean, p_requested_at timestamp with time zone, p_web boolean, p_outgoing_room uuid DEFAULT NULL::uuid, p_outgoing_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 r public.nardino_lobby_rooms;
 outgoing public.nardino_lobby_rooms;
 me uuid:=auth.uid();
 requester uuid;
begin
 if p_accept or p_outgoing_room is not null then
  select pending_guest_id into requester from public.nardino_lobby_rooms
  where id=p_room and host_id=me and status='requested';
  perform nardino_internal.friendly_lock_players(me,requester);
  -- If the other host accepted first, their match wins even if this incoming request was suspended.
  if p_outgoing_room is not null and nardino_internal.friendly_active_match(me)=p_outgoing_room then
   return p_outgoing_room;
  end if;
 end if;
 select * into r from public.nardino_lobby_rooms where id=p_room and host_id=me for update;
 if not found or r.status<>'requested' or r.pending_guest_id is null
    or (p_web and (p_requested_at is null or r.requested_at is distinct from p_requested_at))
    or (p_accept and r.pending_guest_id is distinct from requester) then
  raise exception 'This join request has already changed';
 end if;
 if not coalesce(p_accept,false) then
  update public.nardino_lobby_rooms set pending_guest_id=null,guest_name=null,status='waiting',requested_at=null,app_wait_since=now()
  where id=p_room;
  return null;
 end if;
 if r.requested_at<=clock_timestamp()-(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '15 seconds' else interval '12 seconds' end)
    or (not r.app_friendly and not (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) and r.expires_at<=clock_timestamp()) then
  raise exception 'Request expired';
 end if;
 if nardino_internal.friendly_active_match(me) is not null
    or nardino_internal.friendly_active_match(requester) is not null then
  raise exception 'NARDINO_FRIENDLY_MATCH_ACTIVE';
 end if;
 if p_web then
  outgoing:=nardino_internal.friendly_outgoing_request(me);
  if outgoing.id is not null then
   if outgoing.id is distinct from p_outgoing_room or outgoing.requested_at is distinct from p_outgoing_at then
    raise exception using message='NARDINO_OUTGOING_JOIN_PENDING', detail=jsonb_build_object(
     'id',outgoing.id,'at',outgoing.requested_at,'host_name',outgoing.host_name,
     'match_length',outgoing.match_length,'board_style',outgoing.board_style,
     'doubling_enabled',outgoing.doubling_enabled,'friendly_amount',outgoing.friendly_amount
    )::text;
   end if;
   perform public.nardino_web_cancel_join(outgoing.id,outgoing.requested_at);
  end if;
 end if;
 update public.nardino_lobby_rooms set guest_id=requester,pending_guest_id=null,status='active',requested_at=null where id=p_room;
 return p_room;
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_outgoing_request(p_player uuid)
 RETURNS nardino_lobby_rooms
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select r.* from public.nardino_lobby_rooms r
 where r.pending_guest_id=p_player and r.status='requested' and r.waiting_paused_at is null
   and ((not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) or r.expires_at>clock_timestamp())
   and r.requested_at>clock_timestamp()-(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '15 seconds' else interval '12 seconds' end)
 order by r.requested_at desc limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.nardino_web_join_outcome(p_room_id uuid, p_requested_at timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r public.nardino_lobby_rooms%rowtype; accepted_result boolean;
begin
 if u is null then raise exception 'Sign in required'; end if;
 select accepted into accepted_result from nardino_internal.backgammon_join_outcomes
 where room_id=p_room_id and requester=u and requested_at=p_requested_at;
 if found and not accepted_result then return 'rejected';end if;
 select * into r from public.nardino_lobby_rooms where id=p_room_id;
 if not found then return 'closed'; end if;
 if accepted_result and r.status='active' and r.guest_id=u and r.last_result is null
    and not exists(select 1 from public.nardino_live_matches m where m.room_id=p_room_id and m.state->>'matchFinished'='true')
 then return 'accepted';end if;
 if r.status='requested' and r.pending_guest_id=u and r.requested_at=p_requested_at then
  if now()>=r.requested_at+(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '15 seconds' else interval '12 seconds' end) then return 'expired';end if;
  return 'pending';
 end if;
 return 'closed';
end;
$function$;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_check_room_slots(p_host uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if (
  select count(*) from public.nardino_lobby_rooms r
  where host_id=p_host and not friendly_private and not app_friendly
   and tournament_match_id is null and last_result is null
   and status in ('waiting','requested') and waiting_paused_at is null
   and (r.expires_at>clock_timestamp() or (r.status='requested' and r.requested_at+interval '15 seconds'>clock_timestamp()))
 )>=3 then
  raise exception 'NARDINO_PUBLIC_ROOM_LIMIT';
 end if;
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_check_distinct_room(p_host uuid, p_exclude uuid, p_length text, p_style text, p_doubling boolean, p_amount integer, p_auto_roll boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if exists(
  select 1 from public.nardino_lobby_rooms r
  where r.host_id=p_host and r.id is distinct from p_exclude
   and not r.friendly_private and not r.app_friendly
   and r.tournament_match_id is null and r.last_result is null
   and r.status in ('waiting','requested') and r.waiting_paused_at is null
   and (r.expires_at>clock_timestamp() or (r.status='requested' and r.requested_at+interval '15 seconds'>clock_timestamp()))
   -- The match target is the first part of the stored length (e.g. 5:9).
   and split_part(r.match_length,':',1)=split_part(p_length,':',1)
   and r.board_style=p_style and r.friendly_amount=p_amount
   and (r.board_style='modern' and coalesce(r.doubling_enabled,false))=(p_style='modern' and coalesce(p_doubling,false))
   and (r.board_style='modern' and coalesce(r.auto_roll,false))=(p_style='modern' and coalesce(p_auto_roll,false))
 ) then
  raise exception 'NARDINO_PUBLIC_ROOM_DUPLICATE';
 end if;
end $function$;

CREATE OR REPLACE FUNCTION public.nardino_friendly_repost(p_room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); username text:=nardino_internal.friendly_profile(me); r public.nardino_lobby_rooms; suspended boolean;
begin
 if username is null then raise exception 'A verified player profile is required'; end if;
 perform nardino_internal.friendly_lock_players(me);
 if nardino_internal.online_match(me) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
 select * into r
 from public.nardino_lobby_rooms
 where id=p_room and host_id=me and not friendly_private and tournament_match_id is null and not app_friendly
   and last_result is null and status in ('waiting','requested')
   and (waiting_paused_at is not null or (expires_at<=clock_timestamp() and friendly_reposts<3 and not (status='requested' and coalesce(requested_at+interval '15 seconds'>clock_timestamp(),false))))
 for update;
 if not found then raise exception 'This room cannot be republished'; end if;
 suspended:=r.waiting_paused_at is not null;
 perform nardino_internal.friendly_check_room_slots(me);
 perform nardino_internal.friendly_check_distinct_room(
  me,r.id,r.match_length,r.board_style,r.doubling_enabled,r.friendly_amount,r.auto_roll);
 update public.nardino_lobby_rooms
 set created_at=clock_timestamp(),expires_at=clock_timestamp()+interval '3 minutes',
     friendly_reposts=friendly_reposts+case when suspended then 0 else 1 end,
     status='waiting',guest_id=null,guest_name=null,pending_guest_id=null,requested_at=null,
     waiting_paused_at=null,waiting_paused_by=null,waiting_paused_ms=0,host_name=username
 where id=r.id;
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.suspend_public_rooms(p_players uuid[], p_room uuid)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 update public.nardino_lobby_rooms
 set waiting_paused_at=statement_timestamp(),waiting_paused_by=p_room,
     status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
 where host_id=any(p_players) and id<>p_room and status in ('waiting','requested')
   and waiting_paused_at is null and (expires_at>statement_timestamp() or (status='requested' and requested_at+interval '15 seconds'>statement_timestamp()))
   and not friendly_private and not app_friendly and tournament_match_id is null;
 update public.nardino_lobby_rooms
 set status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
 where pending_guest_id=any(p_players) and id<>p_room and status='requested' and not app_friendly;
$function$;

CREATE OR REPLACE FUNCTION public.nardino_pending_lobby_notifications()
 RETURNS TABLE(id uuid, guest_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select r.id,r.guest_name from public.nardino_lobby_rooms r
 where r.host_id=auth.uid() and r.status='requested'
 and r.requested_at>now()-(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '15 seconds' else interval '12 seconds' end)
 order by r.requested_at desc
$function$;

create or replace function nardino_internal.expire_public_join_requests()
returns void language sql set search_path to '' as $$
  with due as (
    select id from public.nardino_lobby_rooms
    where status='requested' and not app_friendly and not friendly_private and tournament_match_id is null
      and requested_at+interval '15 seconds'<=statement_timestamp()
    for update skip locked
  )
  update public.nardino_lobby_rooms r set status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
  from due where r.id=due.id;
$$;
revoke execute on function nardino_internal.expire_public_join_requests() from public,anon,authenticated;

create or replace function public.nardino_public_join_limits()
returns setof uuid language sql stable security definer set search_path to '' as $$
  select h.room_id from nardino_internal.backgammon_join_rejections h
  join public.nardino_lobby_rooms r on r.id=h.room_id
  where h.requester=auth.uid() and h.rejection_count>=2 and r.expires_at>now()
    and r.status in ('waiting','requested') and not r.app_friendly and not r.friendly_private
    and r.tournament_match_id is null;
$$;
revoke execute on function public.nardino_public_join_limits() from public,anon;
grant execute on function public.nardino_public_join_limits() to authenticated;

CREATE OR REPLACE FUNCTION nardino_internal.backgammon_pause_guest_room()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.status='active' and old.status='requested' and new.guest_id is not null then
  if not new.app_friendly and not new.friendly_private and new.tournament_match_id is null then
   with closed as (
    delete from public.nardino_lobby_rooms r
    where r.id<>new.id and r.status in ('waiting','requested')
     and not r.friendly_private and not r.app_friendly and r.tournament_match_id is null
     and r.host_id in (new.host_id,new.guest_id)
     and r.guest_id is null and r.last_result is null
     and (r.waiting_paused_at is not null or r.expires_at>statement_timestamp() or (r.status='requested' and r.requested_at+interval '15 seconds'>statement_timestamp()))
     and not exists(select 1 from public.nardino_live_matches lm where lm.room_id=r.id)
     and not exists(select 1 from public.nardino_match_results mr where mr.room_id=r.id)
    returning r.id,r.pending_guest_id,r.requested_at
   )
   insert into nardino_internal.backgammon_join_outcomes(room_id,requester,requested_at,accepted)
   select id,pending_guest_id,requested_at,false from closed
   where pending_guest_id is not null and requested_at is not null
   on conflict(room_id,requester) do update set requested_at=excluded.requested_at,accepted=false;
  end if;
  -- Preserve the deployed native-client pause/resume and cross-mode behavior.
  update public.nardino_lobby_rooms
  set waiting_paused_at=statement_timestamp(),waiting_paused_by=new.id,
      status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
  where id<>new.id and status in ('waiting','requested') and waiting_paused_at is null
    and expires_at>statement_timestamp() and not friendly_private and tournament_match_id is null
    and (host_id=new.guest_id or (host_id=new.host_id and not app_friendly))
    and (new.app_friendly or new.friendly_private or new.tournament_match_id is not null or app_friendly);
 end if;
 return null;
end $function$;

select cron.schedule('nardino-public-join-expiry','5 seconds','select nardino_internal.expire_public_join_requests()');

