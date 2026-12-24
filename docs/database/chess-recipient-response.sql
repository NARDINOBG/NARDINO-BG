-- Recipient card details and authenticated, atomic first response for transferable chess offers.

create or replace function nardino_internal.chess_private_label(b nardino_internal.chess_private_bookings) returns text
language sql stable set search_path='' as $$
 select case when b.room_id is not null then 'ready'
  when b.ended_at is not null then case when b.accepted_at is null and b.ended_by is not null and b.ended_by<>b.host_id then 'declined' else 'cancelled' end
  when b.starts_at+(case when b.accepted_at is null then interval '0 minutes' else interval '15 minutes' end)<=now() then 'expired'
  when b.accepted_at is null then 'pending' else 'scheduled' end
$$;

create or replace function nardino_internal.chess_private_view(b nardino_internal.chess_private_bookings,me uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',b.id,'name',b.room_name,'starts_at',b.starts_at,'server_time',clock_timestamp(),
 'time_minutes',b.base_minutes,'increment_seconds',b.increment_seconds,'status',nardino_internal.chess_private_label(b),
 'mine',b.host_id=me,'host',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.host_id),'White'),
 'host_avatar',(select p.avatar_url from public.nardino_card_player_profiles p where p.user_id=b.host_id),
 'guest',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.guest_id),'Black'),
 'room_id',b.room_id,'transferable',b.opponent_token is not null,
 'opponent_token',case when b.host_id=me and b.guest_id is null and b.ended_at is null and b.starts_at>now() then b.opponent_token end)
$$;

create or replace function nardino_internal.chess_private_link_preview(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); b nardino_internal.chess_private_bookings;
begin
 if me is null or not nardino_internal.confirmed_card_email() then return null;end if;
 select * into b from nardino_internal.chess_private_bookings where opponent_token=p_token;
 if not found or b.ended_at is not null then return null;end if;
 if me=b.host_id or (me=b.guest_id and b.accepted_at is not null) then return jsonb_build_object('booking_id',b.id);end if;
 if b.guest_id is not null or b.starts_at<=now() then return null;end if;
 return jsonb_build_object(
  'name',b.room_name,'starts_at',b.starts_at,'server_time',now(),
  'status','offered','host_avatar',(select p.avatar_url from public.nardino_card_player_profiles p where p.user_id=b.host_id),
  'host',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.host_id),'White'));
end $$;

create or replace function nardino_internal.chess_private_link_accept(p_token uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); b nardino_internal.chess_private_bookings; t timestamptz;
begin
 if me is null or not nardino_internal.confirmed_card_email() then return null;end if;
 select * into b from nardino_internal.chess_private_bookings where opponent_token=p_token for update;
 if not found or me=b.host_id or b.ended_at is not null then return null;end if;
 if b.guest_id is not null then
  return case when b.guest_id=me and b.accepted_at is not null then b.id else null end;
 end if;
 t:=clock_timestamp();
 if b.starts_at<=t or b.accepted_at is not null or b.room_id is not null then return null;end if;
 update nardino_internal.chess_private_bookings set guest_id=me,accepted_at=t where id=b.id;
 perform nardino_internal.chess_private_notice(b.host_id,me,'Chess invitation accepted · دعوت شطرنج پذیرفته شد',
  'Open your chess invitation to see the match time. / زمان بازی را در اتاق دعوت ببینید.');
 perform nardino_internal.chess_private_notice(me,b.host_id,'Chess invitation confirmed · دعوت شطرنج تأیید شد',
  'Your acceptance was saved. Open the invitation to see the match time. / پذیرش ثبت شد. زمان بازی را در دعوت ببینید.');
 return b.id;
end $$;

create or replace function nardino_internal.chess_private_respond(p_booking uuid,p_accept boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare b nardino_internal.chess_private_bookings; me uuid:=auth.uid(); t timestamptz:=clock_timestamp();
begin
 if not nardino_internal.confirmed_card_email() or p_accept is null then return false;end if;
 select * into b from nardino_internal.chess_private_bookings where id=p_booking and me in (host_id,guest_id) for update;
 if not found or b.room_id is not null or b.ended_at is not null then return false;end if;
 if p_accept then
  if b.guest_id is null or me<>b.guest_id or b.starts_at<=clock_timestamp() then return false;end if;
  if b.accepted_at is not null then return true;end if;
  if not exists(select 1 from public.nardino_friend_requests f where f.status='accepted'
   and ((f.sender_id=b.host_id and f.recipient_id=b.guest_id) or (f.recipient_id=b.host_id and f.sender_id=b.guest_id)))
   then return false;end if;
  update nardino_internal.chess_private_bookings set accepted_at=t where id=b.id;
  perform nardino_internal.chess_private_notice(b.host_id,me,'Chess invitation accepted · دعوت شطرنج پذیرفته شد',
   'Open your chess invitation to see the match time. / زمان بازی را در اتاق دعوت ببینید.');
 perform nardino_internal.chess_private_notice(me,b.host_id,'Chess invitation confirmed · دعوت شطرنج تأیید شد',
  'Your acceptance was saved. Open the invitation to see the match time. / پذیرش ثبت شد. زمان بازی را در دعوت ببینید.');
 else
  update nardino_internal.chess_private_bookings set ended_at=t,ended_by=me where id=b.id;
  if b.guest_id is not null then
   perform nardino_internal.chess_private_notice(case when me=b.host_id then b.guest_id else b.host_id end,me,
    'Chess invitation closed · دعوت شطرنج بسته شد','This private match will not take place. / این بازی خصوصی برگزار نمی‌شود.');
  end if;
 end if;
 return true;
end $$;

-- The holder's first valid response wins under the same row lock as Accept.
-- Decline records no guest, grants no room access, and notifies the host exactly once.
create function nardino_internal.chess_private_link_decline(p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); b nardino_internal.chess_private_bookings; t timestamptz;
begin
 if me is null or not nardino_internal.confirmed_card_email() then return false;end if;
 select * into b from nardino_internal.chess_private_bookings where opponent_token=p_token for update;
 if not found or me=b.host_id or b.guest_id is not null or b.accepted_at is not null or b.room_id is not null then return false;end if;
 if b.ended_at is not null then return b.ended_by is not distinct from me;end if;
 t:=clock_timestamp();
 if b.starts_at<=t then return false;end if;
 update nardino_internal.chess_private_bookings set ended_at=t,ended_by=me where id=b.id;
 perform nardino_internal.chess_private_notice(b.host_id,me,'Chess invitation declined · دعوت شطرنج رد شد',
  'The opponent declined your private chess invitation. / حریف دعوت خصوصی شطرنج را رد کرد.');
 return true;
end $$;

create function public.nardino_chess_private_link_decline(p_token uuid)
returns boolean language sql security invoker set search_path='' as $$
 select nardino_internal.chess_private_link_decline(p_token)
$$;
revoke all on function nardino_internal.chess_private_link_decline(uuid),public.nardino_chess_private_link_decline(uuid) from public,anon,authenticated;
grant execute on function nardino_internal.chess_private_link_decline(uuid),public.nardino_chess_private_link_decline(uuid) to authenticated;
