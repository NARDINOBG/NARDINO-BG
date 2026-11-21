-- On each authoritative open, pass the roll turn if a barred checker has
-- no possible entry on ANY of the six points. No dice are generated.
DO $migration$
DECLARE fn text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO fn FROM pg_proc p
 JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='nardino_game_action_v78';
 IF fn IS NULL OR position('if p_action=''open'' then' IN fn)=0 THEN
  RAISE EXCEPTION 'Unexpected v78 function; abort';
 END IF;
 IF position('blockedBarSide' IN fn)>0 THEN RETURN; END IF;
 fn:=replace(fn,'if p_action=''open'' then',
 $injected$if p_action='open' and v_state->>'phase'='roll'
    and v_state->>'turn' in ('w','b')
    and (case when v_state->>'turn'='w'
              then coalesce((v_state->>'barW')::integer,0)
              else coalesce((v_state->>'barB')::integer,0) end)>0
    and (select count(*)=6 from jsonb_array_elements_text(v_state->'points')
         with ordinality as p(n,i)
         where (v_state->>'turn'='w' and i between 19 and 24 and n::integer<=-2)
            or (v_state->>'turn'='b' and i between 1 and 6 and n::integer>=2))
 THEN
    v_state:=v_state||jsonb_build_object(
      'blockedBarSide',v_state->>'turn',
      'turn',case when v_state->>'turn'='w' then 'b' else 'w' end,
      'turnStartedAt',v_time::text,
      'last','No legal bar entry: turn passed without rolling.');
    update public.nardino_live_matches
      set state=v_state,version=version+1,updated_at=v_time
      where room_id=p_room_id returning * into v_game;
 END IF;
 if p_action='open' then$injected$);
 EXECUTE fn;
END $migration$;