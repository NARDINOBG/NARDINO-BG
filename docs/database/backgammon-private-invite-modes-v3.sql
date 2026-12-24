begin;
set local lock_timeout = '3s';
alter table nardino_internal.friendly_bookings
 add column if not exists private_requested_at timestamptz,
 add column if not exists private_accept_until timestamptz,
 add column if not exists private_play_now boolean not null default false;

-- Covers every accept route while leaving legacy bookings unchanged.
create or replace function nardino_internal.guard_private_accept_v3()
returns trigger language plpgsql security invoker set search_path='' as $guard$
declare stamp timestamptz:=clock_timestamp();
begin
 if old.private_accept_until is not null and old.accepted_at is null and new.accepted_at is not null then
  if stamp>=old.private_accept_until then raise exception 'NARDINO_PRIVATE_INVITE_EXPIRED'; end if;
  if old.private_play_now then
   new.starts_at:=stamp;
   new.host_checked_in_at:=stamp;
   new.opponent_checked_in_at:=stamp;
  end if;
 end if;
 return new;
end $guard$;
revoke all on function nardino_internal.guard_private_accept_v3() from public,anon,authenticated;
drop trigger if exists guard_private_accept_v3 on nardino_internal.friendly_bookings;
create trigger guard_private_accept_v3 before update of accepted_at on nardino_internal.friendly_bookings
 for each row execute function nardino_internal.guard_private_accept_v3();

create or replace function nardino_internal.friendly_book_private_v3(
 p_start timestamptz,p_length text,p_style text,p_doubling boolean,p_auto_roll boolean,
 p_play_now boolean,p_opponent uuid,p_spectator uuid)
returns uuid language plpgsql security definer set search_path='' as $create$
declare me uuid:=auth.uid(); stamp timestamptz:=clock_timestamp(); deadline timestamptz; scheduled timestamptz; booking uuid;
begin
 if me is null or p_play_now is null or (p_opponent is not null and p_opponent=p_spectator) then raise insufficient_privilege;end if;
 if p_play_now then
  if p_start is not null or p_opponent is null or not exists(
   select 1 from public.nardino_friend_presence() f where f.user_id=p_opponent and f.presence='online'
  ) then raise exception 'NARDINO_PRIVATE_OPPONENT_OFFLINE';end if;
  deadline:=stamp+interval '2 minutes';scheduled:=deadline;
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
end $create$;

create or replace function public.nardino_friendly_book_private_v3(
 p_start timestamptz,p_length text,p_style text,p_doubling boolean,p_auto_roll boolean,
 p_play_now boolean,p_opponent uuid,p_spectator uuid)
returns uuid language sql security invoker set search_path='' as $rpc$
 select nardino_internal.friendly_book_private_v3(p_start,p_length,p_style,p_doubling,p_auto_roll,p_play_now,p_opponent,p_spectator)
