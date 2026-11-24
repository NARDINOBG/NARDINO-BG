-- NARDINO weekly tournaments. Apply in isolated staging first.
create extension if not exists pg_cron with schema pg_catalog;
create table public.nardino_tournament_series (
 id uuid primary key default gen_random_uuid(),
 title text not null check(char_length(trim(title)) between 3 and 100),
 weekdays integer[] not null check(cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]),
 match_time time not null check(match_time < time '24:00'),
 open_hours int not null check(open_hours between 1 and 168),
 close_hours int not null check(close_hours between 0 and 167 and close_hours < open_hours),
 target int not null check(target in (3,5,9,11)),
 enabled boolean not null,
 owner_id uuid not null references auth.users(id)
);
alter table public.nardino_tournament_series enable row level security;
revoke all on public.nardino_tournament_series from public,anon,authenticated;
grant select on public.nardino_tournament_series to authenticated;
create policy tournament_series_admin on public.nardino_tournament_series
 for select to authenticated using(public.nardino_tournament_is_admin());

alter table public.nardino_tournaments
 add column series_id uuid references public.nardino_tournament_series,
 add column occurrence_date date,
 add column registration_opens_at timestamptz,
 add column registration_closes_at timestamptz,
 add column match_target integer check(match_target in (3,5,9,11)),
 add column schedule_override boolean not null default false,
 add column schedule_state text check(schedule_state in ('cancelled','needs_entries')),
 add unique(series_id,occurrence_date);
alter table public.nardino_lobby_rooms add column tournament_match_id uuid unique;
-- Protect controlled tournament rooms from the ordinary host-delete UI.
create function public.nardino_tournament_protect_room()
returns trigger language plpgsql set search_path='' as $$
begin
 if old.tournament_match_id is not null then raise exception 'Tournament room is managed by the tournament'; end if;
 return old;
end $$;
create trigger tournament_protect_room before delete on public.nardino_lobby_rooms
 for each row execute function public.nardino_tournament_protect_room();
-- Rematch resets the live state in ordinary rooms. Official rooms are single-use.
create function public.nardino_tournament_protect_live()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.nardino_lobby_rooms where id=old.room_id and tournament_match_id is not null) then
  raise exception 'Tournament game state is single-use';
 end if;
 return old;
end $$;
create trigger tournament_protect_live before delete on public.nardino_live_matches
 for each row execute function public.nardino_tournament_protect_live();

create function public.nardino_tournament_registration_window()
returns trigger language plpgsql security definer set search_path='' as $$
declare t public.nardino_tournaments;
begin
 select * into t from public.nardino_tournaments where id=coalesce(new.tournament_id,old.tournament_id) for update;
 if t.series_id is not null and (t.schedule_state is not null or t.status <> 'registration'
   or clock_timestamp()<t.registration_opens_at or clock_timestamp()>=t.registration_closes_at) then
  raise exception 'Registration is closed';
 end if;
 if tg_op='DELETE' then return old; end if;
 if t.series_id is not null and (select count(*) from public.nardino_tournament_entries where tournament_id=t.id)>=256 then
  raise exception 'Tournament is full';
 end if;
 return new;
end $$;
create trigger tournament_registration_window before insert or delete on public.nardino_tournament_entries
 for each row execute function public.nardino_tournament_registration_window();

