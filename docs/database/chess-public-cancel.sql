-- Requires chess-public-requests.sql. Keeps chess match clocks, private flow and one-room quota.
begin;
-- Brief DDL lock; protect the existing request table while normalizing old states.
lock table nardino_internal.chess_public_requests in access exclusive mode;
alter table nardino_internal.chess_public_requests
 drop constraint chess_public_requests_state_check,
 drop constraint chess_public_requests_check,
 drop constraint chess_public_requests_room_id_requester_id_offer_deadline_key;
alter table nardino_internal.chess_public_requests
 add constraint chess_public_requests_state_check check(state in ('pending','accepted','declined','expired','canceled')),
 add constraint chess_public_requests_valid_window check(requested_at<expires_at and requested_at<offer_deadline);
-- Honor the existing anti-spam rule after refusal/timeout, but cancellation permits a new attempt.
create unique index chess_public_one_attempt_per_offer on nardino_internal.chess_public_requests(room_id,requester_id,offer_deadline) where state<>'canceled';
with ranked as (
 select id,row_number() over (partition by requester_id order by requested_at desc,id) as pos
 from nardino_internal.chess_public_requests where state='pending'
)
update nardino_internal.chess_public_requests q set state='canceled',answered_at=clock_timestamp()
 from ranked r where q.id=r.id and r.pos>1;
create unique index chess_public_one_outgoing_per_player on nardino_internal.chess_public_requests(requester_id) where state='pending';

create function nardino_internal.chess_request_holds_offer(r public.nardino_chess_rooms,t timestamptz)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from nardino_internal.chess_public_requests q
  where q.room_id=r.id and q.state='pending' and q.expires_at>t
    and q.offer_deadline=nardino_internal.chess_offer_deadline(r))
$$;
revoke all on function nardino_internal.chess_request_holds_offer(public.nardino_chess_rooms,timestamptz) from public,anon,authenticated;

