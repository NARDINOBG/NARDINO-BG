-- Private chess invitations are separate from legacy rooms and all backgammon tables.
create table nardino_internal.chess_private_bookings(
 id uuid primary key default gen_random_uuid(),
 host_id uuid not null references auth.users(id) on delete cascade,
 guest_id uuid not null references auth.users(id) on delete cascade,
 room_name text not null check(char_length(room_name) between 1 and 60),
 base_minutes integer not null check(base_minutes between 0 and 1440),
 increment_seconds integer not null check(increment_seconds between 0 and 600),
 starts_at timestamptz not null,
 created_at timestamptz not null default clock_timestamp(),
 accepted_at timestamptz, ended_at timestamptz, ended_by uuid, reminded_at timestamptz,
 host_seen_at timestamptz, guest_seen_at timestamptz,
 room_id uuid unique references public.nardino_chess_rooms(id) on delete set null,
 check(host_id<>guest_id), check(base_minutes<>0 or increment_seconds=0)
);
alter table nardino_internal.chess_private_bookings enable row level security;
revoke all on nardino_internal.chess_private_bookings from public,anon,authenticated;
create index chess_private_guest_date on nardino_internal.chess_private_bookings(guest_id,starts_at desc);
create index chess_private_host_date on nardino_internal.chess_private_bookings(host_id,starts_at desc);
create index chess_private_due on nardino_internal.chess_private_bookings(starts_at)
 where accepted_at is not null and ended_at is null and reminded_at is null and room_id is null;

create function nardino_internal.chess_private_notice(recipient uuid,sender uuid,title_text text,body_text text) returns void
language sql security definer set search_path='' as $$
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message)
 values(recipient,sender,title_text,body_text)
$$;
revoke all on function nardino_internal.chess_private_notice(uuid,uuid,text,text) from public,anon,authenticated;

create function nardino_internal.chess_private_label(b nardino_internal.chess_private_bookings) returns text
language sql stable set search_path='' as $$
 select case when b.room_id is not null then 'ready'
  when b.ended_at is not null then case when b.accepted_at is null and b.ended_by=b.guest_id then 'declined' else 'cancelled' end
  when b.starts_at+(case when b.accepted_at is null then interval '0 minutes' else interval '15 minutes' end)<=now() then 'expired'
  when b.accepted_at is null then 'pending' else 'scheduled' end
$$;
revoke all on function nardino_internal.chess_private_label(nardino_internal.chess_private_bookings) from public,anon,authenticated;

create function nardino_internal.chess_private_view(b nardino_internal.chess_private_bookings,me uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',b.id,'name',b.room_name,'starts_at',b.starts_at,'server_time',clock_timestamp(),
 'time_minutes',b.base_minutes,'increment_seconds',b.increment_seconds,'status',nardino_internal.chess_private_label(b),
 'mine',b.host_id=me,'host',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.host_id),'White'),
 'guest',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.guest_id),'Black'),
 'room_id',b.room_id)
$$;
revoke all on function nardino_internal.chess_private_view(nardino_internal.chess_private_bookings,uuid) from public,anon,authenticated;

create function nardino_internal.chess_private_create(p_friend uuid,p_name text,p_start timestamptz,p_minutes integer,p_increment integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz:=clock_timestamp(); r uuid;
begin
 if not nardino_internal.confirmed_card_email() then raise insufficient_privilege;end if;
 if p_start is null or p_start<t+interval '45 seconds' or p_start>t+interval '366 days'
  or p_friend is null or p_friend=me then raise exception 'Invalid chess invitation' using errcode='22023';end if;
 if not exists(select 1 from public.nardino_friend_requests f where f.status='accepted'
  and ((f.sender_id=me and f.recipient_id=p_friend) or (f.recipient_id=me and f.sender_id=p_friend))) then raise insufficient_privilege;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text,713118));
 -- Bound outstanding invitations and reuse an identical pending one on retries.
 select id into r from nardino_internal.chess_private_bookings where host_id=me and guest_id=p_friend and
  starts_at=p_start and room_name=btrim(p_name) and base_minutes=p_minutes and increment_seconds=p_increment
  and ended_at is null and accepted_at is null and room_id is null;
 if r is not null then return r;end if;
 if (select count(*) from nardino_internal.chess_private_bookings where host_id=me and created_at>t-interval '24 hours')>=20
  then raise exception 'Too many chess invitations' using errcode='22023';end if;
 insert into nardino_internal.chess_private_bookings(host_id,guest_id,room_name,starts_at,base_minutes,increment_seconds)
 values(me,p_friend,btrim(p_name),p_start,p_minutes,p_increment) returning id into r;
 perform nardino_internal.chess_private_notice(p_friend,me,'Chess invitation · دعوت شطرنج',
  'A friend invited you. Open Chess → Online Game → Join Room to accept. / شطرنج ← بازی آنلاین ← ورود به اتاق‌ها');
 return r;
