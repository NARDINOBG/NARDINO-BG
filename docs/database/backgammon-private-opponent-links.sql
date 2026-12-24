-- Standalone migration atop the production V315 private-booking schema.
-- No V316 migration, no new outbound messaging, and no public/backgammon gameplay changes.
begin;

alter table nardino_internal.friendly_bookings
 add column opponent_link_enabled boolean not null default false,
 alter column opponent_id drop not null,
 add constraint friendly_link_slot_only check (
  (opponent_id is not null or opponent_link_enabled)
  and (not opponent_link_enabled or demo_amount=0)
  and (opponent_id is not null or (accepted_at is null and opponent_checked_in_at is null and room_id is null))
 );
create table nardino_internal.friendly_opponent_links (
 booking_id uuid primary key references nardino_internal.friendly_bookings(id) on delete cascade,
 token uuid not null unique default gen_random_uuid()
);
alter table nardino_internal.friendly_opponent_links enable row level security;
revoke all on nardino_internal.friendly_opponent_links from public,anon,authenticated;

create or replace function nardino_internal.friendly_require_booked_friend()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and (old.host_id,old.opponent_id) is not distinct from (new.host_id,new.opponent_id) then return new; end if;
 if new.opponent_link_enabled and new.demo_amount=0
  and (new.opponent_id is null or (new.opponent_id is distinct from new.host_id
       and nardino_internal.friendly_profile(new.opponent_id) is not null)) then return new; end if;
 if not exists(select 1 from public.nardino_friend_requests f where f.status='accepted'
  and ((f.sender_id=new.host_id and f.recipient_id=new.opponent_id)
    or (f.recipient_id=new.host_id and f.sender_id=new.opponent_id))) then
  raise exception 'NARDINO_OPPONENT_NOT_FRIEND';
 end if;
 return new;
end $$;

-- Existing check-in compared against a non-null seat. Keep the same window, but make
-- the authorization comparison null-safe for a host who has not assigned the seat.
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

-- A viewer may preview the board, but cannot accept or launch an invitation.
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
  if auth.uid() is distinct from b.opponent_id or clock_timestamp()>=b.starts_at then raise insufficient_privilege; end if;
  update nardino_internal.friendly_bookings set accepted_at=coalesce(accepted_at,clock_timestamp()) where id=p_booking;
 end if;
 return nardino_internal.friendly_launch(p_booking);
end $function$;

create function nardino_internal.friendly_book_link_v1(
 p_viewers bigint[],p_start timestamptz,p_length text,p_style text,p_doubling boolean,p_auto_roll boolean)
returns uuid language plpgsql security definer set search_path='' as $$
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
  host_id,opponent_id,opponent_link_enabled,starts_at,match_length,board_style,doubling_enabled,demo_amount,auto_roll)
 values(me,null,true,p_start,p_length,p_style,p_style='modern' and coalesce(p_doubling,false),0,p_style='modern' and coalesce(p_auto_roll,false))
 returning id into booking;
 insert into nardino_internal.friendly_viewers(booking_id,user_id) select booking,x from unnest(invitees) x;
 return booking;
end $$;

create function nardino_internal.friendly_make_opponent_link_v1(p_booking uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; result uuid;
begin
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege; end if;
 select * into b from nardino_internal.friendly_bookings
 where id=p_booking and host_id=me and demo_amount=0 for update;
 if not found or b.starts_at<=clock_timestamp() or b.room_id is not null
  or b.accepted_at is not null or b.opponent_checked_in_at is not null then return null; end if;
 update nardino_internal.friendly_bookings set opponent_link_enabled=true where id=b.id and not opponent_link_enabled;
 insert into nardino_internal.friendly_opponent_links(booking_id) values(b.id)
 on conflict(booking_id) do update set booking_id=excluded.booking_id returning token into result;
 return result;
end $$;

create function nardino_internal.friendly_opponent_link_v1(p_token uuid,p_accept boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; title text;
begin
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege; end if;
 select bookings.* into b from nardino_internal.friendly_opponent_links link
 join nardino_internal.friendly_bookings bookings on bookings.id=link.booking_id
 where link.token=p_token and bookings.demo_amount=0 and bookings.opponent_link_enabled for update of bookings;
 if not found then return jsonb_build_object('status','unavailable'); end if;
 if b.accepted_at is not null and b.opponent_id=me then
  return jsonb_build_object('status','accepted','booking',b.id);
 end if;
 if me=b.host_id then return jsonb_build_object('status','host'); end if;
 if b.starts_at<=clock_timestamp() or b.room_id is not null
  or b.accepted_at is not null or b.opponent_checked_in_at is not null then
  return jsonb_build_object('status','unavailable'); end if;
 title:=nardino_internal.friendly_profile(b.host_id);
 if p_accept is not true then
  return jsonb_build_object('status','available','host',title,'starts_at',b.starts_at,
   'style',b.board_style,'length',b.match_length);
 end if;
 -- The booking lock also serializes legacy direct-friend acceptance. Transfer the
 -- seat and accept in the same statement; no spectators are given player access.
 delete from nardino_internal.friendly_viewers where booking_id=b.id and user_id=me;
 update nardino_internal.friendly_bookings set opponent_id=me,accepted_at=clock_timestamp()
 where id=b.id;
 return jsonb_build_object('status','accepted','booking',b.id);
end $$;

create function public.nardino_friendly_book_link_v1(
 p_viewers bigint[],p_start timestamptz,p_length text,p_style text,p_doubling boolean,p_auto_roll boolean)
returns uuid language sql security invoker set search_path='' as $$
 select nardino_internal.friendly_book_link_v1(p_viewers,p_start,p_length,p_style,p_doubling,p_auto_roll)
$$;
create function public.nardino_friendly_make_opponent_link_v1(p_booking uuid)
returns uuid language sql security invoker set search_path='' as $$select nardino_internal.friendly_make_opponent_link_v1(p_booking)$$;
create function public.nardino_friendly_opponent_link_v1(p_token uuid,p_accept boolean)
returns jsonb language sql security invoker set search_path='' as $$select nardino_internal.friendly_opponent_link_v1(p_token,p_accept)$$;
revoke all on function
 nardino_internal.friendly_book_link_v1(bigint[],timestamptz,text,text,boolean,boolean),
 nardino_internal.friendly_make_opponent_link_v1(uuid),nardino_internal.friendly_opponent_link_v1(uuid,boolean),
 public.nardino_friendly_book_link_v1(bigint[],timestamptz,text,text,boolean,boolean),
 public.nardino_friendly_make_opponent_link_v1(uuid),public.nardino_friendly_opponent_link_v1(uuid,boolean)
 from public,anon,authenticated;
grant execute on function
 nardino_internal.friendly_book_link_v1(bigint[],timestamptz,text,text,boolean,boolean),
 nardino_internal.friendly_make_opponent_link_v1(uuid),nardino_internal.friendly_opponent_link_v1(uuid,boolean),
 public.nardino_friendly_book_link_v1(bigint[],timestamptz,text,text,boolean,boolean),
 public.nardino_friendly_make_opponent_link_v1(uuid),public.nardino_friendly_opponent_link_v1(uuid,boolean)
 to authenticated;
commit;
