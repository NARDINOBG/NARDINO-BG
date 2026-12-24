-- Newly created Board Lab private invitations may opt out of automatic Iranian rolls.
-- Defaults preserve behavior for all existing matches and v1/legacy callers.
set local lock_timeout='5s';
alter table nardino_internal.friendly_bookings
 add column if not exists iranian_auto_roll_optional boolean not null default false;
alter table public.nardino_lobby_rooms
 add column if not exists iranian_auto_roll_optional boolean not null default false;

CREATE OR REPLACE FUNCTION nardino_internal.friendly_book_link_v2(p_viewers bigint[], p_start timestamp with time zone, p_length text, p_style text, p_doubling boolean, p_auto_roll boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); booking uuid; invitees uuid[];
begin
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege; end if;
 if p_start is null or p_start<=clock_timestamp() or p_start>clock_timestamp()+interval '90 days' then
  raise exception 'Choose a future start within 90 days'; end if;
 if coalesce(cardinality(p_viewers),0)>10 then raise exception 'Invite at most ten spectators'; end if;
 select array_agg(user_id) into invitees from public.nardino_card_player_profiles
 where player_id=any(coalesce(p_viewers,'{}')) and user_id<>me and nardino_internal.friendly_profile(user_id) is not null;
 if coalesce(cardinality(invitees),0)<>coalesce(cardinality(p_viewers),0) then raise exception 'Choose distinct eligible spectators'; end if;
 insert into nardino_internal.friendly_bookings(
  host_id,opponent_id,opponent_link_enabled,starts_at,match_length,board_style,doubling_enabled,demo_amount,auto_roll,iranian_auto_roll_optional)
 values(me,null,true,p_start,p_length,p_style,p_style='modern' and coalesce(p_doubling,false),0,coalesce(p_auto_roll,false),p_style='traditional')
 returning id into booking;
 insert into nardino_internal.friendly_viewers(booking_id,user_id) select booking,x from unnest(invitees) x;
 return booking;
end $function$;
CREATE OR REPLACE FUNCTION nardino_internal.friendly_launch(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare b nardino_internal.friendly_bookings; live uuid;
begin
 select * into strict b from nardino_internal.friendly_bookings where id=p_id for update;
 if b.room_id is not null then return b.room_id; end if;
 if b.accepted_at is null or b.host_checked_in_at is null or b.opponent_checked_in_at is null
    or clock_timestamp()<b.starts_at then return null; end if;
 insert into public.nardino_lobby_rooms(host_id,host_name,guest_id,guest_name,status,board_style,match_length,doubling_enabled,expires_at,friendly_private,friendly_amount,auto_roll,iranian_auto_roll_optional)
 values(b.host_id,nardino_internal.friendly_profile(b.host_id),b.opponent_id,nardino_internal.friendly_profile(b.opponent_id),
 'active',b.board_style,b.match_length,b.doubling_enabled,b.starts_at+interval '12 hours',true,b.demo_amount,b.auto_roll,b.iranian_auto_roll_optional)
 returning id into live;
 update nardino_internal.friendly_bookings set room_id=live where id=p_id;
 return live;
end $function$;
CREATE OR REPLACE FUNCTION public.nardino_friendly_book_link_v2(p_viewers bigint[], p_start timestamp with time zone, p_length text, p_style text, p_doubling boolean, p_auto_roll boolean)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select nardino_internal.friendly_book_link_v2(p_viewers,p_start,p_length,p_style,p_doubling,p_auto_roll)
$function$;

revoke all on function nardino_internal.friendly_book_link_v2(bigint[], timestamp with time zone, text, text, boolean, boolean) from public, anon;
revoke all on function public.nardino_friendly_book_link_v2(bigint[], timestamp with time zone, text, text, boolean, boolean) from public, anon;
grant execute on function nardino_internal.friendly_book_link_v2(bigint[], timestamp with time zone, text, text, boolean, boolean) to authenticated;
grant execute on function public.nardino_friendly_book_link_v2(bigint[], timestamp with time zone, text, text, boolean, boolean) to authenticated;
