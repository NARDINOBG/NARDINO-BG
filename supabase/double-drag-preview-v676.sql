-- Atomic, bounded checker drag for doubles in the International preview.
create or replace function nardino_internal.web_double_drag_preview(p_room_id uuid,p_version bigint,p_moves jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms%rowtype; live public.nardino_live_matches%rowtype;
 side text; item jsonb; from_point int; to_point int; die int; prev_to int; common_die int; steps int; reply jsonb; next_version bigint;
begin
 if me is null then raise insufficient_privilege;end if;
 if jsonb_typeof(p_moves) is distinct from 'array' then raise exception 'Invalid drag path';end if;
 steps:=jsonb_array_length(p_moves);
 if steps<2 or steps>4 then raise exception 'Invalid number of dice';end if;
 select * into r from public.nardino_lobby_rooms where id=p_room_id and status='active' and me in(host_id,guest_id);
 if not found or r.guest_id is null or r.board_style<>'modern' then raise insufficient_privilege;end if;
 side:=case when me=r.host_id then 'w' else 'b' end;
 select * into live from public.nardino_live_matches where room_id=p_room_id for update;
 if not found or p_version is distinct from live.version or live.state->>'phase'<>'move'
 or live.state->>'turn' is distinct from side or live.state->>'matchFinished'='true' then raise exception 'Match changed. Refresh and retry';end if;
 if jsonb_typeof(live.state->'remaining') is distinct from 'array' or jsonb_array_length(live.state->'remaining')<steps then raise exception 'Not enough dice';end if;
 select min(value::int) into common_die from jsonb_array_elements_text(live.state->'remaining');
 if common_die not between 1 and 6 or exists(select 1 from jsonb_array_elements_text(live.state->'remaining') where value::int<>common_die) then raise exception 'Drag path requires doubles';end if;
 -- Validate the entire submitted chain before applying any move.
 for item in select value from jsonb_array_elements(p_moves) loop
   if jsonb_typeof(item) is distinct from 'array' or jsonb_array_length(item)<>3 then raise exception 'Invalid drag step';end if;
   from_point:=(item->>0)::int;to_point:=(item->>1)::int;die:=(item->>2)::int;
   if from_point is null or to_point is null or die is null or die<>common_die or from_point not between 0 and 24 or to_point not between 1 and 25 or (prev_to is not null and from_point<>prev_to) then raise exception 'Invalid drag path';end if;
   prev_to:=to_point;
 end loop;
 next_version:=p_version;
 -- All steps use the same existing authoritative engine in one transaction.
 -- If any intermediate move is illegal, the complete drag rolls back.
 for item in select value from jsonb_array_elements(p_moves) loop
   reply:=public.nardino_web_game_action(p_room_id,'move',(item->>0)::integer,(item->>1)::integer,(item->>2)::integer,next_version,null);
   next_version:=(reply->>'version')::bigint;
   if reply->'state'->>'matchFinished'='true' then return reply;end if;
 end loop;
 return reply;
end $$;
revoke all on function nardino_internal.web_double_drag_preview(uuid,bigint,jsonb) from public,anon;
grant execute on function nardino_internal.web_double_drag_preview(uuid,bigint,jsonb) to authenticated;
create or replace function public.nardino_web_double_drag_preview(p_room_id uuid,p_version bigint,p_moves jsonb)
returns jsonb language sql set search_path='' as $$ select nardino_internal.web_double_drag_preview(p_room_id,p_version,p_moves) $$;
revoke all on function public.nardino_web_double_drag_preview(uuid,bigint,jsonb) from public,anon;
grant execute on function public.nardino_web_double_drag_preview(uuid,bigint,jsonb) to authenticated;