$rpc$;
revoke all on function nardino_internal.friendly_book_private_v3(timestamptz,text,text,boolean,boolean,boolean,uuid,uuid),public.nardino_friendly_book_private_v3(timestamptz,text,text,boolean,boolean,boolean,uuid,uuid) from public,anon,authenticated;
grant execute on function nardino_internal.friendly_book_private_v3(timestamptz,text,text,boolean,boolean,boolean,uuid,uuid),public.nardino_friendly_book_private_v3(timestamptz,text,text,boolean,boolean,boolean,uuid,uuid) to authenticated;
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
CREATE OR REPLACE FUNCTION nardino_internal.friendly_make_opponent_link_v1(p_booking uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; result uuid;
begin
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege; end if;
 select * into b from nardino_internal.friendly_bookings
 where id=p_booking and host_id=me and demo_amount=0 for update;
 if not found or coalesce(b.private_accept_until,b.starts_at)<=clock_timestamp() or b.room_id is not null
  or b.accepted_at is not null or b.opponent_checked_in_at is not null then return null; end if;
 update nardino_internal.friendly_bookings set opponent_link_enabled=true where id=b.id and not opponent_link_enabled;
 insert into nardino_internal.friendly_opponent_links as link(booking_id) values(b.id)
 on conflict(booking_id) do update set booking_id=excluded.booking_id
 where link.declined_at is null returning token into result;
 return result;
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
CREATE OR REPLACE FUNCTION public.nardino_friendly_invitations(p_booking uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'host',nardino_internal.friendly_profile(b.host_id),
 'host_avatar',profile.avatar_url,'opponent_avatar',guest_profile.avatar_url,
 'auto_roll',b.auto_roll,'private_play_now',b.private_play_now,'requested_at',b.private_requested_at,'accept_until',b.private_accept_until,'opponent_avatar',op.avatar_url,'server_time',statement_timestamp(),
 'named_opponent',auth.uid()=b.host_id and b.native_opponent_only,
 'named_opponent_token',case when auth.uid()=b.opponent_id and b.native_opponent_only and b.accepted_at is null and link.declined_at is null then link.token end,
 'named_opponent_declined',case when auth.uid()=b.opponent_id and b.native_opponent_only then link.declined_at is not null else false end,
 'spectator_ready',case when auth.uid() not in (b.host_id,b.opponent_id) and b.opponent_link_enabled then true else false end,
 'opponent',nardino_internal.friendly_profile(b.opponent_id),'starts_at',b.starts_at,'accepted',b.accepted_at is not null,
 'length',b.match_length,'style',b.board_style,'doubling',b.doubling_enabled,'amount',b.demo_amount,'room',b.room_id,
 'role',case auth.uid() when b.host_id then 'host' when b.opponent_id then 'opponent' else 'viewer' end,
 'opponent_link_status',case when auth.uid()=b.host_id and link.declined_at is not null then 'declined' end,
 'reminder',not b.private_play_now and (b.private_accept_until is null or b.accepted_at is not null) and now()>=b.starts_at-interval '3 minutes' and now()<b.starts_at,
 'checked_in',case auth.uid() when b.host_id then b.host_checked_in_at is not null when b.opponent_id then b.opponent_checked_in_at is not null else false end,
 'expired',b.room_id is null and ((b.accepted_at is null and b.private_accept_until is not null and now()>=b.private_accept_until) or (now()>=b.starts_at and (b.host_checked_in_at is null or b.opponent_checked_in_at is null))),
 'finished',b.room_id is not null and (r.last_result is not null or m.state->>'matchFinished'='true' or r.expires_at<=now()))
 order by b.starts_at),'[]')
 from nardino_internal.friendly_bookings b
 left join public.nardino_card_player_profiles profile on profile.user_id=b.host_id
 left join public.nardino_card_player_profiles guest_profile on guest_profile.user_id=b.opponent_id
 left join public.nardino_card_player_profiles op on op.user_id=b.opponent_id
 left join nardino_internal.friendly_opponent_links link on link.booking_id=b.id
 left join public.nardino_lobby_rooms r on r.id=b.room_id
 left join public.nardino_live_matches m on m.room_id=b.room_id
 where (p_booking is null and b.starts_at>=now()-interval '12 hours' or b.id=p_booking)
 and nardino_internal.friendly_member(b.id,auth.uid())
 -- Only the new private-link flow delays selected spectator visibility. Host and
 -- opponent never wait for this gate. Explicitly shared watch links stay independent.
 and (not b.opponent_link_enabled or auth.uid()=b.host_id or auth.uid()=b.opponent_id
  or (b.accepted_at is not null and b.opponent_id is not null
      and b.accepted_at<=statement_timestamp()-interval '1 minute'
      and (b.room_id is not null or b.starts_at>statement_timestamp())))
$function$;
CREATE OR REPLACE FUNCTION public.nardino_push_claim()
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 with due as (
  select d.id device,b.id booking,k.kind
  from nardino_internal.friendly_bookings b
  join nardino_internal.friendly_push_devices d on d.user_id in (b.host_id,b.opponent_id) or exists (
   select 1 from nardino_internal.friendly_viewers v where v.booking_id=b.id and v.user_id=d.user_id
  )
  cross join lateral (values ('invitation'),('reminder')) k(kind)
  where b.starts_at>clock_timestamp() and b.room_id is null
   and (not b.opponent_link_enabled or d.user_id in(b.host_id,b.opponent_id)
        or (b.opponent_id is not null and b.accepted_at<=statement_timestamp()-interval '1 minute'))
   and
   (k.kind='invitation' and d.user_id<>b.host_id
     and (b.private_accept_until is null or b.accepted_at is null and clock_timestamp()<b.private_accept_until)
     and (b.private_play_now or b.starts_at>clock_timestamp()+interval '3 minutes')
    or k.kind='reminder' and not b.private_play_now and (b.private_accept_until is null or b.accepted_at is not null)
     and b.starts_at<=clock_timestamp()+interval '3 minutes')
 ), pending as (
  select d.device,d.booking,d.kind from due d
  left join nardino_internal.friendly_push_delivery l using(device,booking,kind)
  where l.device is null or (not l.sent and l.attempts<3 and l.retry_at<=clock_timestamp())
  order by d.kind desc,l.retry_at nulls first limit 60
 ), claimed as (
  insert into nardino_internal.friendly_push_delivery as l(device,booking,kind,attempts,retry_at)
  select device,booking,kind,1,clock_timestamp()+interval '70 seconds' from pending
  on conflict(device,booking,kind) do update set attempts=l.attempts+1,retry_at=excluded.retry_at
  where not l.sent and l.attempts<3 and l.retry_at<=clock_timestamp()
  returning l.device,l.booking,l.kind
 )
 select coalesce(jsonb_agg(jsonb_build_object('device',c.device,'booking',c.booking,'kind',c.kind,
  'endpoint',d.endpoint,'p256dh',d.p256dh,'auth',d.auth_key,'language',d.language)), '[]'::jsonb)
 from claimed c join nardino_internal.friendly_push_devices d on d.id=c.device;
$function$;
commit;
