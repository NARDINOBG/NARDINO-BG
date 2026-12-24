-- Keep legacy discovery response shape; exclude history and inconsistent rows.
create or replace function nardino_internal.chess_discover_v301()
returns table(id uuid,room_name text,ready boolean,ply integer,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.room_name,r.game_status='playing',jsonb_array_length(r.moves),r.updated_at
 from public.nardino_chess_rooms r
 where nardino_internal.confirmed_card_email() and r.is_public and r.updated_at>now()-interval '48 hours'
 and ((r.game_status='playing' and r.black_id is not null) or (r.game_status='waiting' and r.black_id is null))
 order by r.updated_at desc limit 100
$$;
