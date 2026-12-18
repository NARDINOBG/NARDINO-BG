begin;
-- Preserve the existing participant/viewer authorization, payload and ACL.
-- Public human matches alone get this additional, allowlisted clock payload.
create or replace function public.nardino_backgammon_human_spectator_state(p_room_id uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $function$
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
   and (not r.friendly_private or exists (select 1 from nardino_internal.friendly_bookings b
   where b.room_id=r.id and nardino_internal.friendly_member(b.id,auth.uid())))
   and r.guest_id is not null and (r.expires_at>now() or m.state->>'matchFinished'='true');
$function$;
commit;
