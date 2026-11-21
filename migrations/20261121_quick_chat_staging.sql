create table if not exists public.nardino_quick_chat_messages (
 id bigint generated always as identity primary key,
 room_id uuid not null references public.nardino_lobby_rooms(id) on delete cascade,
 sender_id uuid not null,
 phrase text not null check (char_length(phrase)<=80),
 created_at timestamptz not null default now()
);
create index if not exists nardino_chat_room_idx on public.nardino_quick_chat_messages(room_id,id);
alter table public.nardino_quick_chat_messages enable row level security;
create or replace function public.nardino_quick_chat_send(p_room_id uuid,p_phrase text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r record; m public.nardino_quick_chat_messages%rowtype;
begin
 select host_id,guest_id into r from public.nardino_lobby_rooms where id=p_room_id;
 if u is null or r is null or u not in (r.host_id,r.guest_id) or r.guest_id is null
 then raise exception 'Not an active match participant'; end if;
 if p_phrase is null or p_phrase not in (
 'Good luck!','Thanks!','Good job!','Well done!','Well played!','Lucky you!','Nice move!','Nice try!','That was close!','Your turn!','Haha, nice one!','You got me!','Good game!','Oops!',
 '😂','😭','😲','😬','😠','😢','👍','😴','🥱','👏','🎲','😊')
 then raise exception 'Unsupported quick chat message'; end if;
 if exists(select 1 from public.nardino_quick_chat_messages where room_id=p_room_id and sender_id=u and created_at>now()-interval '2 seconds')
 then raise exception 'Please wait before sending another message'; end if;
 insert into public.nardino_quick_chat_messages(room_id,sender_id,phrase)
 values(p_room_id,u,p_phrase) returning * into m;
 return jsonb_build_object('id',m.id,'sender_id',m.sender_id,'phrase',m.phrase);
end $$;
create or replace function public.nardino_quick_chat_recent(p_room_id uuid,p_after_id bigint default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r record; result jsonb;
begin
 select host_id,guest_id into r from public.nardino_lobby_rooms where id=p_room_id;
 if u is null or r is null or u not in (r.host_id,r.guest_id) or r.guest_id is null
 then raise exception 'Not an active match participant'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'sender_id',x.sender_id,'phrase',x.phrase) order by x.id),'[]'::jsonb)
 into result from (
 select id,sender_id,phrase from public.nardino_quick_chat_messages
 where room_id=p_room_id and id>greatest(0,coalesce(p_after_id,0))
 order by id limit 40
 ) x;
 return result;
end $$;
revoke all on public.nardino_quick_chat_messages from anon,authenticated;
revoke all on function public.nardino_quick_chat_send(uuid,text) from public;
revoke all on function public.nardino_quick_chat_recent(uuid,bigint) from public;
grant execute on function public.nardino_quick_chat_send(uuid,text) to authenticated;
grant execute on function public.nardino_quick_chat_recent(uuid,bigint) to authenticated;