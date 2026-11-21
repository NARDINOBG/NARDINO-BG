-- Staging only: disable the v78 automatic opening roll.
-- Existing v77/v75 opening_roll action remains authoritative and rolls each player's die.
DO $$
DECLARE fn text; first_pos integer; last_pos integer;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO fn
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='nardino_game_action_v78';
 IF fn IS NULL THEN RAISE EXCEPTION 'Missing v78 function'; END IF;
 first_pos:=position(' if v_state->>''phase''=''opening'' and v_state->''openingWhite''=''null''::jsonb' in lower(fn));
 IF first_pos=0 THEN RAISE EXCEPTION 'Unexpected v78 opening code; abort'; END IF;
 last_pos:=position(' if p_action=''open'' then' in lower(substring(fn from first_pos)));
 IF last_pos=0 THEN RAISE EXCEPTION 'Opening block end not found'; END IF;
 fn:=substring(fn from 1 for first_pos-1)||E' -- Opening dice are rolled by each player via opening_roll.\n '||
      substring(fn from first_pos+last_pos-1);
 EXECUTE fn;
END $$;
