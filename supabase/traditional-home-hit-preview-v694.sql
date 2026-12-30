CREATE OR REPLACE FUNCTION nardino_internal.traditional_candidates(s jsonb, side_ text, dice_ integer[])
 RETURNS TABLE(from_point integer, to_point integer, die integer)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 WITH raw_all AS (
  SELECT x.from_point,x.to_point,d.die FROM (SELECT DISTINCT unnest(dice_) die) d
   CROSS JOIN LATERAL public.nardino_game_steps(s,side_,d.die) x
 ), raw AS (
  SELECT r.* FROM raw_all r
  WHERE coalesce(s->>'ndTraditionalSingleHit','false')<>'true'
     OR r.from_point=0
     OR abs((s->'points'->>(r.from_point-1))::int) >
        (SELECT count(*) FROM unnest(nardino_internal.traditional_hit_markers(s)) m WHERE m=r.from_point)
     OR (r.to_point BETWEEN 1 AND 24 AND (s->'points'->>(r.to_point-1))::int * CASE WHEN side_='w' THEN 1 ELSE -1 END <=0)
 ), outside_checkers AS (
  SELECT coalesce(sum(abs(v::int)),0) cnt, max(i)::int last_point
  FROM jsonb_array_elements_text(s->'points') WITH ORDINALITY a(v,i)
  WHERE (side_='w' AND i>6 AND v::int>0) OR (side_='b' AND i<19 AND v::int<0)
 ), forced AS (
  SELECT r.* FROM raw r CROSS JOIN outside_checkers o WHERE cardinality(dice_)=2 AND dice_[1]<>dice_[2]
   AND coalesce((s->>(CASE WHEN side_='w' THEN 'barW' ELSE 'barB' END))::int,0)=0
   AND o.cnt=1 AND r.from_point=o.last_point AND r.die=greatest(dice_[1],dice_[2])
   AND ((side_='w' AND r.to_point BETWEEN 1 AND 6) OR (side_='b' AND r.to_point BETWEEN 19 AND 24))
 ), other AS (
  SELECT r.* FROM raw r WHERE s->>'ndTraditionalSingleHit'='true' OR r.from_point=0 OR
    abs((s->'points'->>(r.from_point-1))::int) >
    (SELECT count(*) FROM unnest(nardino_internal.traditional_hit_markers(s)) m WHERE m=r.from_point)
 )
 SELECT * FROM forced
 UNION ALL SELECT * FROM other WHERE NOT EXISTS(SELECT 1 FROM forced)
 UNION ALL SELECT * FROM raw WHERE NOT EXISTS(SELECT 1 FROM forced) AND NOT EXISTS(SELECT 1 FROM other)
$function$
;
CREATE OR REPLACE FUNCTION public.nardino_web_traditional_hit_preview(p_room_id uuid, p_action text, p_from integer DEFAULT NULL::integer, p_to integer DEFAULT NULL::integer, p_die integer DEFAULT NULL::integer, p_version bigint DEFAULT NULL::bigint, p_choice text DEFAULT NULL::text)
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
 if r.board_style is distinct from 'traditional' then raise exception 'Traditional preview only'; end if;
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
 -- Only this preview RPC opts a traditional match into the revised hit rule.
 update public.nardino_live_matches
 set state=state||jsonb_build_object('ndTraditionalSingleHit',true)
 where room_id=p_room_id and state->>'ndTraditionalSingleHit' is distinct from 'true';
 action_result:=public.nardino_game_action_v88(p_room_id,p_action,p_from,p_to,p_die,p_version,p_choice);
 if action_result->'state'->>'ndTraditionalSingleHit' is distinct from 'true' then
   update public.nardino_live_matches
   set state=state||jsonb_build_object('ndTraditionalSingleHit',true)
   where room_id=p_room_id;
   action_result:=jsonb_set(action_result,'{state,ndTraditionalSingleHit}','true'::jsonb,true);
 end if;

 return action_result;
end;
$function$
;
revoke all on function public.nardino_web_traditional_hit_preview(uuid,text,integer,integer,integer,bigint,text) from public, anon, authenticated;
grant execute on function public.nardino_web_traditional_hit_preview(uuid,text,integer,integer,integer,bigint,text) to authenticated;