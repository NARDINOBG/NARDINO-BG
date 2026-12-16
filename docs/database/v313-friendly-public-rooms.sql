-- Nardino browser friendly lobby: distinct public offers, edits, and atomic closure on accept.
-- Apply as one migration via Supabase. No historical rows are rewritten by the migration.

create or replace function nardino_internal.friendly_check_room_slots(p_host uuid)
returns void language plpgsql set search_path to '' as $function$
begin
 if (
  select count(*) from public.nardino_lobby_rooms
  where host_id=p_host and not friendly_private and not app_friendly
   and tournament_match_id is null and last_result is null
   and status in ('waiting','requested') and waiting_paused_at is null
   and expires_at>clock_timestamp()
 )>=3 then
  raise exception 'NARDINO_PUBLIC_ROOM_LIMIT';
 end if;
end $function$;

create or replace function nardino_internal.friendly_check_distinct_room(
 p_host uuid, p_exclude uuid, p_length text, p_style text, p_doubling boolean, p_amount integer, p_auto_roll boolean
) returns void language plpgsql set search_path to '' as $function$
begin
 if exists(
  select 1 from public.nardino_lobby_rooms r
  where r.host_id=p_host and r.id is distinct from p_exclude
   and not r.friendly_private and not r.app_friendly
   and r.tournament_match_id is null and r.last_result is null
   and r.status in ('waiting','requested') and r.waiting_paused_at is null
   and r.expires_at>clock_timestamp()
   -- The match target is the first part of the stored length (e.g. 5:9).
   and split_part(r.match_length,':',1)=split_part(p_length,':',1)
   and r.board_style=p_style and r.friendly_amount=p_amount
   and (r.board_style='modern' and coalesce(r.doubling_enabled,false))=(p_style='modern' and coalesce(p_doubling,false))
   and (r.board_style='modern' and coalesce(r.auto_roll,false))=(p_style='modern' and coalesce(p_auto_roll,false))
 ) then
  raise exception 'NARDINO_PUBLIC_ROOM_DUPLICATE';
 end if;
end $function$;
revoke all on function nardino_internal.friendly_check_distinct_room(uuid,uuid,text,text,boolean,integer,boolean) from public, anon, authenticated;

create or replace function nardino_internal.friendly_guard_new_room()
returns trigger language plpgsql security definer set search_path to '' as $function$
begin
 if not new.friendly_private and not new.app_friendly and new.tournament_match_id is null and new.status='waiting' then
  perform nardino_internal.friendly_lock_players(new.host_id);
  if nardino_internal.online_match(new.host_id) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
  perform nardino_internal.friendly_check_room_slots(new.host_id);
  perform nardino_internal.friendly_check_distinct_room(
   new.host_id,null,new.match_length,new.board_style,new.doubling_enabled,new.friendly_amount,new.auto_roll);
 end if;
 return new;
end $function$;

create or replace function public.nardino_friendly_edit_v313(
 p_room uuid, p_length text, p_style text, p_doubling boolean, p_amount integer, p_auto_roll boolean
) returns uuid language plpgsql security definer set search_path to '' as $function$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms;
begin
 if me is null or nardino_internal.friendly_profile(me) is null then
  raise exception 'A verified player profile is required';
 end if;
 if p_length is null or p_length not in ('1:1','3:5','5:9','9:11','11:11')
    or p_style is null or p_style not in ('traditional','modern') then
  raise exception 'Choose the match length and board style';
 end if;
 if p_amount is null or (p_amount<>1 and (p_amount<0 or mod(p_amount,5)<>0)) then
  raise exception 'Choose a valid demo amount';
 end if;
 perform nardino_internal.friendly_lock_players(me);
 if nardino_internal.online_match(me) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
 select * into r from public.nardino_lobby_rooms
 where id=p_room and host_id=me and not friendly_private and not app_friendly
   and tournament_match_id is null and last_result is null
   and status='waiting' and pending_guest_id is null and guest_id is null
   and waiting_paused_at is null and expires_at>clock_timestamp()
 for update;
 if not found then raise exception 'NARDINO_PUBLIC_ROOM_NOT_EDITABLE'; end if;
 perform nardino_internal.friendly_check_distinct_room(me,r.id,p_length,p_style,p_doubling,p_amount,p_auto_roll);
 update public.nardino_lobby_rooms
 set match_length=p_length,board_style=p_style,
     doubling_enabled=p_style='modern' and coalesce(p_doubling,false),
     auto_roll=p_style='modern' and coalesce(p_auto_roll,false),
     friendly_amount=p_amount
 where id=r.id;
 -- Editing keeps the same room, waiting deadline and anti-abuse counters.
 return r.id;
end $function$;
revoke all on function public.nardino_friendly_edit_v313(uuid,text,text,boolean,integer,boolean) from public, anon, authenticated;
grant execute on function public.nardino_friendly_edit_v313(uuid,text,text,boolean,integer,boolean) to authenticated;

