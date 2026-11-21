alter table public.nardino_lobby_rooms add column if not exists doubling_enabled boolean not null default true;
DO $$
DECLARE fn text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO fn FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='nardino_game_action_v77';
 IF fn IS NULL THEN RAISE EXCEPTION 'Missing v77'; END IF;
 IF position('Room doubling is disabled' IN fn)>0 THEN RETURN; END IF;
 IF position('v_side:=case when v_uid=v_host then ''w'' else ''b'' end;' IN fn)=0 THEN RAISE EXCEPTION 'Unexpected v77'; END IF;
 fn:=replace(fn,'v_side:=case when v_uid=v_host then ''w'' else ''b'' end;',
 'if p_action=''offer_double'' and (v_style<>''modern'' or not coalesce((select doubling_enabled from public.nardino_lobby_rooms where id=p_room_id),false)) then raise exception ''Room doubling is disabled''; end if;
 v_side:=case when v_uid=v_host then ''w'' else ''b'' end;');
 EXECUTE fn;
END $$;