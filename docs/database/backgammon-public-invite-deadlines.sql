-- Public Web Backgammon: separate public request and friend invitation deadlines.
begin;
CREATE OR REPLACE FUNCTION public.nardino_backgammon_room_profiles_v1(p_room_ids uuid[])
 RETURNS TABLE(room_id uuid, avatar_url text, country_code text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select r.id,p.avatar_url,p.country_code
 from public.nardino_lobby_rooms r
 join public.nardino_card_player_profiles p on p.user_id=r.host_id
 where nardino_internal.confirmed_card_email()
   and r.id=any(p_room_ids)
   and cardinality(p_room_ids)<=150
   and (auth.uid() in (r.host_id,r.guest_id,r.pending_guest_id)
        or (not r.friendly_private and not r.app_friendly and r.tournament_match_id is null
            and r.waiting_paused_at is null
            and r.status in ('waiting','requested')
            and (r.expires_at>now() or
                 (r.status='requested' and r.requested_at+interval '30 seconds'>now()))));
$function$;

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
 if not found or (r.status='requested' and r.requested_at+interval '30 seconds'>ts)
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
    or (r.status='requested' and r.requested_at+interval '30 seconds'>ts)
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
 IF (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) AND r.status='requested' AND r.requested_at+interval '30 seconds'>ts THEN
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

CREATE OR REPLACE FUNCTION public.nardino_pending_lobby_notifications()
 RETURNS TABLE(id uuid, guest_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select r.id,r.guest_name from public.nardino_lobby_rooms r
 where r.host_id=auth.uid() and r.status='requested'
 and r.requested_at>now()-(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '30 seconds' else interval '12 seconds' end)
 order by r.requested_at desc
$function$;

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
  if r.requested_at+interval '30 seconds'<=clock_timestamp() then raise exception 'Request expired';end if;
  update public.nardino_lobby_rooms set status='waiting',pending_guest_id=null,guest_name=null,requested_at=null where id=r.id;
 else
  perform public.nardino_lobby_cancel_request(p_room_id);
 end if;
end $function$;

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
  if now()>=r.requested_at+(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '30 seconds' else interval '12 seconds' end) then return 'expired';end if;
  return 'pending';
 end if;
 return 'closed';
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
    or (not (not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) and (auth.uid() is distinct from old.host_id or old.requested_at <= statement_timestamp() - (case when old.app_friendly then interval '60 seconds' when (not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) then interval '30 seconds' else interval '12 seconds' end)))
    or ((not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) and auth.uid() is distinct from old.host_id and old.requested_at+interval '30 seconds'>clock_timestamp()) then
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
    and (auth.uid()=old.host_id or ((not old.app_friendly and not old.friendly_private and old.tournament_match_id is null) and old.requested_at+interval '30 seconds'<=clock_timestamp()) or (old.waiting_paused_at is null and new.waiting_paused_at is not null)) then
  insert into nardino_internal.backgammon_join_outcomes(room_id,requester,requested_at,accepted)
  values(old.id,old.pending_guest_id,old.requested_at,new.status='active')
  on conflict(room_id,requester) do update set requested_at=excluded.requested_at,accepted=excluded.accepted;
  delete from nardino_internal.backgammon_join_outcomes where requested_at<statement_timestamp()-interval '1 day';
 end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.expire_public_join_requests()
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  with due as (
    select id from public.nardino_lobby_rooms
    where status='requested' and not app_friendly and not friendly_private and tournament_match_id is null
      and requested_at+interval '30 seconds'<=statement_timestamp()
    for update skip locked
  )
  update public.nardino_lobby_rooms r set status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
  from due where r.id=due.id;
$function$;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_outgoing_request(p_player uuid)
 RETURNS nardino_lobby_rooms
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select r.* from public.nardino_lobby_rooms r
 where r.pending_guest_id=p_player and r.status='requested' and r.waiting_paused_at is null
   and ((not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) or r.expires_at>clock_timestamp())
   and r.requested_at>clock_timestamp()-(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '30 seconds' else interval '12 seconds' end)
 order by r.requested_at desc limit 1;
$function$;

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
 if web_public and r.requested_at+interval '30 seconds'<=clock_timestamp() then raise exception 'Request expired'; end if;
 if not coalesce(p_accept,false) then
  update public.nardino_lobby_rooms set pending_guest_id=null,guest_name=null,status='waiting',requested_at=null,app_wait_since=now()
  where id=p_room;
  return null;
 end if;
 if r.requested_at<=clock_timestamp()-(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '30 seconds' else interval '12 seconds' end)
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
   and waiting_paused_at is null and (expires_at>statement_timestamp() or (status='requested' and requested_at+interval '30 seconds'>statement_timestamp()))
   and not friendly_private and not app_friendly and tournament_match_id is null;
 update public.nardino_lobby_rooms
 set status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
 where pending_guest_id=any(p_players) and id<>p_room and status='requested' and not app_friendly;
end;
$function$;

create table if not exists nardino_internal.backgammon_public_share_window(
 room_id uuid primary key references public.nardino_lobby_rooms(id) on delete cascade,
 token uuid unique not null default gen_random_uuid(),
 expires_at timestamptz not null
);
alter table nardino_internal.backgammon_public_share_window enable row level security;
revoke all on nardino_internal.backgammon_public_share_window from public,anon,authenticated;
-- Named friend reservations are private until the host explicitly reopens the room.
alter table public.nardino_lobby_rooms
 add column if not exists friend_reserved_for uuid,
 add column if not exists friend_reserved_until timestamptz;

create policy nardino_friend_reservation_visibility on public.nardino_lobby_rooms
as restrictive for select to authenticated
using (friend_reserved_for is null or host_id=auth.uid() or guest_id=auth.uid()
 or (friend_reserved_for=auth.uid() and friend_reserved_until>now()));

create or replace function nardino_internal.guard_named_friend_seat()
returns trigger language plpgsql set search_path='' as $
begin
 if old.friend_reserved_for is not null and new.friend_reserved_for is not null and old.created_at is distinct from new.created_at then
  raise exception 'NARDINO_ROOM_RESERVED_FOR_FRIEND'; end if;
 if new.friend_reserved_for is not null and (
  (new.status='requested' and (old.status is distinct from new.status or old.pending_guest_id is distinct from new.pending_guest_id)
   and (new.pending_guest_id is distinct from new.friend_reserved_for or coalesce(new.friend_reserved_until<=clock_timestamp(),true)))
  or (new.status='active' and old.status is distinct from new.status
   and (new.guest_id is distinct from new.friend_reserved_for or coalesce(new.friend_reserved_until<=clock_timestamp(),true)))
 ) then raise exception 'NARDINO_ROOM_RESERVED_FOR_FRIEND'; end if;
 return new;
end $;
create trigger nardino_friend_reservation_guard before update on public.nardino_lobby_rooms
for each row execute function nardino_internal.guard_named_friend_seat();

create or replace function nardino_internal.invite_public_room_friend(p_room uuid,p_friend uuid)
returns boolean language plpgsql security definer set search_path='' as $
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms; stamp timestamptz; deadline timestamptz; host_label text;
begin
 if me is null or p_friend is null or p_friend=me then raise insufficient_privilege; end if;
 perform nardino_internal.friendly_lock_players(me);
 select * into r from public.nardino_lobby_rooms where id=p_room and host_id=me for update;
 stamp:=clock_timestamp(); deadline:=stamp+interval '3 minutes';
 if not found or r.friendly_private or r.app_friendly or r.friendly_amount<>0 or r.tournament_match_id is not null
  or r.status not in ('waiting','requested') or r.waiting_paused_at is not null
  or (r.friend_reserved_for is null and r.expires_at<=stamp)
  or (r.friend_reserved_for is not null and r.friend_reserved_until+interval '1 minute'<=stamp)
  or nardino_internal.online_match(me) is not null then raise exception 'Room unavailable'; end if;
 if r.status='requested' and r.requested_at+interval '30 seconds'>stamp then raise exception 'Another request pending'; end if;
 if r.friend_reserved_for is not null and r.friend_reserved_for is distinct from p_friend then raise insufficient_privilege; end if;
 if not exists(select 1 from public.nardino_friend_requests f where f.status='accepted'
   and ((f.sender_id=me and f.recipient_id=p_friend) or (f.recipient_id=me and f.sender_id=p_friend))) then raise insufficient_privilege; end if;
 if r.friend_reserved_for=p_friend and r.friend_reserved_until>stamp then return true; end if;
 if (select count(*) from public.nardino_account_notices where public_invite_room_id=p_room and created_at>stamp-interval '1 hour')>=12
   then raise exception 'NARDINO_PUBLIC_INVITE_LIMIT'; end if;
 update public.nardino_lobby_rooms set friend_reserved_for=p_friend,friend_reserved_until=deadline,
   expires_at=greatest(expires_at,stamp+interval '4 minutes'), status='waiting',
   pending_guest_id=null,guest_name=null,requested_at=null where id=r.id;
 update public.nardino_account_notices set public_invite_until=stamp
  where public_invite_room_id=r.id and sender_id=me and public_invite_until>stamp;
 update nardino_internal.backgammon_public_share_window set expires_at=stamp where room_id=r.id and expires_at>stamp;
 host_label:=replace(r.host_name, ' / ', ' ');
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message,public_invite_room_id,public_invite_until)
 values(p_friend,me,'Backgammon invitation / دعوت تخته‌نرد',
  format('%s invited you to play backgammon. / %s تو را به بازی تخته‌نرد دعوت کرد.',host_label,host_label),r.id,deadline);
 insert into public.nardino_notification_signals(user_id,updated_at) values(p_friend,stamp)
 on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
 return true;
end $;

create or replace function nardino_internal.resolve_public_room_invite(p_room uuid,p_action text)
returns boolean language plpgsql security definer set search_path='' as $
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms; stamp timestamptz;
begin
 if me is null then raise insufficient_privilege; end if;
 if p_action='public' then perform nardino_internal.friendly_lock_players(me); end if;
 select * into r from public.nardino_lobby_rooms where id=p_room for update;
 stamp:=clock_timestamp();
 if not found or r.friend_reserved_for is null or r.status<>'waiting' or r.friendly_private or r.app_friendly
  or r.tournament_match_id is not null or r.friendly_amount<>0 then return false; end if;
 if me=r.host_id and p_action in ('public','delete') and r.friend_reserved_until+interval '1 minute'<=stamp then return false; end if;
 if p_action='delete' and me=r.host_id then
  update public.nardino_lobby_rooms set status='cancelled' where id=r.id;
 elsif p_action='public' and me=r.host_id then
  if nardino_internal.online_match(me) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
  perform nardino_internal.friendly_check_distinct_room(me,r.id,r.match_length,r.board_style,r.doubling_enabled,r.friendly_amount,r.auto_roll);
  update public.nardino_lobby_rooms set friend_reserved_for=null,friend_reserved_until=null,
   created_at=stamp,expires_at=stamp+interval '5 minutes' where id=r.id;
 elsif p_action='decline' and me=r.friend_reserved_for and r.friend_reserved_until>stamp then
  update public.nardino_lobby_rooms set friend_reserved_until=stamp where id=r.id;
 else raise insufficient_privilege; end if;
 update public.nardino_account_notices set public_invite_until=stamp
  where public_invite_room_id=r.id and recipient_id=r.friend_reserved_for and sender_id=r.host_id and public_invite_until>stamp;
 insert into public.nardino_notification_signals(user_id,updated_at) values(r.host_id,stamp),(r.friend_reserved_for,stamp)
 on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
 return true;
end $;
create or replace function public.nardino_resolve_public_room_invite(p_room uuid,p_action text)
returns boolean language sql security invoker set search_path='' as $
 select nardino_internal.resolve_public_room_invite(p_room,p_action)
$;
revoke all on function nardino_internal.resolve_public_room_invite(uuid,text),public.nardino_resolve_public_room_invite(uuid,text) from public,anon,authenticated;
grant execute on function nardino_internal.resolve_public_room_invite(uuid,text),public.nardino_resolve_public_room_invite(uuid,text) to authenticated;

create or replace function nardino_internal.issue_public_friend_url(p_room uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms; w nardino_internal.backgammon_public_share_window; stamp timestamptz;
begin
 if me is null then raise insufficient_privilege; end if;
 select * into r from public.nardino_lobby_rooms where id=p_room and host_id=me for update;
 stamp:=clock_timestamp();
 if not found or r.friendly_private or r.app_friendly or r.friendly_amount<>0 or r.tournament_match_id is not null
  or r.status not in ('waiting','requested') or r.expires_at<=stamp or r.waiting_paused_at is not null or r.friend_reserved_for is not null then return null; end if;
 select * into w from nardino_internal.backgammon_public_share_window where room_id=r.id;
 if not found or w.expires_at<=stamp then
  update public.nardino_lobby_rooms set expires_at=greatest(expires_at,stamp+interval '4 minutes') where id=r.id;
  insert into nardino_internal.backgammon_public_share_window(room_id,expires_at) values(r.id,stamp+interval '3 minutes')
   on conflict(room_id) do update set token=excluded.token,expires_at=excluded.expires_at returning * into w;
 end if;
 return jsonb_build_object('token',w.token,'expires_at',w.expires_at);
end $$;
create or replace function nardino_internal.use_public_friend_url(p_room uuid,p_token uuid,p_request boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms; until_time timestamptz; request_time timestamptz;
begin
 if me is null then raise insufficient_privilege; end if;
 select expires_at into until_time from nardino_internal.backgammon_public_share_window where room_id=p_room and token=p_token;
 if not found or until_time<=clock_timestamp() then return null; end if;
 select * into r from public.nardino_lobby_rooms where id=p_room;
 if not found or r.friendly_private or r.app_friendly or r.friendly_amount<>0 or r.tournament_match_id is not null
  or r.status not in ('waiting','requested') or r.expires_at<=clock_timestamp() or r.waiting_paused_at is not null or r.friend_reserved_for is not null then return null; end if;
 if p_request is true then
  if me=r.host_id then return null; end if;
  request_time:=public.nardino_web_request_join(r.id,nardino_internal.friendly_profile(me));
  if request_time is null then return null; end if;
 end if;
 return jsonb_build_object('expires_at',until_time,'requested_at',request_time);
end $$;
create or replace function public.nardino_issue_public_friend_url(p_room uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select nardino_internal.issue_public_friend_url(p_room)
$$;
create or replace function public.nardino_use_public_friend_url(p_room uuid,p_token uuid,p_request boolean default false)
returns jsonb language sql security invoker set search_path='' as $$
 select nardino_internal.use_public_friend_url(p_room,p_token,p_request)
$$;
revoke all on function nardino_internal.issue_public_friend_url(uuid),nardino_internal.use_public_friend_url(uuid,uuid,boolean),
 public.nardino_issue_public_friend_url(uuid),public.nardino_use_public_friend_url(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function nardino_internal.issue_public_friend_url(uuid),nardino_internal.use_public_friend_url(uuid,uuid,boolean),
 public.nardino_issue_public_friend_url(uuid),public.nardino_use_public_friend_url(uuid,uuid,boolean) to authenticated;
alter policy staging_lobby_host_delete on public.nardino_lobby_rooms using (
 host_id=auth.uid() and not friendly_private and not (not app_friendly and tournament_match_id is null
 and status='requested' and requested_at is not null and requested_at+interval '30 seconds'>now()));
alter policy staging_lobby_read on public.nardino_lobby_rooms using (
 auth.uid()=host_id or auth.uid()=guest_id or auth.uid()=pending_guest_id
 or (auth.uid()=friend_reserved_for and friend_reserved_until>now() and status='waiting')
 or (not friendly_private and (app_friendly or waiting_paused_at is null)
 and status in ('waiting','requested') and
 (expires_at>now() or (not app_friendly and tournament_match_id is null and status='requested'
 and requested_at+interval '30 seconds'>now()))));
create or replace function nardino_internal.expire_public_join_requests()
returns void language sql set search_path='' as $
 with due as (
  select id from public.nardino_lobby_rooms where status='requested' and not app_friendly and not friendly_private
   and tournament_match_id is null and requested_at+interval '30 seconds'<=statement_timestamp()
  for update skip locked
 )
 update public.nardino_lobby_rooms r set status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
 from due where r.id=due.id;
 with expired_decisions as (
  select id from public.nardino_lobby_rooms where status='waiting' and friend_reserved_for is not null
   and friend_reserved_until+interval '1 minute'<=statement_timestamp()
  for update skip locked
 )
 update public.nardino_lobby_rooms r set status='cancelled' from expired_decisions d where r.id=d.id;
$;

CREATE OR REPLACE FUNCTION public.nardino_backgammon_human_games_in_progress()
 RETURNS TABLE(id uuid, host_name text, guest_name text, board_style text, match_length text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select r.id,r.host_name,r.guest_name,r.board_style,r.match_length
 from public.nardino_lobby_rooms r
 left join public.nardino_live_matches m on m.room_id=r.id
 where auth.uid() is not null and r.status='active' and r.guest_id is not null
   and not r.friendly_private and r.friend_reserved_for is null and r.expires_at>now() and r.last_result is null and m.state is not null
   and coalesce(m.state->>'matchFinished','false')<>'true'
 order by r.created_at desc limit 100;
$function$;

CREATE OR REPLACE FUNCTION public.nardino_backgammon_human_spectator_state(p_room_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object(
  'host',r.host_name,'guest',r.guest_name,'style',r.board_style,'version',m.version,
  'private',r.friendly_private,'amount',r.friendly_amount,'game',case when m.state is null then null else
   jsonb_build_object(
    'points',m.state->'points','barW',m.state->'barW','barB',m.state->'barB',
    'offW',m.state->'offW','offB',m.state->'offB','turn',m.state->'turn',
    'phase',m.state->'phase','dice',m.state->'dice','remaining',m.state->'remaining',
    'openingWhite',m.state->'openingWhite','openingBlack',m.state->'openingBlack',
    'cubeValue',m.state->'cubeValue','cubeOwner',m.state->'cubeOwner',
    'scoreWhite',m.state->'scoreWhite','scoreBlack',m.state->'scoreBlack',
    'gameNumber',m.state->'gameNumber','matchFinished',m.state->'matchFinished'
   ) end)
 || case when r.friendly_private is not true and r.app_friendly is not true and r.friendly_amount=0
         and r.tournament_match_id is null and m.state is not null then
  jsonb_build_object('server_now',now(),'watch_timing',jsonb_build_object(
   'turn_started_at',(m.state->>'turnStartedAt')::timestamptz,
   'paused_at',case when m.state->>'pendingOffer' is not null then (m.state->>'offerPausedAt')::timestamptz end,
   'bank_w',m.state->'bankW','bank_b',m.state->'bankB',
   'disconnected_at',(m.state->>'webDisconnectAt')::timestamptz,
   'disconnect_deadline',(m.state->>'webDisconnectDeadline')::timestamptz,
   'disconnected_side',case when m.state->>'webDisconnectSide' in ('w','b') then m.state->>'webDisconnectSide' end,
   'connection_w',case when hp.player_id is null then null when nardino_internal.web_backgammon_disconnect_at(hp.seen_at,hp.departed_at,hp.web_background,now()) is not null then 'disconnected' else 'connected' end,
   'connection_b',case when gp.player_id is null then null when nardino_internal.web_backgammon_disconnect_at(gp.seen_at,gp.departed_at,gp.web_background,now()) is not null then 'disconnected' else 'connected' end
  )) else '{}'::jsonb end
 from public.nardino_lobby_rooms r
 left join public.nardino_live_matches m on m.room_id=r.id
 left join nardino_internal.backgammon_match_presence hp on r.friendly_private is not true and r.app_friendly is not true and r.friendly_amount=0
  and r.tournament_match_id is null and hp.room_id=r.id and hp.player_id=r.host_id
 left join nardino_internal.backgammon_match_presence gp on r.friendly_private is not true and r.app_friendly is not true and r.friendly_amount=0
  and r.tournament_match_id is null and gp.room_id=r.id and gp.player_id=r.guest_id
 where auth.uid() is not null and (r.friendly_amount=0 or nardino_internal.room_adult(auth.uid())) and r.id=p_room_id and r.status='active' and r.friend_reserved_for is null and (r.friendly_private or m.state is not null)
   and (not nardino_internal.backgammon_counts_seat(r,auth.uid(),m.state->>'matchFinished'='true')
     or exists(select 1 from nardino_internal.backgammon_spectator_seats s
         where s.room_id=r.id and s.viewer_id=auth.uid() and s.expires_at>statement_timestamp()))
   and (not r.friendly_private or exists (select 1 from nardino_internal.friendly_bookings b
   where b.room_id=r.id and nardino_internal.friendly_member(b.id,auth.uid())))
   and r.guest_id is not null and (r.expires_at>now() or m.state->>'matchFinished'='true');
$function$;

CREATE OR REPLACE FUNCTION public.nardino_backgammon_spectator_poll(p_room_id uuid, p_tab_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 me uuid:=auth.uid();
 r public.nardino_lobby_rooms;
 ended boolean;
 t timestamptz;
begin
 if me is null or p_tab_id is null then return null;end if;
 perform nardino_internal.assert_adult_room_access(p_room_id,me);
 select * into r from public.nardino_lobby_rooms where id=p_room_id;
 if found and r.friend_reserved_for is not null then return null; end if;
 if found and r.status='active' then
  select m.state->>'matchFinished'='true' into ended from public.nardino_live_matches m where m.room_id=r.id;
 end if;
 if nardino_internal.backgammon_counts_seat(r,me,ended) and r.expires_at>statement_timestamp() then
  t:=clock_timestamp();
  if not exists(select 1 from nardino_internal.backgammon_spectator_seats s
           where s.room_id=r.id and s.viewer_id=me and s.tab_id=p_tab_id and s.expires_at>t+interval '16 seconds') then
   -- Only one transaction per room can check capacity and allocate at once.
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nardino.watch-seat:'||r.id::text,0));
   t:=clock_timestamp();
   if not exists(select 1 from nardino_internal.backgammon_spectator_seats s
      where s.room_id=r.id and s.viewer_id=me and s.expires_at>t)
    and (select count(distinct viewer_id) from nardino_internal.backgammon_spectator_seats
         where room_id=r.id and expires_at>t)>=15 then
    return jsonb_build_object('admission','full');
   end if;
   if not exists(select 1 from nardino_internal.backgammon_spectator_seats s
      where s.room_id=r.id and s.viewer_id=me and s.tab_id=p_tab_id) then
    -- No cron dependence; expired rows are already ignored even before cleanup.
    delete from nardino_internal.backgammon_spectator_seats s
    where (s.room_id,s.viewer_id,s.tab_id) in (
      select x.room_id,x.viewer_id,x.tab_id from nardino_internal.backgammon_spectator_seats x
      where x.expires_at<=t order by x.expires_at limit 60 for update skip locked
    );
   end if;
   insert into nardino_internal.backgammon_spectator_seats(room_id,viewer_id,tab_id,expires_at)
    values(r.id,me,p_tab_id,t+interval '26 seconds')
    on conflict(room_id,viewer_id,tab_id) do update set expires_at=excluded.expires_at;
  end if;
 end if;
 return jsonb_build_object('admission','ok','state',public.nardino_backgammon_spectator_state(p_room_id));
end
$function$;
CREATE OR REPLACE FUNCTION public.nardino_backgammon_room_profiles_v1(p_room_ids uuid[])
 RETURNS TABLE(room_id uuid, avatar_url text, country_code text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select r.id,p.avatar_url,p.country_code
 from public.nardino_lobby_rooms r
 join public.nardino_card_player_profiles p on p.user_id=r.host_id
 where nardino_internal.confirmed_card_email()
   and r.id=any(p_room_ids)
   and cardinality(p_room_ids)<=150
   and (auth.uid() in (r.host_id,r.guest_id,r.pending_guest_id)
        or (r.friend_reserved_for=auth.uid() and r.friend_reserved_until>now())
        or (r.friend_reserved_for is null and not r.friendly_private and not r.app_friendly and r.tournament_match_id is null
            and r.waiting_paused_at is null
            and r.status in ('waiting','requested')
            and (r.expires_at>now() or
                 (r.status='requested' and r.requested_at+interval '30 seconds'>now()))));
$function$;
-- Private lobby rows expose only a finite aggregate, never a room ID or player identity.
create or replace function public.nardino_backgammon_private_lobby_counts()
returns jsonb language sql stable security definer set search_path='' as $
 select case when auth.uid() is null or not nardino_internal.confirmed_card_email() then null else
 jsonb_build_object(
  'waiting',least(100,count(*) filter (where r.friend_reserved_for is not null and r.status='waiting'
   and r.friend_reserved_until+interval '1 minute'>statement_timestamp())),
  'playing',least(100,count(*) filter (where r.status='active' and r.guest_id is not null
   and r.last_result is null and r.expires_at>statement_timestamp()
   and coalesce(m.state->>'matchFinished','false')<>'true'))
 ) end
 from public.nardino_lobby_rooms r
 left join public.nardino_live_matches m on m.room_id=r.id
 where (r.friendly_private or r.friend_reserved_for is not null)
  and r.host_id is distinct from auth.uid() and r.guest_id is distinct from auth.uid();
$;
revoke all on function public.nardino_backgammon_private_lobby_counts() from public,anon,authenticated;
grant execute on function public.nardino_backgammon_private_lobby_counts() to authenticated;
notify pgrst,'reload schema';
commit;
