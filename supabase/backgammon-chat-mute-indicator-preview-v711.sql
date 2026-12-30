-- Preview-only synchronized quick chat mute indicator; never blocks the opponent's controls.
CREATE TABLE IF NOT EXISTS nardino_internal.backgammon_chat_mute_preview_v711 (
 room_id uuid NOT NULL REFERENCES public.nardino_lobby_rooms(id) ON DELETE CASCADE,
 player_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 muted boolean NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(room_id,player_id)
);
ALTER TABLE nardino_internal.backgammon_chat_mute_preview_v711 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE nardino_internal.backgammon_chat_mute_preview_v711 FROM public,anon,authenticated;
CREATE OR REPLACE FUNCTION nardino_internal.web_chat_mute_preview_v711(p_room_id uuid,p_muted boolean)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
declare me uuid:=auth.uid();
begin
 if me is null or p_muted is null or not exists(select 1 from public.nardino_lobby_rooms r join public.nardino_live_matches l on l.room_id=r.id where r.id=p_room_id and r.status='active' and r.guest_id is not null and me in(r.host_id,r.guest_id) and l.state->>'matchFinished' is distinct from 'true') then
  raise insufficient_privilege;
 end if;
 INSERT INTO nardino_internal.backgammon_chat_mute_preview_v711(room_id,player_id,muted)
 VALUES(p_room_id,me,p_muted)
 ON CONFLICT(room_id,player_id) DO UPDATE SET muted=excluded.muted,updated_at=clock_timestamp();
 return p_muted;
end $function$;
CREATE OR REPLACE FUNCTION nardino_internal.web_chat_state_preview_v711(p_room_id uuid,p_after_id bigint)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
declare me uuid:=auth.uid(); opponent uuid; own_mute boolean; peer_mute boolean; messages jsonb;
begin
 select case when r.host_id=me then r.guest_id else r.host_id end into opponent from public.nardino_lobby_rooms r
 where r.id=p_room_id and r.guest_id is not null and me in(r.host_id,r.guest_id);
 if me is null or not found or opponent is null then raise insufficient_privilege;end if;
 select muted into own_mute from nardino_internal.backgammon_chat_mute_preview_v711 where room_id=p_room_id and player_id=me;
 select muted into peer_mute from nardino_internal.backgammon_chat_mute_preview_v711 where room_id=p_room_id and player_id=opponent;
 messages:=public.nardino_quick_chat_recent(p_room_id,p_after_id);
 return jsonb_build_object('messages',messages,'ownMuted',own_mute,'peerMuted',coalesce(peer_mute,false));
end $function$;
CREATE OR REPLACE FUNCTION public.nardino_web_chat_mute_preview_v711(p_room_id uuid,p_muted boolean)
 RETURNS boolean LANGUAGE sql SET search_path TO '' AS $function$ SELECT nardino_internal.web_chat_mute_preview_v711(p_room_id,p_muted) $function$;
CREATE OR REPLACE FUNCTION public.nardino_web_chat_state_preview_v711(p_room_id uuid,p_after_id bigint DEFAULT 0)
 RETURNS jsonb LANGUAGE sql STABLE SET search_path TO '' AS $function$ SELECT nardino_internal.web_chat_state_preview_v711(p_room_id,p_after_id) $function$;
REVOKE ALL ON FUNCTION nardino_internal.web_chat_mute_preview_v711(uuid,boolean),nardino_internal.web_chat_state_preview_v711(uuid,bigint),public.nardino_web_chat_mute_preview_v711(uuid,boolean),public.nardino_web_chat_state_preview_v711(uuid,bigint) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION nardino_internal.web_chat_mute_preview_v711(uuid,boolean),nardino_internal.web_chat_state_preview_v711(uuid,bigint),public.nardino_web_chat_mute_preview_v711(uuid,boolean),public.nardino_web_chat_state_preview_v711(uuid,bigint) TO authenticated;
