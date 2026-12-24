-- Role-scoped notices retain their recipient RLS and read_at-only update grant.
alter table public.nardino_account_notices
 add column match_game text,
 add column match_booking_id uuid,
 add constraint nardino_notice_match_reference
 check ((match_game is null and match_booking_id is null) or
        (match_game is not null and match_game in ('backgammon','chess') and match_booking_id is not null));
create function nardino_internal.chess_private_notice(recipient uuid,sender uuid,title_text text,body_text text,p_booking uuid)
returns void language sql security definer set search_path='' as $fn$
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message,match_game,match_booking_id)
 values(recipient,sender,title_text,body_text,'chess',p_booking);
 insert into public.nardino_notification_signals(user_id,updated_at) values(recipient,clock_timestamp())
 on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
$fn$;
revoke all on function nardino_internal.chess_private_notice(uuid,uuid,text,text,uuid) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION nardino_internal.chess_private_create(p_friend uuid, p_name text, p_start timestamp with time zone, p_minutes integer, p_increment integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  'A friend invited you. Open Chess → Online Game → Join Room to accept. / شطرنج ← بازی آنلاین ← ورود به اتاق‌ها',r);
 return r;
end $function$;
CREATE OR REPLACE FUNCTION nardino_internal.chess_private_target_friend(p_booking uuid, p_friend uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); b nardino_internal.chess_private_bookings;
begin
 if me is null or p_friend is null or me=p_friend or not nardino_internal.confirmed_card_email() then return false;end if;
 -- The same booking row lock serializes against outbound token acceptance and decline.
 select * into b from nardino_internal.chess_private_bookings
  where id=p_booking and host_id=me and opponent_token is not null for update;
 if not found or b.accepted_at is not null or b.room_id is not null or b.ended_at is not null or b.starts_at<=clock_timestamp() then return false;end if;
 if b.guest_id is not null then return b.guest_id=p_friend;end if;
 if not exists (select 1 from public.nardino_friend_requests f where f.status='accepted'
  and ((f.sender_id=me and f.recipient_id=p_friend) or (f.recipient_id=me and f.sender_id=p_friend))) then return false;end if;
 update nardino_internal.chess_private_bookings set guest_id=p_friend where id=b.id;
 perform nardino_internal.chess_private_notice(p_friend,me,'Chess invitation · دعوت شطرنج',
  'A friend invited you. Open Chess → Online Game → Join Room to accept. / شطرنج ← بازی آنلاین ← ورود به اتاق‌ها',b.id);
 return true;
end $function$;
CREATE OR REPLACE FUNCTION nardino_internal.chess_private_link_accept(p_token uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); b nardino_internal.chess_private_bookings; t timestamptz;
begin
 if me is null or not nardino_internal.confirmed_card_email() then return null;end if;
 select * into b from nardino_internal.chess_private_bookings where opponent_token=p_token for update;
 if not found or me=b.host_id or b.ended_at is not null then return null;end if;
 if b.guest_id is not null then
  if b.guest_id<>me then return null;end if;
  if b.accepted_at is not null or nardino_internal.chess_private_respond(b.id,true) then return b.id;end if;
  return null;
 end if;
 t:=clock_timestamp();
 if b.starts_at<=t or b.accepted_at is not null or b.room_id is not null then return null;end if;
 update nardino_internal.chess_private_bookings set guest_id=me,accepted_at=t where id=b.id;
 perform nardino_internal.chess_private_notice(b.host_id,me,'Chess invitation accepted · دعوت شطرنج پذیرفته شد',
  'Open your chess invitation to see the match time. / زمان بازی را در اتاق دعوت ببینید.',b.id);
 perform nardino_internal.chess_private_notice(me,b.host_id,'Chess invitation confirmed · دعوت شطرنج تأیید شد',
  'Your acceptance was saved. Open the invitation to see the match time. / پذیرش ثبت شد. زمان بازی را در دعوت ببینید.',b.id);
 return b.id;
end $function$;
CREATE OR REPLACE FUNCTION nardino_internal.chess_private_respond(p_booking uuid, p_accept boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   'Open your chess invitation to see the match time. / زمان بازی را در اتاق دعوت ببینید.',b.id);
 perform nardino_internal.chess_private_notice(me,b.host_id,'Chess invitation confirmed · دعوت شطرنج تأیید شد',
  'Your acceptance was saved. Open the invitation to see the match time. / پذیرش ثبت شد. زمان بازی را در دعوت ببینید.',b.id);
 else
  update nardino_internal.chess_private_bookings set ended_at=t,ended_by=me where id=b.id;
  if b.guest_id is not null then
   perform nardino_internal.chess_private_notice(case when me=b.host_id then b.guest_id else b.host_id end,me,
    'Chess invitation closed · دعوت شطرنج بسته شد','This private match will not take place. / این بازی خصوصی برگزار نمی‌شود.',b.id);
  end if;
 end if;
 return true;
