alter table public.nardino_quick_chat_messages add column if not exists game_number integer not null default 1;
create index if not exists nardino_chat_hand_limit_idx on public.nardino_quick_chat_messages(room_id,sender_id,game_number);
create or replace function public.nardino_quick_chat_send(p_room_id uuid,p_phrase text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r record; m public.nardino_quick_chat_messages%rowtype;
 v_hand integer; v_count integer; v_last timestamptz;
begin
 select host_id,guest_id,status into r from public.nardino_lobby_rooms where id=p_room_id for update;
 if u is null or r is null or u not in (r.host_id,r.guest_id) or r.guest_id is null or r.status<>'active'
 then raise exception 'Not an active match participant'; end if;
 if p_phrase is null or p_phrase not in (
 'Good luck!','Thanks!','Good job!','Well done!','Well played!','Lucky you!','Nice move!','Nice try!','That was close!','Your turn!','Haha, nice one!','You got me!','Good game!','Oops!',
 '😂','😭','😲','😬','😠','😢','👍','😴','🥱','👏','🎲','😊')
 then raise exception 'Unsupported quick chat message'; end if;
 select greatest(1,coalesce((state->>'gameNumber')::integer,1))
 into v_hand from public.nardino_live_matches where room_id=p_room_id;
 if v_hand is null then raise exception 'Match not started'; end if;
 select count(*),max(created_at) into v_count,v_last
 from public.nardino_quick_chat_messages where room_id=p_room_id and sender_id=u and game_number=v_hand;
 if v_count>=10 then raise exception 'Quick chat limit: 10 messages per game'; end if;
 select greatest(v_last,(select max(created_at) from public.nardino_quick_chat_messages
 where room_id=p_room_id and sender_id=u)) into v_last;
 if v_last is not null and v_last>clock_timestamp()-interval '5 seconds'
 then raise exception 'Quick chat cooldown: wait 5 seconds'; end if;
 insert into public.nardino_quick_chat_messages(room_id,sender_id,phrase,game_number)
 values(p_room_id,u,p_phrase,v_hand) returning * into m;
 return jsonb_build_object('id',m.id,'sender_id',m.sender_id,'phrase',m.phrase,'game_number',m.game_number);
end $$;