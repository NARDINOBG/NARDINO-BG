-- STAGING ONLY. Apply after tournament foundation and online-result migration.
-- Import verified game outcomes immediately when the existing game writes its result.
-- No change to the existing game writer or production tables is required until release.
create or replace function public.nardino_tournament_online_result_trigger()
returns trigger language plpgsql security definer set search_path = '' as $tournament_trigger$
declare m public.nardino_tournament_bracket%rowtype;
 v_tid uuid; v_a uuid; v_b uuid; v_winner uuid; v_next uuid;
 v_round int; v_max int; v_final public.nardino_tournament_bracket%rowtype;
begin
 -- Only a room explicitly linked before the game ended can affect a tournament.
 select tournament_id into v_tid from public.nardino_tournament_bracket
 where online_room_id=new.room_id and online_result_id is null
   and online_linked_at is not null and new.finished_at>=online_linked_at;
 if not found then return new; end if;
 perform 1 from public.nardino_tournaments
 where id=v_tid and status='running' and format='online' for update;
 if not found then return new; end if;
 select * into m from public.nardino_tournament_bracket
 where online_room_id=new.room_id and tournament_id=v_tid for update;
 if m.completed_at is not null or m.online_result_id is not null
    or m.entry_a is null or m.entry_b is null then return new; end if;
 select user_id into v_a from public.nardino_tournament_entries
 where tournament_id=v_tid and id=m.entry_a;
 select user_id into v_b from public.nardino_tournament_entries
 where tournament_id=v_tid and id=m.entry_b;
 if not ((new.host_id=v_a and new.guest_id=v_b)
      or (new.host_id=v_b and new.guest_id=v_a)) then return new; end if;
 if new.winner_id not in (v_a,v_b) or new.winner_side not in ('w','b')
    or new.score_white is null or new.score_black is null
    or new.score_white=new.score_black or new.score_white<0 or new.score_black<0
 then return new; end if;
 -- Advance by winner ID; do not infer player colour from room host/guest.
 v_winner:=case when new.winner_id=v_a then m.entry_a else m.entry_b end;
 update public.nardino_tournament_bracket set
   winner_entry=v_winner,score_a=case when v_winner=m.entry_a then 1 else 0 end,
   score_b=case when v_winner=m.entry_b then 1 else 0 end,
   completed_at=now(),online_result_id=new.id where id=m.id;
 select id into v_next from public.nardino_tournament_bracket
 where tournament_id=v_tid and round_no=m.round_no+1
   and match_no=(m.match_no+1)/2 for update;
 if found then
   if m.match_no%2=1 then
     update public.nardino_tournament_bracket set entry_a=v_winner
     where id=v_next and entry_a is null;
   else
     update public.nardino_tournament_bracket set entry_b=v_winner
     where id=v_next and entry_b is null;
   end if;
   if not found then raise exception 'Tournament next slot already occupied'; end if;
 else
   update public.nardino_tournaments set status='completed' where id=v_tid;
 end if;
 -- Propagate newly decided byes into later rounds.
 select max(round_no) into v_max from public.nardino_tournament_bracket where tournament_id=v_tid;
 for v_round in 2..coalesce(v_max,1) loop
   update public.nardino_tournament_bracket nxt set
     entry_a=coalesce(odd.winner_entry,nxt.entry_a),
     entry_b=coalesce(even_match.winner_entry,nxt.entry_b)
   from public.nardino_tournament_bracket odd, public.nardino_tournament_bracket even_match
   where nxt.tournament_id=v_tid and nxt.round_no=v_round and nxt.completed_at is null
     and odd.tournament_id=v_tid and odd.round_no=v_round-1 and odd.match_no=nxt.match_no*2-1
     and even_match.tournament_id=v_tid and even_match.round_no=v_round-1 and even_match.match_no=nxt.match_no*2
     and (nxt.entry_a is null or nxt.entry_a=odd.winner_entry)
     and (nxt.entry_b is null or nxt.entry_b=even_match.winner_entry);
   update public.nardino_tournament_bracket nxt set
     winner_entry=coalesce(nxt.entry_a,nxt.entry_b),completed_at=now()
   where nxt.tournament_id=v_tid and nxt.round_no=v_round and nxt.completed_at is null
     and (nxt.entry_a is null or nxt.entry_b is null)
     and exists(select 1 from public.nardino_tournament_bracket p
       where p.tournament_id=v_tid and p.round_no=v_round-1
       and p.match_no=nxt.match_no*2-1 and p.completed_at is not null)
     and exists(select 1 from public.nardino_tournament_bracket p
       where p.tournament_id=v_tid and p.round_no=v_round-1
       and p.match_no=nxt.match_no*2 and p.completed_at is not null);
 end loop;
 select * into v_final from public.nardino_tournament_bracket
 where tournament_id=v_tid and round_no=v_max and match_no=1;
 if v_final.completed_at is not null and v_final.winner_entry is not null then
   update public.nardino_tournaments set status='completed' where id=v_tid;
 end if;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(v_tid,new.winner_id,'online_result_auto_imported',
 jsonb_build_object('match',m.id,'room',new.room_id,'result',new.id,
   'winner',new.winner_id,'game_score_white',new.score_white,
   'game_score_black',new.score_black));
 return new;
exception when others then
 -- Tournament synchronization must never prevent a legitimate game result from saving.
 -- The failed trigger's tournament writes roll back; operators can inspect and retry import.
 raise warning 'NARDINO tournament auto-sync skipped for room %, result %: %',new.room_id,new.id,sqlerrm;
 return new;
end $tournament_trigger$;
revoke all on function public.nardino_tournament_online_result_trigger() from public,anon,authenticated;
drop trigger if exists nardino_tournament_auto_result on public.nardino_match_results;
create trigger nardino_tournament_auto_result
after insert on public.nardino_match_results
for each row execute function public.nardino_tournament_online_result_trigger();
