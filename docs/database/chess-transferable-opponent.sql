-- One opponent seat, claimable only by a verified account that explicitly Accepts.
-- Named-friend bookings and existing state/start/reminder jobs are unchanged.
alter table nardino_internal.chess_private_bookings
 alter column guest_id drop not null,
 add column opponent_token uuid unique,
 add constraint chess_private_opponent_assignment check (
  (guest_id is not null or opponent_token is not null)
  and (accepted_at is null or guest_id is not null)
 );

create or replace function nardino_internal.chess_private_view(b nardino_internal.chess_private_bookings,me uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',b.id,'name',b.room_name,'starts_at',b.starts_at,'server_time',clock_timestamp(),
 'time_minutes',b.base_minutes,'increment_seconds',b.increment_seconds,'status',nardino_internal.chess_private_label(b),
 'mine',b.host_id=me,'host',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.host_id),'White'),
 'guest',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.guest_id),'Black'),
 'room_id',b.room_id,'transferable',b.opponent_token is not null,
 'opponent_token',case when b.host_id=me and b.guest_id is null and b.ended_at is null and b.starts_at>now() then b.opponent_token end)
$$;

create or replace function nardino_internal.chess_private_respond(p_booking uuid,p_accept boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare b nardino_internal.chess_private_bookings; me uuid:=auth.uid(); t timestamptz:=clock_timestamp();
begin
 if not nardino_internal.confirmed_card_email() or p_accept is null then return false;end if;
 select * into b from nardino_internal.chess_private_bookings where id=p_booking and me in (host_id,guest_id) for update;
 if not found or b.room_id is not null or b.ended_at is not null then return false;end if;
 if p_accept then
  if b.guest_id is null or me<>b.guest_id or b.starts_at<=t then return false;end if;
  if b.accepted_at is not null then return true;end if;
  if not exists(select 1 from public.nardino_friend_requests f where f.status='accepted'
   and ((f.sender_id=b.host_id and f.recipient_id=b.guest_id) or (f.recipient_id=b.host_id and f.sender_id=b.guest_id)))
   then return false;end if;
  update nardino_internal.chess_private_bookings set accepted_at=t where id=b.id;
  perform nardino_internal.chess_private_notice(b.host_id,me,'Chess invitation accepted · دعوت شطرنج پذیرفته شد',
   'Open your chess invitation to see the match time. / زمان بازی را در اتاق دعوت ببینید.');
 else
  update nardino_internal.chess_private_bookings set ended_at=t,ended_by=me where id=b.id;
  if b.guest_id is not null then
   perform nardino_internal.chess_private_notice(case when me=b.host_id then b.guest_id else b.host_id end,me,
    'Chess invitation closed · دعوت شطرنج بسته شد','This private match will not take place. / این بازی خصوصی برگزار نمی‌شود.');
  end if;
 end if;
 return true;
end $$;

create function nardino_internal.chess_private_link_create(p_name text,p_start timestamptz,p_minutes integer,p_increment integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz; booking uuid;
begin
 if me is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text,713118));
 t:=clock_timestamp();
 if p_start is null or p_start<t+interval '45 seconds' or p_start>t+interval '366 days'
  or char_length(btrim(coalesce(p_name,''))) not between 1 and 60
  or p_minutes is null or p_minutes not between 0 and 1440
  or p_increment is null or p_increment not between 0 and 600
  or (p_minutes=0 and p_increment<>0) then
  raise exception 'Invalid chess invitation' using errcode='22023';
 end if;
 -- Reuse identical unclaimed booking after retries, and share the existing private creation rate limit.
 select id into booking from nardino_internal.chess_private_bookings
  where host_id=me and opponent_token is not null and guest_id is null
   and starts_at=p_start and room_name=btrim(p_name) and base_minutes=p_minutes and increment_seconds=p_increment
   and accepted_at is null and ended_at is null and room_id is null;
 if booking is not null then return booking;end if;
 if (select count(*) from nardino_internal.chess_private_bookings where host_id=me and created_at>t-interval '24 hours')>=20
  then raise exception 'Too many chess invitations' using errcode='22023';end if;
 insert into nardino_internal.chess_private_bookings(host_id,guest_id,room_name,starts_at,base_minutes,increment_seconds,opponent_token)
 values(me,null,btrim(p_name),p_start,p_minutes,p_increment,gen_random_uuid()) returning id into booking;
 return booking;
end $$;
create function nardino_internal.chess_private_link_preview(p_token uuid)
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
  'time_minutes',b.base_minutes,'increment_seconds',b.increment_seconds,
  'status','offered','host',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.host_id),'White'));
end $$;
create function nardino_internal.chess_private_link_accept(p_token uuid)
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
 return b.id;
end $$;

create function public.nardino_chess_private_link_create(p_name text,p_start timestamptz,p_minutes integer,p_increment integer)
returns uuid language sql security invoker set search_path='' as $$
 select nardino_internal.chess_private_link_create(p_name,p_start,p_minutes,p_increment)
$$;
create function public.nardino_chess_private_link_preview(p_token uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select nardino_internal.chess_private_link_preview(p_token)
$$;
create function public.nardino_chess_private_link_accept(p_token uuid)
returns uuid language sql security invoker set search_path='' as $$
 select nardino_internal.chess_private_link_accept(p_token)
$$;
revoke all on function nardino_internal.chess_private_link_create(text,timestamptz,integer,integer),
 nardino_internal.chess_private_link_preview(uuid),nardino_internal.chess_private_link_accept(uuid),
 public.nardino_chess_private_link_create(text,timestamptz,integer,integer),
 public.nardino_chess_private_link_preview(uuid),public.nardino_chess_private_link_accept(uuid)
 from public,anon,authenticated;
grant execute on function nardino_internal.chess_private_link_create(text,timestamptz,integer,integer),
 nardino_internal.chess_private_link_preview(uuid),nardino_internal.chess_private_link_accept(uuid),
 public.nardino_chess_private_link_create(text,timestamptz,integer,integer),
 public.nardino_chess_private_link_preview(uuid),public.nardino_chess_private_link_accept(uuid) to authenticated;
