create table if not exists public.nardino_friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id),
  unique (sender_id, recipient_id)
);

create table if not exists public.nardino_friend_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(body) between 1 and 50),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  check (sender_id <> recipient_id)
);

alter table public.nardino_friend_requests enable row level security;
alter table public.nardino_friend_messages enable row level security;

create policy "Participants can read friend requests" on public.nardino_friend_requests
for select to authenticated using (auth.uid() in (sender_id, recipient_id));
create policy "Sender creates friend requests" on public.nardino_friend_requests
for insert to authenticated with check (auth.uid() = sender_id);
create policy "Friends can read unexpired messages" on public.nardino_friend_messages
for select to authenticated using (
  auth.uid() in (sender_id, recipient_id) and (expires_at is null or expires_at > now()) and exists (
    select 1 from public.nardino_friend_requests r
    where r.status = 'accepted'
      and ((r.sender_id = nardino_friend_messages.sender_id and r.recipient_id = nardino_friend_messages.recipient_id)
        or (r.sender_id = nardino_friend_messages.recipient_id and r.recipient_id = nardino_friend_messages.sender_id))
  )
);
create policy "Friends can send messages" on public.nardino_friend_messages
for insert to authenticated with check (
  auth.uid() = sender_id and exists (
    select 1 from public.nardino_friend_requests r
    where r.status = 'accepted'
      and ((r.sender_id = nardino_friend_messages.sender_id and r.recipient_id = nardino_friend_messages.recipient_id)
        or (r.sender_id = nardino_friend_messages.recipient_id and r.recipient_id = nardino_friend_messages.sender_id))
  )
);
create policy "Sender can unsend recent messages" on public.nardino_friend_messages
for delete to authenticated using (auth.uid() = sender_id and created_at > now() - interval '10 seconds');

create or replace function public.nardino_friend_action(p_action text, p_target uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); request_id uuid;
begin
  if me is null or p_target is null or p_target = me then raise exception 'Invalid friend target'; end if;
  if not exists(select 1 from public.nardino_card_player_profiles where user_id=p_target) then
    raise exception 'Player profile not found';
  end if;
  if p_action = 'request' then
    if exists(select 1 from public.nardino_friend_requests where status='accepted'
      and ((sender_id=me and recipient_id=p_target) or (sender_id=p_target and recipient_id=me))) then
      return jsonb_build_object('status','accepted');
    end if;
    select id into request_id from public.nardino_friend_requests
      where sender_id=p_target and recipient_id=me and status='pending' for update;
    if request_id is not null then
      update public.nardino_friend_requests set status='accepted',updated_at=now() where id=request_id;
      return jsonb_build_object('status','accepted','id',request_id);
    end if;
    insert into public.nardino_friend_requests(sender_id,recipient_id,status)
      values(me,p_target,'pending')
      on conflict(sender_id,recipient_id) do update set status='pending',updated_at=now()
      returning id into request_id;
    return jsonb_build_object('status','pending','id',request_id);
  elsif p_action in ('accept','decline') then
    update public.nardino_friend_requests set status=case when p_action='accept' then 'accepted' else 'declined' end,updated_at=now()
      where sender_id=p_target and recipient_id=me and status='pending' returning id into request_id;
    if request_id is null then raise exception 'Friend request is no longer pending'; end if;
    return jsonb_build_object('status',case when p_action='accept' then 'accepted' else 'declined' end,'id',request_id);
  elsif p_action = 'remove' then
    update public.nardino_friend_requests set status='declined',updated_at=now()
      where status='accepted' and ((sender_id=me and recipient_id=p_target) or (sender_id=p_target and recipient_id=me));
    return jsonb_build_object('status','removed');
  end if;
  raise exception 'Unsupported friend action';
end;
$$;
revoke all on function public.nardino_friend_action(text,uuid) from public, anon;
grant execute on function public.nardino_friend_action(text,uuid) to authenticated;

create or replace function public.nardino_friend_directory(p_query text)
returns table(user_id uuid, username text, public_player_id text, avatar_url text, country_code text)
language sql security definer set search_path = '' as $$
  select p.user_id,p.username,p.public_player_id,p.avatar_url,p.country_code
  from public.nardino_card_player_profiles p
  where auth.uid() is not null and p.user_id <> auth.uid()
    and length(trim(coalesce(p_query,''))) >= 2
    and (p.username ilike '%'||trim(p_query)||'%' or p.public_player_id ilike '%'||trim(p_query)||'%')
  order by p.username limit 30
$$;
revoke all on function public.nardino_friend_directory(text) from public, anon;
grant execute on function public.nardino_friend_directory(text) to authenticated;

create or replace function public.nardino_friend_inbox()
returns table(id uuid,user_id uuid,player_id bigint,username text,public_player_id text,avatar_url text,country_code text,status text,from_me boolean,created_at timestamptz)
language sql security definer set search_path = '' as $$
  select r.id,p.user_id,p.player_id,p.username,p.public_player_id,p.avatar_url,p.country_code,r.status,r.sender_id=auth.uid(),r.created_at
  from public.nardino_friend_requests r
  join public.nardino_card_player_profiles p on p.user_id=case when r.sender_id=auth.uid() then r.recipient_id else r.sender_id end
  where auth.uid() in (r.sender_id,r.recipient_id) and r.status in ('pending','accepted')
  order by r.created_at desc
$$;
revoke all on function public.nardino_friend_inbox() from public, anon;
grant execute on function public.nardino_friend_inbox() to authenticated;

grant select,insert on public.nardino_friend_requests to authenticated;
grant select,insert,delete on public.nardino_friend_messages to authenticated;