create or replace function public.nardino_friendly_repost(p_room uuid)
returns void language plpgsql security definer set search_path to '' as $function$
declare me uuid:=auth.uid(); username text:=nardino_internal.friendly_profile(me); r public.nardino_lobby_rooms; suspended boolean;
begin
 if username is null then raise exception 'A verified player profile is required'; end if;
 perform nardino_internal.friendly_lock_players(me);
 if nardino_internal.online_match(me) is not null then raise exception 'NARDINO_ONLINE_MATCH_ACTIVE'; end if;
 select * into r
 from public.nardino_lobby_rooms
 where id=p_room and host_id=me and not friendly_private and tournament_match_id is null and not app_friendly
   and last_result is null and status in ('waiting','requested')
   and (waiting_paused_at is not null or (expires_at<=clock_timestamp() and friendly_reposts<3))
 for update;
 if not found then raise exception 'This room cannot be republished'; end if;
 suspended:=r.waiting_paused_at is not null;
 perform nardino_internal.friendly_check_room_slots(me);
 perform nardino_internal.friendly_check_distinct_room(
  me,r.id,r.match_length,r.board_style,r.doubling_enabled,r.friendly_amount,r.auto_roll);
 update public.nardino_lobby_rooms
 set created_at=clock_timestamp(),expires_at=clock_timestamp()+interval '3 minutes',
     friendly_reposts=friendly_reposts+case when suspended then 0 else 1 end,
     status='waiting',guest_id=null,guest_name=null,pending_guest_id=null,requested_at=null,
     waiting_paused_at=null,waiting_paused_by=null,waiting_paused_ms=0,host_name=username
 where id=r.id;
end $function$;

-- Replace the implementation of the existing AFTER UPDATE OF status trigger.
-- The acceptance path holds the same ordered player locks as create/edit/repost.
create or replace function nardino_internal.backgammon_pause_guest_room()
returns trigger language plpgsql security definer set search_path to '' as $function$
begin
 if new.status='active' and old.status='requested' and new.guest_id is not null then
  if not new.app_friendly and not new.friendly_private and new.tournament_match_id is null then
   with closed as (
    delete from public.nardino_lobby_rooms r
    where r.id<>new.id and r.status in ('waiting','requested')
     and not r.friendly_private and not r.app_friendly and r.tournament_match_id is null
     and r.host_id in (new.host_id,new.guest_id)
     and r.guest_id is null and r.last_result is null
     and (r.waiting_paused_at is not null or r.expires_at>statement_timestamp())
     and not exists(select 1 from public.nardino_live_matches lm where lm.room_id=r.id)
     and not exists(select 1 from public.nardino_match_results mr where mr.room_id=r.id)
    returning r.id,r.pending_guest_id,r.requested_at
   )
   insert into nardino_internal.backgammon_join_outcomes(room_id,requester,requested_at,accepted)
   select id,pending_guest_id,requested_at,false from closed
   where pending_guest_id is not null and requested_at is not null
   on conflict(room_id,requester) do update set requested_at=excluded.requested_at,accepted=false;
  end if;
  -- Preserve the deployed native-client pause/resume and cross-mode behavior.
  update public.nardino_lobby_rooms
  set waiting_paused_at=statement_timestamp(),waiting_paused_by=new.id,
      status='waiting',pending_guest_id=null,guest_name=null,requested_at=null
  where id<>new.id and status in ('waiting','requested') and waiting_paused_at is null
    and expires_at>statement_timestamp() and not friendly_private and tournament_match_id is null
    and (host_id=new.guest_id or (host_id=new.host_id and not app_friendly))
    and (new.app_friendly or new.friendly_private or new.tournament_match_id is not null or app_friendly);
 end if;
 return null;
end $function$;

-- Both current and legacy booking endpoints must require a confirmed friend.
-- A later unfriend does not invalidate an already scheduled match.
create or replace function nardino_internal.friendly_require_booked_friend()
returns trigger language plpgsql security definer set search_path to '' as $function$
begin
 if tg_op='UPDATE' and (old.host_id,old.opponent_id) is not distinct from (new.host_id,new.opponent_id) then return new; end if;
 if not exists(
  select 1 from public.nardino_friend_requests f where f.status='accepted'
   and ((f.sender_id=new.host_id and f.recipient_id=new.opponent_id)
     or (f.recipient_id=new.host_id and f.sender_id=new.opponent_id))
 ) then raise exception 'NARDINO_OPPONENT_NOT_FRIEND'; end if;
 return new;
end $function$;
revoke all on function nardino_internal.friendly_require_booked_friend() from public, anon, authenticated;
drop trigger if exists nardino_booking_friend_guard on nardino_internal.friendly_bookings;
create trigger nardino_booking_friend_guard
before insert or update of host_id,opponent_id on nardino_internal.friendly_bookings
for each row execute function nardino_internal.friendly_require_booked_friend();
-- Optional additive endpoint for consistent public offer details across Join and View.
-- Retain the existing source function and its visibility semantics for older clients.
create or replace function public.nardino_backgammon_games_in_progress_v313()
returns table(id uuid,host_name text,guest_name text,board_style text,match_length text,
              public_web boolean,doubling_enabled boolean,auto_roll boolean,friendly_amount integer)
language sql stable security definer set search_path to '' as $function$
 select p.id,p.host_name,p.guest_name,p.board_style,p.match_length,
  coalesce(not r.app_friendly and not r.friendly_private and r.tournament_match_id is null,false),
  case when r.id is not null then r.board_style='modern' and coalesce(r.doubling_enabled,false) end,
  case when r.id is not null then r.board_style='traditional' or coalesce(r.auto_roll,false) end,
  r.friendly_amount
 from public.nardino_backgammon_games_in_progress() p
 left join public.nardino_lobby_rooms r on r.id=p.id and not r.friendly_private and r.status='active'
 where auth.uid() is not null;
$function$;
revoke all on function public.nardino_backgammon_games_in_progress_v313() from public, anon, authenticated;
grant execute on function public.nardino_backgammon_games_in_progress_v313() to authenticated;
