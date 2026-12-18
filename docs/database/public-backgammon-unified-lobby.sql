-- NARDINO web public backgammon; atomic, existing RPC signatures and native behavior preserved.
BEGIN;

CREATE OR REPLACE FUNCTION nardino_internal.suspend_web_public_rooms(p_players uuid[], p_room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare c record;
begin
 for c in
  select r.id,r.pending_guest_id,r.requested_at,
         r.host_id=any(p_players) and r.expires_at>statement_timestamp() as pause
  from public.nardino_lobby_rooms r
  where r.id<>p_room and r.status in ('waiting','requested')
    and r.guest_id is null and r.last_result is null and r.waiting_paused_at is null
    and not r.app_friendly and not r.friendly_private and r.tournament_match_id is null
    and (
      (r.host_id=any(p_players) and r.expires_at>statement_timestamp())
      or (r.status='requested' and (r.host_id=any(p_players) or r.pending_guest_id=any(p_players)))
    )
  order by r.id
  for update
 loop
  update public.nardino_lobby_rooms
  set waiting_paused_at=case when c.pause then statement_timestamp() end,
      waiting_paused_by=case when c.pause then p_room end,
      status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
  where id=c.id;
  if c.pending_guest_id is not null and c.requested_at is not null then
   -- This is a separate statement because the existing BEFORE UPDATE trigger
   -- may already have written the outcome when it saw the pause transition.
   insert into nardino_internal.backgammon_join_outcomes(room_id,requester,requested_at,accepted)
   values(c.id,c.pending_guest_id,c.requested_at,false)
   on conflict(room_id,requester) do update set requested_at=excluded.requested_at,accepted=false;
  end if;
 end loop;
end;
$function$;
REVOKE ALL ON FUNCTION nardino_internal.suspend_web_public_rooms(uuid[],uuid) FROM PUBLIC,anon,authenticated;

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
   and status in ('waiting','requested') and guest_id is null
 )>=3 then
  raise exception 'NARDINO_PUBLIC_ROOM_LIMIT';
 end if;
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_guard_new_room()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not new.friendly_private and not new.app_friendly and new.tournament_match_id is null and new.status='waiting' then
  perform nardino_internal.friendly_lock_players(new.host_id);
  if nardino_internal.online_match(new.host_id) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
  perform nardino_internal.friendly_check_room_slots(new.host_id);
  -- Also enforce lifetime for the legacy direct INSERT policy.
  new.created_at:=clock_timestamp();
  new.expires_at:=new.created_at+interval '5 minutes';
  perform nardino_internal.friendly_check_distinct_room(
   new.host_id,null,new.match_length,new.board_style,new.doubling_enabled,new.friendly_amount,new.auto_roll);
 end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.nardino_friendly_publish_v309(p_length text, p_style text, p_doubling boolean, p_amount integer, p_auto_roll boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); username text:=nardino_internal.friendly_profile(me); room uuid;
begin
 if username is null then raise exception 'A verified player profile is required'; end if;
 if p_length is null or p_length not in ('1:1','3:5','5:9','9:11','11:11')
    or p_style is null or p_style not in ('traditional','modern') then
  raise exception 'Choose the match length and board style';
 end if;
 if p_amount is null or (p_amount<>1 and (p_amount<0 or mod(p_amount,5)<>0)) then
  raise exception 'Choose a valid demo amount';
 end if;
 insert into public.nardino_lobby_rooms(host_id,host_name,status,match_length,board_style,doubling_enabled,expires_at,friendly_amount,auto_roll)
 values(me,username,'waiting',p_length,p_style,p_style='modern' and coalesce(p_doubling,false),clock_timestamp()+interval '5 minutes',p_amount,p_style='modern' and coalesce(p_auto_roll,false))
 returning id into room;
 return room;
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
   and r.expires_at>clock_timestamp()
   -- The match target is the first part of the stored length (e.g. 5:9).
   and split_part(r.match_length,':',1)=split_part(p_length,':',1)
   and r.board_style=p_style and r.friendly_amount=p_amount
   and (r.board_style='modern' and coalesce(r.doubling_enabled,false))=(p_style='modern' and coalesce(p_doubling,false))
   and (r.board_style='modern' and coalesce(r.auto_roll,false))=(p_style='modern' and coalesce(p_auto_roll,false))
 ) then
  raise exception 'NARDINO_PUBLIC_ROOM_DUPLICATE';
 end if;
