-- Cancel only the authenticated host's pending, non-demo Private Match.
set local lock_timeout='3s';
create function nardino_internal.friendly_cancel_pending_private_v1(p_booking uuid)
returns boolean language plpgsql security definer set search_path='' as $cancel$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; stamp timestamptz;
begin
 if me is null or p_booking is null then return false; end if;
 select * into b from nardino_internal.friendly_bookings
 where id=p_booking and host_id=me and demo_amount=0
  and opponent_link_enabled and private_requested_at is not null for update;
 if not found then return false; end if;
 if b.room_id is not null or b.accepted_at is not null or b.opponent_checked_in_at is not null then return false; end if;
 stamp:=clock_timestamp();
 if coalesce(b.private_accept_until,b.starts_at)<=stamp then return true; end if;
 update nardino_internal.friendly_bookings set private_accept_until=stamp where id=b.id;
 insert into public.nardino_notification_signals(user_id,updated_at)
 select recipients.user_id,stamp from (
  select b.opponent_id as user_id where b.opponent_id is not null
  union select v.user_id from nardino_internal.friendly_viewers v where v.booking_id=b.id
 ) recipients
 on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
 return true;
end $cancel$;
create function public.nardino_friendly_cancel_pending_private_v1(p_booking uuid)
returns boolean language sql volatile security invoker set search_path='' as $rpc$
 select nardino_internal.friendly_cancel_pending_private_v1(p_booking)
$rpc$;
revoke all on function nardino_internal.friendly_cancel_pending_private_v1(uuid),public.nardino_friendly_cancel_pending_private_v1(uuid) from public,anon,authenticated;
grant execute on function nardino_internal.friendly_cancel_pending_private_v1(uuid),public.nardino_friendly_cancel_pending_private_v1(uuid) to authenticated;
