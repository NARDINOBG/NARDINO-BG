begin;

create table nardino_internal.backgammon_spectator_seats (
 room_id uuid not null references public.nardino_lobby_rooms(id) on delete cascade,
 viewer_id uuid not null,
 tab_id uuid not null,
 expires_at timestamptz not null,
 primary key(room_id,viewer_id,tab_id)
);
alter table nardino_internal.backgammon_spectator_seats enable row level security;
revoke all on nardino_internal.backgammon_spectator_seats from public,anon,authenticated;
create index backgammon_spectator_seats_by_room on nardino_internal.backgammon_spectator_seats(room_id,expires_at,viewer_id);
create index backgammon_spectator_seats_expiry on nardino_internal.backgammon_spectator_seats(expires_at);

create function nardino_internal.backgammon_counts_seat(r public.nardino_lobby_rooms,p_user uuid,p_match_finished boolean)
returns boolean language sql immutable set search_path=''
as $$
 select p_user is not null and r.status='active' and not r.friendly_private and not r.app_friendly
   and r.tournament_match_id is null and r.guest_id is not null and
   p_user<>r.host_id and p_user<>r.guest_id and not coalesce(p_match_finished,false)
$$;
revoke all on function nardino_internal.backgammon_counts_seat(public.nardino_lobby_rooms,uuid,boolean) from public,anon,authenticated;

-- The lobby sees counts only; viewer IDs and leases never leave the internal schema.
create function public.nardino_backgammon_games_in_progress_capacity()
returns table(id uuid,host_name text,guest_name text,board_style text,match_length text,public_web boolean,
 doubling_enabled boolean,auto_roll boolean,friendly_amount integer,viewer_count integer,viewer_limit integer)
language sql stable security definer set search_path=''
as $$
 select p.*,case when p.public_web then coalesce(counts.used,0) end,case when p.public_web then 15 end
 from public.nardino_backgammon_games_in_progress_v313() p
 left join lateral (
   select count(distinct s.viewer_id)::integer as used from nardino_internal.backgammon_spectator_seats s
   where p.public_web and s.room_id=p.id and s.expires_at>statement_timestamp()
 ) counts on p.public_web
 where auth.uid() is not null
$$;

