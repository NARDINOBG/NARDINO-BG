-- A public waiting room stays public; a named friend gets a single-seat invitation.
begin;
alter table public.nardino_account_notices add column if not exists public_invite_room_id uuid,
 add column if not exists public_invite_until timestamptz;
create index if not exists nardino_public_invite_notice_idx on public.nardino_account_notices(public_invite_room_id,recipient_id)
 where public_invite_room_id is not null;

create or replace function nardino_internal.invite_public_room_friend(p_room uuid,p_friend uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); r public.nardino_lobby_rooms; stamp timestamptz:=clock_timestamp();
begin
 if me is null or p_friend is null or p_friend=me then raise insufficient_privilege; end if;
 select * into r from public.nardino_lobby_rooms where id=p_room and host_id=me for update;
 if not found or r.friendly_private or r.app_friendly or r.friendly_amount<>0 or r.tournament_match_id is not null
  or r.expires_at<=stamp or r.status not in ('waiting','requested') or r.waiting_paused_at is not null then
  raise exception 'Room unavailable'; end if;
 if not exists(select 1 from public.nardino_friend_requests f where f.status='accepted'
   and ((f.sender_id=me and f.recipient_id=p_friend) or (f.recipient_id=me and f.sender_id=p_friend))) then
  raise insufficient_privilege; end if;
 if exists(select 1 from public.nardino_account_notices where public_invite_room_id=p_room and recipient_id=p_friend
    and public_invite_until>stamp) then return true; end if;
 if (select count(*) from public.nardino_account_notices where public_invite_room_id=p_room and public_invite_until>stamp)>=8
  then raise exception 'NARDINO_PUBLIC_INVITE_LIMIT'; end if;
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message,public_invite_room_id,public_invite_until)
 values(p_friend,me,'Backgammon invitation / دعوت تخته‌نرد',
  format('%s invited you to play backgammon. / %s تو را به بازی تخته‌نرد دعوت کرد.',r.host_name,r.host_name),
  r.id,r.expires_at);
 insert into public.nardino_notification_signals(user_id,updated_at) values(p_friend,stamp)
 on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
 return true;
end $$;

create or replace function nardino_internal.accept_public_room_friend(p_room uuid,p_accept boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); owner_id uuid; r public.nardino_lobby_rooms; requested timestamptz;
begin
 if me is null then raise insufficient_privilege; end if;
 select n.sender_id into owner_id from public.nardino_account_notices n
 where n.public_invite_room_id=p_room and n.recipient_id=me and n.public_invite_until>clock_timestamp()
 order by n.created_at desc limit 1;
 if owner_id is null then return null; end if;
 if p_accept is true then perform nardino_internal.friendly_lock_players(owner_id,me); end if;
 select * into r from public.nardino_lobby_rooms where id=p_room and host_id=owner_id;
 if not found or r.friendly_private or r.app_friendly or r.friendly_amount<>0 or r.tournament_match_id is not null then return null; end if;
 if r.status='active' and r.guest_id=me then return r.id; end if;
 if not exists(select 1 from public.nardino_friend_requests f where f.status='accepted'
   and ((f.sender_id=owner_id and f.recipient_id=me) or (f.sender_id=me and f.recipient_id=owner_id))) then return null; end if;
 if r.status not in ('waiting','requested') or r.expires_at<=clock_timestamp() or r.waiting_paused_at is not null then return null; end if;
 if p_accept is not true then return r.id; end if;
 -- Use the same verified-profile, public seat, outgoing-request and cooldown checks.
 requested:=public.nardino_web_request_join(r.id,nardino_internal.friendly_profile(me));
 if requested is null then return null; end if;
 update public.nardino_lobby_rooms
 set guest_id=me,pending_guest_id=null,status='active',requested_at=null,
     expires_at=greatest(expires_at,clock_timestamp()+interval '30 seconds')
 where id=r.id and host_id=owner_id and status='requested' and pending_guest_id=me and requested_at=requested
 returning id into owner_id;
 return owner_id;
end $$;

create or replace function public.nardino_invite_public_room_friend(p_room uuid,p_friend uuid)
returns boolean language sql security invoker set search_path='' as $$
 select nardino_internal.invite_public_room_friend(p_room,p_friend)
$$;
create or replace function public.nardino_accept_public_room_friend(p_room uuid,p_accept boolean default false)
returns uuid language sql security invoker set search_path='' as $$
 select nardino_internal.accept_public_room_friend(p_room,p_accept)
$$;
revoke all on function nardino_internal.invite_public_room_friend(uuid,uuid),nardino_internal.accept_public_room_friend(uuid,boolean),
 public.nardino_invite_public_room_friend(uuid,uuid),public.nardino_accept_public_room_friend(uuid,boolean) from public,anon,authenticated;
grant execute on function nardino_internal.invite_public_room_friend(uuid,uuid),nardino_internal.accept_public_room_friend(uuid,boolean),
 public.nardino_invite_public_room_friend(uuid,uuid),public.nardino_accept_public_room_friend(uuid,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
