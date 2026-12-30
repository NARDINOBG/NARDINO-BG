CREATE OR REPLACE FUNCTION nardino_internal.friendly_voice_only()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from public.nardino_lobby_rooms where id=new.room_id and friendly_private)
 then
  if current_setting('nardino.preview_quick_chat_room',true) is distinct from new.room_id::text or auth.uid() is distinct from new.sender_id or not exists(select 1 from public.nardino_lobby_rooms r where r.id=new.room_id and r.status='active' and r.friendly_amount=0 and new.sender_id in(r.host_id,r.guest_id) and r.guest_id is not null) then
   raise exception 'Private friendly matches use voice only';
  end if;
 end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION nardino_internal.web_private_quick_chat_preview_v707(p_room_id uuid, p_phrase text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g jsonb; n integer; sent_at timestamptz; me uuid:=auth.uid();
begin
 if p_phrase is null or p_phrase not in ('Good luck','Thanks','Well played','So lucky','Go...','😂','😭','😠','😬','👏','😴','😲','🤑') then
  raise exception 'Unsupported quick chat message';
 end if;
 if me is null then raise insufficient_privilege; end if;
 -- Serialize chat limits, not the match row.
 perform pg_advisory_xact_lock(hashtextextended(p_room_id::text||':'||me::text,707));
 select live.state into g
 from public.nardino_lobby_rooms r join public.nardino_live_matches live on live.room_id=r.id
 where r.id=p_room_id and r.status='active' and r.friendly_private and r.friendly_amount=0 and me in(r.host_id,r.guest_id) and r.guest_id is not null;
 if not found or g->>'matchFinished'='true' then
  raise exception 'Quick chat is only available to players in an active match';
 end if;
 n:=coalesce((g->>'gameNumber')::integer,1);
 select max(created_at) into sent_at from public.nardino_quick_chat_messages where room_id=p_room_id and sender_id=auth.uid();
 if sent_at>clock_timestamp()-interval '1 second' or
  (select count(*) from public.nardino_quick_chat_messages where room_id=p_room_id and sender_id=auth.uid() and game_number=n)>=10 then
  raise exception 'Quick chat cooldown or limit reached';
 end if;
 perform set_config('nardino.preview_quick_chat_room',p_room_id::text,true);
 insert into public.nardino_quick_chat_messages(room_id,sender_id,phrase,game_number) values(p_room_id,me,p_phrase,n);
 perform set_config('nardino.preview_quick_chat_room','',true);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.nardino_web_private_quick_chat_preview_v707(p_room_id uuid,p_phrase text) RETURNS void LANGUAGE sql SET search_path TO '' AS $function$ SELECT nardino_internal.web_private_quick_chat_preview_v707(p_room_id,p_phrase) $function$;
REVOKE ALL ON FUNCTION nardino_internal.web_private_quick_chat_preview_v707(uuid,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION nardino_internal.web_private_quick_chat_preview_v707(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.nardino_web_private_quick_chat_preview_v707(uuid,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.nardino_web_private_quick_chat_preview_v707(uuid,text) TO authenticated;
