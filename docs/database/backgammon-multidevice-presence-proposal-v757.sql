-- REVIEW ONLY: never apply automatically. Shared production backend.
-- Requires isolated PostgreSQL validation with both v2/v3 and v4 clients before approval.
begin;
create table if not exists nardino_internal.backgammon_device_presence (
 room_id uuid not null references public.nardino_lobby_rooms(id) on delete cascade,
 player_id uuid not null, device_key text not null, last_seq bigint,
 seen_at timestamptz not null, departed_at timestamptz, web_background boolean not null default false,
 primary key(room_id,player_id,device_key)
);
alter table nardino_internal.backgammon_device_presence enable row level security;
revoke all on nardino_internal.backgammon_device_presence from public,anon,authenticated;
-- Copies of inspected current authoritative paths: retain game locking, clock and reconnect bank.
CREATE OR REPLACE FUNCTION nardino_internal.web_presence_aggregate_v2(p_room_id uuid, p_departed boolean DEFAULT false, p_background boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 DECLARE me uuid:=auth.uid(); opponent uuid; my_side text; mine nardino_internal.backgammon_match_presence;
  theirs nardino_internal.backgammon_match_presence; stamp timestamptz; own_loss timestamptz; other_loss timestamptz;
  used_ms integer:=0; current_state jsonb;
 BEGIN
  SELECT CASE WHEN r.host_id=me THEN r.guest_id ELSE r.host_id END,
   CASE WHEN r.host_id=me THEN 'w' ELSE 'b' END INTO opponent,my_side
  FROM public.nardino_lobby_rooms r WHERE r.id=p_room_id AND r.status='active' AND me IN(r.host_id,r.guest_id);
  IF NOT FOUND OR opponent IS NULL THEN RETURN null; END IF;

  -- Same lock and order as nardino_web_game_action. Complete matches are immutable.
  SELECT state INTO current_state FROM public.nardino_live_matches WHERE room_id=p_room_id FOR UPDATE;
  IF current_state->>'matchFinished'='true' THEN RETURN null; END IF;
  stamp:=clock_timestamp();
  SELECT * INTO mine FROM nardino_internal.backgammon_match_presence WHERE room_id=p_room_id AND player_id=me FOR UPDATE;
  IF FOUND THEN
   own_loss:=nardino_internal.web_backgammon_disconnect_at(mine.seen_at,mine.departed_at,mine.web_background,stamp);
   used_ms:=least(180000,mine.web_disconnect_used_ms
     +coalesce(greatest(0,ceil(extract(epoch FROM stamp-own_loss)*1000)::numeric),0));
  END IF;
  IF used_ms<180000 THEN
   IF p_departed IS NOT TRUE OR own_loss IS NULL THEN
    INSERT INTO nardino_internal.backgammon_match_presence(room_id,player_id,seen_at,departed_at,web_disconnect_used_ms,web_background)
    VALUES(p_room_id,me,stamp,CASE WHEN p_departed THEN stamp END,used_ms,coalesce(p_background,false))
    ON CONFLICT(room_id,player_id) DO UPDATE SET seen_at=excluded.seen_at,departed_at=excluded.departed_at,
     web_disconnect_used_ms=excluded.web_disconnect_used_ms,web_background=excluded.web_background;
   END IF;
   -- Publish confirmed reconnects even when the other seat saw the pause
   -- from the presence probe before a game poll persisted it.
   IF own_loss IS NOT NULL AND p_departed IS NOT TRUE AND current_state IS NOT NULL THEN
    IF current_state->>'webDisconnectedPlayer'=me::text THEN
     IF current_state->>'turnStartedAt' IS NOT NULL AND current_state->>'offerPausedAt' IS NULL THEN
      current_state:=jsonb_set(current_state,'{turnStartedAt}',to_jsonb(((current_state->>'turnStartedAt')::timestamptz+greatest(interval '0',stamp-(current_state->>'webDisconnectAt')::timestamptz))::text));
     END IF;
     current_state:=current_state-'webDisconnectAt'-'webDisconnectedPlayer'-'webDisconnectSide'-'webDisconnectDeadline';
    END IF;
    current_state:=current_state||jsonb_build_object('webReconnectedSide',my_side,'webReconnectedAt',stamp);
    UPDATE public.nardino_live_matches SET state=current_state,version=version+1,updated_at=stamp WHERE room_id=p_room_id;
   END IF;
  END IF;
  -- If the budget was exhausted, keep the original pause evidence for adjudication.
  SELECT * INTO theirs FROM nardino_internal.backgammon_match_presence WHERE room_id=p_room_id AND player_id=opponent;
  IF FOUND THEN other_loss:=nardino_internal.web_backgammon_disconnect_at(theirs.seen_at,theirs.departed_at,theirs.web_background,stamp); END IF;
  RETURN jsonb_build_object('ownRemainingMs',180000-used_ms,'disconnectedAt',other_loss,'serverTime',stamp,
   'disconnectDeadline',CASE WHEN other_loss IS NOT NULL THEN other_loss+(180000-theirs.web_disconnect_used_ms)*interval '1 millisecond' END,
   -- An early notice isn't a disconnect. A background-tab lease and the bank are left untouched.
   'opponentConnectionCheck',coalesce(other_loss IS NULL AND theirs.web_background AND stamp>=theirs.seen_at+interval '12 seconds',false));
 END;
 $function$
;
CREATE OR REPLACE FUNCTION nardino_internal.web_presence_aggregate_fast(p_room_id uuid, p_departed boolean, p_background boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
   return nardino_internal.web_presence_aggregate_v2(p_room_id,p_departed,p_background);
 end if;
 stamp:=clock_timestamp();
 select * into mine from nardino_internal.backgammon_match_presence where room_id=p_room_id and player_id=me;
 -- A generous safety margin near the 12/75-second lease boundary preserves the serialized recovery path.
 if not found or mine.web_disconnect_used_ms>=180000
    or nardino_internal.web_backgammon_disconnect_at(mine.seen_at,mine.departed_at,mine.web_background,stamp+interval '3 seconds') is not null then
   return nardino_internal.web_presence_aggregate_v2(p_room_id,p_departed,p_background);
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
end $function$
;
CREATE OR REPLACE FUNCTION nardino_internal.web_presence_aggregate_opening(p_room_id uuid, p_departed boolean, p_background boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 return nardino_internal.web_presence_aggregate_fast(p_room_id,p_departed,p_background);
end $function$
;
revoke all on function nardino_internal.web_presence_aggregate_v2(uuid,boolean,boolean),nardino_internal.web_presence_aggregate_fast(uuid,boolean,boolean),nardino_internal.web_presence_aggregate_opening(uuid,boolean,boolean) from public,anon,authenticated;
create or replace function nardino_internal.web_presence_devices(p_room uuid,p_device uuid,p_seq bigint,p_departed boolean,p_background boolean,p_opening boolean,p_authoritative boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); opponent uuid; stamp timestamptz; k text; live jsonb; prior nardino_internal.backgammon_match_presence; chosen nardino_internal.backgammon_device_presence; has_live boolean; changed integer; reply jsonb; expiry timestamptz;
begin
 if me is null then return null; end if;
 select case when host_id=me then guest_id else host_id end into opponent from public.nardino_lobby_rooms where id=p_room and status='active' and me in(host_id,guest_id);
 if not found or opponent is null then return null; end if;
 if p_device is not null and (p_seq is null or p_seq<1) then raise exception 'Invalid device sequence'; end if;
 k:=case when p_device is null then 'legacy:'||coalesce(auth.jwt()->>'session_id',me::text) else 'page:'||p_device::text end;
 perform pg_advisory_xact_lock(hashtextextended(p_room::text||':'||me::text,951755));
 select state into live from public.nardino_live_matches where room_id=p_room;
 if live->>'matchFinished'='true' then return null;end if;
 stamp:=clock_timestamp();
 -- Carry forward the pre-rollout lease even when the first observed event is a departure.
 -- We cannot know which legacy device owned that aggregate row; expire at its original cutoff.
 if not exists(select 1 from nardino_internal.backgammon_device_presence where room_id=p_room and player_id=me) then
  select * into prior from nardino_internal.backgammon_match_presence where room_id=p_room and player_id=me;
  if found and prior.departed_at is null and nardino_internal.web_backgammon_disconnect_at(prior.seen_at,prior.departed_at,prior.web_background,stamp) is null then
   insert into nardino_internal.backgammon_device_presence values(p_room,me,'rollout-carryover',null,prior.seen_at,null,prior.web_background);
  end if;
 end if;
 if not exists(select 1 from nardino_internal.backgammon_device_presence where room_id=p_room and player_id=me and device_key=k) and (select count(*) from nardino_internal.backgammon_device_presence where room_id=p_room and player_id=me and seen_at>stamp-interval '24 hours')>=64 then raise exception 'Too many device sessions'; end if;
 delete from nardino_internal.backgammon_device_presence where room_id=p_room and player_id=me and seen_at<stamp-interval '24 hours';
 insert into nardino_internal.backgammon_device_presence as d(room_id,player_id,device_key,last_seq,seen_at,departed_at,web_background)
 values(p_room,me,k,p_seq,stamp,case when p_departed then stamp end,coalesce(p_background,false))
 on conflict(room_id,player_id,device_key) do update set last_seq=excluded.last_seq,seen_at=excluded.seen_at,departed_at=excluded.departed_at,web_background=excluded.web_background
 where excluded.last_seq is null or d.last_seq is null or excluded.last_seq>d.last_seq;
 get diagnostics changed=row_count;
 if changed=0 then return jsonb_build_object('staleDeviceEvent',true,'serverTime',stamp); end if;
 select * into chosen from nardino_internal.backgammon_device_presence d where d.room_id=p_room and d.player_id=me and d.departed_at is null and nardino_internal.web_backgammon_disconnect_at(d.seen_at,null,d.web_background,stamp) is null order by d.seen_at+case when d.web_background then interval '75 seconds' else interval '12 seconds' end desc limit 1;
 has_live:=found;
 if p_authoritative or not has_live then reply:=nardino_internal.web_presence_aggregate_v2(p_room,not has_live,case when has_live then chosen.web_background else false end);
 elsif p_opening then reply:=nardino_internal.web_presence_aggregate_opening(p_room,false,chosen.web_background);
 else reply:=nardino_internal.web_presence_aggregate_fast(p_room,false,chosen.web_background);end if;
 if reply is null or reply->>'retryAuthoritative'='true' then return reply;end if;
 if has_live and coalesce((reply->>'ownRemainingMs')::int,0)>0 then
  update nardino_internal.backgammon_match_presence set seen_at=chosen.seen_at,web_background=chosen.web_background where room_id=p_room and player_id=me and departed_at is null and web_disconnect_used_ms<180000;
  expiry:=chosen.seen_at+case when chosen.web_background then interval '75 seconds' else interval '12 seconds' end;
  reply:=reply||jsonb_build_object('accountLeaseUntil',expiry);
 end if;
 if reply->>'opponentConnectionCheck'='true' and exists(select 1 from nardino_internal.backgammon_device_presence d where d.room_id=p_room and d.player_id=opponent and d.departed_at is null and not d.web_background and d.seen_at+interval '12 seconds'>clock_timestamp()) then reply:=reply||jsonb_build_object('opponentConnectionCheck',false);end if;
 return reply;
end $$;
revoke all on function nardino_internal.web_presence_devices(uuid,uuid,bigint,boolean,boolean,boolean,boolean) from public,anon,authenticated;
create or replace function public.nardino_web_match_presence_v4(p_room_id uuid,p_device uuid,p_seq bigint,p_departed boolean default false,p_background boolean default false,p_opening boolean default false,p_force_authoritative boolean default false) returns jsonb language sql security definer set search_path='' as $$ select nardino_internal.web_presence_devices(p_room_id,p_device,p_seq,p_departed,p_background,p_opening,p_force_authoritative) $$;
revoke all on function public.nardino_web_match_presence_v4(uuid,uuid,bigint,boolean,boolean,boolean,boolean) from public,anon;
grant execute on function public.nardino_web_match_presence_v4(uuid,uuid,bigint,boolean,boolean,boolean,boolean) to authenticated,service_role;
-- Preserve existing RPC argument types and entrypoints for old clients.
create or replace function public.nardino_web_match_presence_v2(p_room_id uuid,p_departed boolean default false,p_background boolean default false) returns jsonb language sql security definer set search_path='' as $$ select nardino_internal.web_presence_devices(p_room_id,null,null,p_departed,p_background,false,true) $$;
create or replace function public.nardino_web_match_presence_v3_preview(p_room_id uuid,p_departed boolean default false,p_background boolean default false) returns jsonb language sql security definer set search_path='' as $$ select nardino_internal.web_presence_devices(p_room_id,null,null,p_departed,p_background,false,false) $$;
create or replace function public.nardino_web_opening_presence_preview(p_room_id uuid,p_departed boolean default false,p_background boolean default false) returns jsonb language sql security definer set search_path='' as $$ select nardino_internal.web_presence_devices(p_room_id,null,null,p_departed,p_background,true,false) $$;
revoke all on function public.nardino_web_match_presence_v2(uuid,boolean,boolean),public.nardino_web_match_presence_v3_preview(uuid,boolean,boolean),public.nardino_web_opening_presence_preview(uuid,boolean,boolean) from public,anon;
grant execute on function public.nardino_web_match_presence_v2(uuid,boolean,boolean),public.nardino_web_match_presence_v3_preview(uuid,boolean,boolean),public.nardino_web_opening_presence_preview(uuid,boolean,boolean) to authenticated,service_role;
commit;
