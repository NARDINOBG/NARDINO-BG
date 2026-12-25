-- The existing game RPC remains authoritative for writes. Realtime only
-- sends that same committed state to the two signed-in match participants.
revoke all on table public.nardino_live_matches from public, anon, authenticated;
grant select on table public.nardino_live_matches to authenticated;

drop policy if exists nardino_live_matches_participant_read on public.nardino_live_matches;
create policy nardino_live_matches_participant_read on public.nardino_live_matches
 for select to authenticated using (
  exists (
   select 1 from public.nardino_lobby_rooms as room
    where room.id = nardino_live_matches.room_id
      and (select auth.uid()) in (room.host_id, room.guest_id)
  )
 );

do $publication$
begin
 if not exists (
  select 1 from pg_catalog.pg_publication_tables
   where pubname='supabase_realtime' and schemaname='public' and tablename='nardino_live_matches'
 ) then
  alter publication supabase_realtime add table public.nardino_live_matches;
 end if;
end
$publication$;
