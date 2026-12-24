-- Apply after backgammon-private-invite-modes-v3.sql.
begin;
create function nardino_internal.friendly_my_rooms_v1() returns jsonb language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'starts_at',case when b.private_play_now then b.private_requested_at else b.starts_at end,'now',b.private_play_now,'length',b.match_length,'style',b.board_style,'doubling',b.doubling_enabled,'auto_roll',b.auto_roll,'accepted',b.accepted_at is not null,'live',b.room_id is not null,'expired',b.room_id is null and b.accepted_at is null and coalesce(b.private_accept_until,b.starts_at)<=statement_timestamp(),'invitees',coalesce((select jsonb_agg(jsonb_build_object('id',i.user_id,'name',p.username,'avatar',p.avatar_url,'role',i.role,'status',case when i.role='opponent' and b.accepted_at is not null then 'accepted' when i.role='opponent' and exists(select 1 from nardino_internal.friendly_opponent_links x where x.booking_id=b.id and x.declined_at is not null) then 'declined' when b.room_id is not null then 'live' when (case when i.role='spectator' and b.accepted_at is not null then b.starts_at else coalesce(b.private_accept_until,b.starts_at) end)<=statement_timestamp() then 'expired' else 'pending' end,'can_cancel', b.room_id is null and (case when i.role='spectator' and b.accepted_at is not null then b.starts_at else coalesce(b.private_accept_until,b.starts_at) end)>statement_timestamp() and (i.role='spectator' or b.accepted_at is null and b.opponent_checked_in_at is null and not exists(select 1 from nardino_internal.friendly_opponent_links x where x.booking_id=b.id and x.declined_at is not null))) order by i.role,p.username)
from (select b.opponent_id as user_id,'opponent'::text as role where b.opponent_id is not null and b.native_opponent_only union all select v.user_id,'spectator'::text from nardino_internal.friendly_viewers v where v.booking_id=b.id) i left join public.nardino_card_player_profiles p on p.user_id=i.user_id),'[]'::jsonb)) order by b.starts_at),'[]'::jsonb)
from (select * from nardino_internal.friendly_bookings where auth.uid() is not null and host_id=auth.uid() and opponent_link_enabled and demo_amount=0 and starts_at>=statement_timestamp()-interval '12 hours' order by starts_at limit 50) b;
$$;
create function nardino_internal.friendly_revoke_invite_v1(p_booking uuid,p_user uuid,p_role text) returns boolean language plpgsql security definer set search_path='' as $$
declare b nardino_internal.friendly_bookings; stamp timestamptz;
begin
 if auth.uid() is null or p_user is null or p_role is null or p_role not in ('opponent','spectator') then raise insufficient_privilege; end if;
 select * into b from nardino_internal.friendly_bookings where id=p_booking and host_id=auth.uid() and opponent_link_enabled and demo_amount=0 for update;
 if not found then raise insufficient_privilege; end if;
 stamp:=clock_timestamp();
 if b.room_id is not null or (case when p_role='spectator' and b.accepted_at is not null then b.starts_at else coalesce(b.private_accept_until,b.starts_at) end)<=stamp then return false; end if;
 if p_role='opponent' then
  if not b.native_opponent_only or b.opponent_id is distinct from p_user or b.accepted_at is not null or b.opponent_checked_in_at is not null or exists(select 1 from nardino_internal.friendly_opponent_links x where x.booking_id=b.id and x.declined_at is not null) then return false;end if;
  delete from nardino_internal.friendly_opponent_links where booking_id=b.id;
  update nardino_internal.friendly_bookings set opponent_id=null,native_opponent_only=false where id=b.id;
 else
  delete from nardino_internal.friendly_viewers where booking_id=b.id and user_id=p_user;
  if not found then return false; end if;
 end if;
 insert into public.nardino_notification_signals(user_id,updated_at) values(p_user,stamp) on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
 return true;end $$;

create function public.nardino_friendly_my_rooms_v1() returns jsonb
 language sql stable security invoker set search_path='' as $$select nardino_internal.friendly_my_rooms_v1()$$;
create function public.nardino_friendly_revoke_invite_v1(p_booking uuid,p_user uuid,p_role text) returns boolean
 language sql volatile security invoker set search_path='' as $$select nardino_internal.friendly_revoke_invite_v1(p_booking,p_user,p_role)$$;
revoke all on function nardino_internal.friendly_my_rooms_v1(),nardino_internal.friendly_revoke_invite_v1(uuid,uuid,text),public.nardino_friendly_my_rooms_v1(),public.nardino_friendly_revoke_invite_v1(uuid,uuid,text) from public,anon;
grant execute on function nardino_internal.friendly_my_rooms_v1(),nardino_internal.friendly_revoke_invite_v1(uuid,uuid,text),public.nardino_friendly_my_rooms_v1(),public.nardino_friendly_revoke_invite_v1(uuid,uuid,text) to authenticated;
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
 if b.private_play_now and (not b.native_opponent_only or b.opponent_id is null) then return null; end if;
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
  if b.private_play_now and not exists(select 1 from public.nardino_friend_presence() f where f.user_id=p_user and f.presence='online') then return false;end if;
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
commit;
