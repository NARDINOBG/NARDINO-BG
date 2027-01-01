-- REVIEW ONLY: latest-login-wins for NARDINO BACKGAMMON, not global Supabase auth or Hokm.
-- No global logout, token revocation, or Supabase single-session configuration change.
begin;
create table nardino_internal.nardino_player_session_owner(
 player_id uuid primary key references auth.users(id) on delete cascade,
 active_session_id uuid not null, auth_created_at timestamptz not null, claimed_at timestamptz not null default clock_timestamp()
);
alter table nardino_internal.nardino_player_session_owner enable row level security;
revoke all on nardino_internal.nardino_player_session_owner from public,anon,authenticated;
create or replace function nardino_internal.nardino_jwt_session_id()
returns uuid language sql stable set search_path='' as $$
 select case when coalesce(auth.jwt()->>'session_id','') ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then (auth.jwt()->>'session_id')::uuid else null end
$$;
-- Existing clients with no registered player session are unaffected until a player claims one.
create or replace function public.nardino_player_session_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); sid uuid:=nardino_internal.nardino_jwt_session_id(); current_session uuid;
begin
 if me is null then return jsonb_build_object('status','unauthenticated');end if;
 select active_session_id into current_session from nardino_internal.nardino_player_session_owner where player_id=me;
 if not found then return jsonb_build_object('status','unclaimed');end if;
 return jsonb_build_object('status',case when current_session=sid then 'active' else 'replaced' end);
end $$;
create or replace function public.nardino_player_session_claim()
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();sid uuid:=nardino_internal.nardino_jwt_session_id();created timestamptz;owner nardino_internal.nardino_player_session_owner;
begin
 if me is null or sid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return jsonb_build_object('status','unauthenticated');end if;
 -- Verified normal player UI calls this only on ordinary sign-in. Never called by admin UI.
 select s.created_at into created from auth.sessions s join auth.users u on u.id=s.user_id
 where s.id=sid and s.user_id=me and u.email_confirmed_at is not null and (s.not_after is null or s.not_after>now());
 if not found or created is null then return jsonb_build_object('status','unauthenticated');end if;
 -- This lock serializes claims and backgammon mutations, without acquiring any room row.
 perform pg_advisory_xact_lock(hashtextextended(me::text,1759));
 select * into owner from nardino_internal.nardino_player_session_owner where player_id=me for update;
 if found then
  if owner.active_session_id=sid then return jsonb_build_object('status','active');end if;
  -- Server's original login timestamp, not client time or token refresh iat. Old token cannot reclaim.
  if (created,sid)<=(owner.auth_created_at,owner.active_session_id) then return jsonb_build_object('status','replaced');end if;
 end if;
 insert into nardino_internal.nardino_player_session_owner(player_id,active_session_id,auth_created_at)
 values(me,sid,created) on conflict(player_id) do update set active_session_id=excluded.active_session_id,auth_created_at=excluded.auth_created_at,claimed_at=clock_timestamp();
 return jsonb_build_object('status','active');
end $$;
revoke all on function public.nardino_player_session_claim(),public.nardino_player_session_status() from public,anon;
grant execute on function public.nardino_player_session_claim(),public.nardino_player_session_status() to authenticated;
create or replace function nardino_internal.assert_nardino_player_session()
returns void language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is not null and public.nardino_player_session_status()->>'status'='replaced' then raise exception 'NARDINO_PLAYER_SESSION_REPLACED';end if;
end $$;
create or replace function nardino_internal.guard_nardino_player_write()
returns trigger language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); active_id uuid; sid uuid:=nardino_internal.nardino_jwt_session_id();
begin
 if me is not null then
  perform pg_advisory_xact_lock(hashtextextended(me::text,1759));
  -- Locking read after waiting on claim lock avoids a stale command snapshot.
  select active_session_id into active_id from nardino_internal.nardino_player_session_owner where player_id=me for share;
  if found and active_id is distinct from sid then raise exception 'NARDINO_PLAYER_SESSION_REPLACED';end if;
 end if;
 return case when TG_OP='DELETE' then OLD else NEW end;
