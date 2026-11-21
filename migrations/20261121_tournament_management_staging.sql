-- NARDINO tournament foundation. STAGING ONLY. Do not apply to production without isolated testing.
create table if not exists public.nardino_tournaments (
 id uuid primary key default gen_random_uuid(),
 title text not null check (char_length(trim(title)) between 3 and 100),
 format text not null default 'in_person' check (format in ('in_person','online')),
 control_mode text not null default 'manual' check (control_mode in ('manual','automatic')),
 status text not null default 'registration' check (status in ('registration','locked','running','completed')),
 starts_at timestamptz,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 drawn_at timestamptz
);
create table if not exists public.nardino_tournament_entries (
 id uuid primary key default gen_random_uuid(),
 tournament_id uuid not null references public.nardino_tournaments(id) on delete cascade,
 user_id uuid not null references auth.users(id),
 display_name text not null check (char_length(trim(display_name)) between 2 and 40),
 created_at timestamptz not null default now(),
 unique(tournament_id,user_id),
 unique(tournament_id,id)
);
create table if not exists public.nardino_tournament_bracket (
 id uuid primary key default gen_random_uuid(),
 tournament_id uuid not null references public.nardino_tournaments(id) on delete cascade,
 round_no int not null check (round_no between 1 and 16),
 match_no int not null check (match_no between 1 and 65536),
 scheduled_at timestamptz,
 venue text check (venue is null or char_length(venue) <= 120),
 entry_a uuid,
 entry_b uuid,
 winner_entry uuid,
 score_a int check (score_a between 0 and 999),
 score_b int check (score_b between 0 and 999),
 completed_at timestamptz,
 unique(tournament_id,round_no,match_no),
 foreign key (tournament_id,entry_a) references public.nardino_tournament_entries(tournament_id,id),
 foreign key (tournament_id,entry_b) references public.nardino_tournament_entries(tournament_id,id),
 foreign key (tournament_id,winner_entry) references public.nardino_tournament_entries(tournament_id,id),
 check (entry_a is null or entry_a is distinct from entry_b),
 check (winner_entry is null or winner_entry = entry_a or winner_entry = entry_b)
);
create table if not exists public.nardino_tournament_audit (
 id bigint generated always as identity primary key,
 tournament_id uuid not null references public.nardino_tournaments(id) on delete cascade,
 actor uuid not null references auth.users(id),
 action text not null,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table public.nardino_tournaments enable row level security;
alter table public.nardino_tournament_entries enable row level security;
alter table public.nardino_tournament_bracket enable row level security;
alter table public.nardino_tournament_audit enable row level security;
revoke all on public.nardino_tournaments,public.nardino_tournament_entries,public.nardino_tournament_bracket,public.nardino_tournament_audit from anon,authenticated;
grant select on public.nardino_tournaments,public.nardino_tournament_bracket to authenticated;
-- Never expose other players' auth user IDs through the tournament entry API.
grant select (id,tournament_id,display_name,created_at) on public.nardino_tournament_entries to authenticated;
create policy "tournament read signed in" on public.nardino_tournaments for select to authenticated using (true);
create policy "entries read signed in" on public.nardino_tournament_entries for select to authenticated using (true);
create policy "bracket read signed in" on public.nardino_tournament_bracket for select to authenticated using (true);

create or replace function public.nardino_tournament_is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.admin_users where user_id=auth.uid());
$$;
revoke all on function public.nardino_tournament_is_admin() from public;
grant execute on function public.nardino_tournament_is_admin() to authenticated;

