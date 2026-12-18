-- Remove an expired private chess room from its host's room list.
-- Keep the booking so the opponent's invitation and match history remain intact.
alter table nardino_internal.chess_private_bookings
  add column if not exists host_hidden_at timestamptz;

create or replace function nardino_internal.chess_private_list()
returns setof jsonb language sql stable security definer set search_path=''
as $$
  select nardino_internal.chess_private_view(b,auth.uid())
  from nardino_internal.chess_private_bookings b
  where auth.uid() in (b.host_id,b.guest_id)
    and nardino_internal.confirmed_card_email()
    and (b.host_id<>auth.uid() or b.host_hidden_at is null)
    and b.starts_at>now()-interval '14 days'
  order by b.starts_at desc limit 60
$$;

create or replace function nardino_internal.chess_private_delete_expired(p_booking uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare me uuid:=auth.uid();
begin
  if me is null or not nardino_internal.confirmed_card_email() then return false; end if;
  update nardino_internal.chess_private_bookings b
    set host_hidden_at=coalesce(b.host_hidden_at,statement_timestamp())
    where b.id=p_booking and b.host_id=me
      and b.room_id is null
      and nardino_internal.chess_private_label(b)='expired';
  return found;
end
$$;

revoke all on function nardino_internal.chess_private_delete_expired(uuid) from public,anon,authenticated;
grant execute on function nardino_internal.chess_private_delete_expired(uuid) to authenticated;
create or replace function public.nardino_chess_private_delete_expired(p_booking uuid)
returns boolean language sql security invoker set search_path=''
as $$ select nardino_internal.chess_private_delete_expired(p_booking) $$;
revoke all on function public.nardino_chess_private_delete_expired(uuid) from public,anon,authenticated;
grant execute on function public.nardino_chess_private_delete_expired(uuid) to authenticated;