-- Claim and renew inside the same RPC as the existing clock/game poll.
-- A fast path avoids turning each 1.3-second poll into a database write.
create function public.nardino_backgammon_spectator_poll(p_room_id uuid,p_tab_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare
 me uuid:=auth.uid();
 r public.nardino_lobby_rooms;
 ended boolean;
 t timestamptz;
begin
 if me is null or p_tab_id is null then return null;end if;
 perform nardino_internal.assert_adult_room_access(p_room_id,me);
 select * into r from public.nardino_lobby_rooms where id=p_room_id;
 if found and r.status='active' then
  select m.state->>'matchFinished'='true' into ended from public.nardino_live_matches m where m.room_id=r.id;
 end if;
 if nardino_internal.backgammon_counts_seat(r,me,ended) and r.expires_at>statement_timestamp() then
  t:=clock_timestamp();
  if not exists(select 1 from nardino_internal.backgammon_spectator_seats s
           where s.room_id=r.id and s.viewer_id=me and s.tab_id=p_tab_id and s.expires_at>t+interval '16 seconds') then
   -- Only one transaction per room can check capacity and allocate at once.
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nardino.watch-seat:'||r.id::text,0));
   t:=clock_timestamp();
   if not exists(select 1 from nardino_internal.backgammon_spectator_seats s
      where s.room_id=r.id and s.viewer_id=me and s.expires_at>t)
    and (select count(distinct viewer_id) from nardino_internal.backgammon_spectator_seats
         where room_id=r.id and expires_at>t)>=15 then
    return jsonb_build_object('admission','full');
   end if;
   if not exists(select 1 from nardino_internal.backgammon_spectator_seats s
      where s.room_id=r.id and s.viewer_id=me and s.tab_id=p_tab_id) then
    -- No cron dependence; expired rows are already ignored even before cleanup.
    delete from nardino_internal.backgammon_spectator_seats s
    where (s.room_id,s.viewer_id,s.tab_id) in (
      select x.room_id,x.viewer_id,x.tab_id from nardino_internal.backgammon_spectator_seats x
      where x.expires_at<=t order by x.expires_at limit 60 for update skip locked
    );
   end if;
   insert into nardino_internal.backgammon_spectator_seats(room_id,viewer_id,tab_id,expires_at)
    values(r.id,me,p_tab_id,t+interval '26 seconds')
    on conflict(room_id,viewer_id,tab_id) do update set expires_at=excluded.expires_at;
  end if;
 end if;
 return jsonb_build_object('admission','ok','state',public.nardino_backgammon_spectator_state(p_room_id));
end
$$;

create function public.nardino_backgammon_spectator_leave(p_room_id uuid,p_tab_id uuid)
returns boolean language sql volatile security definer set search_path=''
as $$
 with removed as (
 delete from nardino_internal.backgammon_spectator_seats
 where viewer_id=auth.uid() and room_id=p_room_id and tab_id=p_tab_id returning 1
 ) select exists(select 1 from removed)
$$;

revoke all on function public.nardino_backgammon_games_in_progress_capacity(),
 public.nardino_backgammon_spectator_poll(uuid,uuid),public.nardino_backgammon_spectator_leave(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nardino_backgammon_games_in_progress_capacity(),
 public.nardino_backgammon_spectator_poll(uuid,uuid),public.nardino_backgammon_spectator_leave(uuid,uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.nardino_backgammon_human_spectator_state(p_room_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object(
  'host',r.host_name,'guest',r.guest_name,'style',r.board_style,'version',m.version,
  'private',r.friendly_private,'amount',r.friendly_amount,'game',case when m.state is null then null else
   jsonb_build_object(
    'points',m.state->'points','barW',m.state->'barW','barB',m.state->'barB',
    'offW',m.state->'offW','offB',m.state->'offB','turn',m.state->'turn',
    'phase',m.state->'phase','dice',m.state->'dice','remaining',m.state->'remaining',
    'openingWhite',m.state->'openingWhite','openingBlack',m.state->'openingBlack',
    'cubeValue',m.state->'cubeValue','cubeOwner',m.state->'cubeOwner',
    'scoreWhite',m.state->'scoreWhite','scoreBlack',m.state->'scoreBlack',
    'gameNumber',m.state->'gameNumber','matchFinished',m.state->'matchFinished'
   ) end)
 || case when r.friendly_private is not true and r.app_friendly is not true and r.friendly_amount=0
         and r.tournament_match_id is null and m.state is not null then
  jsonb_build_object('server_now',now(),'watch_timing',jsonb_build_object(
   'turn_started_at',(m.state->>'turnStartedAt')::timestamptz,
   'paused_at',case when m.state->>'pendingOffer' is not null then (m.state->>'offerPausedAt')::timestamptz end,
   'bank_w',m.state->'bankW','bank_b',m.state->'bankB',
   'disconnected_at',(m.state->>'webDisconnectAt')::timestamptz,
   'disconnected_side',case when m.state->>'webDisconnectSide' in ('w','b') then m.state->>'webDisconnectSide' end,
   'connection_w',case when hp.player_id is null then null when hp.departed_at is not null
                                  or hp.seen_at+interval '12 seconds'<=now() then 'disconnected' else 'connected' end,
   'connection_b',case when gp.player_id is null then null when gp.departed_at is not null
                                  or gp.seen_at+interval '12 seconds'<=now() then 'disconnected' else 'connected' end
  )) else '{}'::jsonb end
 from public.nardino_lobby_rooms r
 left join public.nardino_live_matches m on m.room_id=r.id
 left join nardino_internal.backgammon_match_presence hp on r.friendly_private is not true and r.app_friendly is not true and r.friendly_amount=0
  and r.tournament_match_id is null and hp.room_id=r.id and hp.player_id=r.host_id
 left join nardino_internal.backgammon_match_presence gp on r.friendly_private is not true and r.app_friendly is not true and r.friendly_amount=0
  and r.tournament_match_id is null and gp.room_id=r.id and gp.player_id=r.guest_id
 where auth.uid() is not null and (r.friendly_amount=0 or nardino_internal.room_adult(auth.uid())) and r.id=p_room_id and r.status='active'
   and (not nardino_internal.backgammon_counts_seat(r,auth.uid(),m.state->>'matchFinished'='true')
     or exists(select 1 from nardino_internal.backgammon_spectator_seats s
         where s.room_id=r.id and s.viewer_id=auth.uid() and s.expires_at>statement_timestamp()))
   and (not r.friendly_private or exists (select 1 from nardino_internal.friendly_bookings b
   where b.room_id=r.id and nardino_internal.friendly_member(b.id,auth.uid())))
   and r.guest_id is not null and (r.expires_at>now() or m.state->>'matchFinished'='true');
$function$;
commit;
