-- Public chess request/response gates seating the black player behind the host's consent.
-- Requires chess-public-expiry.sql. Private bookings and old private room joins are unchanged.
create table nardino_internal.chess_public_requests (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.nardino_chess_rooms(id) on delete cascade,
 requester_id uuid not null references auth.users(id) on delete cascade,
 offer_deadline timestamptz not null,
 requested_at timestamptz not null,
 expires_at timestamptz not null,
 state text not null default 'pending' check (state in ('pending','accepted','declined','expired')),
 answered_at timestamptz,
 unique (room_id,requester_id,offer_deadline),
 check (requested_at < expires_at and expires_at <= offer_deadline),
 check ((state='pending')=(answered_at is null))
);
alter table nardino_internal.chess_public_requests enable row level security;
revoke all on nardino_internal.chess_public_requests from public,anon,authenticated;
create unique index chess_public_one_pending_request_per_room on nardino_internal.chess_public_requests(room_id) where state='pending';
create index chess_public_requests_requester_time on nardino_internal.chess_public_requests(requester_id,requested_at desc);

-- Cache-old clients cannot bypass host consent by invoking the former direct join RPC.
create or replace function nardino_internal.nardino_chess_join(room_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.nardino_chess_rooms; t timestamptz; me uuid:=auth.uid();
begin
 if me is null or not nardino_internal.confirmed_card_email() then return false;end if;
 select * into r from public.nardino_chess_rooms where id=room_id for update;
 if not found then return false;end if;
 if me=r.white_id or me=r.black_id then return true;end if;
 if r.is_public or r.black_id is not null or r.game_status<>'waiting' then return false;end if;
 t:=clock_timestamp();
 update public.nardino_chess_rooms set black_id=me,game_status='playing',white_seen_at=t,black_seen_at=t,
  clock_turn='w',clock_started_at=case when base_minutes>0 then t else null end,updated_at=t where id=room_id;
 return found;
end $$;

create function nardino_internal.chess_public_request(p_room uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz; deadline timestamptz; r public.nardino_chess_rooms;
 q nardino_internal.chess_public_requests;
begin
 if me is null or not nardino_internal.confirmed_card_email() then return false;end if;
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
 select * into q from nardino_internal.chess_public_requests where room_id=r.id and state='pending';
 if found then return q.requester_id=me;end if;
 -- A refusal/timeout may not be immediately spammed again against this same offer.
 insert into nardino_internal.chess_public_requests(room_id,requester_id,offer_deadline,requested_at,expires_at)
  values(r.id,me,deadline,t,least(deadline,t+interval '15 seconds'))
  on conflict(room_id,requester_id,offer_deadline) do nothing;
 return found;
end $$;

create function nardino_internal.chess_public_respond(p_room uuid,p_accept boolean,p_request uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz; r public.nardino_chess_rooms; q nardino_internal.chess_public_requests;
begin
 if me is null or p_accept is null or p_request is null or not nardino_internal.confirmed_card_email() then return false;end if;
 select * into r from public.nardino_chess_rooms x where x.id=p_room and x.white_id=me for update;
 if not found or not r.is_public then return false;end if;
 select * into q from nardino_internal.chess_public_requests x where x.id=p_request and x.room_id=r.id for update;
 if not found then return false;end if;
 if q.state='accepted' then return p_accept and r.black_id=q.requester_id;end if;
 if q.state='declined' then return not p_accept;end if;
 if q.state<>'pending' or r.game_status<>'waiting' or r.black_id is not null or r.moves<>'[]'::jsonb then return false;end if;

 if p_accept then
  -- Serialize across two different offers sharing either prospective participant.
  -- Canonical UUID order prevents lock-order inversion when the same two players are swapping host/requester roles.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(me,q.requester_id)::text,713119));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(me,q.requester_id)::text,713119));
 end if;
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
 return true;
end $$;

create function public.nardino_chess_public_request(p_room uuid) returns boolean
language sql security invoker set search_path='' as $$select nardino_internal.chess_public_request(p_room)$$;
create function public.nardino_chess_public_respond(p_room uuid,p_accept boolean,p_request uuid) returns boolean
language sql security invoker set search_path='' as $$select nardino_internal.chess_public_respond(p_room,p_accept,p_request)$$;
revoke all on function nardino_internal.chess_public_request(uuid),nardino_internal.chess_public_respond(uuid,boolean,uuid),
 public.nardino_chess_public_request(uuid),public.nardino_chess_public_respond(uuid,boolean,uuid)
 from public,anon,authenticated;
grant execute on function nardino_internal.chess_public_request(uuid),nardino_internal.chess_public_respond(uuid,boolean,uuid),
 public.nardino_chess_public_request(uuid),public.nardino_chess_public_respond(uuid,boolean,uuid) to authenticated;

create or replace function nardino_internal.chess_public_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz:=statement_timestamp(); answer jsonb;
begin
 if not nardino_internal.confirmed_card_email() then raise insufficient_privilege;end if;
 with offers as (
   select x.*,nardino_internal.chess_offer_deadline(x) as expires_at,
    case when x.game_status='waiting' and x.black_id is null then
     case when nardino_internal.chess_offer_deadline(x)>t then 'waiting' else 'expired' end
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
     'base_minutes',o.base_minutes,'increment_seconds',o.increment_seconds,'game_status',o.status,'expires_at',o.expires_at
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
    select jsonb_agg(jsonb_build_object('room_id',q.room_id,'status',q.display_state,'expires_at',q.expires_at)
      order by q.requested_at desc)
    from (
     select distinct on (a.room_id) a.room_id,a.requested_at,a.expires_at,
       case when a.state='pending' and (a.expires_at<=t or r.game_status<>'waiting' or r.black_id is not null
          or a.offer_deadline is distinct from nardino_internal.chess_offer_deadline(r)) then 'expired'
        else a.state end as display_state
     from nardino_internal.chess_public_requests a join public.nardino_chess_rooms r on r.id=a.room_id
     where a.requester_id=me and r.is_public
       and coalesce(a.answered_at,a.expires_at)>t-interval '2 minutes'
     order by a.room_id,a.requested_at desc
    ) q
   ),'[]'::jsonb)
 );
end $$;