end $function$;
CREATE OR REPLACE FUNCTION nardino_internal.chess_private_reminders()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b nardino_internal.chess_private_bookings; t timestamptz:=clock_timestamp();
begin
 for b in update nardino_internal.chess_private_bookings
  set reminded_at=t where accepted_at is not null and ended_at is null and room_id is null and reminded_at is null
   and starts_at>t and starts_at<=t+interval '10 minutes' returning *
 loop
  perform nardino_internal.chess_private_notice(b.host_id,null,'Chess match soon · بازی شطرنج نزدیک است','Open the private invitation to see the countdown. / دعوت خصوصی را برای دیدن شمارش معکوس باز کنید.',b.id);
  perform nardino_internal.chess_private_notice(b.guest_id,null,'Chess match soon · بازی شطرنج نزدیک است','Open the private invitation to see the countdown. / دعوت خصوصی را برای دیدن شمارش معکوس باز کنید.',b.id);
 end loop;
end $function$;
CREATE OR REPLACE FUNCTION nardino_internal.friendly_acceptance_notices_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare h text; o text; zone_time text; stamp timestamptz:=clock_timestamp();
begin
 h:=coalesce(left(nardino_internal.friendly_profile(new.host_id),80),'Host');
 o:=coalesce(left(nardino_internal.friendly_profile(new.opponent_id),80),'Opponent');
 zone_time:=to_char(new.starts_at at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC';
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message,match_game,match_booking_id)
 values
  (new.host_id,new.opponent_id,'Backgammon · Invitation accepted / دعوت پذیرفته شد',
    format('%s accepted your invitation for %s. / %s دعوتت را برای %s پذیرفت.',o,zone_time,o,zone_time),'backgammon',new.id),
  (new.opponent_id,new.host_id,'Backgammon · Match confirmed / بازی تأیید شد',
    format('Your match with %s is confirmed for %s. / بازی‌ات با %s برای %s تأیید شد.',h,zone_time,h,zone_time),'backgammon',new.id);
 insert into public.nardino_notification_signals(user_id,updated_at)
 select a.player,stamp from (values(new.host_id),(new.opponent_id)) a(player) order by a.player
 on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
 return new;
end $function$;
CREATE OR REPLACE FUNCTION nardino_internal.chess_private_view(b nardino_internal.chess_private_bookings, me uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',b.id,'name',b.room_name,'starts_at',b.starts_at,'server_time',clock_timestamp(),
 'time_minutes',b.base_minutes,'increment_seconds',b.increment_seconds,'status',nardino_internal.chess_private_label(b),
 'mine',b.host_id=me,'host',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.host_id),'White'),
 'host_avatar',(select p.avatar_url from public.nardino_card_player_profiles p where p.user_id=b.host_id),
 'guest',coalesce((select p.username from public.nardino_card_player_profiles p where p.user_id=b.guest_id),'Black'),
 'guest_avatar',(select p.avatar_url from public.nardino_card_player_profiles p where p.user_id=b.guest_id),
 'room_id',b.room_id,'transferable',b.opponent_token is not null,
 'friend_targeted',b.opponent_token is not null and b.guest_id is not null and b.accepted_at is null,
 'opponent_token',case when b.host_id=me and b.accepted_at is null and b.ended_at is null and b.starts_at>now() then b.opponent_token end)
$function$;
CREATE OR REPLACE FUNCTION public.nardino_friendly_invitations(p_booking uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'host',nardino_internal.friendly_profile(b.host_id),
 'host_avatar',profile.avatar_url,'opponent_avatar',op.avatar_url,'server_time',statement_timestamp(),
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
-- Link recent historical acceptance notices only if timestamp, membership and role identify a single booking.
with candidates as (
 select n.id notice,b.id booking,'backgammon' game
 from public.nardino_account_notices n join nardino_internal.friendly_bookings b
 on abs(extract(epoch from (n.created_at-b.accepted_at)))<30
 where n.match_booking_id is null and n.created_at>now()-interval '14 days'
 and ((n.title='Backgammon · Invitation accepted / دعوت پذیرفته شد' and n.recipient_id=b.host_id and n.sender_id=b.opponent_id)
   or (n.title='Backgammon · Match confirmed / بازی تأیید شد' and n.recipient_id=b.opponent_id and n.sender_id=b.host_id))
 and strpos(n.message,to_char(b.starts_at at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC')>0
 union all
 select n.id,b.id,'chess'
 from public.nardino_account_notices n join nardino_internal.chess_private_bookings b
 on abs(extract(epoch from (n.created_at-b.accepted_at)))<30
 where n.match_booking_id is null and n.created_at>now()-interval '14 days'
 and ((n.title='Chess invitation accepted · دعوت شطرنج پذیرفته شد' and n.recipient_id=b.host_id and n.sender_id=b.guest_id)
   or (n.title='Chess invitation confirmed · دعوت شطرنج تأیید شد' and n.recipient_id=b.guest_id and n.sender_id=b.host_id))
), exact as (
 select notice,min(booking::text)::uuid booking,min(game) game from candidates group by notice having count(*)=1
)
update public.nardino_account_notices n set match_game=x.game,match_booking_id=x.booking from exact x where n.id=x.notice;
notify pgrst, 'reload schema';