end $$;
revoke all on function nardino_internal.nardino_jwt_session_id(),nardino_internal.assert_nardino_player_session(),nardino_internal.guard_nardino_player_write() from public,anon,authenticated;
-- Restrictive policies ensure old bearer cannot read live board/lobby via direct REST or Realtime RLS.
create policy nardino_latest_player_session_read on public.nardino_live_matches as restrictive for select to authenticated using ((select public.nardino_player_session_status()->>'status') in ('active','unclaimed'));
create policy nardino_latest_player_session_lobby on public.nardino_lobby_rooms as restrictive for all to authenticated using ((select public.nardino_player_session_status()->>'status') in ('active','unclaimed')) with check ((select public.nardino_player_session_status()->>'status') in ('active','unclaimed'));
-- Hooks for all writes from old signed-in sessions including SECURITY DEFINER RPCs. No card/Hokm or admin data tables.
create trigger nardino_latest_player_session_write before insert or update or delete on public.nardino_live_matches for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on public.nardino_lobby_rooms for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on public.nardino_quick_chat_messages for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.backgammon_match_presence for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.backgammon_device_presence for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.backgammon_quick_queue for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.backgammon_chat_mute_preview_v711 for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.backgammon_rematch_preview_v1 for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.friendly_bookings for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.friendly_opponent_links for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.friendly_viewers for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.friendly_voice_notes for each row execute function nardino_internal.guard_nardino_player_write();
create trigger nardino_latest_player_session_write before insert or update or delete on nardino_internal.friendly_voice_tickets for each row execute function nardino_internal.guard_nardino_player_write();
-- Core old/new RPCs share central adult-room and base game guards; presence guard prevents old departure.
CREATE OR REPLACE FUNCTION nardino_internal.assert_adult_room_access(p_room uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform nardino_internal.assert_nardino_player_session();
 if not nardino_internal.room_adult(p_user) and exists (
  select 1 from public.nardino_lobby_rooms where id=p_room and friendly_amount>0
 ) then raise exception 'NARDINO_ROOM_ADULT_REQUIRED'; end if;
end $function$
;
CREATE OR REPLACE FUNCTION public.nardino_game_action(p_room_id uuid, p_action text, p_from integer DEFAULT NULL::integer, p_to integer DEFAULT NULL::integer, p_die integer DEFAULT NULL::integer, p_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_uid uuid:=(select auth.uid());
 v_host uuid;v_guest uuid;v_style text;v_status text;
 v_game public.nardino_live_matches%ROWTYPE;
 v_s jsonb;v_points jsonb;v_side text;v_other text;v_phase text;v_turn text;
 v_white integer;v_black integer;v_roll integer;v_d1 integer;v_d2 integer;
 v_dice integer[];v_rest integer[];v_before integer;v_after integer;v_higher integer;
 v_valid boolean;v_rule text;v_msg text;v_winner text;v_off integer;
BEGIN
 PERFORM nardino_internal.assert_nardino_player_session();
 IF v_uid IS NULL THEN RAISE EXCEPTION 'Please sign in'; END IF;
 SELECT host_id,guest_id,board_style,status INTO v_host,v_guest,v_style,v_status
 FROM public.nardino_lobby_rooms WHERE id=p_room_id;
 IF NOT FOUND OR v_status<>'active' OR v_guest IS NULL OR v_uid NOT IN (v_host,v_guest) THEN
  RAISE EXCEPTION 'Room not active or you are not a participant'; END IF;
 v_side:=CASE WHEN v_uid=v_host THEN 'w' ELSE 'b' END;
 v_other:=CASE WHEN v_side='w' THEN 'b' ELSE 'w' END;
 v_points:='[-2,0,0,0,0,5,0,3,0,0,0,-5,5,0,0,0,-3,0,-5,0,0,0,0,2]'::jsonb;
 v_s:=jsonb_build_object('points',v_points,'barW',0,'barB',0,'offW',0,'offB',0,
   'phase','opening','turn',null,'remaining','[]'::jsonb,'dice','[]'::jsonb,
   'openingWhite',null,'openingBlack',null,'openingRule','higher',
   'last','Both players: roll one opening die.','winner',null);
 INSERT INTO public.nardino_live_matches(room_id,state)
 VALUES (p_room_id,v_s) ON CONFLICT (room_id) DO NOTHING;
 SELECT * INTO v_game FROM public.nardino_live_matches WHERE room_id=p_room_id FOR UPDATE;
 v_s:=v_game.state;v_phase:=v_s->>'phase';v_turn:=v_s->>'turn';
 IF p_action='open' THEN
   RETURN jsonb_build_object('state',v_s,'version',v_game.version);
 END IF;
 IF p_version IS NULL OR p_version<>v_game.version THEN RAISE EXCEPTION 'State changed. Refresh and try again.'; END IF;
 IF p_action='opening_rule' THEN
    IF v_style<>'traditional' OR v_side<>'w' OR v_phase<>'opening'
       OR v_s->'openingWhite'<>'null'::jsonb OR v_s->'openingBlack'<>'null'::jsonb THEN
       RAISE EXCEPTION 'Cannot change the opening rule now'; END IF;
    IF p_die NOT IN (1,2) THEN RAISE EXCEPTION 'Choose higher (1) or lower (2)'; END IF;
    v_s:=jsonb_set(v_s,'{openingRule}',to_jsonb(CASE WHEN p_die=1 THEN 'higher' ELSE 'lower' END));
 ELSIF p_action='opening_roll' THEN
   IF v_phase<>'opening' THEN RAISE EXCEPTION 'Opening roll already completed'; END IF;
   IF (v_side='w' AND v_s->'openingWhite'<>'null'::jsonb) OR
      (v_side='b' AND v_s->'openingBlack'<>'null'::jsonb) THEN
      RAISE EXCEPTION 'You already rolled your opening die'; END IF;
   v_roll:=1+floor(random()*6)::integer;
   v_s:=jsonb_set(v_s,CASE WHEN v_side='w' THEN '{openingWhite}'::text[] ELSE '{openingBlack}'::text[] END,to_jsonb(v_roll));
   IF v_s->'openingWhite'<>'null'::jsonb AND v_s->'openingBlack'<>'null'::jsonb THEN
     v_white:=(v_s->>'openingWhite')::int;v_black:=(v_s->>'openingBlack')::int;
     v_s:=v_s||jsonb_build_object('openingDisplayDice',jsonb_build_array(v_white,v_black),'openingDisplayUntil',(clock_timestamp()+interval '1800 milliseconds')::text);
     IF v_white=v_black THEN
        v_s:=jsonb_set(jsonb_set(v_s,'{openingWhite}','null'::jsonb),'{openingBlack}','null'::jsonb);
        v_s:=jsonb_set(v_s,'{last}',to_jsonb('Tie: '||v_white||' and '||v_black||'. Roll one die each again.'));
     ELSE
        v_rule:='higher';
        v_turn:=CASE WHEN (v_white>v_black)=(v_rule='higher') THEN 'w' ELSE 'b' END;
        v_s:=jsonb_set(v_s,'{turn}',to_jsonb(v_turn));
        IF v_style='traditional' THEN
           v_s:=jsonb_set(v_s,'{phase}',to_jsonb('roll'::text));
           v_s:=jsonb_set(v_s,'{last}',to_jsonb('Traditional opening: starter rolls two fresh dice.'::text));
        ELSE
           v_s:=jsonb_set(v_s,'{phase}',to_jsonb('move'::text));
           v_dice:=ARRAY[v_white,v_black];
           v_s:=jsonb_set(jsonb_set(v_s,'{dice}',to_jsonb(v_dice)),'{remaining}',to_jsonb(v_dice));
           v_s:=jsonb_set(v_s,'{last}',to_jsonb('Opening dice: '||v_white||' and '||v_black||'.'));
        END IF;
     END IF;
   ELSE
     v_s:=jsonb_set(v_s,'{last}',to_jsonb('Opening die rolled. Waiting for the other player.'::text));
   END IF;
 ELSIF p_action='roll' THEN
   IF v_phase<>'roll' OR v_turn IS DISTINCT FROM v_side THEN
     RAISE EXCEPTION 'It is not your turn to roll'; END IF;
   v_d1:=1+floor(random()*6)::integer;v_d2:=1+floor(random()*6)::integer;
   v_dice:=CASE WHEN v_d1=v_d2 THEN ARRAY[v_d1,v_d1,v_d1,v_d1] ELSE ARRAY[v_d1,v_d2] END;
   v_s:=jsonb_set(jsonb_set(v_s,'{dice}',to_jsonb(ARRAY[v_d1,v_d2])),'{remaining}',to_jsonb(v_dice));
   IF v_style='traditional' THEN v_s:=v_s||jsonb_build_object('traditionalHitPoint',0,'traditionalHitPoints','[]'::jsonb); END IF;
   v_s:=jsonb_set(v_s,'{phase}',to_jsonb('move'::text));
   v_s:=jsonb_set(v_s,'{last}',to_jsonb('Rolled '||v_d1||' and '||v_d2||'.'));
   IF public.nardino_game_maxmoves(v_s,v_side,v_dice)=0 THEN
      v_s:=jsonb_set(jsonb_set(v_s,'{phase}',to_jsonb('roll'::text)),'{turn}',to_jsonb(v_other));
      v_s:=jsonb_set(v_s,'{remaining}','[]'::jsonb);
      v_s:=jsonb_set(v_s,'{last}',to_jsonb('No legal moves. Turn passed.'::text));
   END IF;
 ELSIF p_action='move' THEN
   IF v_phase<>'move' OR v_turn IS DISTINCT FROM v_side THEN
      RAISE EXCEPTION 'It is not your turn to move'; END IF;
   IF p_from IS NULL OR p_to IS NULL OR p_die NOT BETWEEN 1 AND 6 THEN
      RAISE EXCEPTION 'Choose a die and a legal checker move'; END IF;
   SELECT coalesce(array_agg(d::int ORDER BY ord),'{}'::integer[]) INTO v_dice
   FROM jsonb_array_elements_text(v_s->'remaining') WITH ORDINALITY AS x(d,ord);
   IF NOT p_die=ANY(v_dice) THEN RAISE EXCEPTION 'Die is already used'; END IF;
   SELECT EXISTS (SELECT 1 FROM public.nardino_game_steps(v_s,v_side,p_die) m
                   WHERE m.from_point=p_from AND m.to_point=p_to) INTO v_valid;
   IF NOT v_valid THEN RAISE EXCEPTION 'Illegal checker move'; END IF;
   IF v_style='traditional' THEN
     IF NOT EXISTS(SELECT 1 FROM nardino_internal.traditional_candidates(v_s,v_side,v_dice) m WHERE m.from_point=p_from AND m.to_point=p_to AND m.die=p_die) THEN
       RAISE EXCEPTION 'Traditional rule: play the last outside checker with the higher die, or leave a home-board hitting checker exposed if another move is available';
     END IF;
     v_before:=nardino_internal.traditional_maxmoves(v_s,v_side,v_dice);
   ELSE v_before:=public.nardino_game_maxmoves(v_s,v_side,v_dice); END IF;
   SELECT coalesce(array_agg(d ORDER BY ord),'{}'::integer[]) INTO v_rest
   FROM unnest(v_dice) WITH ORDINALITY AS x(d,ord) WHERE ord<>array_position(v_dice,p_die);
   IF v_style='traditional' THEN
     v_s:=nardino_internal.traditional_simulate(v_s,v_side,p_from,p_to);
     v_after:=nardino_internal.traditional_maxmoves(v_s,v_side,v_rest);
   ELSE
     v_s:=public.nardino_game_simulate(v_s,v_side,p_from,p_to);
     v_after:=public.nardino_game_maxmoves(v_s,v_side,v_rest);
   END IF;
   IF 1+v_after<v_before THEN RAISE EXCEPTION 'You must use the maximum number of dice'; END IF;
   IF v_style IS DISTINCT FROM 'traditional' AND v_before=1 AND cardinality(v_dice)>1 AND (SELECT count(DISTINCT z) FROM unnest(v_dice) z)>1 THEN
      SELECT max(d) INTO v_higher FROM unnest(v_dice) d
       WHERE EXISTS (SELECT 1 FROM public.nardino_game_steps(v_game.state,v_side,d));
      IF p_die<v_higher THEN RAISE EXCEPTION 'You must play the higher die'; END IF;
   END IF;
   v_s:=jsonb_set(v_s,'{remaining}',to_jsonb(v_rest));
   v_s:=jsonb_set(v_s,'{last}',to_jsonb('Played '||p_die||': '||p_from||' → '||p_to||'.'));
   v_off:=(v_s->>(CASE WHEN v_side='w' THEN 'offW' ELSE 'offB' END))::int;
   IF v_off=15 THEN
      v_s:=jsonb_set(jsonb_set(v_s,'{phase}',to_jsonb('finished'::text)),'{winner}',to_jsonb(v_side));
      v_s:=jsonb_set(v_s,'{last}',to_jsonb('All 15 checkers borne off. Game finished.'::text));
   ELSIF cardinality(v_rest)=0 OR v_after=0 THEN
      v_s:=jsonb_set(jsonb_set(v_s,'{phase}',to_jsonb('roll'::text)),'{turn}',to_jsonb(v_other));
      v_s:=jsonb_set(v_s,'{remaining}','[]'::jsonb);
   END IF;
 ELSE RAISE EXCEPTION 'Unsupported game action'; END IF;
 UPDATE public.nardino_live_matches SET state=v_s,version=version+1,updated_at=now() WHERE room_id=p_room_id
 RETURNING * INTO v_game;
 RETURN jsonb_build_object('state',v_game.state,'version',v_game.version);
END $function$
;
CREATE OR REPLACE FUNCTION nardino_internal.web_presence_devices(p_room uuid, p_device uuid, p_seq bigint, p_departed boolean, p_background boolean, p_opening boolean, p_authoritative boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); opponent uuid; stamp timestamptz; k text; live jsonb; prior nardino_internal.backgammon_match_presence; chosen nardino_internal.backgammon_device_presence; has_live boolean; changed integer; reply jsonb; expiry timestamptz;
begin
 perform nardino_internal.assert_nardino_player_session();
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
end $function$
;
CREATE OR REPLACE FUNCTION public.nardino_web_join_outcome(p_room_id uuid, p_requested_at timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r public.nardino_lobby_rooms%rowtype; accepted_result boolean;
begin
 perform nardino_internal.assert_nardino_player_session();
 if u is null then raise exception 'Sign in required'; end if;
 select accepted into accepted_result from nardino_internal.backgammon_join_outcomes
 where room_id=p_room_id and requester=u and requested_at=p_requested_at;
 if found and not accepted_result then return 'rejected';end if;
 select * into r from public.nardino_lobby_rooms where id=p_room_id;
 if not found then return 'closed'; end if;
 if accepted_result and r.status='active' and r.guest_id=u and r.last_result is null
    and not exists(select 1 from public.nardino_live_matches m where m.room_id=p_room_id and m.state->>'matchFinished'='true')
 then return 'accepted';end if;
 if r.status='requested' and r.pending_guest_id=u and r.requested_at=p_requested_at then
  if now()>=r.requested_at+(case when r.app_friendly then interval '60 seconds' when (not r.app_friendly and not r.friendly_private and r.tournament_match_id is null) then interval '15 seconds' else interval '12 seconds' end) then return 'expired';end if;
  return 'pending';
 end if;
 return 'closed';
end;
$function$
;
CREATE OR REPLACE FUNCTION public.nardino_backgammon_match_avatars(p_room_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform nardino_internal.assert_nardino_player_session();
 return (select jsonb_build_object('white',host.avatar_url,'black',guest.avatar_url)
 from public.nardino_lobby_rooms r
 left join public.nardino_card_player_profiles host on host.user_id=r.host_id
 left join public.nardino_card_player_profiles guest on guest.user_id=r.guest_id
 where r.id=p_room_id and auth.uid() in (r.host_id,r.guest_id)
   and nardino_internal.confirmed_card_email());
end $function$
;
CREATE OR REPLACE FUNCTION public.nardino_quick_chat_recent(p_room_id uuid, p_after_id bigint DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); r record; result jsonb;
begin
 perform nardino_internal.assert_nardino_player_session();
 select host_id,guest_id into r from public.nardino_lobby_rooms where id=p_room_id;
 if u is null or r is null or u not in (r.host_id,r.guest_id) or r.guest_id is null
 then raise exception 'Not an active match participant'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'sender_id',x.sender_id,'phrase',x.phrase,'created_at',x.created_at) order by x.id),'[]'::jsonb)
 into result from (
 select id,sender_id,phrase,created_at from public.nardino_quick_chat_messages
 where room_id=p_room_id and id>greatest(0,coalesce(p_after_id,0))
 order by id limit 40
 ) x;
 return result;
end; $function$
;
CREATE OR REPLACE FUNCTION public.nardino_friendly_invitations(p_booking uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform nardino_internal.assert_nardino_player_session();
 return (select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'host',nardino_internal.friendly_profile(b.host_id),
 'host_avatar',profile.avatar_url,'opponent_avatar',guest_profile.avatar_url,
 'auto_roll',b.auto_roll,'private_play_now',b.private_play_now,'requested_at',b.private_requested_at,'accept_until',b.private_accept_until,'opponent_avatar',op.avatar_url,'server_time',statement_timestamp(),
 'named_opponent',auth.uid()=b.host_id and b.native_opponent_only,
 'named_opponent_token',case when auth.uid()=b.opponent_id and b.native_opponent_only and b.accepted_at is null and link.declined_at is null then link.token end,
 'named_opponent_declined',case when auth.uid()=b.opponent_id and b.native_opponent_only then link.declined_at is not null else false end,
 'spectator_ready',case when auth.uid() not in (b.host_id,b.opponent_id) and b.opponent_link_enabled then true else false end,
 'opponent',nardino_internal.friendly_profile(b.opponent_id),'starts_at',b.starts_at,'accepted',b.accepted_at is not null,
 'length',b.match_length,'style',b.board_style,'doubling',b.doubling_enabled,'amount',b.demo_amount,'room',b.room_id,
 'role',case auth.uid() when b.host_id then 'host' when b.opponent_id then 'opponent' else 'viewer' end,
 'opponent_link_status',case when auth.uid()=b.host_id and link.declined_at is not null then 'declined' end,
 'reminder',not b.private_play_now and (b.private_accept_until is null or b.accepted_at is not null) and now()>=b.starts_at-interval '3 minutes' and now()<b.starts_at,
 'checked_in',case auth.uid() when b.host_id then b.host_checked_in_at is not null when b.opponent_id then b.opponent_checked_in_at is not null else false end,
 'expired',b.room_id is null and ((b.accepted_at is null and b.private_accept_until is not null and now()>=b.private_accept_until) or (now()>=b.starts_at and (b.host_checked_in_at is null or b.opponent_checked_in_at is null))),
 'finished',b.room_id is not null and (r.last_result is not null or m.state->>'matchFinished'='true' or r.expires_at<=now()))
 order by b.starts_at),'[]')
 from nardino_internal.friendly_bookings b
 left join public.nardino_card_player_profiles profile on profile.user_id=b.host_id
 left join public.nardino_card_player_profiles guest_profile on guest_profile.user_id=b.opponent_id
 left join public.nardino_card_player_profiles op on op.user_id=b.opponent_id
 left join nardino_internal.friendly_opponent_links link on link.booking_id=b.id
 left join public.nardino_lobby_rooms r on r.id=b.room_id
 left join public.nardino_live_matches m on m.room_id=b.room_id
 where (p_booking is null and b.starts_at>=now()-interval '12 hours' or b.id=p_booking)
 and nardino_internal.friendly_member(b.id,auth.uid())
 -- Only the new private-link flow delays selected spectator visibility. Host and
 -- opponent never wait for this gate. Explicitly shared watch links stay independent.
 and (not b.opponent_link_enabled or auth.uid()=b.host_id or auth.uid()=b.opponent_id
  or (b.accepted_at is not null and b.opponent_id is not null
      and b.accepted_at<=statement_timestamp()-interval '1 minute'
      and (b.room_id is not null or b.starts_at>statement_timestamp()))));
