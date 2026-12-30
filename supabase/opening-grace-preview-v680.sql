-- Server-authoritative opening timer for the single-point International preview.
create or replace function nardino_internal.web_opening_clock_v2_preview(p_room_id uuid,p_action text,p_version bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms%rowtype; live public.nardino_live_matches%rowtype;
 s jsonb; next_state jsonb; reply jsonb; stamp timestamptz; wait_side text; my_side text; bank_key text; bank numeric; elapsed numeric:=0; start_at timestamptz; opponent uuid; disconnected boolean:=false; winner text; own_loss timestamptz; other_loss timestamptz; own_left_ms integer; other_left_ms integer; short_deadline timestamptz;
begin
 if me is null then raise insufficient_privilege;end if;
 if p_action is null or p_action not in ('open','opening_roll') then raise exception 'Invalid opening action';end if;
 perform nardino_internal.assert_adult_room_access(p_room_id,me);
 select * into r from public.nardino_lobby_rooms where id=p_room_id and status='active' and me in(host_id,guest_id);
 if not found or r.guest_id is null or r.board_style<>'modern' or r.friendly_private or r.tournament_match_id is not null or split_part(r.match_length,':',1)<>'1' then
  -- Other match types retain their original opening behavior.
  return public.nardino_web_game_action(p_room_id,p_action,null,null,null,p_version,null);
 end if;
 my_side:=case when me=r.host_id then 'w' else 'b' end;
 opponent:=case when me=r.host_id then r.guest_id else r.host_id end;
 select * into live from public.nardino_live_matches where room_id=p_room_id for update;
 if not found or live.state->>'phase' is distinct from 'opening' or live.state->>'matchFinished'='true' then
  return public.nardino_web_game_action(p_room_id,p_action,null,null,null,p_version,null);
 end if;
 s:=live.state;stamp:=clock_timestamp();
 -- Before a single-point match starts, a genuinely disconnected seat has 30 seconds.
 -- Keep the existing longer policy if both seats are offline; do not choose a loser on an ambiguous outage.
 select nardino_internal.web_backgammon_disconnect_at(d.seen_at,d.departed_at,d.web_background,stamp),180000-d.web_disconnect_used_ms
 into own_loss,own_left_ms from nardino_internal.backgammon_match_presence d where d.room_id=p_room_id and d.player_id=me;
 select nardino_internal.web_backgammon_disconnect_at(d.seen_at,d.departed_at,d.web_background,stamp),180000-d.web_disconnect_used_ms
 into other_loss,other_left_ms from nardino_internal.backgammon_match_presence d where d.room_id=p_room_id and d.player_id=opponent;
 if own_loss is not null and other_loss is null then
   short_deadline:=own_loss+least(30000,coalesce(own_left_ms,30000))*interval '1 millisecond';
   if stamp>=short_deadline then winner:=case when my_side='w' then 'b' else 'w' end;end if;
 elsif other_loss is not null and own_loss is null then
   short_deadline:=other_loss+least(30000,coalesce(other_left_ms,30000))*interval '1 millisecond';
   if stamp>=short_deadline then winner:=my_side;end if;
 end if;
 if winner is not null then
   next_state:=public.nardino_v77_award(s-'webDisconnectAt'-'webDisconnectedPlayer'-'webDisconnectSide'-'webDisconnectDeadline',winner,1,'Opponent left before opening',1,true);
   update public.nardino_live_matches set state=next_state,version=version+1,updated_at=stamp where room_id=p_room_id returning * into live;
   return jsonb_build_object('state',live.state,'version',live.version,'serverTimeMs',extract(epoch from stamp)*1000);
 end if;
 wait_side:=case when s->>'openingWhite' is null and s->>'openingBlack' is not null then 'w'
                  when s->>'openingBlack' is null and s->>'openingWhite' is not null then 'b' end;
 if wait_side is not null then
  bank_key:=case when wait_side='w' then 'bankW' else 'bankB' end;
  bank:=coalesce((s->>bank_key)::numeric,120);
  start_at:=(s->>'turnStartedAt')::timestamptz;
  -- Match presence is checked before judging an opening timeout. Actual disconnect
  -- continues to use the existing authoritative reconnect and clock-pause path.
  select exists(select 1 from nardino_internal.backgammon_match_presence d where d.room_id=p_room_id and d.player_id in(me,opponent)
    and nardino_internal.web_backgammon_disconnect_at(d.seen_at,d.departed_at,d.web_background,stamp) is not null) into disconnected;
  if start_at is not null and not disconnected and s->>'webDisconnectAt' is null then
   elapsed:=greatest(0,extract(epoch from stamp-start_at));
   if elapsed>=12+bank then
    winner:=case when wait_side='w' then 'b' else 'w' end;
    next_state:=public.nardino_v77_award(jsonb_set(s,array[bank_key],to_jsonb(0)),winner,1,'Opening roll time expired',1,true);
    update public.nardino_live_matches set state=next_state,version=version+1,updated_at=stamp where room_id=p_room_id returning * into live;
    return jsonb_build_object('state',live.state,'version',live.version,'serverTimeMs',extract(epoch from stamp)*1000);
   end if;
  end if;
 end if;
 reply:=public.nardino_web_game_action(p_room_id,p_action,null,null,null,p_version,null);
 next_state:=reply->'state';
 if next_state is null or next_state->>'matchFinished'='true' then return reply;end if;
 stamp:=clock_timestamp();
 if p_action='opening_roll' and wait_side=my_side and start_at is not null and not disconnected and s->>'webDisconnectAt' is null then
   -- The waiting player spends the normal bank only after their 12-second allowance.
   next_state:=jsonb_set(next_state,array[bank_key],to_jsonb(greatest(0,bank-greatest(0,elapsed-12))));
 end if;
 if next_state->>'phase'='opening' then
   if next_state->>'openingWhite' is null and next_state->>'openingBlack' is null then
     -- Both unrolled, including tie/re-roll: no clock.
     next_state:=next_state-'turnStartedAt';
   elsif next_state->>'openingWhite' is not null and next_state->>'openingBlack' is not null then
     null;
   elsif wait_side is null or next_state->>'turnStartedAt' is null then
     -- First die just committed. Start the other player's clock, not the first player's.
     next_state:=jsonb_set(next_state,'{turnStartedAt}',to_jsonb(stamp::text));
   end if;
 end if;
 if next_state->>'phase'='opening' and short_deadline is not null and next_state->>'webDisconnectAt' is not null then
  next_state:=jsonb_set(next_state,'{webDisconnectDeadline}',to_jsonb(short_deadline::text));
 end if;
 if next_state is distinct from reply->'state' then
  update public.nardino_live_matches set state=next_state,version=version+1,updated_at=stamp where room_id=p_room_id returning * into live;
  return jsonb_build_object('state',live.state,'version',live.version,'serverTimeMs',extract(epoch from stamp)*1000);
 end if;
 return reply;
end $$;
revoke all on function nardino_internal.web_opening_clock_v2_preview(uuid,text,bigint) from public,anon;
grant execute on function nardino_internal.web_opening_clock_v2_preview(uuid,text,bigint) to authenticated;
create or replace function public.nardino_web_opening_clock_v2_preview(p_room_id uuid,p_action text,p_version bigint default null)
returns jsonb language sql set search_path='' as $$ select nardino_internal.web_opening_clock_v2_preview(p_room_id,p_action,p_version) $$;
revoke all on function public.nardino_web_opening_clock_v2_preview(uuid,text,bigint) from public,anon;
grant execute on function public.nardino_web_opening_clock_v2_preview(uuid,text,bigint) to authenticated;
-- Do not let an expired opening seat clear its own departure by reconnecting late.
-- Healthy opening heartbeats still use the lock-free preview presence fast path.
create or replace function nardino_internal.web_opening_presence_preview(p_room_id uuid,p_departed boolean,p_background boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); other_id uuid; s jsonb; own_loss timestamptz; other_loss timestamptz; own_left int; stamp timestamptz:=clock_timestamp(); reply jsonb;
begin
 if me is null then return null;end if;
 select case when host_id=me then guest_id else host_id end into other_id
 from public.nardino_lobby_rooms where id=p_room_id and status='active' and me in(host_id,guest_id)
 and board_style='modern' and not friendly_private and tournament_match_id is null and split_part(match_length,':',1)='1';
 if found and other_id is not null and p_departed is not true then
  select state into s from public.nardino_live_matches where room_id=p_room_id;
  if s->>'phase'='opening' and s->>'matchFinished' is distinct from 'true' then
   select nardino_internal.web_backgammon_disconnect_at(seen_at,departed_at,web_background,stamp),180000-web_disconnect_used_ms into own_loss,own_left
   from nardino_internal.backgammon_match_presence where room_id=p_room_id and player_id=me;
   select nardino_internal.web_backgammon_disconnect_at(seen_at,departed_at,web_background,stamp) into other_loss
   from nardino_internal.backgammon_match_presence where room_id=p_room_id and player_id=other_id;
   if own_loss is not null and other_loss is null and stamp>=own_loss+least(30000,coalesce(own_left,30000))*interval '1 millisecond' then
    reply:=nardino_internal.web_opening_clock_v2_preview(p_room_id,'open',null);
    if reply->'state'->>'matchFinished'='true' then return null;end if;
   end if;
  end if;
 end if;
 return public.nardino_web_match_presence_v3_preview(p_room_id,p_departed,p_background);
end $$;
revoke all on function nardino_internal.web_opening_presence_preview(uuid,boolean,boolean) from public,anon;
grant execute on function nardino_internal.web_opening_presence_preview(uuid,boolean,boolean) to authenticated;
create or replace function public.nardino_web_opening_presence_preview(p_room_id uuid,p_departed boolean default false,p_background boolean default false)
returns jsonb language sql set search_path='' as $$ select nardino_internal.web_opening_presence_preview(p_room_id,p_departed,p_background) $$;
revoke all on function public.nardino_web_opening_presence_preview(uuid,boolean,boolean) from public,anon;
grant execute on function public.nardino_web_opening_presence_preview(uuid,boolean,boolean) to authenticated;