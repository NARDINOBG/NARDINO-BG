-- Limit empty public offers per host, including callers on cached builds. Do not remove existing rooms.
create function nardino_internal.chess_one_public_offer() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.is_public and new.game_status='waiting' and new.black_id is null then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.white_id::text,713117));
  if exists(select 1 from public.nardino_chess_rooms r where r.white_id=new.white_id
    and r.is_public and r.game_status='waiting' and r.black_id is null) then
   raise exception 'NARDINO_CHESS_PUBLIC_LIMIT' using errcode='23505';
  end if;
 end if;
 return new;
end $$;
revoke all on function nardino_internal.chess_one_public_offer() from public,anon,authenticated;
create trigger chess_one_public_offer before insert on public.nardino_chess_rooms
 for each row execute function nardino_internal.chess_one_public_offer();

create function nardino_internal.chess_delete_waiting(p_room uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not nardino_internal.confirmed_card_email() then return false; end if;
 delete from public.nardino_chess_rooms r where r.id=p_room and r.white_id=auth.uid()
  and r.black_id is null and r.game_status='waiting' and r.moves='[]'::jsonb;
 return found;
end $$;
revoke all on function nardino_internal.chess_delete_waiting(uuid) from public,anon,authenticated;
grant execute on function nardino_internal.chess_delete_waiting(uuid) to authenticated;
create function public.nardino_chess_delete_waiting(p_room uuid) returns boolean
language sql security invoker set search_path='' as $$select nardino_internal.chess_delete_waiting(p_room)$$;
revoke all on function public.nardino_chess_delete_waiting(uuid) from public,anon,authenticated;
grant execute on function public.nardino_chess_delete_waiting(uuid) to authenticated;