create or replace function public.nardino_tournament_create(p_title text,p_format text default 'in_person',p_mode text default 'manual',p_starts_at timestamptz default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 insert into public.nardino_tournaments(title,format,control_mode,starts_at,created_by)
 values(trim(p_title),p_format,p_mode,p_starts_at,auth.uid()) returning id into v_id;
 insert into public.nardino_tournament_audit(tournament_id,actor,action) values(v_id,auth.uid(),'created');
 return v_id;
end $$;

create or replace function public.nardino_tournament_set_mode(p_id uuid,p_mode text)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 update public.nardino_tournaments set control_mode=p_mode where id=p_id;
 if not found then raise exception 'Tournament not found'; end if;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(p_id,auth.uid(),'mode_changed',jsonb_build_object('mode',p_mode));
end $$;

create or replace function public.nardino_tournament_register(p_id uuid,p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_entry uuid; v_status text;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 select status into v_status from public.nardino_tournaments where id=p_id for update;
 if v_status is distinct from 'registration' then raise exception 'Registration closed'; end if;
 insert into public.nardino_tournament_entries(tournament_id,user_id,display_name)
 values(p_id,auth.uid(),trim(p_name)) returning id into v_entry;
 return v_entry;
end $$;

-- Admin can remove a registration only before the bracket is drawn.
create or replace function public.nardino_tournament_remove_entry(p_id uuid,p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $nardino_fix$
declare v_status text; v_name text;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 select status into v_status from public.nardino_tournaments where id=p_id for update;
 if v_status is distinct from 'registration' then raise exception 'Cannot change entrants after draw'; end if;
 delete from public.nardino_tournament_entries
 where tournament_id=p_id and id=p_entry returning display_name into v_name;
 if not found then raise exception 'Entrant not found'; end if;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(p_id,auth.uid(),'entry_removed',jsonb_build_object('entry',p_entry,'name',v_name));
end $nardino_fix$;
revoke all on function public.nardino_tournament_remove_entry(uuid,uuid) from public;
grant execute on function public.nardino_tournament_remove_entry(uuid,uuid) to authenticated;

-- Participants may withdraw their own entry while registration remains open.
-- Return only the caller's entry ID; public participant lists need no user IDs.
create or replace function public.nardino_tournament_my_entry(p_id uuid)
returns uuid language sql stable security definer set search_path = '' as $nardino_fix$
 select id from public.nardino_tournament_entries
 where tournament_id=p_id and user_id=auth.uid()
 limit 1;
$nardino_fix$;
revoke all on function public.nardino_tournament_my_entry(uuid) from public;
grant execute on function public.nardino_tournament_my_entry(uuid) to authenticated;

create or replace function public.nardino_tournament_withdraw(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $nardino_fix$
declare v_status text; v_entry uuid;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 select status into v_status from public.nardino_tournaments where id=p_id for update;
 if v_status is distinct from 'registration' then raise exception 'Registration already closed'; end if;
 delete from public.nardino_tournament_entries
 where tournament_id=p_id and user_id=auth.uid() returning id into v_entry;
 if not found then raise exception 'Not registered'; end if;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(p_id,auth.uid(),'entry_withdrawn',jsonb_build_object('entry',v_entry));
end $nardino_fix$;
revoke all on function public.nardino_tournament_withdraw(uuid) from public;
grant execute on function public.nardino_tournament_withdraw(uuid) to authenticated;

create or replace function public.nardino_tournament_draw(p_id uuid,p_order uuid[] default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_status text; v_ids uuid[]; v_n int; v_size int := 1; v_rounds int := 0;
 v_i int; v_a uuid; v_b uuid;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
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
 perform public.nardino_tournament_advance_byes(p_id);
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(p_id,auth.uid(),'drawn',jsonb_build_object('entrants',v_n));
end $$;

-- Propagate only fully decided byes. This also handles byes arising after a real match finishes.
create or replace function public.nardino_tournament_advance_byes(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_round int; v_max int; v_changed int; v_final public.nardino_tournament_bracket%rowtype;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 select max(round_no) into v_max from public.nardino_tournament_bracket where tournament_id=p_id;
 for v_round in 2..coalesce(v_max,1) loop
   update public.nardino_tournament_bracket nxt set
     entry_a=case when odd.winner_entry is not null then odd.winner_entry else nxt.entry_a end,
     entry_b=case when even_match.winner_entry is not null then even_match.winner_entry else nxt.entry_b end
   from public.nardino_tournament_bracket odd, public.nardino_tournament_bracket even_match
   where nxt.tournament_id=p_id and nxt.round_no=v_round and nxt.completed_at is null
     and odd.tournament_id=p_id and odd.round_no=v_round-1 and odd.match_no=nxt.match_no*2-1
     and even_match.tournament_id=p_id and even_match.round_no=v_round-1 and even_match.match_no=nxt.match_no*2
     and (nxt.entry_a is null or nxt.entry_a=odd.winner_entry)
     and (nxt.entry_b is null or nxt.entry_b=even_match.winner_entry);
   update public.nardino_tournament_bracket nxt
   set winner_entry=coalesce(nxt.entry_a,nxt.entry_b),completed_at=now()
   where nxt.tournament_id=p_id and nxt.round_no=v_round and nxt.completed_at is null
     and (nxt.entry_a is null or nxt.entry_b is null)
     and exists(select 1 from public.nardino_tournament_bracket prev
       where prev.tournament_id=p_id and prev.round_no=v_round-1
       and prev.match_no=nxt.match_no*2-1 and prev.completed_at is not null)
     and exists(select 1 from public.nardino_tournament_bracket prev
       where prev.tournament_id=p_id and prev.round_no=v_round-1
       and prev.match_no=nxt.match_no*2 and prev.completed_at is not null);
 end loop;
 select * into v_final from public.nardino_tournament_bracket
 where tournament_id=p_id and round_no=v_max and match_no=1;
 if v_final.winner_entry is not null and v_final.completed_at is not null then
   update public.nardino_tournaments set status='completed' where id=p_id and status='running';
 end if;
end $$;
revoke all on function public.nardino_tournament_advance_byes(uuid) from public;
-- Internal helper is callable only by authenticated admins (and validated inside).
grant execute on function public.nardino_tournament_advance_byes(uuid) to authenticated;

create or replace function public.nardino_tournament_result(p_match uuid,p_score_a int,p_score_b int)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.nardino_tournament_bracket%rowtype; v_winner uuid; v_next uuid; v_tid uuid;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 select tournament_id into v_tid from public.nardino_tournament_bracket where id=p_match;
 if v_tid is null then raise exception 'Match unavailable'; end if;
 perform 1 from public.nardino_tournaments where id=v_tid and status='running' for update;
 if not found then raise exception 'Tournament not running'; end if;
 select * into m from public.nardino_tournament_bracket where id=p_match for update;
 if not found or m.completed_at is not null or m.entry_a is null or m.entry_b is null then raise exception 'Match unavailable'; end if;
 if p_score_a is null or p_score_b is null or p_score_a<0 or p_score_b<0 or p_score_a>999 or p_score_b>999 or p_score_a=p_score_b then
   raise exception 'Scores must be nonnegative and not tied';
 end if;
 v_winner:=case when p_score_a>p_score_b then m.entry_a else m.entry_b end;
 update public.nardino_tournament_bracket set score_a=p_score_a,score_b=p_score_b,winner_entry=v_winner,completed_at=now() where id=p_match;
 select id into v_next from public.nardino_tournament_bracket
 where tournament_id=m.tournament_id and round_no=m.round_no+1 and match_no=(m.match_no+1)/2 for update;
 if v_next is not null then
   if m.match_no%2=1 then
     update public.nardino_tournament_bracket set entry_a=v_winner where id=v_next and entry_a is null;
   else
     update public.nardino_tournament_bracket set entry_b=v_winner where id=v_next and entry_b is null;
   end if;
   if not found then raise exception 'Next match slot occupied'; end if;
 else
   update public.nardino_tournaments set status='completed' where id=m.tournament_id;
 end if;
 perform public.nardino_tournament_advance_byes(m.tournament_id);
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(m.tournament_id,auth.uid(),'result_recorded',jsonb_build_object('match',p_match,'a',p_score_a,'b',p_score_b,'winner',v_winner));
end $$;
-- Correct a result only while its downstream match has not started or finished.
-- Lock tournament first to serialize bracket changes and preserve a clear audit trail.
create or replace function public.nardino_tournament_correct_result(p_match uuid,p_score_a int,p_score_b int)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.nardino_tournament_bracket%rowtype;
 v_tid uuid; v_next public.nardino_tournament_bracket%rowtype;
 v_new uuid; v_old uuid;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 select tournament_id into v_tid from public.nardino_tournament_bracket where id=p_match;
 if v_tid is null then raise exception 'Match not found'; end if;
 perform 1 from public.nardino_tournaments where id=v_tid for update;
 select * into m from public.nardino_tournament_bracket where id=p_match for update;
 if m.completed_at is null or m.entry_a is null or m.entry_b is null then
   raise exception 'Only completed played matches can be corrected';
 end if;
 if p_score_a is null or p_score_b is null or p_score_a not between 0 and 999
    or p_score_b not between 0 and 999 or p_score_a=p_score_b then
   raise exception 'Invalid scores';
 end if;
 v_new:=case when p_score_a>p_score_b then m.entry_a else m.entry_b end;
 v_old:=m.winner_entry;
 select * into v_next from public.nardino_tournament_bracket
 where tournament_id=v_tid and round_no=m.round_no+1 and match_no=(m.match_no+1)/2 for update;
 if found then
   if v_next.completed_at is not null then raise exception 'Next round already completed; correction blocked'; end if;
   if m.match_no%2=1 then
     if v_next.entry_a is distinct from v_old then raise exception 'Bracket inconsistency'; end if;
     update public.nardino_tournament_bracket set entry_a=v_new where id=v_next.id;
   else
     if v_next.entry_b is distinct from v_old then raise exception 'Bracket inconsistency'; end if;
     update public.nardino_tournament_bracket set entry_b=v_new where id=v_next.id;
   end if;
 else
   -- Final result may be corrected without altering other matches.
   update public.nardino_tournaments set status='completed' where id=v_tid;
 end if;
 update public.nardino_tournament_bracket
 set score_a=p_score_a,score_b=p_score_b,winner_entry=v_new,completed_at=now()
 where id=p_match;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(v_tid,auth.uid(),'result_corrected',
 jsonb_build_object('match',p_match,'old_winner',v_old,'new_winner',v_new,
 'old_score_a',m.score_a,'old_score_b',m.score_b,'new_score_a',p_score_a,'new_score_b',p_score_b));
end $$;
revoke all on function public.nardino_tournament_correct_result(uuid,int,int) from public;
grant execute on function public.nardino_tournament_correct_result(uuid,int,int) to authenticated;

create or replace function public.nardino_tournament_schedule(p_match uuid,p_time timestamptz,p_venue text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_tournament uuid;
begin
 if not public.nardino_tournament_is_admin() then raise exception 'Admin only'; end if;
 select tournament_id into v_tournament from public.nardino_tournament_bracket where id=p_match for update;
 if not found then raise exception 'Match not found'; end if;
 update public.nardino_tournament_bracket set scheduled_at=p_time,venue=nullif(trim(p_venue),'') where id=p_match;
 insert into public.nardino_tournament_audit(tournament_id,actor,action,details)
 values(v_tournament,auth.uid(),'match_scheduled',jsonb_build_object('match',p_match,'time',p_time,'venue',p_venue));
end $$;
revoke all on function public.nardino_tournament_schedule(uuid,timestamptz,text) from public;
grant execute on function public.nardino_tournament_schedule(uuid,timestamptz,text) to authenticated;
revoke all on function public.nardino_tournament_create(text,text,text,timestamptz),public.nardino_tournament_set_mode(uuid,text),public.nardino_tournament_register(uuid,text),public.nardino_tournament_draw(uuid,uuid[]),public.nardino_tournament_result(uuid,int,int) from public;
grant execute on function public.nardino_tournament_create(text,text,text,timestamptz),public.nardino_tournament_set_mode(uuid,text),public.nardino_tournament_register(uuid,text),public.nardino_tournament_draw(uuid,uuid[]),public.nardino_tournament_result(uuid,int,int) to authenticated;
