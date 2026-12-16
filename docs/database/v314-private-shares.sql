begin;

create table nardino_internal.friendly_watch_links (
 booking_id uuid primary key references nardino_internal.friendly_bookings(id) on delete cascade,
 token uuid not null unique default gen_random_uuid()
);
alter table nardino_internal.friendly_watch_links enable row level security;

create function public.nardino_create_friendly_watch_link(p_booking uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; me uuid:=auth.uid();
begin
 if nardino_internal.friendly_profile(me) is null or not exists (
   select 1 from nardino_internal.friendly_bookings b where b.id=p_booking
     and b.host_id=me and b.demo_amount=0 and b.starts_at>now()-interval '12 hours'
 ) then raise insufficient_privilege; end if;
 insert into nardino_internal.friendly_watch_links(booking_id) values(p_booking)
 on conflict (booking_id) do update set booking_id=excluded.booking_id returning token into result;
 return result;
end $$;

create function public.nardino_friendly_watch_link_state(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare b nardino_internal.friendly_bookings; r public.nardino_lobby_rooms; snapshot jsonb;
begin
 if nardino_internal.friendly_profile(auth.uid()) is null then raise insufficient_privilege; end if;
 select bookings.* into b from nardino_internal.friendly_watch_links links
 join nardino_internal.friendly_bookings bookings on bookings.id=links.booking_id
 where links.token=p_token and bookings.demo_amount=0 and bookings.starts_at>now()-interval '12 hours';
 if not found then return null; end if;
 if b.room_id is null then
  return jsonb_build_object('status',case when b.starts_at<=now() then 'expired' else 'waiting' end,'starts_at',b.starts_at);
 end if;
 select * into r from public.nardino_lobby_rooms where id=b.room_id and friendly_private and friendly_amount=0;
 if not found then return jsonb_build_object('status','ended'); end if;
 if r.status<>'active' or r.guest_id is null or r.last_result is not null or r.expires_at<=now() then
  return jsonb_build_object('status','ended');
 end if;
 -- Only the public board display fields; no credentials, voice, or player permissions.
 select jsonb_build_object('host',r.host_name,'guest',r.guest_name,'style',r.board_style,'version',m.version,
 'game',(select jsonb_object_agg(key,value) from jsonb_each(m.state) where key in (
 'points','barW','barB','offW','offB','turn','phase','dice','remaining','openingWhite','openingBlack',
 'cubeValue','cubeOwner','scoreWhite','scoreBlack','gameNumber','matchFinished','winner')))
 into snapshot from public.nardino_live_matches m where m.room_id=r.id;
 return coalesce(snapshot,jsonb_build_object('status','waiting'));
end $$;

create table nardino_internal.site_registration_share_links (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 token uuid unique not null default gen_random_uuid(),
 issued_at timestamptz not null default now()
);
create table nardino_internal.site_registration_referrals (
 registrant_id uuid primary key references auth.users(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 read_at timestamptz,
 check (owner_id<>registrant_id)
);
create index nardino_registration_referrals_owner_time on nardino_internal.site_registration_referrals(owner_id,created_at desc);
alter table nardino_internal.site_registration_share_links enable row level security;
alter table nardino_internal.site_registration_referrals enable row level security;

create function public.nardino_create_registration_share_link() returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; me uuid:=auth.uid();
begin
 if nardino_internal.friendly_profile(me) is null then raise insufficient_privilege; end if;
 insert into nardino_internal.site_registration_share_links(owner_id) values(me)
 on conflict (owner_id) do update set owner_id=excluded.owner_id returning token into result;
 return result;
end $$;

create function public.nardino_record_registration_referral(p_token uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); issuer uuid;
begin
 if nardino_internal.friendly_profile(me) is null then return false; end if;
 select s.owner_id into issuer from nardino_internal.site_registration_share_links s
 join auth.users u on u.id=me and u.created_at>=s.issued_at
 join nardino_internal.registration_acceptance a on a.user_id=u.id
 where s.token=p_token and s.owner_id<>me
   and greatest(a.accepted_at,u.email_confirmed_at)>now()-interval '72 hours';
 if issuer is null then return false; end if;
 insert into nardino_internal.site_registration_referrals(registrant_id,owner_id) values(me,issuer)
 on conflict (registrant_id) do nothing;
 if found then
  insert into public.nardino_notification_signals(user_id,updated_at) values(issuer,clock_timestamp())
  on conflict (user_id) do update set updated_at=excluded.updated_at;
 end if;
 return exists(select 1 from nardino_internal.site_registration_referrals where registrant_id=me and owner_id=issuer);
end $$;

create function public.nardino_registration_referrals() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(r)),'[]')
 from (select f.registrant_id id,p.username,f.created_at,f.read_at
 from nardino_internal.site_registration_referrals f
 join public.nardino_card_player_profiles p on p.user_id=f.registrant_id
 where f.owner_id=auth.uid()
 order by f.created_at desc limit 100) r
$$;

create function public.nardino_mark_registration_referral_read(p_registrant uuid) returns void
language sql security definer set search_path='' as $$
 update nardino_internal.site_registration_referrals set read_at=coalesce(read_at,now())
 where owner_id=auth.uid() and registrant_id=p_registrant
$$;

revoke all on function
 public.nardino_create_friendly_watch_link(uuid),public.nardino_friendly_watch_link_state(uuid),
 public.nardino_create_registration_share_link(),public.nardino_record_registration_referral(uuid),
 public.nardino_registration_referrals(),public.nardino_mark_registration_referral_read(uuid)
 from public,anon;
grant execute on function
 public.nardino_create_friendly_watch_link(uuid),public.nardino_friendly_watch_link_state(uuid),
 public.nardino_create_registration_share_link(),public.nardino_record_registration_referral(uuid),
 public.nardino_registration_referrals(),public.nardino_mark_registration_referral_read(uuid)
 to authenticated;

commit;
