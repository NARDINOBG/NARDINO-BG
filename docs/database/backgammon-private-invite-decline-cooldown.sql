-- Across all accounts, count only named private declines for the same ordered sender/recipient.
-- Three in under 15 minutes block fresh invites for 15 minutes from the latest qualifying decline.
-- The advisory lock serializes sends and declines for that pair. No public or spectator changes.
create index if not exists friendly_bookings_private_decline_pair
 on nardino_internal.friendly_bookings (host_id,opponent_id)
 where native_opponent_only and private_requested_at is not null;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_invite_friend_v1(p_booking uuid, p_user uuid, p_role text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; stamp timestamptz; latest_decline timestamptz; first_of_three timestamptz;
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
  if b.private_requested_at is not null then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nardino-private-declines:'||me::text||':'||p_user::text,0));
   stamp:=clock_timestamp();
   select max(recent.declined_at),case when count(*)=3 then min(recent.declined_at) end
   into latest_decline,first_of_three
   from (
    select links.declined_at
    from nardino_internal.friendly_bookings previous
    join nardino_internal.friendly_opponent_links links on links.booking_id=previous.id
    where previous.host_id=me and previous.opponent_id=p_user
      and previous.native_opponent_only and previous.private_requested_at is not null
      and links.declined_at>stamp-interval '30 minutes'
    order by links.declined_at desc limit 3
   ) recent;
   if latest_decline-first_of_three<interval '15 minutes' and stamp<latest_decline+interval '15 minutes' then
    raise exception 'NARDINO_PRIVATE_INVITE_COOLDOWN' using
     detail=ceil(extract(epoch from (latest_decline+interval '15 minutes'-stamp)))::integer::text;
   end if;
  end if;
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

CREATE OR REPLACE FUNCTION nardino_internal.friendly_opponent_link_response(p_token uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; link nardino_internal.friendly_opponent_links;
 title text; photo text; arrival timestamptz;
begin
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege; end if;
 if p_action is null or p_action not in ('preview','accept','decline') then
  raise exception 'Invalid opponent link action' using errcode='22023';
 end if;
 select bookings.* into b from nardino_internal.friendly_opponent_links candidate
 join nardino_internal.friendly_bookings bookings on bookings.id=candidate.booking_id
 where candidate.token=p_token and bookings.demo_amount=0 and bookings.opponent_link_enabled for update of bookings;
 if not found then return jsonb_build_object('status','unavailable'); end if;
 if b.private_play_now and (not b.native_opponent_only or b.opponent_id is null) then return jsonb_build_object('status','unavailable'); end if;
 select * into link from nardino_internal.friendly_opponent_links
 where token=p_token and booking_id=b.id;
 if not found then return jsonb_build_object('status','unavailable'); end if;
 if b.native_opponent_only and me is distinct from b.host_id and me is distinct from b.opponent_id then
  return jsonb_build_object('status','unavailable');
 end if;
 if link.declined_at is not null then return jsonb_build_object('status','declined'); end if;
 if b.accepted_at is not null and b.opponent_id=me and p_action<>'decline' then
  return jsonb_build_object('status','accepted','booking',b.id);
 end if;
 if me=b.host_id then return jsonb_build_object('status','host'); end if;
 arrival:=clock_timestamp();
 if coalesce(b.private_accept_until,b.starts_at)<=arrival or b.room_id is not null
  or b.accepted_at is not null or b.opponent_checked_in_at is not null then
  return jsonb_build_object('status','unavailable'); end if;
 title:=nardino_internal.friendly_profile(b.host_id);
 if p_action='preview' then
  select p.avatar_url into photo from public.nardino_card_player_profiles p where p.user_id=b.host_id;
  return jsonb_build_object('status','available','host',title,'host_avatar',photo,'starts_at',b.starts_at,
   'style',b.board_style,'length',b.match_length);
 end if;
 if p_action='decline' then
  if b.private_requested_at is not null and b.native_opponent_only and b.opponent_id=me then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nardino-private-declines:'||b.host_id::text||':'||me::text,0));
   arrival:=clock_timestamp();
   if coalesce(b.private_accept_until,b.starts_at)<=arrival then return jsonb_build_object('status','unavailable');end if;
  end if;
  update nardino_internal.friendly_opponent_links
  set declined_at=arrival where booking_id=b.id and token=p_token and declined_at is null;
  if found then
   insert into public.nardino_account_notices(recipient_id,title,message)
   values(b.host_id,'Backgammon · Invitation declined / دعوت رد شد',
    format('%s declined the invitation. The link is closed. / %s دعوت را رد کرد. لینک بسته شد.',left(nardino_internal.friendly_profile(me),80),left(nardino_internal.friendly_profile(me),80)));
   insert into public.nardino_notification_signals(user_id,updated_at) values(b.host_id,arrival)
   on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
  end if;
  return jsonb_build_object('status','declined');
 end if;
 delete from nardino_internal.friendly_viewers where booking_id=b.id and user_id=me;
 update nardino_internal.friendly_bookings set opponent_id=me,accepted_at=arrival
 where id=b.id;
 return jsonb_build_object('status','accepted','booking',b.id);
end $function$;