-- All account-sensitive public request transitions lock in the same order.
-- Serialize only the short reservation/response writes, never the listing, clocks or play.
create or replace function nardino_internal.chess_public_request(p_room uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz; deadline timestamptz; r public.nardino_chess_rooms;
 q nardino_internal.chess_public_requests;
begin
 if me is null or not nardino_internal.confirmed_card_email() then return false;end if;
 perform pg_catalog.pg_advisory_xact_lock(713119,1);
 -- Room is always locked before considering a pending request for that room.
 select * into r from public.nardino_chess_rooms x where x.id=p_room for update;
 if not found or not r.is_public or r.game_status<>'waiting' or r.black_id is not null or me=r.white_id or r.moves<>'[]'::jsonb then return false;end if;
 t:=clock_timestamp();
 deadline:=nardino_internal.chess_offer_deadline(r);
 if deadline is null or deadline<=t then return false;end if;
 if exists(select 1 from public.nardino_chess_rooms x
  where x.is_public and me in (x.white_id,x.black_id) and nardino_internal.chess_public_live(x,t)) then return false;end if;
 update nardino_internal.chess_public_requests set state='expired',answered_at=expires_at
  where room_id=r.id and state='pending' and (expires_at<=t or offer_deadline is distinct from deadline);
 update nardino_internal.chess_public_requests a set state='expired',answered_at=least(a.expires_at,t)
  from public.nardino_chess_rooms b
  where a.requester_id=me and a.state='pending' and b.id=a.room_id
   and (a.expires_at<=t or b.game_status<>'waiting' or b.black_id is not null
    or a.offer_deadline is distinct from nardino_internal.chess_offer_deadline(b));
 select * into q from nardino_internal.chess_public_requests where room_id=r.id and state='pending';
 if found then return q.requester_id=me;end if;
 if exists(select 1 from nardino_internal.chess_public_requests where requester_id=me and state='pending') then return false;end if;
 -- A refusal/timeout may not be immediately spammed again against this same offer.
 insert into nardino_internal.chess_public_requests(room_id,requester_id,offer_deadline,requested_at,expires_at)
  values(r.id,me,deadline,t,t+interval '15 seconds')
  on conflict do nothing;
 return found;
end $$;

create or replace function nardino_internal.chess_public_respond(p_room uuid,p_accept boolean,p_request uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz; r public.nardino_chess_rooms; q nardino_internal.chess_public_requests;
begin
 if me is null or p_accept is null or p_request is null or not nardino_internal.confirmed_card_email() then return false;end if;
 perform pg_catalog.pg_advisory_xact_lock(713119,1);
 select * into r from public.nardino_chess_rooms x where x.id=p_room and x.white_id=me for update;
 if not found or not r.is_public then return false;end if;
 select * into q from nardino_internal.chess_public_requests x where x.id=p_request and x.room_id=r.id for update;
 if not found then return false;end if;
 if q.state='accepted' then return p_accept and r.black_id=q.requester_id;end if;
 if q.state='declined' then return not p_accept;end if;
 if q.state<>'pending' or r.game_status<>'waiting' or r.black_id is not null or r.moves<>'[]'::jsonb then return false;end if;

 t:=clock_timestamp();
 if q.expires_at<=t or q.offer_deadline is distinct from nardino_internal.chess_offer_deadline(r) then
  update nardino_internal.chess_public_requests set state='expired',answered_at=least(q.expires_at,t) where id=q.id;
  return false;
 end if;
 if not p_accept then
  update nardino_internal.chess_public_requests set state='declined',answered_at=t where id=q.id;
  return true;
 end if;
 if exists(select 1 from public.nardino_chess_rooms x where x.is_public and
  (me in (x.white_id,x.black_id) or q.requester_id in (x.white_id,x.black_id)) and nardino_internal.chess_public_live(x,t)) then
  update nardino_internal.chess_public_requests set state='expired',answered_at=t where id=q.id;
  return false;
 end if;
 update public.nardino_chess_rooms set black_id=q.requester_id,game_status='playing',white_seen_at=t,black_seen_at=t,clock_turn='w',
  clock_started_at=case when base_minutes>0 then t else null end, updated_at=t where id=r.id;
 update nardino_internal.chess_public_requests set state='accepted',answered_at=t where id=q.id;
 -- A participant who joined this game cannot keep another outbound request.
 update nardino_internal.chess_public_requests set state='canceled',answered_at=t
  where requester_id in (me,q.requester_id) and state='pending';
 return true;
end $$;

create function nardino_internal.chess_public_cancel(p_room uuid,p_request uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz; r public.nardino_chess_rooms;
 q nardino_internal.chess_public_requests;
begin
 if me is null or p_request is null or not nardino_internal.confirmed_card_email() then return false;end if;
 perform pg_catalog.pg_advisory_xact_lock(713119,1);
 select * into r from public.nardino_chess_rooms x where x.id=p_room for update;
 if not found or not r.is_public then return false;end if;
 select * into q from nardino_internal.chess_public_requests x
  where x.id=p_request and x.room_id=r.id and x.requester_id=me for update;
 if not found then return false;end if;
 if q.state<>'pending' or r.game_status<>'waiting' or r.black_id is not null then return false;end if;
 t:=clock_timestamp();
 if q.expires_at<=t or q.offer_deadline is distinct from nardino_internal.chess_offer_deadline(r) then
  update nardino_internal.chess_public_requests set state='expired',answered_at=least(q.expires_at,t) where id=q.id;
  return false;
 end if;
 update nardino_internal.chess_public_requests set state='canceled',answered_at=t where id=q.id;
 return found;
end $$;
create function public.nardino_chess_public_cancel(p_room uuid,p_request uuid) returns boolean
language sql security invoker set search_path='' as $$select nardino_internal.chess_public_cancel(p_room,p_request)$$;
revoke all on function nardino_internal.chess_public_cancel(uuid,uuid),public.nardino_chess_public_cancel(uuid,uuid) from public,anon,authenticated;
grant execute on function nardino_internal.chess_public_cancel(uuid,uuid),public.nardino_chess_public_cancel(uuid,uuid) to authenticated;

create or replace function nardino_internal.chess_public_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz:=statement_timestamp(); answer jsonb;
begin
 if not nardino_internal.confirmed_card_email() then raise insufficient_privilege;end if;
 with offers as (
   select x.*,nardino_internal.chess_offer_deadline(x) as expires_at,
    (select max(q.expires_at) from nardino_internal.chess_public_requests q
      where x.game_status='waiting' and x.black_id is null and q.room_id=x.id and q.state='pending'
       and q.expires_at>t and q.offer_deadline=nardino_internal.chess_offer_deadline(x)) as pending_until,
    case when x.game_status='waiting' and x.black_id is null then
     case when nardino_internal.chess_offer_deadline(x)>t or nardino_internal.chess_request_holds_offer(x,t) then 'waiting' else 'expired' end
    when nardino_internal.chess_public_live(x,t) then 'playing' end as status
   from public.nardino_chess_rooms x
   where x.is_public and (x.white_id=me or x.black_id=me or x.updated_at>t-interval '2 days')
 ), ranked as (
   select o.*,case when o.status='expired' then 'expired' when me in (o.white_id,o.black_id) then 'mine' else 'other' end as bucket
   from offers o where (o.status in ('waiting','playing') or (o.status='expired' and o.white_id=me))
 ), limited as (
   select ranked.*,row_number() over(partition by bucket order by updated_at desc,id) as pos from ranked
 ), views as (
   select o.bucket,o.pos,jsonb_build_object(
     'id',o.id,'room_name',o.room_name,'white_id',o.white_id,'black_id',o.black_id,
     'host_name',coalesce(p.username,o.room_name),'avatar_url',p.avatar_url,
     'base_minutes',o.base_minutes,'increment_seconds',o.increment_seconds,'game_status',o.status,'expires_at',o.expires_at,'request_pending_until',o.pending_until
   ) as row_data
   from limited o left join public.nardino_card_player_profiles p on p.user_id=o.white_id where o.pos<=100
 )
 select jsonb_build_object('server_time',t,
  'mine',coalesce(jsonb_agg(row_data order by pos) filter(where bucket='mine'),'[]'::jsonb),
  'other',coalesce(jsonb_agg(row_data order by pos) filter(where bucket='other'),'[]'::jsonb),
  'expired',coalesce(jsonb_agg(row_data order by pos) filter(where bucket='expired'),'[]'::jsonb)) into answer
 from views;
 return answer||jsonb_build_object(
  'incoming',coalesce((
    select jsonb_agg(jsonb_build_object('request_id',q.id,'room_id',q.room_id,
      'requester_name',coalesce(p.username,'Player'),'expires_at',q.expires_at)
      order by q.requested_at desc)
    from nardino_internal.chess_public_requests q join public.nardino_chess_rooms r on r.id=q.room_id
    left join public.nardino_card_player_profiles p on p.user_id=q.requester_id
    where r.white_id=me and r.is_public and r.game_status='waiting' and r.black_id is null
      and q.state='pending' and q.expires_at>t and q.offer_deadline=nardino_internal.chess_offer_deadline(r)
   ),'[]'::jsonb),
  'outgoing',coalesce((
    select jsonb_agg(jsonb_build_object('request_id',q.id,'room_id',q.room_id,'status',q.display_state,'offer_deadline',q.offer_deadline,'expires_at',q.expires_at)
      order by q.requested_at desc)
    from (
     select distinct on (a.room_id) a.id,a.room_id,a.requested_at,a.expires_at,a.offer_deadline,
       case when a.state='pending' and (a.expires_at<=t or r.game_status<>'waiting' or r.black_id is not null
          or a.offer_deadline is distinct from nardino_internal.chess_offer_deadline(r)) then 'expired'
        else a.state end as display_state
     from nardino_internal.chess_public_requests a join public.nardino_chess_rooms r on r.id=a.room_id
     where a.requester_id=me and r.is_public
       and coalesce(a.answered_at,a.expires_at)>t-interval '2 minutes'
     order by a.room_id,a.requested_at desc,a.id desc
    ) q
   ),'[]'::jsonb)
 );
end $$;
create or replace function nardino_internal.chess_one_public_offer() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.is_public and new.game_status='waiting' and new.black_id is null then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.white_id::text,713117));
  if exists(select 1 from public.nardino_chess_rooms r where r.white_id=new.white_id
    and r.is_public and r.game_status='waiting' and r.black_id is null
    and (nardino_internal.chess_offer_deadline(r)>clock_timestamp() or nardino_internal.chess_request_holds_offer(r,clock_timestamp()))) then
   raise exception 'NARDINO_CHESS_PUBLIC_LIMIT' using errcode='23505';
  end if;
  new.offer_expires_at=clock_timestamp()+interval '5 minutes';
 end if;
 return new;
end $$;

create or replace function nardino_internal.chess_public_change(p_room uuid,p_name text,p_minutes integer,p_increment integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare r public.nardino_chess_rooms;
begin
 if not nardino_internal.confirmed_card_email() then return false;end if;
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 60 or p_minutes is null or p_minutes not between 0 and 1440
   or p_increment is null or p_increment not between 0 and 600 or (p_minutes=0 and p_increment<>0) then
  raise exception 'Invalid room settings' using errcode='22023';
 end if;
 select * into r from public.nardino_chess_rooms x where x.id=p_room and x.white_id=auth.uid()
   and x.is_public and x.game_status='waiting' and x.black_id is null and x.moves='[]'::jsonb for update;
 if not found or nardino_internal.chess_offer_deadline(r)<=clock_timestamp()
  or nardino_internal.chess_request_holds_offer(r,clock_timestamp()) then return false;end if;
 update public.nardino_chess_rooms set room_name=btrim(p_name),base_minutes=p_minutes,increment_seconds=p_increment,
  white_ms=p_minutes::bigint*60000,black_ms=p_minutes::bigint*60000,
  offer_expires_at=nardino_internal.chess_offer_deadline(r),updated_at=clock_timestamp()
 where id=r.id;
 return found;
end $$;
create or replace function nardino_internal.chess_public_relist(p_room uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz; r public.nardino_chess_rooms;
begin
 if not nardino_internal.confirmed_card_email() then return false;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text,713117));
 select * into r from public.nardino_chess_rooms x where x.id=p_room and x.white_id=me
  and x.is_public and x.black_id is null and x.game_status='waiting' and x.moves='[]'::jsonb for update;
 if not found then return false;end if;
 t:=clock_timestamp();if nardino_internal.chess_offer_deadline(r)>t or nardino_internal.chess_request_holds_offer(r,t) then return false;end if;
 if exists(select 1 from public.nardino_chess_rooms x where x.white_id=me and x.id<>r.id
   and x.is_public and x.black_id is null and x.game_status='waiting' and (nardino_internal.chess_offer_deadline(x)>t or nardino_internal.chess_request_holds_offer(x,t)))
   then raise exception 'NARDINO_CHESS_PUBLIC_LIMIT' using errcode='23505';end if;
 update public.nardino_chess_rooms set offer_expires_at=t+interval '5 minutes',updated_at=t,white_seen_at=t where id=r.id;
 return found;
end $$;
create or replace function nardino_internal.chess_delete_waiting(p_room uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.nardino_chess_rooms;
begin
 if not nardino_internal.confirmed_card_email() then return false;end if;
 select * into r from public.nardino_chess_rooms x where x.id=p_room and x.white_id=auth.uid()
  and x.black_id is null and x.game_status='waiting' and x.moves='[]'::jsonb for update;
 if not found then return false;end if;
 if r.is_public and nardino_internal.chess_request_holds_offer(r,clock_timestamp()) then return false;end if;
 delete from public.nardino_chess_rooms where id=r.id;
 return found;
end $$;

commit;
