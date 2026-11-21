-- Staging-only candidate. Not applied to production.
-- Review lock order and test concurrent moves on an isolated database.
CREATE OR REPLACE FUNCTION public.nardino_game_action_v88(p_room_id uuid, p_action text, p_from integer DEFAULT NULL::integer, p_to integer DEFAULT NULL::integer, p_die integer DEFAULT NULL::integer, p_version bigint DEFAULT NULL::bigint, p_choice text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 r record; s jsonb; outj jsonb; side_ text; sign_ int; home_hit int;
 dice_ int[]; higher_ int; best_ int; high_best int; d int; f int; t int;
 hit_ boolean; newmarker int; points_ jsonb; own_ int; dest_ int;
 outside_count int; last_out int;
BEGIN
 SELECT host_id,guest_id,board_style,status INTO r
 FROM public.nardino_lobby_rooms WHERE id=p_room_id;
 IF NOT FOUND OR r.status<>'active' OR auth.uid() IS NULL
    OR auth.uid() NOT IN (r.host_id,r.guest_id) THEN
  RAISE EXCEPTION 'Not a participant in an active room';
 END IF;
 IF r.board_style IS DISTINCT FROM 'traditional' THEN
  RETURN public.nardino_game_action_v78(p_room_id,p_action,p_from,p_to,p_die,p_version,p_choice);
 END IF;
 side_:=CASE WHEN auth.uid()=r.host_id THEN 'w' ELSE 'b' END;
 sign_:=CASE WHEN side_='w' THEN 1 ELSE -1 END;
 IF p_action='undo' THEN RAISE EXCEPTION 'Traditional touch-move rule: undo is not allowed'; END IF;
 IF p_action='offer_double' THEN RAISE EXCEPTION 'No doubling cube in traditional play'; END IF;
 IF p_action='move' THEN
  -- Serialize traditional rule checks with all game actions.
  -- The lock is held through nested v78/v77 calls and the marker update.
  SELECT state INTO s FROM public.nardino_live_matches WHERE room_id=p_room_id FOR UPDATE;
  IF s IS NULL THEN RAISE EXCEPTION 'Game not initialized'; END IF;
  IF s->>'turn'<>side_ OR s->>'phase'<>'move' THEN
   RAISE EXCEPTION 'Not your turn to move'; END IF;
  points_:=s->'points';
  own_:=CASE WHEN p_from BETWEEN 1 AND 24 THEN (points_->>(p_from-1))::int*sign_ ELSE 0 END;
  dest_:=CASE WHEN p_to BETWEEN 1 AND 24 THEN (points_->>(p_to-1))::int*sign_ ELSE 0 END;
  IF coalesce((s->>'traditionalHitPoint')::int,0)=p_from
      AND own_=1 AND dest_>0 THEN
   RAISE EXCEPTION 'Traditional rule: the hitting checker cannot cover itself in its home board';
  END IF;
  SELECT coalesce(array_agg(value::int),ARRAY[]::int[]) INTO dice_
   FROM jsonb_array_elements_text(coalesce(s->'remaining','[]'::jsonb)) value;
  IF cardinality(dice_)=2 AND dice_[1]<>dice_[2] THEN
   higher_:=greatest(dice_[1],dice_[2]);
   best_:=public.nardino_game_maxmoves(s,side_,dice_);
   high_best:=0;
   FOR f,t IN SELECT from_point,to_point FROM public.nardino_game_steps(s,side_,higher_) LOOP
    high_best:=greatest(high_best,1+public.nardino_game_maxmoves(
      public.nardino_game_simulate(s,side_,f,t),side_,ARRAY[least(dice_[1],dice_[2])]));
   END LOOP;
   IF p_die<>higher_ AND high_best=best_ AND best_>0 THEN
    RAISE EXCEPTION 'Traditional rule: play the higher die first';
   END IF;
   SELECT count(*),max(i) INTO outside_count,last_out FROM
    (SELECT i FROM jsonb_array_elements_text(points_) WITH ORDINALITY a(v,i)
     WHERE (v::int*sign_)>0 AND
       ((side_='w' AND i>6) OR (side_='b' AND i<19))) z;
   IF outside_count=1 AND p_from IS DISTINCT FROM last_out
      AND p_die=higher_ AND EXISTS (
        SELECT 1 FROM public.nardino_game_steps(s,side_,higher_) q
        WHERE q.from_point=last_out AND
          ((side_='w' AND q.to_point BETWEEN 1 AND 6)
           OR (side_='b' AND q.to_point BETWEEN 19 AND 24))) THEN
    RAISE EXCEPTION 'Traditional rule: bring the last outside checker home with the higher die';
   END IF;
  END IF;
 END IF;
 outj:=public.nardino_game_action_v78(p_room_id,p_action,p_from,p_to,p_die,p_version,p_choice);
 IF p_action='move' THEN
  s:=outj->'state';
  newmarker:=coalesce((s->>'traditionalHitPoint')::int,0);
  IF newmarker=p_from THEN newmarker:=0; END IF;
  IF p_to BETWEEN 1 AND 24 AND
    ((side_='w' AND p_to BETWEEN 1 AND 6) OR (side_='b' AND p_to BETWEEN 19 AND 24))
    AND dest_=-1 THEN newmarker:=p_to; END IF;
  IF s->>'phase' IN ('ready_end','finished') THEN newmarker:=0; END IF;
  UPDATE public.nardino_live_matches SET state=jsonb_set(state,'{traditionalHitPoint}',to_jsonb(newmarker))
   WHERE room_id=p_room_id;
  outj:=jsonb_set(outj,'{state,traditionalHitPoint}',to_jsonb(newmarker),true);
 ELSIF p_action IN ('end_turn','roll','opening_roll') THEN
  UPDATE public.nardino_live_matches SET state=jsonb_set(state,'{traditionalHitPoint}','0'::jsonb)
   WHERE room_id=p_room_id AND coalesce((state->>'traditionalHitPoint')::int,0)<>0;
  outj:=jsonb_set(outj,'{state,traditionalHitPoint}','0'::jsonb,true);
 END IF;
 RETURN outj;
END $function$
;
