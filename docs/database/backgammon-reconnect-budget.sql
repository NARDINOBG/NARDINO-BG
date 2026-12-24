ALTER TABLE nardino_internal.backgammon_match_presence
 ADD COLUMN web_disconnect_used_ms integer NOT NULL DEFAULT 0 CHECK (web_disconnect_used_ms BETWEEN 0 AND 180000),
 ADD COLUMN web_background boolean NOT NULL DEFAULT false;
CREATE FUNCTION nardino_internal.web_backgammon_disconnect_at(
 p_seen timestamptz,p_departed timestamptz,p_background boolean,p_now timestamptz)
 RETURNS timestamptz LANGUAGE sql IMMUTABLE SET search_path TO ''
 AS $sql$
  SELECT coalesce(p_departed,CASE WHEN cutoff<=p_now THEN cutoff END)
  FROM (SELECT p_seen+CASE WHEN p_background THEN interval '75 seconds' ELSE interval '12 seconds' END AS cutoff) t
 $sql$;
REVOKE ALL ON FUNCTION nardino_internal.web_backgammon_disconnect_at(timestamptz,timestamptz,boolean,timestamptz) FROM PUBLIC;
CREATE FUNCTION public.nardino_web_match_presence_v2(p_room_id uuid,p_departed boolean DEFAULT false,p_background boolean DEFAULT false)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
 AS $fn$
 DECLARE me uuid:=auth.uid(); opponent uuid; mine nardino_internal.backgammon_match_presence;
  theirs nardino_internal.backgammon_match_presence; stamp timestamptz; own_loss timestamptz; other_loss timestamptz;
  used_ms integer:=0; current_state jsonb;
 BEGIN
  SELECT CASE WHEN r.host_id=me THEN r.guest_id ELSE r.host_id END INTO opponent
  FROM public.nardino_lobby_rooms r WHERE r.id=p_room_id AND r.status='active' AND me IN(r.host_id,r.guest_id);
  IF NOT FOUND OR opponent IS NULL THEN RETURN null; END IF;

  -- Same lock and order as nardino_web_game_action. Complete matches are immutable.
  SELECT state INTO current_state FROM public.nardino_live_matches WHERE room_id=p_room_id FOR UPDATE;
  IF current_state->>'matchFinished'='true' THEN RETURN null; END IF;
  stamp:=clock_timestamp();
  SELECT * INTO mine FROM nardino_internal.backgammon_match_presence WHERE room_id=p_room_id AND player_id=me FOR UPDATE;
  IF FOUND THEN
   own_loss:=nardino_internal.web_backgammon_disconnect_at(mine.seen_at,mine.departed_at,mine.web_background,stamp);
   used_ms:=least(180000,mine.web_disconnect_used_ms
     +coalesce(greatest(0,ceil(extract(epoch FROM stamp-own_loss)*1000)::numeric),0));
  END IF;
  IF used_ms<180000 THEN
   IF p_departed IS NOT TRUE OR own_loss IS NULL THEN
    INSERT INTO nardino_internal.backgammon_match_presence(room_id,player_id,seen_at,departed_at,web_disconnect_used_ms,web_background)
    VALUES(p_room_id,me,stamp,CASE WHEN p_departed THEN stamp END,used_ms,coalesce(p_background,false))
    ON CONFLICT(room_id,player_id) DO UPDATE SET seen_at=excluded.seen_at,departed_at=excluded.departed_at,
     web_disconnect_used_ms=excluded.web_disconnect_used_ms,web_background=excluded.web_background;
   END IF;
   -- Record exactly when the browser returned; the next poll can run later.
   IF own_loss IS NOT NULL AND p_departed IS NOT TRUE AND current_state->>'webDisconnectedPlayer'=me::text THEN
    IF current_state->>'turnStartedAt' IS NOT NULL AND current_state->>'offerPausedAt' IS NULL THEN
     current_state:=jsonb_set(current_state,'{turnStartedAt}',to_jsonb(((current_state->>'turnStartedAt')::timestamptz+greatest(interval '0',stamp-(current_state->>'webDisconnectAt')::timestamptz))::text));
    END IF;
    current_state:=current_state-'webDisconnectAt'-'webDisconnectedPlayer'-'webDisconnectSide'-'webDisconnectDeadline';
    UPDATE public.nardino_live_matches SET state=current_state,version=version+1,updated_at=stamp WHERE room_id=p_room_id;
   END IF;
  END IF;
  -- If the budget was exhausted, keep the original pause evidence for adjudication.
  SELECT * INTO theirs FROM nardino_internal.backgammon_match_presence WHERE room_id=p_room_id AND player_id=opponent;
  IF FOUND THEN other_loss:=nardino_internal.web_backgammon_disconnect_at(theirs.seen_at,theirs.departed_at,theirs.web_background,stamp); END IF;
  RETURN jsonb_build_object('ownRemainingMs',180000-used_ms,'disconnectedAt',other_loss,'serverTime',stamp,
   'disconnectDeadline',CASE WHEN other_loss IS NOT NULL THEN other_loss+(180000-theirs.web_disconnect_used_ms)*interval '1 millisecond' END);
 END;
 $fn$;
