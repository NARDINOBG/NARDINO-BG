-- A public chess room is still the same offer when re-listed. No rooms are deleted.
alter table public.nardino_chess_rooms add column offer_expires_at timestamptz;
create index chess_open_public_by_owner on public.nardino_chess_rooms(white_id)
 where is_public and game_status='waiting' and black_id is null;

create function nardino_internal.chess_offer_deadline(r public.nardino_chess_rooms) returns timestamptz
language sql stable set search_path='' as $$
 select coalesce(r.offer_expires_at,r.updated_at+interval '5 minutes')
$$;
revoke all on function nardino_internal.chess_offer_deadline(public.nardino_chess_rooms) from public,anon,authenticated;

create or replace function nardino_internal.chess_one_public_offer() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.is_public and new.game_status='waiting' and new.black_id is null then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.white_id::text,713117));
  if exists(select 1 from public.nardino_chess_rooms r where r.white_id=new.white_id
    and r.is_public and r.game_status='waiting' and r.black_id is null
    and nardino_internal.chess_offer_deadline(r)>clock_timestamp()) then
   raise exception 'NARDINO_CHESS_PUBLIC_LIMIT' using errcode='23505';
  end if;
  new.offer_expires_at=clock_timestamp()+interval '5 minutes';
 end if;
 return new;
end $$;

create function nardino_internal.chess_public_change(p_room uuid,p_name text,p_minutes integer,p_increment integer)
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
 if not found or nardino_internal.chess_offer_deadline(r)<=clock_timestamp() then return false;end if;
 update public.nardino_chess_rooms set room_name=btrim(p_name),base_minutes=p_minutes,increment_seconds=p_increment,
  white_ms=p_minutes::bigint*60000,black_ms=p_minutes::bigint*60000,
  offer_expires_at=nardino_internal.chess_offer_deadline(r),updated_at=clock_timestamp()
 where id=r.id;
 return found;
end $$;
revoke all on function nardino_internal.chess_public_change(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function nardino_internal.chess_public_change(uuid,text,integer,integer) to authenticated;
create function public.nardino_chess_public_change(p_room uuid,p_name text,p_minutes integer,p_increment integer)
returns boolean language sql security invoker set search_path='' as $$
 select nardino_internal.chess_public_change(p_room,p_name,p_minutes,p_increment)
$$;
revoke all on function public.nardino_chess_public_change(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.nardino_chess_public_change(uuid,text,integer,integer) to authenticated;

create function nardino_internal.chess_public_relist(p_room uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); t timestamptz; r public.nardino_chess_rooms;
begin
 if not nardino_internal.confirmed_card_email() then return false;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text,713117));
 select * into r from public.nardino_chess_rooms x where x.id=p_room and x.white_id=me
  and x.is_public and x.black_id is null and x.game_status='waiting' and x.moves='[]'::jsonb for update;
 if not found then return false;end if;
 t:=clock_timestamp();if nardino_internal.chess_offer_deadline(r)>t then return false;end if;
 if exists(select 1 from public.nardino_chess_rooms x where x.white_id=me and x.id<>r.id
   and x.is_public and x.black_id is null and x.game_status='waiting' and nardino_internal.chess_offer_deadline(x)>t)
   then raise exception 'NARDINO_CHESS_PUBLIC_LIMIT' using errcode='23505';end if;
 update public.nardino_chess_rooms set offer_expires_at=t+interval '5 minutes',updated_at=t,white_seen_at=t where id=r.id;
 return found;
end $$;
revoke all on function nardino_internal.chess_public_relist(uuid) from public,anon,authenticated;
grant execute on function nardino_internal.chess_public_relist(uuid) to authenticated;
create function public.nardino_chess_public_relist(p_room uuid) returns boolean
language sql security invoker set search_path='' as $$select nardino_internal.chess_public_relist(p_room)$$;
revoke all on function public.nardino_chess_public_relist(uuid) from public,anon,authenticated;
grant execute on function public.nardino_chess_public_relist(uuid) to authenticated;

-- Old clients may still hold a public room link. Enforce expiry here, before seating the guest.
create or replace function nardino_internal.nardino_chess_join(room_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.nardino_chess_rooms; t timestamptz;
begin
 if not nardino_internal.confirmed_card_email() then return false;end if;
 select * into r from public.nardino_chess_rooms where id=room_id for update;
 if not found then return false;end if;
 if auth.uid()=r.white_id or auth.uid()=r.black_id then return true;end if;
 t:=clock_timestamp();
 if r.black_id is not null or r.game_status<>'waiting'
  or (r.is_public and nardino_internal.chess_offer_deadline(r)<=t) then return false;end if;
 update public.nardino_chess_rooms set black_id=auth.uid(),game_status='playing',white_seen_at=t,black_seen_at=t,
  clock_turn='w',clock_started_at=case when base_minutes>0 then t else null end,updated_at=t where id=room_id;
 return found;
end $$;

create function nardino_internal.chess_public_live(r public.nardino_chess_rooms,t timestamptz) returns boolean
language sql stable set search_path='' as $$
 select r.game_status='playing' and r.black_id is not null and coalesce(least(
  r.white_seen_at+interval '180 seconds',r.black_seen_at+interval '180 seconds',
  case when r.base_minutes>0 then r.clock_started_at+(case when r.clock_turn='w' then r.white_ms else r.black_ms end)*interval '1 millisecond' end
 )>t,true)
$$;
revoke all on function nardino_internal.chess_public_live(public.nardino_chess_rooms,timestamptz) from public,anon,authenticated;

create function nardino_internal.chess_public_list() returns jsonb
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
 return answer;
end $$;
revoke all on function nardino_internal.chess_public_list() from public,anon,authenticated;
grant execute on function nardino_internal.chess_public_list() to authenticated;
create function public.nardino_chess_public_list() returns jsonb
language sql stable security invoker set search_path='' as $$select nardino_internal.chess_public_list()$$;
revoke all on function public.nardino_chess_public_list() from public,anon,authenticated;
grant execute on function public.nardino_chess_public_list() to authenticated;

-- Keep the legacy list safe without changing its response shape.
create or replace function nardino_internal.chess_discover_v301()
returns table(id uuid,room_name text,ready boolean,ply integer,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.room_name,r.game_status='playing',jsonb_array_length(r.moves),r.updated_at
 from public.nardino_chess_rooms r
 where nardino_internal.confirmed_card_email() and r.is_public and r.updated_at>now()-interval '48 hours'
 and (nardino_internal.chess_public_live(r,statement_timestamp()) or
 (r.game_status='waiting' and r.black_id is null and nardino_internal.chess_offer_deadline(r)>statement_timestamp()))
 order by r.updated_at desc limit 100
$$;
