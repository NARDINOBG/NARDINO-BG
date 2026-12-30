-- Additive preview-only endpoint; existing matchmaking, results and history are unchanged.
create table if not exists nardino_internal.backgammon_rematch_preview_v1(
  source_room uuid primary key references public.nardino_lobby_rooms(id) on delete cascade,
  requested_by uuid,
  closed_by uuid,
  new_room uuid unique references public.nardino_lobby_rooms(id),
  host_seen timestamptz,
  guest_seen timestamptz,
  created_at timestamptz not null default now()
);
alter table nardino_internal.backgammon_rematch_preview_v1 enable row level security;
revoke all on nardino_internal.backgammon_rematch_preview_v1 from public, anon, authenticated;
create or replace function nardino_internal.backgammon_rematch_preview_v1(p_room_id uuid,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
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
  if not found or r.guest_id is null or me not in (r.host_id,r.guest_id) or r.friendly_private
      or r.tournament_match_id is not null or r.board_style<>'modern' then raise insufficient_privilege; end if;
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
  -- Only a finished Quick Play room whose participants are still at this result qualifies.
  if (select count(*) from nardino_internal.backgammon_quick_queue where user_id in (r.host_id,r.guest_id) and room_id=p_room_id and matched_at is not null)<>2 then
    return jsonb_build_object('state','closed');
  end if;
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
  if (other_seen is not null and other_seen<stamp-interval '45 seconds')
      or (other_seen is null and req.created_at<stamp-interval '45 seconds')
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
    -- Same queue and player locks used by Quick Play, so a fresh search cannot race with acceptance.
    perform pg_advisory_xact_lock(490821,1);
    if (select count(*) from nardino_internal.backgammon_quick_queue where user_id in (r.host_id,r.guest_id) and room_id=p_room_id and matched_at is not null)<>2 then
      update nardino_internal.backgammon_rematch_preview_v1 set closed_by=me where source_room=p_room_id;
      return jsonb_build_object('state','closed');
    end if;
    new_id:=gen_random_uuid();
    begin
      perform nardino_internal.guard_online_start(array[r.host_id,r.guest_id],'backgammon',new_id);
      insert into public.nardino_lobby_rooms(id,host_id,host_name,guest_id,guest_name,status,board_style,match_length,
        doubling_enabled,expires_at,friendly_private,friendly_amount,auto_roll)
      values(new_id,r.host_id,nardino_internal.friendly_profile(r.host_id),r.guest_id,nardino_internal.friendly_profile(r.guest_id),
        'active','modern',r.match_length,r.doubling_enabled,stamp+interval '60 seconds',false,0,false);
      update nardino_internal.backgammon_quick_queue set room_id=new_id,matched_at=stamp,heartbeat_at=stamp,cancelled_at=null
        where user_id in (r.host_id,r.guest_id) and room_id=p_room_id;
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
end $$;
revoke all on function nardino_internal.backgammon_rematch_preview_v1(uuid,text) from public,anon;
grant execute on function nardino_internal.backgammon_rematch_preview_v1(uuid,text) to authenticated;
create or replace function public.nardino_backgammon_rematch_preview_v1(p_room_id uuid,p_action text)
returns jsonb language sql set search_path='' as $$
 select nardino_internal.backgammon_rematch_preview_v1(p_room_id,p_action)
$$;
revoke all on function public.nardino_backgammon_rematch_preview_v1(uuid,text) from public,anon;
grant execute on function public.nardino_backgammon_rematch_preview_v1(uuid,text) to authenticated;