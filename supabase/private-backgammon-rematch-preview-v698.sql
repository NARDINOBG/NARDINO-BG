CREATE OR REPLACE FUNCTION nardino_internal.private_backgammon_rematch_preview_v1(p_room_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  me uuid:=auth.uid(); r public.nardino_lobby_rooms%rowtype;
  m public.nardino_live_matches%rowtype; req nardino_internal.backgammon_rematch_preview_v1%rowtype;
  other_id uuid; other_seen timestamptz; stamp timestamptz:=clock_timestamp(); new_id uuid;
begin
  if me is null then raise insufficient_privilege; end if;
  if p_action is null or p_action not in ('poll','request','accept','leave') then
    raise exception 'Invalid play-again action' using errcode='22023';
  end if;
  select * into r from public.nardino_lobby_rooms where id=p_room_id;
  if not found or r.guest_id is null or me not in (r.host_id,r.guest_id) or not r.friendly_private or r.friendly_amount<>0
      or r.tournament_match_id is not null or r.board_style not in ('modern','traditional') then raise insufficient_privilege; end if;
  select * into m from public.nardino_live_matches where room_id=p_room_id;
  if not found or m.state->>'matchFinished' is distinct from 'true' then
    return jsonb_build_object('state','closed');
  end if;
  other_id:=case when me=r.host_id then r.guest_id else r.host_id end;
  perform pg_advisory_xact_lock(hashtextextended(p_room_id::text,1666));
  select * into req from nardino_internal.backgammon_rematch_preview_v1 where source_room=p_room_id;
  if req.new_room is not null then
    return jsonb_build_object('state','accepted','room',req.new_room);
  end if;
  if req.closed_by is not null then return jsonb_build_object('state','closed'); end if;
  -- Private rematches are tied to this completed room, not the public queue.
  if req.source_room is null then
    if m.updated_at<stamp-interval '90 seconds' then return jsonb_build_object('state','closed'); end if;
    insert into nardino_internal.backgammon_rematch_preview_v1(source_room)
      values(p_room_id) returning * into req;
  end if;
  if p_action='leave' then
    update nardino_internal.backgammon_rematch_preview_v1 set closed_by=me where source_room=p_room_id;
    return jsonb_build_object('state','closed');
  end if;
  other_seen:=case when me=r.host_id then req.guest_seen else req.host_seen end;
  if (other_seen is not null and other_seen<stamp-interval '20 seconds')
      or (other_seen is null and req.created_at<stamp-interval '20 seconds')
      or nardino_internal.online_match(me) is not null or nardino_internal.online_match(other_id) is not null then
    update nardino_internal.backgammon_rematch_preview_v1 set closed_by=me where source_room=p_room_id;
    return jsonb_build_object('state','closed');
  end if;
  update nardino_internal.backgammon_rematch_preview_v1 set
    host_seen=case when me=r.host_id then stamp else host_seen end,
    guest_seen=case when me=r.guest_id then stamp else guest_seen end
    where source_room=p_room_id returning * into req;
  if p_action='request' and req.requested_by is null then
    update nardino_internal.backgammon_rematch_preview_v1 set requested_by=me
      where source_room=p_room_id returning * into req;
  elsif p_action='accept' and req.requested_by=other_id then
    -- Serialize against public matchmaking and other room creation.
    perform pg_advisory_xact_lock(490821,1);
    if exists(select 1 from nardino_internal.backgammon_quick_queue where user_id in (r.host_id,r.guest_id) and matched_at is null and cancelled_at is null and heartbeat_at>stamp-interval '20 seconds') then
      update nardino_internal.backgammon_rematch_preview_v1 set closed_by=me where source_room=p_room_id;
      return jsonb_build_object('state','closed');
    end if;
    new_id:=gen_random_uuid();
    begin
      perform nardino_internal.guard_online_start(array[r.host_id,r.guest_id],'backgammon',new_id);
      insert into public.nardino_lobby_rooms(id,host_id,host_name,guest_id,guest_name,status,board_style,match_length,
        doubling_enabled,expires_at,friendly_private,friendly_amount,auto_roll,iranian_auto_roll_optional,automatic_forced_moves)
      values(new_id,r.host_id,r.host_name,r.guest_id,coalesce(r.guest_name,'Player'),
        'active',r.board_style,r.match_length,r.doubling_enabled,stamp+interval '2 hours',true,0,r.auto_roll,r.iranian_auto_roll_optional,r.automatic_forced_moves);
      -- Private active-room lookup needs an actual live position; create it atomically.
      perform public.nardino_game_action(new_id,'open');
      update nardino_internal.backgammon_rematch_preview_v1 set new_room=new_id where source_room=p_room_id;
    exception when raise_exception then
      if sqlerrm<>'NARDINO_ONLINE_MATCH_ACTIVE' then raise; end if;
      update nardino_internal.backgammon_rematch_preview_v1 set closed_by=me where source_room=p_room_id;
      return jsonb_build_object('state','closed');
    end;
    return jsonb_build_object('state','accepted','room',new_id);
  end if;
  return jsonb_build_object('state',case when req.requested_by is null then 'ready'
                   when req.requested_by=me then 'waiting' else 'incoming' end);
end $function$
;
CREATE OR REPLACE FUNCTION public.nardino_private_backgammon_rematch_preview_v1(p_room_id uuid, p_action text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select nardino_internal.private_backgammon_rematch_preview_v1(p_room_id,p_action)
$function$
;
revoke all on function nardino_internal.private_backgammon_rematch_preview_v1(uuid,text) from public, anon, authenticated;
grant execute on function nardino_internal.private_backgammon_rematch_preview_v1(uuid,text) to authenticated;
revoke all on function public.nardino_private_backgammon_rematch_preview_v1(uuid,text) from public, anon, authenticated;
grant execute on function public.nardino_private_backgammon_rematch_preview_v1(uuid,text) to authenticated;