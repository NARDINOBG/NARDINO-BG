CREATE OR REPLACE FUNCTION public.nardino_web_quick_chat(p_room_id uuid, p_phrase text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 g jsonb;
 expected text;
 n integer;
 sent_at timestamptz;
begin
 if p_phrase is null or p_phrase not in ('Good luck','Thanks','Well played','So lucky','Go...','😂','😭','😠','😬','👏','😴','😲','🤑') then
  raise exception 'Unsupported quick chat message';
 end if;
 select case when auth.uid()=r.host_id then 'b' else 'w' end,live.state
 into expected,g from public.nardino_lobby_rooms r join public.nardino_live_matches live on live.room_id=r.id
 where r.id=p_room_id and r.status='active' and auth.uid() in(r.host_id,r.guest_id) for update of live;
 if not found or g->>'turn' is distinct from expected or g->>'matchFinished'='true'
   or g->>'offerPausedAt' is not null then
  raise exception 'Quick chat is available on the opponent turn';
 end if;
 n:=coalesce((g->>'gameNumber')::integer,1);
 select max(created_at) into sent_at from public.nardino_quick_chat_messages where room_id=p_room_id and sender_id=auth.uid();
 if sent_at>clock_timestamp()-interval '5 seconds' or
  (select count(*) from public.nardino_quick_chat_messages where room_id=p_room_id and sender_id=auth.uid() and game_number=n)>=10 then
   raise exception 'Quick chat cooldown or limit reached';
 end if;
 insert into public.nardino_quick_chat_messages(room_id,sender_id,phrase,game_number) values(p_room_id,auth.uid(),p_phrase,n);
end
$function$
;
revoke execute on function public.nardino_web_quick_chat(uuid,text) from public, anon;
grant execute on function public.nardino_web_quick_chat(uuid,text) to authenticated;