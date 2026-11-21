-- STAGING ONLY: bind an online game to a bracket match and import verified server result.
-- Apply only AFTER 20261121_tournament_management_staging.sql on isolated Supabase.
alter table public.nardino_tournament_bracket
 add column if not exists online_room_id uuid unique references public.nardino_lobby_rooms(id),
 add column if not exists online_linked_at timestamptz,
 add column if not exists online_result_id uuid unique references public.nardino_match_results(id);

create or replace function public.nardino_tournament_link_online(p_match uuid,p_room uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.nardino_tournament_bracket%rowtype;
 v_tid uuid; v_room public.nardino_lobby_rooms%rowtype;
 v_a uuid; v_b uuid;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 select tournament_id into v_tid from public.nardino_tournament_bracket where id=p_match;
 if v_tid is null then raise exception 'Bracket match not found'; end if;
 perform 1 from public.nardino_tournaments where id=v_tid and status='running' and format='online' for update;
 if not found then raise exception 'Online tournament must be running'; end if;
 select * into m from public.nardino_tournament_bracket where id=p_match for update;
 if m.completed_at is not null or m.entry_a is null or m.entry_b is null then raise exception 'Match not ready'; end if;
 select user_id into v_a from public.nardino_tournament_entries where id=m.entry_a and tournament_id=v_tid;
 select user_id into v_b from public.nardino_tournament_entries where id=m.entry_b and tournament_id=v_tid;
 select * into v_room from public.nardino_lobby_rooms where id=p_room;
 if not found then raise exception 'Room not found'; end if;
 if not ((v_room.host_id=v_a and v_room.guest_id=v_b) or (v_room.host_id=v_b and v_room.guest_id=v_a))
 then raise exception 'Room participants do not match bracket'; end if;
 if m.online_room_id is not null and m.online_room_id<>p_room then raise exception 'Room already linked'; end if;
 update public.nardino_tournament_bracket set online_room_id=p_room,online_linked_at=coalesce(online_linked_at,now()) where id=p_match;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(v_tid,auth.uid(),'online_room_linked',jsonb_build_object('match',p_match,'room',p_room));
end $$;

create or replace function public.nardino_tournament_import_online(p_match uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare m public.nardino_tournament_bracket%rowtype;
 v_tid uuid; v_result public.nardino_match_results%rowtype;
 v_a uuid; v_b uuid; v_score_a int; v_score_b int;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 select tournament_id into v_tid from public.nardino_tournament_bracket where id=p_match;
 if v_tid is null then raise exception 'Bracket match not found'; end if;
 perform 1 from public.nardino_tournaments where id=v_tid and status='running' and format='online' for update;
 if not found then raise exception 'Online tournament not running'; end if;
 select * into m from public.nardino_tournament_bracket where id=p_match for update;
 if m.completed_at is not null then return false; end if;
 if m.online_room_id is null or m.entry_a is null or m.entry_b is null then raise exception 'Link room first'; end if;
 select user_id into v_a from public.nardino_tournament_entries where tournament_id=v_tid and id=m.entry_a;
 select user_id into v_b from public.nardino_tournament_entries where tournament_id=v_tid and id=m.entry_b;
 select * into v_result from public.nardino_match_results
 where room_id=m.online_room_id and finished_at>=m.online_linked_at and winner_id in (v_a,v_b)
   and ((host_id=v_a and guest_id=v_b) or (host_id=v_b and guest_id=v_a))
 order by finished_at desc limit 1;
 if not found then return false; end if;
 if exists(select 1 from public.nardino_tournament_bracket where online_result_id=v_result.id) then
   raise exception 'Game result already consumed';
 end if;
 -- nardino_match_results score_white is host/white and score_black is guest/black.
 v_score_a:=case when v_result.host_id=v_a then v_result.score_white else v_result.score_black end;
 v_score_b:=case when v_result.host_id=v_b then v_result.score_white else v_result.score_black end;
 if v_score_a=v_score_b or v_score_a not between 0 and 999 or v_score_b not between 0 and 999 then
   raise exception 'Invalid authoritative result scores';
 end if;
 if (v_score_a>v_score_b) is distinct from (v_result.winner_id=v_a)
    or (v_result.winner_side='w') is distinct from (v_result.winner_id=v_result.host_id) then
   raise exception 'Winner and scores disagree';
 end if;
 -- Reuse the admin-only audited result flow; tournament lock already held.
 perform public.nardino_tournament_result(p_match,v_score_a,v_score_b);
 update public.nardino_tournament_bracket set online_result_id=v_result.id where id=p_match;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(v_tid,auth.uid(),'online_result_imported',
 jsonb_build_object('match',p_match,'room',m.online_room_id,'result',v_result.id));
 return true;
end $$;
revoke all on function public.nardino_tournament_link_online(uuid,uuid),public.nardino_tournament_import_online(uuid) from public;
grant execute on function public.nardino_tournament_link_online(uuid,uuid),public.nardino_tournament_import_online(uuid) to authenticated;
