-- Run ONLY on an isolated staging Supabase database after applying all three
-- 20261121 tournament migrations. This script reads schema metadata; it never
-- creates tournaments, changes game results or touches production data.
do $checks$
declare v_missing text; v_count int;
begin
 select string_agg(required.name, ', ') into v_missing
 from (values
 ('nardino_tournaments'),('nardino_tournament_entries'),
 ('nardino_tournament_bracket'),('nardino_tournament_audit')
 ) as required(name)
 where to_regclass('public.'||required.name) is null;
 if v_missing is not null then raise exception 'Missing tournament tables: %',v_missing; end if;

 select string_agg(required.name, ', ') into v_missing
 from (values
 ('nardino_tournament_create(text,text,text,timestamp with time zone)'),
 ('nardino_tournament_register(uuid,text)'),
 ('nardino_tournament_draw(uuid,uuid[])'),
 ('nardino_tournament_result(uuid,integer,integer)'),
 ('nardino_tournament_correct_result(uuid,integer,integer)'),
 ('nardino_tournament_my_entry(uuid)'),
 ('nardino_tournament_withdraw(uuid)'),
 ('nardino_tournament_remove_entry(uuid,uuid)'),
 ('nardino_tournament_link_online(uuid,uuid)'),
 ('nardino_tournament_import_online(uuid)'),
 ('nardino_tournament_online_result_trigger()')
 ) as required(name)
 where to_regprocedure('public.'||required.name) is null;
 if v_missing is not null then raise exception 'Missing RPCs: %',v_missing; end if;

 select count(*) into v_count
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname in
 ('nardino_tournaments','nardino_tournament_entries',
  'nardino_tournament_bracket','nardino_tournament_audit')
 and c.relrowsecurity;
 if v_count<>4 then raise exception 'RLS must be enabled on all four tournament tables'; end if;

 if has_table_privilege('authenticated','public.nardino_tournament_entries','INSERT')
    or has_table_privilege('authenticated','public.nardino_tournament_entries','UPDATE')
    or has_table_privilege('authenticated','public.nardino_tournament_entries','DELETE')
 then raise exception 'Authenticated role must not write entries directly'; end if;
 if has_column_privilege('authenticated','public.nardino_tournament_entries','user_id','SELECT')
 then raise exception 'Entrant user_id is readable by authenticated role'; end if;
 if not has_function_privilege('authenticated','public.nardino_tournament_draw(uuid,uuid[])','EXECUTE')
 then raise exception 'Draw RPC grant missing'; end if;
 if has_function_privilege('anon','public.nardino_tournament_draw(uuid,uuid[])','EXECUTE')
 then raise exception 'Anonymous role can draw tournaments'; end if;

 select count(*) into v_count from pg_trigger
 where tgrelid='public.nardino_match_results'::regclass
 and tgname='nardino_tournament_auto_result' and not tgisinternal and tgenabled='O';
 if v_count<>1 then raise exception 'Online result trigger missing or disabled'; end if;

 raise notice 'PASS: tournament schema, RLS, grants, RPCs and result trigger present';
end $checks$;
