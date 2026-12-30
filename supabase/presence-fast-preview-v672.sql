-- Preview heartbeat: normal live pings only write their own presence row.
-- Reconnects, departures, first pings and near-expiry heartbeats retain v2.
create or replace function nardino_internal.web_match_presence_fast_preview(p_room_id uuid,p_departed boolean,p_background boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); opponent uuid; mine nardino_internal.backgammon_match_presence;
 theirs nardino_internal.backgammon_match_presence; current_state jsonb; stamp timestamptz;
 other_loss timestamptz; touched integer;
begin
 if me is null then return null; end if;
 select case when r.host_id=me then r.guest_id else r.host_id end into opponent
 from public.nardino_lobby_rooms r where r.id=p_room_id and r.status='active' and me in(r.host_id,r.guest_id);
 if not found or opponent is null then return null; end if;
 -- Plain MVCC read: no game-row write lock on an ordinary heartbeat.
 select state into current_state from public.nardino_live_matches where room_id=p_room_id;
 if current_state->>'matchFinished'='true' then return null; end if;
 if current_state is null or p_departed is true or current_state->>'webDisconnectedPlayer'=me::text then
   return public.nardino_web_match_presence_v2(p_room_id,p_departed,p_background);
 end if;
 stamp:=clock_timestamp();
 select * into mine from nardino_internal.backgammon_match_presence where room_id=p_room_id and player_id=me;
 -- A generous safety margin near the 12/75-second lease boundary preserves the serialized recovery path.
 if not found or mine.web_disconnect_used_ms>=180000
    or nardino_internal.web_backgammon_disconnect_at(mine.seen_at,mine.departed_at,mine.web_background,stamp+interval '3 seconds') is not null then
   return public.nardino_web_match_presence_v2(p_room_id,p_departed,p_background);
 end if;
 -- Update only our presence row; recheck the lease with the actual execution time.
 -- No code after this update may take the game-row lock in this transaction.
 update nardino_internal.backgammon_match_presence d
 set seen_at=clock_timestamp(),web_background=coalesce(p_background,false)
 where d.room_id=p_room_id and d.player_id=me and d.departed_at is null
 and d.web_disconnect_used_ms<180000
 and nardino_internal.web_backgammon_disconnect_at(d.seen_at,d.departed_at,d.web_background,clock_timestamp()+interval '3 seconds') is null
 returning * into mine;
 get diagnostics touched=row_count;
 if touched=0 then return jsonb_build_object('retryAuthoritative',true); end if;
 stamp:=clock_timestamp();
 select * into theirs from nardino_internal.backgammon_match_presence where room_id=p_room_id and player_id=opponent;
 if found then other_loss:=nardino_internal.web_backgammon_disconnect_at(theirs.seen_at,theirs.departed_at,theirs.web_background,stamp);end if;
 return jsonb_build_object('ownRemainingMs',180000-mine.web_disconnect_used_ms,'disconnectedAt',other_loss,'serverTime',stamp,
  'disconnectDeadline',case when other_loss is not null then other_loss+(180000-theirs.web_disconnect_used_ms)*interval '1 millisecond' end,
  'opponentConnectionCheck',coalesce(other_loss is null and theirs.web_background and stamp>=theirs.seen_at+interval '12 seconds',false));
end $$;
revoke all on function nardino_internal.web_match_presence_fast_preview(uuid,boolean,boolean) from public,anon;
grant execute on function nardino_internal.web_match_presence_fast_preview(uuid,boolean,boolean) to authenticated;
create or replace function public.nardino_web_match_presence_v3_preview(p_room_id uuid,p_departed boolean default false,p_background boolean default false)
returns jsonb language sql set search_path='' as $$
 select nardino_internal.web_match_presence_fast_preview(p_room_id,p_departed,p_background)
$$;
revoke all on function public.nardino_web_match_presence_v3_preview(uuid,boolean,boolean) from public,anon;
grant execute on function public.nardino_web_match_presence_v3_preview(uuid,boolean,boolean) to authenticated;