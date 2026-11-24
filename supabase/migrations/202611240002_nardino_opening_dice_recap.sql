CREATE OR REPLACE FUNCTION public.nardino_game_action(p_room_id uuid, p_action text, p_from integer DEFAULT NULL::integer, p_to integer DEFAULT NULL::integer, p_die integer DEFAULT NULL::integer, p_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_uid uuid:=(select auth.uid());
 v_host uuid;v_guest uuid;v_style text;v_status text;
 v_game public.nardino_live_matches%ROWTYPE;
 v_s jsonb;v_points jsonb;v_side text;v_other text;v_phase text;v_turn text;
 v_white integer;v_black integer;v_roll integer;v_d1 integer;v_d2 integer;
 v_dice integer[];v_rest integer[];v_before integer;v_after integer;v_higher integer;
 v_valid boolean;v_rule text;v_msg text;v_winner text;v_off integer;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Please sign in'; END IF;
 SELECT host_id,guest_id,board_style,status INTO v_host,v_guest,v_style,v_status
 FROM public.nardino_lobby_rooms WHERE id=p_room_id;
 IF NOT FOUND OR v_status<>'active' OR v_guest IS NULL OR v_uid NOT IN (v_host,v_guest) THEN
  RAISE EXCEPTION 'Room not active or you are not a participant'; END IF;
 v_side:=CASE WHEN v_uid=v_host THEN 'w' ELSE 'b' END;
 v_other:=CASE WHEN v_side='w' THEN 'b' ELSE 'w' END;
 v_points:='[-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2]'::jsonb;
 v_s:=jsonb_build_object('points',v_points,'barW',0,'barB',0,'offW',0,'offB',0,
   'phase','opening','turn',null,'remaining','[]'::jsonb,'dice','[]'::jsonb,
   'openingWhite',null,'openingBlack',null,'openingRule','higher',
   'last','Both players: roll one opening die.','winner',null);
 INSERT INTO public.nardino_live_matches(room_id,state)
 VALUES (p_room_id,v_s) ON CONFLICT (room_id) DO NOTHING;
 SELECT * INTO v_game FROM public.nardino_live_matches WHERE room_id=p_room_id FOR UPDATE;
 v_s:=v_game.state;v_phase:=v_s->>'phase';v_turn:=v_s->>'turn';
 IF p_action='open' THEN
   RETURN jsonb_build_object('state',v_s,'version',v_game.version);
 END IF;
 IF p_version IS NULL OR p_version<>v_game.version THEN RAISE EXCEPTION 'State changed. Refresh and try again.'; END IF;
 IF p_action='opening_rule' THEN
    IF v_style<>'traditional' OR v_side<>'w' OR v_phase<>'opening'
       OR v_s->'openingWhite'<>'null'::jsonb OR v_s->'openingBlack'<>'null'::jsonb THEN
       RAISE EXCEPTION 'Cannot change the opening rule now'; END IF;
    IF p_die NOT IN (1,2) THEN RAISE EXCEPTION 'Choose higher (1) or lower (2)'; END IF;
    v_s:=jsonb_set(v_s,'{openingRule}',to_jsonb(CASE WHEN p_die=1 THEN 'higher' ELSE 'lower' END));
 ELSIF p_action='opening_roll' THEN
   IF v_phase<>'opening' THEN RAISE EXCEPTION 'Opening roll already completed'; END IF;
   IF (v_side='w' AND v_s->'openingWhite'<>'null'::jsonb) OR
      (v_side='b' AND v_s->'openingBlack'<>'null'::jsonb) THEN
      RAISE EXCEPTION 'You already rolled your opening die'; END IF;
   v_roll:=1+floor(random()*6)::integer;
   v_s:=jsonb_set(v_s,CASE WHEN v_side='w' THEN '{openingWhite}'::text[] ELSE '{openingBlack}'::text[] END,to_jsonb(v_roll));
   IF v_s->'openingWhite'<>'null'::jsonb AND v_s->'openingBlack'<>'null'::jsonb THEN
     v_white:=(v_s->>'openingWhite')::int;v_black:=(v_s->>'openingBlack')::int;
     v_s:=v_s||jsonb_build_object('openingDisplayDice',jsonb_build_array(v_white,v_black),'openingDisplayUntil',(clock_timestamp()+interval '1800 milliseconds')::text);
     IF v_white=v_black THEN
        v_s:=jsonb_set(jsonb_set(v_s,'{openingWhite}','null'::jsonb),'{openingBlack}','null'::jsonb);
        v_s:=jsonb_set(v_s,'{last}',to_jsonb('Tie: '||v_white||' and '||v_black||'. Roll one die each again.'));
     ELSE
        v_rule:='higher';
        v_turn:=CASE WHEN (v_white>v_black)=(v_rule='higher') THEN 'w' ELSE 'b' END;
        v_s:=jsonb_set(v_s,'{turn}',to_jsonb(v_turn));
        IF v_style='traditional' THEN
           v_s:=jsonb_set(v_s,'{phase}',to_jsonb('roll'::text));
           v_s:=jsonb_set(v_s,'{last}',to_jsonb('Traditional opening: starter rolls two fresh dice.'::text));
        ELSE
           v_s:=jsonb_set(v_s,'{phase}',to_jsonb('move'::text));
           v_dice:=ARRAY[v_white,v_black];
           v_s:=jsonb_set(jsonb_set(v_s,'{dice}',to_jsonb(v_dice)),'{remaining}',to_jsonb(v_dice));
           v_s:=jsonb_set(v_s,'{last}',to_jsonb('Opening dice: '||v_white||' and '||v_black||'.'));
        END IF;
     END IF;
   ELSE
     v_s:=jsonb_set(v_s,'{last}',to_jsonb('Opening die rolled. Waiting for the other player.'::text));
   END IF;
 ELSIF p_action='roll' THEN
   IF v_phase<>'roll' OR v_turn IS DISTINCT FROM v_side THEN
     RAISE EXCEPTION 'It is not your turn to roll'; END IF;
   v_d1:=1+floor(random()*6)::integer;v_d2:=1+floor(random()*6)::integer;
   v_dice:=CASE WHEN v_d1=v_d2 THEN ARRAY[v_d1,v_d1,v_d1,v_d1] ELSE ARRAY[v_d1,v_d2] END;
   v_s:=jsonb_set(jsonb_set(v_s,'{dice}',to_jsonb(ARRAY[v_d1,v_d2])),'{remaining}',to_jsonb(v_dice));
   v_s:=jsonb_set(v_s,'{phase}',to_jsonb('move'::text));
   v_s:=jsonb_set(v_s,'{last}',to_jsonb('Rolled '||v_d1||' and '||v_d2||'.'));
   IF public.nardino_game_maxmoves(v_s,v_side,v_dice)=0 THEN
      v_s:=jsonb_set(jsonb_set(v_s,'{phase}',to_jsonb('roll'::text)),'{turn}',to_jsonb(v_other));
      v_s:=jsonb_set(v_s,'{remaining}','[]'::jsonb);
      v_s:=jsonb_set(v_s,'{last}',to_jsonb('No legal moves. Turn passed.'::text));
   END IF;
 ELSIF p_action='move' THEN
   IF v_phase<>'move' OR v_turn IS DISTINCT FROM v_side THEN
      RAISE EXCEPTION 'It is not your turn to move'; END IF;
   IF p_from IS NULL OR p_to IS NULL OR p_die NOT BETWEEN 1 AND 6 THEN
      RAISE EXCEPTION 'Choose a die and a legal checker move'; END IF;
   SELECT coalesce(array_agg(d::int ORDER BY ord),'{}'::integer[]) INTO v_dice
   FROM jsonb_array_elements_text(v_s->'remaining') WITH ORDINALITY AS x(d,ord);
   IF NOT p_die=ANY(v_dice) THEN RAISE EXCEPTION 'Die is already used'; END IF;
   SELECT EXISTS (SELECT 1 FROM public.nardino_game_steps(v_s,v_side,p_die) m
                   WHERE m.from_point=p_from AND m.to_point=p_to) INTO v_valid;
   IF NOT v_valid THEN RAISE EXCEPTION 'Illegal checker move'; END IF;
   v_before:=public.nardino_game_maxmoves(v_s,v_side,v_dice);
   SELECT coalesce(array_agg(d ORDER BY ord),'{}'::integer[]) INTO v_rest
   FROM unnest(v_dice) WITH ORDINALITY AS x(d,ord) WHERE ord<>array_position(v_dice,p_die);
   v_s:=public.nardino_game_simulate(v_s,v_side,p_from,p_to);
   v_after:=public.nardino_game_maxmoves(v_s,v_side,v_rest);
   IF 1+v_after<v_before THEN RAISE EXCEPTION 'You must use the maximum number of dice'; END IF;
   IF v_before=1 AND cardinality(v_dice)>1 AND (SELECT count(DISTINCT z) FROM unnest(v_dice) z)>1 THEN
      SELECT max(d) INTO v_higher FROM unnest(v_dice) d
       WHERE EXISTS (SELECT 1 FROM public.nardino_game_steps(v_game.state,v_side,d));
      IF p_die<v_higher THEN RAISE EXCEPTION 'You must play the higher die'; END IF;
   END IF;
   v_s:=jsonb_set(v_s,'{remaining}',to_jsonb(v_rest));
   v_s:=jsonb_set(v_s,'{last}',to_jsonb('Played '||p_die||': '||p_from||' → '||p_to||'.'));
   v_off:=(v_s->>(CASE WHEN v_side='w' THEN 'offW' ELSE 'offB' END))::int;
   IF v_off=15 THEN
      v_s:=jsonb_set(jsonb_set(v_s,'{phase}',to_jsonb('finished'::text)),'{winner}',to_jsonb(v_side));
      v_s:=jsonb_set(v_s,'{last}',to_jsonb('All 15 checkers borne off. Game finished.'::text));
   ELSIF cardinality(v_rest)=0 OR v_after=0 THEN
      v_s:=jsonb_set(jsonb_set(v_s,'{phase}',to_jsonb('roll'::text)),'{turn}',to_jsonb(v_other));
      v_s:=jsonb_set(v_s,'{remaining}','[]'::jsonb);
   END IF;
 ELSE RAISE EXCEPTION 'Unsupported game action'; END IF;
 UPDATE public.nardino_live_matches SET state=v_s,version=version+1,updated_at=now() WHERE room_id=p_room_id
 RETURNING * INTO v_game;
 RETURN jsonb_build_object('state',v_game.state,'version',v_game.version);
END $function$;
CREATE OR REPLACE FUNCTION public.nardino_game_action_v75(p_room_id uuid, p_action text, p_from integer DEFAULT NULL::integer, p_to integer DEFAULT NULL::integer, p_die integer DEFAULT NULL::integer, p_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_uid uuid:=(select auth.uid());
 v_host uuid;v_guest uuid;v_status text;v_length text;
 v_side text;v_other text;v_game public.nardino_live_matches%rowtype;
 v_state jsonb;v_new jsonb;v_result jsonb;v_now timestamptz:=clock_timestamp();
 v_start timestamptz;v_elapsed numeric;v_bank numeric;v_bankkey text;v_points integer;
 v_stack jsonb;v_last jsonb;v_turn text;v_phase text;v_rest integer[];v_max integer;
 v_changed boolean:=false;
begin
 if v_uid is null then raise exception 'Sign in to the match first';end if;
 select host_id,guest_id,status,match_length into v_host,v_guest,v_status,v_length
 from public.nardino_lobby_rooms where id=p_room_id;
 if not found or v_status<>'active' or v_guest is null or v_uid not in(v_host,v_guest) then
  raise exception 'Room is not accepted or this account is not a participant';
 end if;
 v_side:=case when v_uid=v_host then 'w' else 'b' end;
 v_other:=case when v_side='w' then 'b' else 'w' end;
 perform public.nardino_game_action(p_room_id,'open');
 select * into v_game from public.nardino_live_matches where room_id=p_room_id for update;
 v_state:=v_game.state;v_turn:=v_state->>'turn';v_phase:=v_state->>'phase';
 v_points:=greatest(1,least(25,coalesce(nullif(split_part(v_length,':',1),'')::integer,1)));
 if not(v_state?'bankW') then
  v_state:=v_state||jsonb_build_object('bankW',v_points*120,'bankB',v_points*120,'undoStack','[]'::jsonb);
  v_changed:=true;
 end if;
 if v_turn is not null and v_phase<>'finished' and not(v_state?'turnStartedAt') then
  v_state:=jsonb_set(v_state,'{turnStartedAt}',to_jsonb(v_now::text));v_changed:=true;
 end if;
 if v_turn in('w','b') and v_phase<>'finished' and v_state?'turnStartedAt' then
  v_start:=(v_state->>'turnStartedAt')::timestamptz;
  v_elapsed:=greatest(0,extract(epoch from(v_now-v_start)));
  v_bankkey:=case when v_turn='w' then 'bankW' else 'bankB' end;
  v_bank:=coalesce((v_state->>v_bankkey)::numeric,0);
  if v_elapsed>=12+v_bank then
   v_state:=v_state||jsonb_build_object('phase','finished','winner',case when v_turn='w' then 'b' else 'w' end,
    'last','Time bank exhausted. Game lost on time.','timedOut',true);
   v_changed:=true;v_phase:='finished';
  end if;
 end if;
 if v_changed then
  update public.nardino_live_matches set state=v_state,version=version+1,updated_at=v_now
  where room_id=p_room_id returning * into v_game;
 end if;
 if p_action='open' then
  return jsonb_build_object('state',v_game.state,'version',v_game.version,
    'serverTimeMs',floor(extract(epoch from v_now)*1000)::bigint);
 end if;
 if p_version is null or p_version<>v_game.version then
  raise exception 'Match state changed. Refresh and retry.';
 end if;
 if v_phase='finished' then raise exception 'This game is finished';end if;
 if p_action in('opening_rule','opening_roll','roll','move') then
  v_result:=public.nardino_game_action(p_room_id,p_action,p_from,p_to,p_die,v_game.version);
  v_new:=v_result->'state';
  if p_action='move' then
   v_stack:=coalesce(v_state->'undoStack','[]'::jsonb);
   v_stack:=v_stack||jsonb_build_array(v_state-'undoStack');
   v_new:=jsonb_set(v_new,'{undoStack}',v_stack);
   if v_new->>'phase'='roll' and v_new->>'turn'=v_other then
    v_new:=jsonb_set(jsonb_set(v_new,'{phase}',to_jsonb('ready_end'::text)),'{turn}',to_jsonb(v_side));
   end if;
  elsif p_action in('roll','opening_roll') then
   v_new:=jsonb_set(v_new,'{undoStack}','[]'::jsonb);
  end if;
  if(v_new->>'turn') is distinct from v_turn and(v_new->>'turn') in('w','b') then
   v_new:=jsonb_set(v_new,'{turnStartedAt}',to_jsonb((case when p_action='opening_roll' then greatest(v_now,(v_new->>'openingDisplayUntil')::timestamptz) else v_now end)::text));
  end if;
  if p_action='roll' and(v_new->>'turn')=v_other then
   v_bankkey:=case when v_side='w' then 'bankW' else 'bankB' end;
   if v_state?'turnStartedAt' then
    v_elapsed:=greatest(0,extract(epoch from(v_now-(v_state->>'turnStartedAt')::timestamptz)));
    v_bank:=greatest(0,(v_state->>v_bankkey)::numeric-greatest(0,v_elapsed-12));
    v_new:=jsonb_set(v_new,array[v_bankkey],to_jsonb(v_bank));
   end if;
  end if;
  update public.nardino_live_matches set state=v_new,version=version+1,updated_at=v_now
   where room_id=p_room_id returning * into v_game;
 elsif p_action='undo' then
  if v_turn<>v_side or v_phase not in('move','ready_end') then raise exception 'Not your move to undo';end if;
  v_stack:=coalesce(v_state->'undoStack','[]'::jsonb);
  if jsonb_array_length(v_stack)=0 then raise exception 'No checker move to undo';end if;
  v_last:=v_stack->(jsonb_array_length(v_stack)-1);
  v_new:=v_last||jsonb_build_object('undoStack',v_stack-(jsonb_array_length(v_stack)-1));
  v_new:=v_new||jsonb_build_object('bankW',v_state->'bankW','bankB',v_state->'bankB');
  if v_state?'turnStartedAt' then v_new:=jsonb_set(v_new,'{turnStartedAt}',v_state->'turnStartedAt');end if;
  update public.nardino_live_matches set state=v_new,version=version+1,updated_at=v_now
   where room_id=p_room_id returning * into v_game;
 elsif p_action='end_turn' then
  if v_turn<>v_side or v_phase not in('move','ready_end') then raise exception 'Not your turn to finish';end if;
  if v_phase='move' then
   select coalesce(array_agg(value::integer),'{}'::integer[]) into v_rest
   from jsonb_array_elements_text(coalesce(v_state->'remaining','[]'::jsonb)) value;
   v_max:=public.nardino_game_maxmoves(v_state,v_side,v_rest);
   if v_max>0 then raise exception 'Play all required legal moves before ending the turn';end if;
  end if;
  v_bankkey:=case when v_side='w' then 'bankW' else 'bankB' end;
  if v_state?'turnStartedAt' then
   v_elapsed:=greatest(0,extract(epoch from(v_now-(v_state->>'turnStartedAt')::timestamptz)));
   v_bank:=greatest(0,(v_state->>v_bankkey)::numeric-greatest(0,v_elapsed-12));
   v_state:=jsonb_set(v_state,array[v_bankkey],to_jsonb(v_bank));
  end if;
  v_new:=v_state||jsonb_build_object('phase','roll','turn',v_other,'dice','[]'::jsonb,
   'remaining','[]'::jsonb,'undoStack','[]'::jsonb,'turnStartedAt',v_now::text,
   'last','Turn ended. Opponent to roll.');
  update public.nardino_live_matches set state=v_new,version=version+1,updated_at=v_now
   where room_id=p_room_id returning * into v_game;
 else
  raise exception 'Unsupported match action';
 end if;
 return jsonb_build_object('state',v_game.state,'version',v_game.version,
  'serverTimeMs',floor(extract(epoch from v_now)*1000)::bigint);
end;$function$;