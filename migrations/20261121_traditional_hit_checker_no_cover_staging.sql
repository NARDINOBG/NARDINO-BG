-- Traditional Iranian hit-and-run protection, staging only.
-- The marker follows the hitting checker throughout the current turn.
-- It cannot land on a friendly occupied point, even after repeated dice.
DO $$
DECLARE fn text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO fn
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='nardino_game_action_v88'
 LIMIT 1;
 IF fn IS NULL THEN RAISE EXCEPTION 'nardino_game_action_v88 is missing'; END IF;
 IF position('AND own_=1 AND dest_>0' IN fn)=0
    OR position('IF newmarker=p_from THEN newmarker:=0; END IF;' IN fn)=0
 THEN RAISE EXCEPTION 'Unexpected v88 function body; review before applying'; END IF;
 fn:=replace(fn,'AND own_=1 AND dest_>0','AND dest_>0');
 fn:=replace(fn,'IF newmarker=p_from THEN newmarker:=0; END IF;',
 'IF newmarker=p_from THEN newmarker:=CASE WHEN p_to BETWEEN 1 AND 24 THEN p_to ELSE 0 END; END IF;');
 EXECUTE fn;
END $$;
