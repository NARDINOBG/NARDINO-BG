-- Reject new immediate invitations to accepted friends with an active match.
-- Scheduled invitations and existing bookings are unchanged.
CREATE OR REPLACE FUNCTION nardino_internal.friendly_book_private_v3(p_start timestamp with time zone, p_length text, p_style text, p_doubling boolean, p_auto_roll boolean, p_play_now boolean, p_opponent uuid, p_spectator uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); stamp timestamptz:=clock_timestamp(); deadline timestamptz; scheduled timestamptz; booking uuid; opponent_presence text;
begin
 if me is null or p_play_now is null or (p_opponent is not null and p_opponent=p_spectator) then raise insufficient_privilege;end if;
 if p_play_now then
  if p_start is not null or p_opponent is null then raise exception 'NARDINO_PRIVATE_OPPONENT_REQUIRED';end if;
  select f.presence into opponent_presence from public.nardino_friend_presence() f where f.user_id=p_opponent;
  if opponent_presence='playing' then raise exception 'NARDINO_PRIVATE_OPPONENT_PLAYING';end if;
  deadline:=stamp+case when opponent_presence='online' then interval '5 minutes' else interval '1 hour' end;
  scheduled:=deadline;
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
