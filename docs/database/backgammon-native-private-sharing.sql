-- Publish only after the transferable-opponent migration and the existing
-- one-minute spectator invitation release. No backgammon public-room writes.
begin;
alter table nardino_internal.friendly_bookings add column native_opponent_only boolean not null default false,
 add constraint friendly_named_opponent_required check(not native_opponent_only or (opponent_link_enabled and opponent_id is not null));

-- Apply the same native spectator release to direct authenticated watch URLs,
-- not just to the invitation list. Explicit spectator tokens do not use this
-- predicate; they remain independent, view-only shares.
CREATE OR REPLACE FUNCTION nardino_internal.friendly_member(p_id uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select nardino_internal.friendly_profile(p_user) is not null and exists (
  select 1 from nardino_internal.friendly_bookings b
  where b.id=p_id and (b.demo_amount=0 or nardino_internal.room_adult(p_user))
    and (p_user in (b.host_id,b.opponent_id) or exists (
      select 1 from nardino_internal.friendly_viewers v where v.booking_id=b.id and v.user_id=p_user
       and (not b.opponent_link_enabled or (b.opponent_id is not null and b.accepted_at<=statement_timestamp()-interval '1 minute'
          and (b.room_id is not null or b.starts_at>statement_timestamp())))))
 );
$function$;

-- Selected spectators must not get a push before their in-app card is visible.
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
   (k.kind='invitation' and d.user_id<>b.host_id and b.starts_at>clock_timestamp()+interval '3 minutes'
    or k.kind='reminder' and b.starts_at<=clock_timestamp()+interval '3 minutes')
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
 if b.starts_at<=arrival or b.room_id is not null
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

CREATE OR REPLACE FUNCTION public.nardino_friendly_open(p_booking uuid, p_accept boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b nardino_internal.friendly_bookings;
begin
 if not nardino_internal.friendly_member(p_booking,auth.uid()) then raise insufficient_privilege; end if;
 select * into strict b from nardino_internal.friendly_bookings where id=p_booking for update;
 if auth.uid() is distinct from b.host_id and auth.uid() is distinct from b.opponent_id then raise insufficient_privilege; end if;
 if p_accept then
  if b.native_opponent_only then raise insufficient_privilege; end if;
  if auth.uid() is distinct from b.opponent_id or clock_timestamp()>=b.starts_at then raise insufficient_privilege; end if;
  update nardino_internal.friendly_bookings set accepted_at=coalesce(accepted_at,clock_timestamp()) where id=p_booking;
 end if;
 return nardino_internal.friendly_launch(p_booking);
end $function$;

CREATE OR REPLACE FUNCTION public.nardino_friendly_check_in(p_booking uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b nardino_internal.friendly_bookings; me uuid:=auth.uid(); stamp timestamptz;
begin
 if not nardino_internal.friendly_member(p_booking,me) then raise insufficient_privilege; end if;
 select * into strict b from nardino_internal.friendly_bookings where id=p_booking for update;
 if me is distinct from b.host_id and me is distinct from b.opponent_id then raise insufficient_privilege; end if;
 if b.native_opponent_only and b.accepted_at is null and (me=b.opponent_id or exists(
  select 1 from nardino_internal.friendly_opponent_links where booking_id=b.id and declined_at is not null
 )) then raise insufficient_privilege;end if;
 if b.room_id is not null then return b.room_id; end if;
 stamp:=clock_timestamp();
 if stamp<b.starts_at-interval '3 minutes' then raise exception 'NARDINO_CHECK_IN_EARLY'; end if;
 if stamp>=b.starts_at then
  if b.host_checked_in_at is not null and b.opponent_checked_in_at is not null then
   return nardino_internal.friendly_launch(p_booking);
  end if;
  raise exception 'NARDINO_CHECK_IN_EXPIRED';
 end if;
 update nardino_internal.friendly_bookings set
  host_checked_in_at=case when me=b.host_id then coalesce(host_checked_in_at,stamp) else host_checked_in_at end,
  opponent_checked_in_at=case when me=b.opponent_id then coalesce(opponent_checked_in_at,stamp) else opponent_checked_in_at end,
  accepted_at=case when me=b.opponent_id then coalesce(accepted_at,stamp) else accepted_at end
 where id=p_booking;
 return null;
end $function$;

CREATE OR REPLACE FUNCTION public.nardino_friendly_invitations(p_booking uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'host',nardino_internal.friendly_profile(b.host_id),
 'host_avatar',profile.avatar_url,
 'named_opponent',auth.uid()=b.host_id and b.native_opponent_only,
 'named_opponent_token',case when auth.uid()=b.opponent_id and b.native_opponent_only and b.accepted_at is null and link.declined_at is null then link.token end,
 'named_opponent_declined',case when auth.uid()=b.opponent_id and b.native_opponent_only then link.declined_at is not null else false end,
 'spectator_ready',case when auth.uid() not in (b.host_id,b.opponent_id) and b.opponent_link_enabled then true else false end,
 'opponent',nardino_internal.friendly_profile(b.opponent_id),'starts_at',b.starts_at,'accepted',b.accepted_at is not null,
 'length',b.match_length,'style',b.board_style,'doubling',b.doubling_enabled,'amount',b.demo_amount,'room',b.room_id,
 'role',case auth.uid() when b.host_id then 'host' when b.opponent_id then 'opponent' else 'viewer' end,
 'opponent_link_status',case when auth.uid()=b.host_id and link.declined_at is not null then 'declined' end,
 'reminder',now()>=b.starts_at-interval '3 minutes' and now()<b.starts_at,
 'checked_in',case auth.uid() when b.host_id then b.host_checked_in_at is not null when b.opponent_id then b.opponent_checked_in_at is not null else false end,
 'expired',b.room_id is null and now()>=b.starts_at and (b.host_checked_in_at is null or b.opponent_checked_in_at is null),
 'finished',b.room_id is not null and (r.last_result is not null or m.state->>'matchFinished'='true' or r.expires_at<=now()))
 order by b.starts_at),'[]')
 from nardino_internal.friendly_bookings b
 left join public.nardino_card_player_profiles profile on profile.user_id=b.host_id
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

create function nardino_internal.friendly_invite_friend_v1(p_booking uuid,p_user uuid,p_role text)
returns boolean language plpgsql security definer set search_path='' as $$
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
 if b.room_id is null and b.starts_at<=stamp then return false;end if;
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
end $$;
create function public.nardino_friendly_invite_friend_v1(p_booking uuid,p_user uuid,p_role text)
returns boolean language sql security invoker set search_path='' as $$
 select nardino_internal.friendly_invite_friend_v1(p_booking,p_user,p_role)
$$;
revoke all on function nardino_internal.friendly_invite_friend_v1(uuid,uuid,text),
 public.nardino_friendly_invite_friend_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function nardino_internal.friendly_invite_friend_v1(uuid,uuid,text),
 public.nardino_friendly_invite_friend_v1(uuid,uuid,text) to authenticated;
commit;
