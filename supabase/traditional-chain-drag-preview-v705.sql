CREATE OR REPLACE FUNCTION nardino_internal.traditional_chain_drag_preview_v705(p_room_id uuid, p_version bigint, p_moves jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms%rowtype; live public.nardino_live_matches%rowtype;
 side text; item jsonb; from_point int; to_point int; die int; prev_to int; available integer[]; slot int; steps int; reply jsonb; next_version bigint; step_index integer:=0;
begin
 if me is null then raise insufficient_privilege;end if;
 if jsonb_typeof(p_moves) is distinct from 'array' then raise exception 'Invalid drag path';end if;
 steps:=jsonb_array_length(p_moves);
 if steps<2 or steps>4 then raise exception 'Invalid number of dice';end if;
 select * into r from public.nardino_lobby_rooms where id=p_room_id and status='active' and me in(host_id,guest_id);
 if not found or r.guest_id is null or r.board_style is distinct from 'traditional' then raise insufficient_privilege;end if;
 side:=case when me=r.host_id then 'w' else 'b' end;
 select * into live from public.nardino_live_matches where room_id=p_room_id for update;
 if not found or p_version is distinct from live.version or live.state->>'phase'<>'move'
 or live.state->>'turn' is distinct from side or live.state->>'matchFinished'='true' then raise exception 'Match changed. Refresh and retry';end if;
 if jsonb_typeof(live.state->'remaining') is distinct from 'array' or jsonb_array_length(live.state->'remaining')<steps then raise exception 'Not enough dice';end if;
 select array_agg(value::int) into available from jsonb_array_elements_text(live.state->'remaining');
 -- Validate the entire submitted chain before applying any move.
 for item in select value from jsonb_array_elements(p_moves) loop
   if jsonb_typeof(item) is distinct from 'array' or jsonb_array_length(item)<>3 then raise exception 'Invalid drag step';end if;
   from_point:=(item->>0)::int;to_point:=(item->>1)::int;die:=(item->>2)::int;
   if from_point is null or to_point is null or die is null or die not between 1 and 6 or from_point not between 0 and 24 or to_point not between 1 and 25 or (prev_to is not null and from_point<>prev_to) then raise exception 'Invalid drag path';end if;
   slot:=array_position(available,die);if slot is null then raise exception 'Die not available';end if;available[slot]:=null;
   prev_to:=to_point;
 end loop;
 next_version:=p_version;
 -- All steps use the same existing authoritative engine in one transaction.
 -- If any intermediate move is illegal, the complete drag rolls back.
 for item in select value from jsonb_array_elements(p_moves) loop
   step_index:=step_index+1;
   reply:=public.nardino_web_traditional_undo_preview(p_room_id,'move',(item->>0)::integer,(item->>1)::integer,(item->>2)::integer,next_version,null);
   next_version:=(reply->>'version')::bigint;
   if step_index<steps and (reply->'state'->>'matchFinished'='true' or reply->'state'->>'turn' is distinct from side or reply->'state'->>'phase' is distinct from 'move') then raise exception 'Drag path extends beyond the turn';end if;
 end loop;
 return reply;
end $function$
;
CREATE OR REPLACE FUNCTION public.nardino_web_traditional_chain_drag_preview_v705(p_room_id uuid,p_version bigint,p_moves jsonb) RETURNS jsonb LANGUAGE sql SET search_path TO '' AS $function$ SELECT nardino_internal.traditional_chain_drag_preview_v705(p_room_id,p_version,p_moves) $function$;
REVOKE ALL ON FUNCTION nardino_internal.traditional_chain_drag_preview_v705(uuid,bigint,jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION nardino_internal.traditional_chain_drag_preview_v705(uuid,bigint,jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.nardino_web_traditional_chain_drag_preview_v705(uuid,bigint,jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.nardino_web_traditional_chain_drag_preview_v705(uuid,bigint,jsonb) TO authenticated;