end $function$;

CREATE OR REPLACE FUNCTION public.nardino_friendly_edit_v313(p_room uuid, p_length text, p_style text, p_doubling boolean, p_amount integer, p_auto_roll boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms; ts timestamptz; relist boolean;
begin
 if me is null or nardino_internal.friendly_profile(me) is null then
  raise exception 'A verified player profile is required';
 end if;
 if p_length is null or p_length not in ('1:1','3:5','5:9','9:11','11:11')
    or p_style is null or p_style not in ('traditional','modern') then
  raise exception 'Choose the match length and board style';
 end if;
 if p_amount is null or (p_amount<>1 and (p_amount<0 or mod(p_amount,5)<>0)) then
  raise exception 'Choose a valid demo amount';
 end if;
 perform nardino_internal.friendly_lock_players(me);
 if nardino_internal.online_match(me) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
 select * into r from public.nardino_lobby_rooms
 where id=p_room and host_id=me and not friendly_private and not app_friendly
   and tournament_match_id is null and last_result is null
   and status in ('waiting','requested') and guest_id is null and waiting_paused_at is null
 for update;
 ts:=clock_timestamp();
 if not found or (r.status='requested' and r.requested_at+interval '15 seconds'>ts)
 then raise exception 'NARDINO_PUBLIC_ROOM_NOT_EDITABLE'; end if;
 relist:=r.expires_at<=ts;
 perform nardino_internal.friendly_check_distinct_room(me,r.id,p_length,p_style,p_doubling,p_amount,p_auto_roll);
 update public.nardino_lobby_rooms
 set match_length=p_length,board_style=p_style,
     doubling_enabled=p_style='modern' and coalesce(p_doubling,false),
     auto_roll=p_style='modern' and coalesce(p_auto_roll,false),
     friendly_amount=p_amount,
     status='waiting',requested_at=null,pending_guest_id=null,guest_name=null,
     created_at=case when relist then ts else r.created_at end,
     expires_at=case when relist then ts+interval '5 minutes' else r.expires_at end
 where id=r.id;
 -- An expired edit relists the same room; active edits preserve the deadline.
 return r.id;
end $function$;

CREATE OR REPLACE FUNCTION public.nardino_friendly_repost(p_room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); username text:=nardino_internal.friendly_profile(me); r public.nardino_lobby_rooms; ts timestamptz;
begin
 if username is null then raise exception 'A verified player profile is required'; end if;
 perform nardino_internal.friendly_lock_players(me);
 if nardino_internal.online_match(me) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
 select * into r
 from public.nardino_lobby_rooms
 where id=p_room and host_id=me and not friendly_private and tournament_match_id is null and not app_friendly
   and last_result is null and status in ('waiting','requested')
   and guest_id is null and (waiting_paused_at is null or waiting_paused_by is null)
 for update;
 ts:=clock_timestamp();
 if not found or (r.expires_at>ts and r.waiting_paused_at is null)
    or (r.status='requested' and r.requested_at+interval '15 seconds'>ts)
 then raise exception 'This room cannot be republished'; end if;
 perform nardino_internal.friendly_check_distinct_room(
  me,r.id,r.match_length,r.board_style,r.doubling_enabled,r.friendly_amount,r.auto_roll);
 update public.nardino_lobby_rooms
 set created_at=ts,expires_at=ts+interval '5 minutes',
     status='waiting',guest_id=null,guest_name=null,pending_guest_id=null,requested_at=null,
     waiting_paused_at=null,waiting_paused_by=null,waiting_paused_ms=0,host_name=username
 where id=r.id;
end $function$;

CREATE OR REPLACE FUNCTION public.nardino_lobby_request_join(p_room_id uuid, p_guest_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r public.nardino_lobby_rooms%ROWTYPE; u uuid:=auth.uid(); ts timestamptz; web_public boolean; outgoing public.nardino_lobby_rooms; public_name text;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 -- Acquire the requester lock before touching a room row, including direct callers.
 SELECT not app_friendly and not friendly_private and tournament_match_id is null
 INTO web_public FROM public.nardino_lobby_rooms WHERE id=p_room_id;
 IF web_public THEN
  public_name:=nardino_internal.friendly_profile(u);
  if public_name is null then raise exception 'A verified player profile is required'; end if;
  perform nardino_internal.friendly_lock_players(u);
  if nardino_internal.online_match(u) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
  outgoing:=nardino_internal.friendly_outgoing_request(u);
  if outgoing.id is not null then
   if outgoing.id=p_room_id then return; end if;
   raise exception 'NARDINO_OUTGOING_JOIN_EXISTS';
  end if;
 END IF;
 SELECT * INTO r FROM public.nardino_lobby_rooms WHERE id=p_room_id FOR UPDATE;
 ts:=clock_timestamp();
 IF NOT FOUND OR r.status NOT IN ('waiting','requested') OR r.host_id=u OR r.expires_at<=ts OR (web_public and r.waiting_paused_at is not null) THEN RAISE EXCEPTION 'Room unavailable'; END IF;
 IF (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) AND r.status='requested' AND r.requested_at+interval '15 seconds'>ts THEN
  IF r.pending_guest_id=u THEN RETURN; END IF;
  RAISE EXCEPTION 'Another request pending';
 END IF;
 IF (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) AND r.status='requested' THEN
  UPDATE public.nardino_lobby_rooms SET status='waiting',pending_guest_id=null,guest_name=null,requested_at=null WHERE id=p_room_id;
 END IF;
 IF r.app_friendly AND coalesce(p_guest_name,'') !~ '^[A-Za-z0-9]{2,12}$' THEN RAISE EXCEPTION 'Player name must contain 2–12 English letters or digits'; END IF;
 IF r.status='requested' AND r.requested_at>now()-(case when r.app_friendly then interval '60 seconds' else interval '12 seconds' end) AND r.pending_guest_id<>u THEN RAISE EXCEPTION 'Another request pending'; END IF;
 UPDATE public.nardino_lobby_rooms SET status='requested',pending_guest_id=u,guest_name=left(trim(coalesce(public_name,p_guest_name,'Guest')),60),requested_at=case when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then ts else now() end WHERE id=p_room_id;
END; $function$;

CREATE OR REPLACE FUNCTION public.nardino_lobby_cancel_request(p_room_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE r public.nardino_lobby_rooms%ROWTYPE; u uuid:=auth.uid();
BEGIN
 SELECT * INTO r FROM public.nardino_lobby_rooms WHERE id=p_room_id FOR UPDATE;
 IF u IS NULL OR NOT FOUND OR r.status<>'requested' OR r.pending_guest_id<>u THEN RAISE EXCEPTION 'Not your pending request'; END IF;
 IF not r.app_friendly and not r.friendly_private and r.tournament_match_id is null then
  raise exception 'Use nardino_web_cancel_join with the request timestamp';
 END IF;
 UPDATE public.nardino_lobby_rooms SET status='waiting',pending_guest_id=NULL,guest_name=NULL,requested_at=NULL WHERE id=p_room_id;
END $function$;

CREATE OR REPLACE FUNCTION public.nardino_web_cancel_join(p_room_id uuid, p_requested_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.nardino_lobby_rooms; me uuid:=auth.uid();
begin
 if me is null then raise exception 'Sign in required';end if;
 perform nardino_internal.friendly_lock_players(me);
 select * into r from public.nardino_lobby_rooms
 where id=p_room_id and status='requested' and pending_guest_id=me and requested_at=p_requested_at for update;
 if not found then raise exception 'This join request has already changed'; end if;
 if not r.app_friendly and not r.friendly_private and r.tournament_match_id is null then
  if r.requested_at+interval '15 seconds'<=clock_timestamp() then raise exception 'Request expired';end if;
  update public.nardino_lobby_rooms set status='waiting',pending_guest_id=null,guest_name=null,requested_at=null where id=r.id;
 else
  perform public.nardino_lobby_cancel_request(p_room_id);
 end if;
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
 web_public boolean;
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
 web_public:=not r.app_friendly and not r.friendly_private and r.tournament_match_id is null;
 if not found or r.status<>'requested' or r.pending_guest_id is null
    or ((p_web or web_public) and (p_requested_at is null or r.requested_at is distinct from p_requested_at))
    or (p_accept and r.pending_guest_id is distinct from requester) then
  raise exception 'This join request has already changed';
 end if;
 if web_public and r.requested_at+interval '15 seconds'<=clock_timestamp() then raise exception 'Request expired'; end if;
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
   if (not web_public or p_outgoing_room is not null) and
      (outgoing.id is distinct from p_outgoing_room or outgoing.requested_at is distinct from p_outgoing_at) then
    raise exception using message='NARDINO_OUTGOING_JOIN_PENDING', detail=jsonb_build_object(
     'id',outgoing.id,'at',outgoing.requested_at,'host_name',outgoing.host_name,
     'match_length',outgoing.match_length,'board_style',outgoing.board_style,
     'doubling_enabled',outgoing.doubling_enabled,'friendly_amount',outgoing.friendly_amount
    )::text;
   end if;
   -- On a normal Public Accept, the suspend trigger settles the outgoing invite
   -- in the same transaction, including an expiration occurring during Accept.
   if not web_public then
    perform public.nardino_web_cancel_join(outgoing.id,outgoing.requested_at);
   end if;
  end if;
 end if;
 -- A last-second acceptance is still reachable before its live board is created.
 update public.nardino_lobby_rooms set guest_id=requester,pending_guest_id=null,status='active',requested_at=null,
  expires_at=case when web_public then greatest(r.expires_at,clock_timestamp()+interval '30 seconds') else r.expires_at end
 where id=p_room;
 return p_room;
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.backgammon_pause_guest_room()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.status='active' and old.status='requested' and new.guest_id is not null then
  if not new.app_friendly and not new.friendly_private and new.tournament_match_id is null then
   perform nardino_internal.suspend_web_public_rooms(array[new.host_id,new.guest_id],new.id);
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

CREATE OR REPLACE FUNCTION nardino_internal.suspend_public_rooms(p_players uuid[], p_room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from public.nardino_lobby_rooms where id=p_room and not app_friendly
           and not friendly_private and tournament_match_id is null) then
  perform nardino_internal.suspend_web_public_rooms(p_players,p_room);
  return;
 end if;
 update public.nardino_lobby_rooms
 set waiting_paused_at=statement_timestamp(),waiting_paused_by=p_room,
     status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
 where host_id=any(p_players) and id<>p_room and status in ('waiting','requested')
   and waiting_paused_at is null and (expires_at>statement_timestamp() or (status='requested' and requested_at+interval '15 seconds'>statement_timestamp()))
   and not friendly_private and not app_friendly and tournament_match_id is null;
 update public.nardino_lobby_rooms
 set status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
 where pending_guest_id=any(p_players) and id<>p_room and status='requested' and not app_friendly;
end;
$function$;

CREATE OR REPLACE FUNCTION nardino_internal.backgammon_resume_waiting_room(match_room uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 update public.nardino_lobby_rooms
 set waiting_paused_ms=case when app_friendly then
      waiting_paused_ms+greatest(0,floor(extract(epoch from statement_timestamp()-waiting_paused_at)*1000)::bigint)
      else waiting_paused_ms end,
     expires_at=case when app_friendly then expires_at+greatest(interval '0',statement_timestamp()-waiting_paused_at) else expires_at end,
     waiting_paused_at=case when app_friendly or
       (not friendly_private and tournament_match_id is null) then null else waiting_paused_at end,
     waiting_paused_by=null
 where waiting_paused_by=match_room;
$function$;
ALTER POLICY staging_lobby_read ON public.nardino_lobby_rooms TO authenticated USING (((auth.uid() = host_id) OR (auth.uid() = guest_id) OR (auth.uid() = pending_guest_id) OR ((NOT friendly_private) AND (app_friendly OR (waiting_paused_at IS NULL)) AND (status = ANY (ARRAY['waiting'::text, 'requested'::text])) AND (expires_at > now() or (not app_friendly and tournament_match_id is null and status='requested' and requested_at+interval '15 seconds'>now())))));
ALTER POLICY staging_lobby_host_delete ON public.nardino_lobby_rooms TO authenticated USING (host_id=auth.uid() and not friendly_private and not (not app_friendly and tournament_match_id is null and status='requested' and requested_at is not null and requested_at+interval '15 seconds'>now()));

COMMIT;
