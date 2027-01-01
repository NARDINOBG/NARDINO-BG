-- REVIEW ONLY. Restore the three legacy wrappers if the per-device rollout must be rolled back. Never run automatically; wait until matches end. Existing grants are preserved by CREATE OR REPLACE. The v4 RPC is removed so tested clients can use their missing-function fallback. New device rows intentionally retained for review.
begin;
CREATE OR REPLACE FUNCTION public.nardino_web_match_presence_v2(p_room_id uuid, p_departed boolean DEFAULT false, p_background boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE me uuid:=auth.uid(); opponent uuid; my_side text; mine nardino_internal.backgammon_match_presence;
  theirs nardino_internal.backgammon_match_presence; stamp timestamptz; own_loss timestamptz; other_loss timestamptz;
  used_ms integer:=0; current_state jsonb;
 BEGIN
  SELECT CASE WHEN r.host_id=me THEN r.guest_id ELSE r.host_id END,
   CASE WHEN r.host_id=me THEN 'w' ELSE 'b' END INTO opponent,my_side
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
   -- Publish confirmed reconnects even when the other seat saw the pause
   -- from the presence probe before a game poll persisted it.
   IF own_loss IS NOT NULL AND p_departed IS NOT TRUE AND current_state IS NOT NULL THEN
    IF current_state->>'webDisconnectedPlayer'=me::text THEN
     IF current_state->>'turnStartedAt' IS NOT NULL AND current_state->>'offerPausedAt' IS NULL THEN
      current_state:=jsonb_set(current_state,'{turnStartedAt}',to_jsonb(((current_state->>'turnStartedAt')::timestamptz+greatest(interval '0',stamp-(current_state->>'webDisconnectAt')::timestamptz))::text));
     END IF;
     current_state:=current_state-'webDisconnectAt'-'webDisconnectedPlayer'-'webDisconnectSide'-'webDisconnectDeadline';
    END IF;
    current_state:=current_state||jsonb_build_object('webReconnectedSide',my_side,'webReconnectedAt',stamp);
    UPDATE public.nardino_live_matches SET state=current_state,version=version+1,updated_at=stamp WHERE room_id=p_room_id;
   END IF;
  END IF;
  -- If the budget was exhausted, keep the original pause evidence for adjudication.
  SELECT * INTO theirs FROM nardino_internal.backgammon_match_presence WHERE room_id=p_room_id AND player_id=opponent;
  IF FOUND THEN other_loss:=nardino_internal.web_backgammon_disconnect_at(theirs.seen_at,theirs.departed_at,theirs.web_background,stamp); END IF;
  RETURN jsonb_build_object('ownRemainingMs',180000-used_ms,'disconnectedAt',other_loss,'serverTime',stamp,
   'disconnectDeadline',CASE WHEN other_loss IS NOT NULL THEN other_loss+(180000-theirs.web_disconnect_used_ms)*interval '1 millisecond' END,
   -- An early notice isn't a disconnect. A background-tab lease and the bank are left untouched.
   'opponentConnectionCheck',coalesce(other_loss IS NULL AND theirs.web_background AND stamp>=theirs.seen_at+interval '12 seconds',false));
 END;
 $function$
;

CREATE OR REPLACE FUNCTION public.nardino_web_match_presence_v3_preview(p_room_id uuid, p_departed boolean DEFAULT false, p_background boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select nardino_internal.web_match_presence_fast_preview(p_room_id,p_departed,p_background)
$function$
;

CREATE OR REPLACE FUNCTION public.nardino_web_opening_presence_preview(p_room_id uuid, p_departed boolean DEFAULT false, p_background boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$ select nardino_internal.web_opening_presence_preview(p_room_id,p_departed,p_background) $function$
;

drop function if exists public.nardino_web_match_presence_v4(uuid,uuid,bigint,boolean,boolean,boolean,boolean);
commit;