create or replace function public.nardino_tournament_draw_internal(p_id uuid,p_order uuid[],p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_status text; v_ids uuid[]; v_n int; v_size int := 1; v_rounds int := 0;
 v_i int; v_a uuid; v_b uuid;
begin

 select status into v_status from public.nardino_tournaments where id=p_id for update;
 if v_status is distinct from 'registration' and v_status is distinct from 'locked' then raise exception 'Already drawn or not found'; end if;
 select array_agg(id order by random()) into v_ids from public.nardino_tournament_entries where tournament_id=p_id;
 if p_order is not null then
   if (select control_mode from public.nardino_tournaments where id=p_id) <> 'manual' then raise exception 'Manual order requires manual mode'; end if;
   if cardinality(p_order) is distinct from cardinality(v_ids)
      or (select count(distinct x) from unnest(p_order) as x) <> cardinality(v_ids)
      or exists(select 1 from unnest(p_order) as x where x is null or not (x=any(v_ids)))
   then raise exception 'Order must contain every registered player exactly once'; end if;
   v_ids:=p_order;
 end if;
 v_n:=coalesce(array_length(v_ids,1),0);
 if v_n < 2 or v_n > 256 then raise exception 'Requires 2 to 256 entrants'; end if;
 while v_size < v_n loop v_size:=v_size*2; v_rounds:=v_rounds+1; end loop;
 for v_i in 1..v_size/2 loop
   v_a:=case when 2*v_i-1 <= v_n then v_ids[2*v_i-1] else null end;
   v_b:=case when 2*v_i <= v_n then v_ids[2*v_i] else null end;
   insert into public.nardino_tournament_bracket(tournament_id,round_no,match_no,entry_a,entry_b,winner_entry,completed_at)
   values(p_id,1,v_i,v_a,v_b,case when v_b is null then v_a else null end,case when v_a is null or v_b is null then now() else null end);
 end loop;
 for v_i in 2..v_rounds loop
   insert into public.nardino_tournament_bracket(tournament_id,round_no,match_no)
   select p_id,v_i,generate_series(1,v_size/(2^v_i)::int);
 end loop;
 -- Propagate byes (including entirely empty slots) across every round.
 for v_i in 2..v_rounds loop
   update public.nardino_tournament_bracket nxt set entry_a=prev.winner_entry
   from public.nardino_tournament_bracket prev
   where nxt.tournament_id=p_id and nxt.round_no=v_i
     and prev.tournament_id=p_id and prev.round_no=v_i-1
     and prev.match_no=nxt.match_no*2-1 and prev.winner_entry is not null;
   update public.nardino_tournament_bracket nxt set entry_b=prev.winner_entry
   from public.nardino_tournament_bracket prev
   where nxt.tournament_id=p_id and nxt.round_no=v_i
     and prev.tournament_id=p_id and prev.round_no=v_i-1
     and prev.match_no=nxt.match_no*2 and prev.winner_entry is not null;
   update public.nardino_tournament_bracket nxt
   set winner_entry=coalesce(nxt.entry_a,nxt.entry_b),completed_at=now()
   where nxt.tournament_id=p_id and nxt.round_no=v_i
     and (nxt.entry_a is null or nxt.entry_b is null)
     and (select completed_at is not null from public.nardino_tournament_bracket prev
          where prev.tournament_id=p_id and prev.round_no=v_i-1 and prev.match_no=nxt.match_no*2-1)
     and (select completed_at is not null from public.nardino_tournament_bracket prev
          where prev.tournament_id=p_id and prev.round_no=v_i-1 and prev.match_no=nxt.match_no*2);
 end loop;
 update public.nardino_tournaments set status='running',drawn_at=now() where id=p_id;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(p_id,p_actor,'drawn',jsonb_build_object('entrants',v_n));
end $$;
create or replace function public.nardino_tournament_draw(p_id uuid,p_order uuid[] default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 perform 1 from public.nardino_tournaments where id=p_id and series_id is null for update;
 if not found then raise exception 'Weekly draws are scheduled'; end if;
 perform public.nardino_tournament_draw_internal(p_id,p_order,auth.uid());
 perform public.nardino_tournament_advance_byes(p_id);
end $$;

create function public.nardino_tournament_make_occurrences(p_series uuid,p_now timestamptz)
returns void language sql set search_path='' as $
 insert into public.nardino_tournaments(title,format,control_mode,status,starts_at,created_by,
  series_id,occurrence_date,registration_opens_at,registration_closes_at,match_target)
 select s.title,'online','automatic','registration',d.starts,s.owner_id,s.id,d.local_day,
        d.opens,d.closes,s.target
 from public.nardino_tournament_series s
 cross join lateral (
  select local_day, local_start at time zone 'Australia/Melbourne' starts,
   (local_start - make_interval(hours=>s.open_hours)) at time zone 'Australia/Melbourne' opens,
   (local_start - make_interval(hours=>s.close_hours)) at time zone 'Australia/Melbourne' closes
  from (
   select local_day,local_day+s.match_time local_start from (
    select (p_now at time zone 'Australia/Melbourne')::date+i as local_day from generate_series(0,28) i
   ) calendar where extract(isodow from local_day)::int=any(s.weekdays)
  ) instances
 ) d
 where s.enabled and (p_series is null or s.id=p_series) and d.closes>p_now
 on conflict(series_id,occurrence_date) do update set
  title=excluded.title,starts_at=excluded.starts_at,registration_opens_at=excluded.registration_opens_at,
  registration_closes_at=excluded.registration_closes_at,match_target=excluded.match_target,schedule_state=null
 where p_series is not null and not nardino_tournaments.schedule_override and nardino_tournaments.drawn_at is null
  and nardino_tournaments.registration_opens_at>p_now;
$;

create function public.nardino_tournament_save_series(
 p_id uuid,p_title text,p_weekdays int[],p_time time,p_open_hours int,p_close_hours int,p_target int,p_enabled boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_now timestamptz:=clock_timestamp();
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 if p_id is null then
  insert into public.nardino_tournament_series(title,weekdays,match_time,open_hours,close_hours,target,enabled,owner_id)
  values(trim(p_title),p_weekdays,p_time,p_open_hours,p_close_hours,p_target,p_enabled,auth.uid()) returning id into v_id;
 else
  update public.nardino_tournament_series set title=trim(p_title),weekdays=p_weekdays,match_time=p_time,
   open_hours=p_open_hours,close_hours=p_close_hours,target=p_target,enabled=p_enabled where id=p_id returning id into v_id;
  if not found then raise exception 'Schedule not found'; end if;
 end if;
 update public.nardino_tournaments set schedule_state='cancelled'
 where series_id=v_id and not schedule_override and drawn_at is null
  and registration_opens_at>v_now
  and (not p_enabled or not (extract(isodow from occurrence_date)::int=any(p_weekdays)));
 perform public.nardino_tournament_make_occurrences(v_id,v_now);
 return v_id;
end $$;

create function public.nardino_tournament_edit_occurrence(
 p_id uuid,p_opens timestamp,p_closes timestamp,p_starts timestamp)
returns void language plpgsql security definer set search_path='' as $$
declare t public.nardino_tournaments;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 if p_opens is null or p_closes is null or p_starts is null or p_opens>=p_closes or p_closes>p_starts
 then raise exception 'Invalid registration and start times'; end if;
 select * into t from public.nardino_tournaments where id=p_id and series_id is not null for update;
 if not found or t.schedule_state='cancelled' or t.status='completed' or t.starts_at<=clock_timestamp()
 then raise exception 'Only upcoming occurrences can be rescheduled'; end if;
 if p_starts at time zone 'Australia/Melbourne' <= clock_timestamp() then raise exception 'Start must be in the future'; end if;
 if t.drawn_at is not null and (p_opens at time zone 'Australia/Melbourne' <> t.registration_opens_at
  or p_closes at time zone 'Australia/Melbourne' <> t.registration_closes_at)
 then raise exception 'Registration dates are fixed after draw'; end if;
 update public.nardino_tournaments set
  registration_opens_at=p_opens at time zone 'Australia/Melbourne',
  registration_closes_at=p_closes at time zone 'Australia/Melbourne',
  starts_at=p_starts at time zone 'Australia/Melbourne',schedule_override=true,schedule_state=null,
  status=case when t.drawn_at is null then 'registration' else t.status end where id=p_id;
 update public.nardino_tournament_bracket set scheduled_at=p_starts at time zone 'Australia/Melbourne'
 where tournament_id=p_id and round_no=1 and online_room_id is null;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(p_id,auth.uid(),'occurrence_rescheduled',jsonb_build_object('opens',p_opens,'closes',p_closes,'starts',p_starts));
end $$;

create function public.nardino_tournament_weekly_tick()
returns void language plpgsql security definer set search_path='' as $$
declare t public.nardino_tournaments; m record; v_room uuid; v_now timestamptz:=clock_timestamp();
begin
 perform public.nardino_tournament_make_occurrences(null,v_now);
 for t in select * from public.nardino_tournaments where series_id is not null and schedule_state is null
   and status in ('registration','locked','running') and registration_closes_at<=v_now
   order by registration_closes_at for update skip locked
 loop
   begin
     if t.drawn_at is null then
       if (select count(*) from public.nardino_tournament_entries where tournament_id=t.id)<2 then
         update public.nardino_tournaments set status='locked',schedule_state='needs_entries' where id=t.id;
         continue;
       end if;
       perform public.nardino_tournament_draw_internal(t.id,null,t.created_by);
       update public.nardino_tournament_bracket set scheduled_at=t.starts_at where tournament_id=t.id and round_no=1;
     end if;
     if t.starts_at>v_now then continue; end if;
     for m in select b.id,b.scheduled_at,a.user_id host_id,a.display_name host_name,
        z.user_id guest_id,z.display_name guest_name
       from public.nardino_tournament_bracket b
       join public.nardino_tournament_entries a on a.id=b.entry_a
       join public.nardino_tournament_entries z on z.id=b.entry_b
       where b.tournament_id=t.id and b.completed_at is null and b.online_room_id is null
         and coalesce(b.scheduled_at,v_now)<=v_now
     loop
       insert into public.nardino_lobby_rooms(host_id,host_name,guest_id,guest_name,status,board_style,
         match_length,doubling_enabled,expires_at,tournament_match_id)
       values(m.host_id,m.host_name,m.guest_id,m.guest_name,'active','modern',
         case t.match_target when 3 then '3:5' when 5 then '5:9' when 9 then '9:17' else '11:21' end,
         true,v_now+interval '1 day',m.id) returning id into v_room;
       update public.nardino_tournament_bracket set online_room_id=v_room,online_linked_at=v_now,
         scheduled_at=coalesce(scheduled_at,v_now) where id=m.id;
     end loop;
   exception when others then raise warning 'Weekly tournament %: %',t.id,sqlerrm;
   end;
 end loop;
end $$;

create function public.nardino_tournament_save_live_result()
returns trigger language plpgsql security definer set search_path='' as $
declare r public.nardino_lobby_rooms; w text; v_result uuid;
begin
 if new.state->>'phase' is distinct from 'finished' or new.state->>'matchFinished' is distinct from 'true'
 then return new; end if;
 if tg_op='UPDATE' and old.state->>'matchFinished'='true' then return new; end if;
 select * into r from public.nardino_lobby_rooms where id=new.room_id and tournament_match_id is not null;
 if not found then return new; end if;
 w:=new.state->>'winner';
 if w not in ('w','b') or w is null then return new; end if;
 insert into public.nardino_match_results(room_id,host_id,guest_id,winner_id,winner_side,score_white,score_black,finished_at)
 values(r.id,r.host_id,r.guest_id,case when w='w' then r.host_id else r.guest_id end,w,
  (new.state->>'scoreWhite')::int,(new.state->>'scoreBlack')::int,clock_timestamp()) returning id into v_result;
 update public.nardino_tournament_bracket set score_a=(new.state->>'scoreWhite')::int,
  score_b=(new.state->>'scoreBlack')::int where online_result_id=v_result;
 update public.nardino_lobby_rooms set last_result=jsonb_build_object('winner',w,
  'scoreWhite',new.state->'scoreWhite','scoreBlack',new.state->'scoreBlack') where id=r.id;
 return new;
end $;
create trigger tournament_save_live_result after insert or update of state on public.nardino_live_matches
 for each row execute function public.nardino_tournament_save_live_result();

revoke all on function public.nardino_tournament_draw_internal(uuid,uuid[],uuid),
 public.nardino_tournament_make_occurrences(uuid,timestamptz),public.nardino_tournament_weekly_tick(),
 public.nardino_tournament_protect_room(),public.nardino_tournament_protect_live(),
 public.nardino_tournament_registration_window(),public.nardino_tournament_save_live_result()
 from public,anon,authenticated,service_role;
revoke all on function public.nardino_tournament_save_series(uuid,text,int[],time,int,int,int,boolean),
 public.nardino_tournament_edit_occurrence(uuid,timestamp,timestamp,timestamp) from public,anon,authenticated;
-- edit_occurrence takes three Melbourne timestamps.
grant execute on function public.nardino_tournament_save_series(uuid,text,int[],time,int,int,int,boolean),
 public.nardino_tournament_edit_occurrence(uuid,timestamp,timestamp,timestamp) to authenticated;
select cron.schedule('nardino-weekly-tournaments','* * * * *','select public.nardino_tournament_weekly_tick()');