end $$;
create function nardino_internal.chess_private_list() returns setof jsonb
language sql stable security definer set search_path='' as $$
 select nardino_internal.chess_private_view(b,auth.uid()) from nardino_internal.chess_private_bookings b
 where auth.uid() in (b.host_id,b.guest_id) and nardino_internal.confirmed_card_email()
   and b.starts_at>now()-interval '14 days' order by b.starts_at desc limit 60
$$;

create function nardino_internal.chess_private_respond(p_booking uuid,p_accept boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare b nardino_internal.chess_private_bookings; me uuid:=auth.uid(); t timestamptz:=clock_timestamp();
begin
 if not nardino_internal.confirmed_card_email() or p_accept is null then return false;end if;
 select * into b from nardino_internal.chess_private_bookings where id=p_booking and me in (host_id,guest_id) for update;
 if not found or b.room_id is not null or b.ended_at is not null then return false;end if;
 if p_accept then
  if me<>b.guest_id or b.starts_at<=t then return false;end if;
  if b.accepted_at is not null then return true;end if;
  if not exists(select 1 from public.nardino_friend_requests f where f.status='accepted'
   and ((f.sender_id=b.host_id and f.recipient_id=b.guest_id) or (f.recipient_id=b.host_id and f.sender_id=b.guest_id)))
   then return false;end if;
  update nardino_internal.chess_private_bookings set accepted_at=t where id=b.id;
  perform nardino_internal.chess_private_notice(b.host_id,me,'Chess invitation accepted · دعوت شطرنج پذیرفته شد',
   'Open your chess invitation to see the match time. / زمان بازی را در اتاق دعوت ببینید.');
 else
  update nardino_internal.chess_private_bookings set ended_at=t,ended_by=me where id=b.id;
  perform nardino_internal.chess_private_notice(case when me=b.host_id then b.guest_id else b.host_id end,me,
   'Chess invitation closed · دعوت شطرنج بسته شد','This private match will not take place. / این بازی خصوصی برگزار نمی‌شود.');
 end if;
 return true;
end $$;

create function nardino_internal.chess_private_state(p_booking uuid,p_present boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare b nardino_internal.chess_private_bookings; me uuid:=auth.uid(); t timestamptz; rid uuid;
begin
 if not nardino_internal.confirmed_card_email() then return null;end if;
 select * into b from nardino_internal.chess_private_bookings where id=p_booking and me in (host_id,guest_id) for update;
 if not found then return null;end if;
 t:=clock_timestamp();
 if p_present is true and b.accepted_at is not null and b.ended_at is null and b.room_id is null
  and t>=b.starts_at-interval '5 minutes' and t<b.starts_at+interval '15 minutes' then
  update nardino_internal.chess_private_bookings set
   host_seen_at=case when me=host_id then t else host_seen_at end,guest_seen_at=case when me=guest_id then t else guest_seen_at end
   where id=b.id returning * into b;
  if t>=b.starts_at and b.host_seen_at>t-interval '18 seconds' and b.guest_seen_at>t-interval '18 seconds' then
   insert into public.nardino_chess_rooms(white_id,black_id,room_name,is_public,base_minutes,increment_seconds,
    white_ms,black_ms,white_seen_at,black_seen_at,clock_turn,clock_started_at,game_status,updated_at)
   values(b.host_id,b.guest_id,b.room_name,false,b.base_minutes,b.increment_seconds,
    b.base_minutes::bigint*60000,b.base_minutes::bigint*60000,t,t,'w',case when b.base_minutes>0 then t end,'playing',t)
   returning id into rid;
   update nardino_internal.chess_private_bookings set room_id=rid where id=b.id returning * into b;
  end if;
 end if;
 return nardino_internal.chess_private_view(b,me);
end $$;

create function nardino_internal.chess_private_reminders() returns void
language plpgsql security definer set search_path='' as $$
declare b nardino_internal.chess_private_bookings; t timestamptz:=clock_timestamp();
begin
 for b in update nardino_internal.chess_private_bookings
  set reminded_at=t where accepted_at is not null and ended_at is null and room_id is null and reminded_at is null
   and starts_at>t and starts_at<=t+interval '10 minutes' returning *
 loop
  perform nardino_internal.chess_private_notice(b.host_id,null,'Chess match soon · بازی شطرنج نزدیک است','Open the private invitation to see the countdown. / دعوت خصوصی را برای دیدن شمارش معکوس باز کنید.');
  perform nardino_internal.chess_private_notice(b.guest_id,null,'Chess match soon · بازی شطرنج نزدیک است','Open the private invitation to see the countdown. / دعوت خصوصی را برای دیدن شمارش معکوس باز کنید.');
 end loop;
end $$;
revoke all on function nardino_internal.chess_private_reminders() from public,anon,authenticated;
revoke all on function nardino_internal.chess_private_create(uuid,text,timestamptz,integer,integer) from public,anon,authenticated;
grant execute on function nardino_internal.chess_private_create(uuid,text,timestamptz,integer,integer) to authenticated;
create function public.nardino_chess_private_create(p_friend uuid,p_name text,p_start timestamptz,p_minutes integer,p_increment integer) returns uuid language sql security invoker set search_path='' as $$select nardino_internal.chess_private_create(p_friend,p_name,p_start,p_minutes,p_increment)$$;
revoke all on function public.nardino_chess_private_create(uuid,text,timestamptz,integer,integer) from public,anon,authenticated;
grant execute on function public.nardino_chess_private_create(uuid,text,timestamptz,integer,integer) to authenticated;
revoke all on function nardino_internal.chess_private_list() from public,anon,authenticated;
grant execute on function nardino_internal.chess_private_list() to authenticated;
create function public.nardino_chess_private_list() returns setof jsonb language sql security invoker set search_path='' as $$select * from nardino_internal.chess_private_list()$$;
revoke all on function public.nardino_chess_private_list() from public,anon,authenticated;
grant execute on function public.nardino_chess_private_list() to authenticated;
revoke all on function nardino_internal.chess_private_respond(uuid,boolean) from public,anon,authenticated;
grant execute on function nardino_internal.chess_private_respond(uuid,boolean) to authenticated;
create function public.nardino_chess_private_respond(p_booking uuid,p_accept boolean) returns boolean language sql security invoker set search_path='' as $$select nardino_internal.chess_private_respond(p_booking,p_accept)$$;
revoke all on function public.nardino_chess_private_respond(uuid,boolean) from public,anon,authenticated;
grant execute on function public.nardino_chess_private_respond(uuid,boolean) to authenticated;
revoke all on function nardino_internal.chess_private_state(uuid,boolean) from public,anon,authenticated;
grant execute on function nardino_internal.chess_private_state(uuid,boolean) to authenticated;
create function public.nardino_chess_private_state(p_booking uuid,p_present boolean) returns jsonb language sql security invoker set search_path='' as $$select nardino_internal.chess_private_state(p_booking,p_present)$$;
revoke all on function public.nardino_chess_private_state(uuid,boolean) from public,anon,authenticated;
grant execute on function public.nardino_chess_private_state(uuid,boolean) to authenticated;

-- Schedule at minute resolution; the visible five-minute timer uses server time.
select cron.schedule('nardino-chess-private-reminders','* * * * *','select nardino_internal.chess_private_reminders()');
CREATE OR REPLACE FUNCTION nardino_internal.chess_watch_v302(watch_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.nardino_chess_rooms; flag_at timestamptz;deadline timestamptz;
begin
 if not nardino_internal.confirmed_card_email() then return null;end if;
 select * into r from public.nardino_chess_rooms as x where ((x.is_public and x.game_status='playing' and (x.watch_token=watch_id or x.id=watch_id)) or (not x.is_public and x.watch_token=watch_id)) and not exists(select 1 from nardino_internal.chess_private_bookings b where b.room_id=x.id) limit 1;
 if not found then return null;end if;
 if r.game_status='playing' then
  if r.base_minutes>0 and r.clock_started_at is not null then flag_at:=r.clock_started_at+(case when r.clock_turn='w' then r.white_ms else r.black_ms end)*interval '1 millisecond';end if;
  deadline:=least(flag_at,r.white_seen_at+interval '180 seconds',r.black_seen_at+interval '180 seconds');
  if deadline<=clock_timestamp() then r:=nardino_internal.chess_settle_v302(r.id);end if;
 end if;
 return jsonb_build_object('room_name',r.room_name,'ready',r.black_id is not null,'moves',r.moves,'base_minutes',r.base_minutes,'increment_seconds',r.increment_seconds,'white_ms',r.white_ms,'black_ms',r.black_ms,'clock_turn',r.clock_turn,'clock_started_at',r.clock_started_at,'awaiting_press',r.awaiting_press,'game_status',r.game_status,'end_reason',r.end_reason,'winner_color',r.winner_color,'server_time',clock_timestamp());
end $function$;

CREATE OR REPLACE FUNCTION nardino_internal.chess_spectate_v301(watch_id uuid)
 RETURNS TABLE(room_name text, ready boolean, moves jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select r.room_name,r.black_id is not null,r.moves from public.nardino_chess_rooms r
 where nardino_internal.confirmed_card_email()
 and ((r.is_public and r.game_status='playing' and (r.watch_token=watch_id or r.id=watch_id)) or (not r.is_public and r.watch_token=watch_id))
 and not exists(select 1 from nardino_internal.chess_private_bookings b where b.room_id=r.id)
 limit 1
$function$;