REVOKE ALL ON FUNCTION public.nardino_web_match_presence_v2(uuid,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nardino_web_match_presence_v2(uuid,boolean,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.nardino_web_match_presence(p_room_id uuid,p_departed boolean DEFAULT false)
 RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO ''
 AS $fn$ SELECT public.nardino_web_match_presence_v2(p_room_id,p_departed,false) $fn$;

CREATE OR REPLACE FUNCTION public.nardino_web_game_action(p_room_id uuid, p_action text, p_from integer DEFAULT NULL::integer, p_to integer DEFAULT NULL::integer, p_die integer DEFAULT NULL::integer, p_version bigint DEFAULT NULL::bigint, p_choice text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 me uuid:=auth.uid(); r public.nardino_lobby_rooms; live public.nardino_live_matches;
 stamp timestamptz:=clock_timestamp(); pause_at timestamptz; other_pause timestamptz;
 paused_player uuid; opponent uuid; disconnected uuid; used_ms integer; expired_player uuid; side text; score_key text; target integer; board_state jsonb; action_result jsonb; next_side text;
begin
 perform nardino_internal.assert_adult_room_access(p_room_id,auth.uid());
 select * into r from public.nardino_lobby_rooms where id=p_room_id;
 if not found or me is null or r.guest_id is null or me not in(r.host_id,r.guest_id) then
  raise exception 'Not a match participant';
 end if;
 opponent:=case when me=r.host_id then r.guest_id else r.host_id end;
 select * into live from public.nardino_live_matches where room_id=p_room_id for update;
 if p_action in ('offer_resign','forfeit_match') then
  side:=case when me=r.host_id then 'w' else 'b' end;
  if not found or live.state->>'turn' is distinct from side
     or coalesce(live.state->>'phase','') not in ('roll','move','ready_end')
     or live.state->>'matchFinished'='true' then
   raise exception 'Resignation is only available on your turn';
  end if;
 end if;
 if found and live.state->>'matchFinished' is distinct from 'true' then
  stamp:=clock_timestamp();
  -- Match lock serializes presence recovery, clock pauses and forfeits.
  select d.player_id into expired_player
  from nardino_internal.backgammon_match_presence d
  cross join lateral (select nardino_internal.web_backgammon_disconnect_at(d.seen_at,d.departed_at,d.web_background,stamp) as started) t
  where d.room_id=p_room_id and d.player_id in(me,opponent)
    and t.started is not null
    and stamp>=t.started+(180000-d.web_disconnect_used_ms)*interval '1 millisecond'
  order by t.started+(180000-d.web_disconnect_used_ms)*interval '1 millisecond',d.player_id
  limit 1;
  disconnected:=coalesce(expired_player,opponent);
  select nardino_internal.web_backgammon_disconnect_at(d.seen_at,d.departed_at,d.web_background,stamp),d.web_disconnect_used_ms
  into other_pause,used_ms from nardino_internal.backgammon_match_presence d where d.room_id=p_room_id and d.player_id=disconnected;
  board_state:=live.state;
  pause_at:=(board_state->>'webDisconnectAt')::timestamptz;
  paused_player:=(board_state->>'webDisconnectedPlayer')::uuid;
  if pause_at is not null and (paused_player is distinct from disconnected or other_pause is null) then
   if board_state->>'turnStartedAt' is not null and board_state->>'offerPausedAt' is null then
    board_state:=jsonb_set(board_state,'{turnStartedAt}',to_jsonb(((board_state->>'turnStartedAt')::timestamptz+greatest(interval '0',stamp-pause_at))::text));
   end if;
   board_state:=board_state-'webDisconnectAt'-'webDisconnectedPlayer'-'webDisconnectSide'-'webDisconnectDeadline';
   update public.nardino_live_matches set state=board_state,version=version+1,updated_at=stamp
   where room_id=p_room_id returning * into live;
   pause_at:=null;
  end if;
  if other_pause is not null then
   pause_at:=other_pause;
   if p_action<>'open' then raise exception 'Opponent reconnecting';end if;
   if expired_player is not null then
    side:=case when disconnected=r.host_id then 'b' else 'w' end;
    score_key:=case when side='w' then 'scoreWhite' else 'scoreBlack' end;
    target:=greatest(1,least(25,coalesce(nullif(split_part(r.match_length,':',1),'')::int,1)));
    board_state:=(board_state-'webDisconnectAt'-'webDisconnectedPlayer'-'webDisconnectSide'-'webDisconnectDeadline')||
      jsonb_build_object('phase','finished','matchFinished',true,'winner',side,score_key,target,'last','Connection grace period expired');
   else
    board_state:=board_state||jsonb_build_object('webDisconnectAt',pause_at,'webDisconnectedPlayer',disconnected,
     'webDisconnectDeadline',pause_at+(180000-used_ms)*interval '1 millisecond',
     'webDisconnectSide',case when disconnected=r.host_id then 'w' else 'b' end);
   end if;
   if board_state is distinct from live.state then
    update public.nardino_live_matches set state=board_state,version=version+1,updated_at=stamp
    where room_id=p_room_id returning * into live;
   end if;
   return jsonb_build_object('state',live.state,'version',live.version,'serverTimeMs',extract(epoch from stamp)*1000);
  end if;
 end if;
 if p_action='forfeit_match' then
  if p_version is distinct from live.version then raise exception 'Match changed. Refresh and retry';end if;
  if live.state->'pendingOffer'->>'kind' is not null then raise exception 'Resolve the pending offer first';end if;
  perform public.nardino_web_leave_match(p_room_id);
  select * into live from public.nardino_live_matches where room_id=p_room_id;
  return jsonb_build_object('state',live.state,'version',live.version,'serverTimeMs',extract(epoch from stamp)*1000);
 elsif p_action='offer_resign' then
  return public.nardino_game_action_v77(p_room_id,p_action,p_from,p_to,p_die,p_version,p_choice);
 end if;
 if r.board_style='traditional' then
  action_result:=public.nardino_game_action_v88(p_room_id,p_action,p_from,p_to,p_die,p_version,p_choice);
 else
  action_result:=public.nardino_game_action_v78(p_room_id,p_action,p_from,p_to,p_die,p_version,p_choice);
 end if;

 return action_result;
end;
$function$
;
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
   'disconnect_deadline',(m.state->>'webDisconnectDeadline')::timestamptz,
   'disconnected_side',case when m.state->>'webDisconnectSide' in ('w','b') then m.state->>'webDisconnectSide' end,
   'connection_w',case when hp.player_id is null then null when nardino_internal.web_backgammon_disconnect_at(hp.seen_at,hp.departed_at,hp.web_background,now()) is not null then 'disconnected' else 'connected' end,
   'connection_b',case when gp.player_id is null then null when nardino_internal.web_backgammon_disconnect_at(gp.seen_at,gp.departed_at,gp.web_background,now()) is not null then 'disconnected' else 'connected' end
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
$function$
;
