-- Staging-only foundation for server-verified match presence.
-- Do NOT deploy independently as a completed disconnect/forfeit system.
-- Clock pausing, outage detection and 180-second cumulative allowance require
-- a separately reviewed authoritative game-action migration.
create table if not exists public.nardino_match_presence (
  room_id uuid not null references public.nardino_lobby_rooms(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default clock_timestamp(),
  -- Server-side clock bookkeeping for a future authoritative pause system.
  -- Neither field grants clients authority to pause or forfeit a match.
  disconnected_at timestamptz,
  last_accounted_at timestamptz,
  -- Record when the server last confirmed a player as connected.
  -- A heartbeat never erases the accumulated disconnect allowance.
  reconnected_at timestamptz,
  disconnected_seconds numeric(12,3) not null default 0
    check (disconnected_seconds >= 0),
  primary key (room_id, player_id)
);

alter table public.nardino_match_presence enable row level security;
revoke all on public.nardino_match_presence from anon, authenticated;
grant select on public.nardino_match_presence to authenticated;

drop policy if exists nardino_presence_participants_read on public.nardino_match_presence;
create policy nardino_presence_participants_read
on public.nardino_match_presence for select to authenticated
using (exists (
  select 1 from public.nardino_lobby_rooms r
  where r.id=room_id and auth.uid() in (r.host_id,r.guest_id)
));

-- Index supports room-scoped presence reads and stale-presence checks.
-- The primary key already supports exact room/player lookup.
create index if not exists nardino_match_presence_last_seen_idx
  on public.nardino_match_presence(room_id,last_seen_at);

create or replace function public.nardino_match_heartbeat(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room record;
  v_seen timestamptz;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  -- Lock before checking membership/status to prevent a race with room closure
  -- or participant changes. SHARE permits both players to heartbeat concurrently.
  select host_id,guest_id,status into v_room
    from public.nardino_lobby_rooms where id=p_room_id for share;
  if not found or v_room.status <> 'active'
     or v_uid not in (v_room.host_id,v_room.guest_id) then
    raise exception 'Not a participant in an active room';
  end if;
  -- Capture the server timestamp after acquiring the room lock, not before
  -- potentially waiting for another transaction.
  v_seen := clock_timestamp();
  insert into public.nardino_match_presence(room_id,player_id,last_seen_at)
    values (p_room_id,v_uid,v_seen)
  on conflict (room_id,player_id) do update
    set last_seen_at=excluded.last_seen_at
    -- Multiple tabs/devices can send overlapping heartbeats. Coalesce them
    -- into at most one persisted write per player/room every four seconds,
    -- reducing WAL, row churn and Realtime traffic at higher concurrency.
    where public.nardino_match_presence.last_seen_at
          <= excluded.last_seen_at - interval '4 seconds';
  return jsonb_build_object('serverTimeMs',
    floor(extract(epoch from v_seen)*1000)::bigint,'ok',true);
end;
$$;
revoke all on function public.nardino_match_heartbeat(uuid) from public, anon;
grant execute on function public.nardino_match_heartbeat(uuid) to authenticated;

-- Read-only status endpoint. It reports *suspected* absence, not a
-- server-authoritative disconnect or an entitlement to a forfeit.
-- Missing heartbeats are UNKNOWN, never automatically "offline".
create or replace function public.nardino_match_presence_status(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_room record;
  v_now timestamptz := clock_timestamp();
  v_players jsonb;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select host_id,guest_id,status into v_room
    from public.nardino_lobby_rooms where id=p_room_id;
  if not found or v_room.status <> 'active'
     or v_uid not in (v_room.host_id,v_room.guest_id) then
    raise exception 'Not a participant in an active room';
  end if;

  select jsonb_object_agg(p.side, jsonb_build_object(
    'known', mp.player_id is not null,
    'lastSeenAt', mp.last_seen_at,
    'suspectedStale', case when mp.player_id is null then null
       else mp.last_seen_at < v_now - interval '12 seconds' end,
    -- Do not imply an allowance has been enforced: no authoritative
    -- disconnect accounting is active in this foundation migration.
    'accountedDisconnectSeconds', coalesce(mp.disconnected_seconds,0),
    'remainingAllowanceSeconds', null,
    'allowanceAccountingActive',false
  )) into v_players
  from (values ('w',v_room.host_id),('b',v_room.guest_id)) p(side,player_id)
  left join public.nardino_match_presence mp
    on mp.room_id=p_room_id and mp.player_id=p.player_id;

  return jsonb_build_object(
    'serverTimeMs',floor(extract(epoch from v_now)*1000)::bigint,
    'players',v_players,
    'clockPaused',false,
    'forfeitEligible',false,
    'disconnectPolicyActive',false,
    'presenceIsAdvisory',true
  );
end;
$$;
revoke all on function public.nardino_match_presence_status(uuid) from public, anon;
grant execute on function public.nardino_match_presence_status(uuid) to authenticated;

-- Presence timestamps alone must NEVER cause an automatic forfeit.
-- Multiple tabs, sleeping Safari, network partitions and server-wide outages
-- need authoritative handling before any clock/forfeit integration.
