-- Transactional staging-only end-to-end test. All synthetic users and tournament rows roll back.
begin;
do $smoke$
declare t uuid; m uuid; i int; cnt int; v_status text;
begin
 for i in 1..4 loop
  insert into auth.users(id) values (('00000000-0000-4000-8000-0000000000'||lpad(i::text,2,'0'))::uuid);
 end loop;
 insert into public.admin_users(user_id) values ('00000000-0000-4000-8000-000000000001');
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 t:=public.nardino_tournament_create('STAGING_E2E','in_person','manual',null);
 for i in 1..4 loop
  perform set_config('request.jwt.claim.sub',('00000000-0000-4000-8000-0000000000'||lpad(i::text,2,'0')),true);
  perform public.nardino_tournament_register(t,'Player '||i);
 end loop;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 perform public.nardino_tournament_draw(t);
 select count(*) into cnt from public.nardino_tournament_bracket where tournament_id=t;
 if cnt<>3 then raise exception 'expected 3 bracket matches got %',cnt; end if;
 for m in select id from public.nardino_tournament_bracket where tournament_id=t and round_no=1 order by match_no loop
  perform public.nardino_tournament_result(m,1,0);
 end loop;
 select id into m from public.nardino_tournament_bracket where tournament_id=t and round_no=2;
 perform public.nardino_tournament_result(m,1,0);
 select status into v_status from public.nardino_tournaments where id=t;
 if v_status <> 'completed' then raise exception 'expected completed got %',v_status; end if;
 raise notice 'PASS: four entrants, draw, semifinals, final, champion';
end $smoke$;
rollback;