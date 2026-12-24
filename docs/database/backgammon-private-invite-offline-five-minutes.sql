-- Allow named Private Match invitations while the friend is offline.
-- Existing access controls, scheduled booking cutoff and outstanding bookings are unchanged.
set local lock_timeout = '3s';
CREATE OR REPLACE FUNCTION nardino_internal.friendly_book_private_v3(p_start timestamp with time zone, p_length text, p_style text, p_doubling boolean, p_auto_roll boolean, p_play_now boolean, p_opponent uuid, p_spectator uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); stamp timestamptz:=clock_timestamp(); deadline timestamptz; scheduled timestamptz; booking uuid;
begin
 if me is null or p_play_now is null or (p_opponent is not null and p_opponent=p_spectator) then raise insufficient_privilege;end if;
 if p_play_now then
  if p_start is not null or p_opponent is null then raise exception 'NARDINO_PRIVATE_OPPONENT_REQUIRED';end if;
  deadline:=stamp+interval '5 minutes';scheduled:=deadline;
 else
  if p_start is null or p_start<=stamp+interval '5 minutes' or p_start>stamp+interval '90 days' then raise exception 'NARDINO_PRIVATE_SCHEDULE_RANGE';end if;
  scheduled:=p_start;deadline:=p_start-interval '5 minutes';
 end if;
 booking:=nardino_internal.friendly_book_link_v2('{}'::bigint[],scheduled,p_length,p_style,p_doubling,p_auto_roll);
 update nardino_internal.friendly_bookings
 set private_requested_at=stamp,private_accept_until=deadline,private_play_now=p_play_now
 where id=booking and host_id=me;
 if not found then raise insufficient_privilege;end if;
 if p_opponent is not null and not nardino_internal.friendly_invite_friend_v1(booking,p_opponent,'opponent') then raise exception 'NARDINO_PRIVATE_OPPONENT_INVITE_FAILED';end if;
 if p_spectator is not null and not nardino_internal.friendly_invite_friend_v1(booking,p_spectator,'spectator') then raise exception 'NARDINO_PRIVATE_SPECTATOR_INVITE_FAILED';end if;
 return booking;
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_invite_friend_v1(p_booking uuid, p_user uuid, p_role text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; stamp timestamptz;
begin
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email()
  or p_user is null or p_user=me or p_role is null or p_role not in ('opponent','spectator') then raise insufficient_privilege;end if;
 select * into b from nardino_internal.friendly_bookings
 where id=p_booking and host_id=me and demo_amount=0 and opponent_link_enabled for update;
 if not found then raise insufficient_privilege;end if;
 if nardino_internal.friendly_profile(p_user) is null or not exists(
  select 1 from public.nardino_friend_requests f where f.status='accepted'
  and ((f.sender_id=me and f.recipient_id=p_user) or (f.recipient_id=me and f.sender_id=p_user))
 ) then raise insufficient_privilege;end if;
 stamp:=clock_timestamp();
 if b.room_id is null and (b.starts_at<=stamp or (b.accepted_at is null and b.private_accept_until<=stamp)) then return false;end if;
 if p_role='opponent' then
  if b.room_id is not null or b.accepted_at is not null or b.opponent_checked_in_at is not null
   or (b.opponent_id is not null and b.opponent_id<>p_user)
   or exists(select 1 from nardino_internal.friendly_opponent_links where booking_id=b.id and declined_at is not null)
  then return false;end if;
  if b.opponent_id=p_user and b.native_opponent_only then return true;end if;
  delete from nardino_internal.friendly_viewers where booking_id=b.id and user_id=p_user;
  update nardino_internal.friendly_bookings set opponent_id=p_user,native_opponent_only=true where id=b.id;
  insert into nardino_internal.friendly_opponent_links(booking_id) values(b.id) on conflict(booking_id) do nothing;
  insert into public.nardino_notification_signals(user_id,updated_at) values(p_user,stamp)
  on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
  return true;
 end if;
 if p_user=b.opponent_id or (b.room_id is not null and not exists(
  select 1 from public.nardino_lobby_rooms r left join public.nardino_live_matches m on m.room_id=r.id
  where r.id=b.room_id and r.status='active' and r.expires_at>stamp and r.last_result is null
    and (m.state->>'matchFinished') is distinct from 'true'
 )) then return false;end if;
 if exists(select 1 from nardino_internal.friendly_viewers where booking_id=b.id and user_id=p_user) then return true;end if;
 if (select count(*) from nardino_internal.friendly_viewers where booking_id=b.id)>=10 then return false;end if;
 insert into nardino_internal.friendly_viewers(booking_id,user_id) values(b.id,p_user);
 -- Do not signal this spectator early; the existing feed and push job expose
 -- the card after the minute gate. If already released, refresh the feed now.
 if b.opponent_id is not null and b.accepted_at<=stamp-interval '1 minute' then
  insert into public.nardino_notification_signals(user_id,updated_at) values(p_user,stamp)
  on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
 end if;
 return true;
end $function$;