end $function$
;
CREATE OR REPLACE FUNCTION nardino_internal.friendly_opponent_link_response(p_token uuid, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; link nardino_internal.friendly_opponent_links;
 title text; photo text; arrival timestamptz;
begin
 perform nardino_internal.assert_nardino_player_session();
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege; end if;
 if p_action is null or p_action not in ('preview','accept','decline') then
  raise exception 'Invalid opponent link action' using errcode='22023';
 end if;
 select bookings.* into b from nardino_internal.friendly_opponent_links candidate
 join nardino_internal.friendly_bookings bookings on bookings.id=candidate.booking_id
 where candidate.token=p_token and bookings.demo_amount=0 and bookings.opponent_link_enabled for update of bookings;
 if not found then return jsonb_build_object('status','unavailable'); end if;
 if b.private_play_now and (not b.native_opponent_only or b.opponent_id is null) then return jsonb_build_object('status','unavailable'); end if;
 select * into link from nardino_internal.friendly_opponent_links
 where token=p_token and booking_id=b.id;
 if not found then return jsonb_build_object('status','unavailable'); end if;
 if b.native_opponent_only and me is distinct from b.host_id and me is distinct from b.opponent_id then
  return jsonb_build_object('status','unavailable');
 end if;
 if link.declined_at is not null then return jsonb_build_object('status','declined'); end if;
 if b.accepted_at is not null and b.opponent_id=me and p_action<>'decline' then
  return jsonb_build_object('status','accepted','booking',b.id);
 end if;
 if me=b.host_id then return jsonb_build_object('status','host'); end if;
 arrival:=clock_timestamp();
 if coalesce(b.private_accept_until,b.starts_at)<=arrival or b.room_id is not null
  or b.accepted_at is not null or b.opponent_checked_in_at is not null then
  return jsonb_build_object('status','unavailable'); end if;
 title:=nardino_internal.friendly_profile(b.host_id);
 if p_action='preview' then
  select p.avatar_url into photo from public.nardino_card_player_profiles p where p.user_id=b.host_id;
  return jsonb_build_object('status','available','host',title,'host_avatar',photo,'starts_at',b.starts_at,
   'style',b.board_style,'length',b.match_length);
 end if;
 if p_action='decline' then
  if b.private_requested_at is not null and b.native_opponent_only and b.opponent_id=me then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('nardino-private-declines:'||b.host_id::text||':'||me::text,0));
   arrival:=clock_timestamp();
   if coalesce(b.private_accept_until,b.starts_at)<=arrival then return jsonb_build_object('status','unavailable');end if;
  end if;
  update nardino_internal.friendly_opponent_links
  set declined_at=arrival where booking_id=b.id and token=p_token and declined_at is null;
  if found then
   insert into public.nardino_account_notices(recipient_id,title,message)
   values(b.host_id,'Backgammon · Invitation declined / دعوت رد شد',
    format('%s declined the invitation. The link is closed. / %s دعوت را رد کرد. لینک بسته شد.',left(nardino_internal.friendly_profile(me),80),left(nardino_internal.friendly_profile(me),80)));
   insert into public.nardino_notification_signals(user_id,updated_at) values(b.host_id,arrival)
   on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
  end if;
  return jsonb_build_object('status','declined');
 end if;
 delete from nardino_internal.friendly_viewers where booking_id=b.id and user_id=me;
 update nardino_internal.friendly_bookings set opponent_id=me,accepted_at=arrival
 where id=b.id;
 return jsonb_build_object('status','accepted','booking',b.id);
end $function$
;
CREATE OR REPLACE FUNCTION nardino_internal.web_chat_state_preview_v711(p_room_id uuid, p_after_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me uuid:=auth.uid(); opponent uuid; own_mute boolean; peer_mute boolean; messages jsonb;
begin
 perform nardino_internal.assert_nardino_player_session();
 select case when r.host_id=me then r.guest_id else r.host_id end into opponent from public.nardino_lobby_rooms r
 where r.id=p_room_id and r.guest_id is not null and me in(r.host_id,r.guest_id);
 if me is null or not found or opponent is null then raise insufficient_privilege;end if;
 select muted into own_mute from nardino_internal.backgammon_chat_mute_preview_v711 where room_id=p_room_id and player_id=me;
 select muted into peer_mute from nardino_internal.backgammon_chat_mute_preview_v711 where room_id=p_room_id and player_id=opponent;
 messages:=public.nardino_quick_chat_recent(p_room_id,p_after_id);
 return jsonb_build_object('messages',messages,'ownMuted',own_mute,'peerMuted',coalesce(peer_mute,false));
end $function$
;
commit;
