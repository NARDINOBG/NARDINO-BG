-- Read-only staging readiness gate. Run ONLY on isolated project tpoujqtkcdimbpzncpsp.
-- Any missing dependency is a blocker; this script does not modify data.
DO $$
DECLARE missing text[];
BEGIN
 IF current_database() IS NULL THEN RAISE EXCEPTION 'Database unavailable'; END IF;
 SELECT array_agg(required.name ORDER BY required.name) INTO missing
 FROM (VALUES
 ('nardino_lobby_rooms'),('nardino_live_matches'),('nardino_match_results'),
 ('nardino_quick_chat_messages')) required(name)
 WHERE to_regclass('public.'||required.name) IS NULL;
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing tables: %',missing; END IF;
 SELECT array_agg(required.col ORDER BY required.col) INTO missing
 FROM (VALUES
 ('nardino_lobby_rooms','status'),('nardino_lobby_rooms','board_style'),
 ('nardino_lobby_rooms','host_id'),('nardino_lobby_rooms','guest_id'),
 ('nardino_live_matches','room_id'),('nardino_live_matches','state'),
 ('nardino_quick_chat_messages','room_id'),('nardino_quick_chat_messages','sender_id'))
 required(tbl,col)
 WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns c
 WHERE c.table_schema='public' AND c.table_name=required.tbl AND c.column_name=required.col);
 IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing game columns: %',missing; END IF;
 IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity)
 THEN RAISE EXCEPTION 'Public table without RLS'; END IF;
 IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.prosecdef AND has_function_privilege('anon',p.oid,'EXECUTE'))
 THEN RAISE EXCEPTION 'Anonymous SECURITY DEFINER RPC is executable'; END IF;
 RAISE NOTICE 'Static schema/security checks passed. Browser/game tests still required.';
END $$;
