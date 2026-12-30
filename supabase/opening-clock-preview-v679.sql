-- Server-authoritative opening timer for the single-point International preview.
create or replace function nardino_internal.web_opening_clock_preview(p_room_id uuid,p_action text,p_version bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms%rowtype; live public.nardino_live_matches%rowtype;
 s jsonb; next_state jsonb; reply jsonb; stamp timestamptz; wait_side text; my_side text; bank_key text; bank numeric; elapsed numeric:=0; start_at timestamptz; opponent uuid; disconnected boolean:=false; winner text;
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
 if next_state is distinct from reply->'state' then
  update public.nardino_live_matches set state=next_state,version=version+1,updated_at=stamp where room_id=p_room_id returning * into live;
  return jsonb_build_object('state',live.state,'version',live.version,'serverTimeMs',extract(epoch from stamp)*1000);
 end if;
 return reply;
end $$;
revoke all on function nardino_internal.web_opening_clock_preview(uuid,text,bigint) from public,anon;
grant execute on function nardino_internal.web_opening_clock_preview(uuid,text,bigint) to authenticated;
create or replace function public.nardino_web_opening_clock_preview(p_room_id uuid,p_action text,p_version bigint default null)
returns jsonb language sql set search_path='' as $$ select nardino_internal.web_opening_clock_preview(p_room_id,p_action,p_version) $$;
revoke all on function public.nardino_web_opening_clock_preview(uuid,text,bigint) from public,anon;
grant execute on function public.nardino_web_opening_clock_preview(uuid,text,bigint) to authenticated;