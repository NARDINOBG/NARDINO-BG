-- STAGING CANDIDATE ONLY. Do not apply to production without isolated staging tests.
-- Preset-only match quick chat; no user-authored text or arbitrary HTML.
create table if not exists public.nardino_match_quick_chat (
 id bigint generated always as identity primary key,
 room_id uuid not null references public.nardino_lobby_rooms(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 phrase text not null check (phrase in ('Good luck!','Nice move!','Well played!','Oops!','Thanks!','Good game!','👏','🎲','😊','🔥','👍','😮','Good job!','Well done!','Lucky you!','Nice try!','That was close!','Your turn!','Haha, nice one!','You got me!','😂','😭','😲','😬','😠','😢','😴','🥱')),
 created_at timestamptz not null default clock_timestamp()
);
create index if not exists nardino_match_quick_chat_room_recent_idx
 on public.nardino_match_quick_chat(room_id, id desc);
create index if not exists nardino_match_quick_chat_sender_recent_idx
 on public.nardino_match_quick_chat(sender_id, created_at desc);
alter table public.nardino_match_quick_chat enable row level security;
revoke all on public.nardino_match_quick_chat from public, anon, authenticated;
-- RPC-only reads and writes: no direct table grants to clients.

create or replace function public.nardino_quick_chat_send(p_room_id uuid, p_phrase text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_id bigint; v_when timestamptz; v_now timestamptz := clock_timestamp();
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 if p_room_id is null or p_phrase is null or p_phrase not in
 ('Good luck!','Nice move!','Well played!','Oops!','Thanks!','Good game!','👏','🎲','😊','🔥','👍','😮','Good job!','Well done!','Lucky you!','Nice try!','That was close!','Your turn!','Haha, nice one!','You got me!','😂','😭','😲','😬','😠','😢','😴','🥱')
 then raise exception 'Invalid quick chat message'; end if;
 if not exists (
   select 1 from public.nardino_lobby_rooms r
   where r.id=p_room_id and r.status='active'
     and r.host_id is not null and r.guest_id is not null
     and v_uid in (r.host_id,r.guest_id)
 ) then raise exception 'Match is not active or access denied'; end if;
 -- Serialize per-user sends to make the cooldown effective across tabs.
 perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 752941));
 select max(created_at) into v_when from public.nardino_match_quick_chat
 where sender_id=v_uid and created_at > v_now - interval '10 seconds';
 if v_when is not null and v_when > v_now - interval '2 seconds'
 then raise exception 'Please wait before sending another message'; end if;
 if (select count(*) from public.nardino_match_quick_chat
     where sender_id=v_uid and created_at > v_now - interval '10 seconds') >= 4
 then raise exception 'Quick chat rate limit exceeded'; end if;
 insert into public.nardino_match_quick_chat(room_id,sender_id,phrase)
 values(p_room_id,v_uid,p_phrase) returning id,created_at into v_id,v_when;
 return jsonb_build_object('id',v_id,'room_id',p_room_id,'sender_id',v_uid,'phrase',p_phrase,'created_at',v_when);
end;
$$;
revoke all on function public.nardino_quick_chat_send(uuid,text) from public;
grant execute on function public.nardino_quick_chat_send(uuid,text) to authenticated;

create or replace function public.nardino_quick_chat_recent(p_room_id uuid, p_after_id bigint default 0)
returns table(id bigint, sender_id uuid, phrase text, created_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
 if v_uid is null then raise exception 'Authentication required'; end if;
 if not exists (
   select 1 from public.nardino_lobby_rooms r
   where r.id=p_room_id and r.status='active'
     and v_uid in (r.host_id,r.guest_id)
 ) then raise exception 'Match is not active or access denied'; end if;
 return query
 select c.id,c.sender_id,c.phrase,c.created_at
 from public.nardino_match_quick_chat c
 where c.room_id=p_room_id and c.id>greatest(coalesce(p_after_id,0),0)
   and c.created_at > clock_timestamp() - interval '24 hours'
 order by c.id asc limit 30;
end;
$$;
revoke all on function public.nardino_quick_chat_recent(uuid,bigint) from public;
grant execute on function public.nardino_quick_chat_recent(uuid,bigint) to authenticated;

comment on table public.nardino_match_quick_chat is
 'Preset-only match chat. Access via authenticated participant-checked RPCs; production deployment requires staging security and rate-limit tests.';
