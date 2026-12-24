-- Follow-up to backgammon-private-opponent-links.sql. Never alters a booking on link decline.
begin;

alter table nardino_internal.friendly_opponent_links add column declined_at timestamptz;

-- If the owner requests the already-declined link, do not silently reopen it.
create or replace function nardino_internal.friendly_make_opponent_link_v1(p_booking uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; result uuid;
begin
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege; end if;
 select * into b from nardino_internal.friendly_bookings
 where id=p_booking and host_id=me and demo_amount=0 for update;
 if not found or b.starts_at<=clock_timestamp() or b.room_id is not null
  or b.accepted_at is not null or b.opponent_checked_in_at is not null then return null; end if;
 update nardino_internal.friendly_bookings set opponent_link_enabled=true where id=b.id and not opponent_link_enabled;
 insert into nardino_internal.friendly_opponent_links as link(booking_id) values(b.id)
 on conflict(booking_id) do update set booking_id=excluded.booking_id
 where link.declined_at is null returning token into result;
 return result;
end $$;

-- Locks the shared booking first, like legacy named acceptance and check-in.
-- Read the capability again after that lock, so a concurrent sibling action cannot be missed.
create function nardino_internal.friendly_opponent_link_response(
 p_token uuid,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); b nardino_internal.friendly_bookings; link nardino_internal.friendly_opponent_links;
 title text; photo text; arrival timestamptz;
begin
 if nardino_internal.friendly_profile(me) is null or not nardino_internal.confirmed_card_email() then raise insufficient_privilege; end if;
 if p_action is null or p_action not in ('preview','accept','decline') then
  raise exception 'Invalid opponent link action' using errcode='22023';
 end if;
 select bookings.* into b from nardino_internal.friendly_opponent_links candidate
 join nardino_internal.friendly_bookings bookings on bookings.id=candidate.booking_id
 where candidate.token=p_token and bookings.demo_amount=0 and bookings.opponent_link_enabled for update of bookings;
 if not found then return jsonb_build_object('status','unavailable'); end if;
 select * into link from nardino_internal.friendly_opponent_links
 where token=p_token and booking_id=b.id;
 if not found then return jsonb_build_object('status','unavailable'); end if;
 if link.declined_at is not null then return jsonb_build_object('status','declined'); end if;
 if b.accepted_at is not null and b.opponent_id=me and p_action<>'decline' then
  return jsonb_build_object('status','accepted','booking',b.id);
 end if;
 if me=b.host_id then return jsonb_build_object('status','host'); end if;
 arrival:=clock_timestamp();
 if b.starts_at<=arrival or b.room_id is not null
  or b.accepted_at is not null or b.opponent_checked_in_at is not null then
  return jsonb_build_object('status','unavailable'); end if;
 title:=nardino_internal.friendly_profile(b.host_id);
 if p_action='preview' then
  select p.avatar_url into photo from public.nardino_card_player_profiles p where p.user_id=b.host_id;
  return jsonb_build_object('status','available','host',title,'host_avatar',photo,'starts_at',b.starts_at,
   'style',b.board_style,'length',b.match_length);
 end if;
 if p_action='decline' then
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
end $$;
revoke all on function nardino_internal.friendly_opponent_link_response(uuid,text) from public,anon,authenticated;

-- Preserve the older API and add decline separately for the two-button card.
create or replace function nardino_internal.friendly_opponent_link_v1(p_token uuid,p_accept boolean)
returns jsonb language sql security definer set search_path='' as $$
 select nardino_internal.friendly_opponent_link_response(p_token,case when p_accept is true then 'accept' else 'preview' end)
$$;
create function nardino_internal.friendly_decline_opponent_link_v1(p_token uuid)
returns jsonb language sql security definer set search_path='' as $$
 select nardino_internal.friendly_opponent_link_response(p_token,'decline')
$$;
create function public.nardino_friendly_decline_opponent_link_v1(p_token uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select nardino_internal.friendly_decline_opponent_link_v1(p_token)
$$;
revoke all on function nardino_internal.friendly_decline_opponent_link_v1(uuid),
 public.nardino_friendly_decline_opponent_link_v1(uuid) from public,anon,authenticated;
grant execute on function nardino_internal.friendly_decline_opponent_link_v1(uuid),
 public.nardino_friendly_decline_opponent_link_v1(uuid) to authenticated;

-- A first free private acceptance, including the existing named-friend route,
-- notifies the two players. Nothing is sent to spectators or outside Nardino.
create function nardino_internal.friendly_acceptance_notices_v1()
returns trigger language plpgsql security definer set search_path='' as $$
declare h text; o text; zone_time text; stamp timestamptz:=clock_timestamp();
begin
 h:=coalesce(left(nardino_internal.friendly_profile(new.host_id),80),'Host');
 o:=coalesce(left(nardino_internal.friendly_profile(new.opponent_id),80),'Opponent');
 zone_time:=to_char(new.starts_at at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC';
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message)
 values
  (new.host_id,new.opponent_id,'Backgammon · Invitation accepted / دعوت پذیرفته شد',
    format('%s accepted your invitation for %s. / %s دعوتت را برای %s پذیرفت.',o,zone_time,o,zone_time)),
  (new.opponent_id,new.host_id,'Backgammon · Match confirmed / بازی تأیید شد',
    format('Your match with %s is confirmed for %s. / بازی‌ات با %s برای %s تأیید شد.',h,zone_time,h,zone_time));
 insert into public.nardino_notification_signals(user_id,updated_at)
 select a.player,stamp from (values(new.host_id),(new.opponent_id)) a(player) order by a.player
 on conflict(user_id) do update set updated_at=greatest(nardino_notification_signals.updated_at,excluded.updated_at);
 return new;
end $$;
revoke all on function nardino_internal.friendly_acceptance_notices_v1() from public,anon,authenticated;
create trigger friendly_acceptance_notices_v1 after update of accepted_at on nardino_internal.friendly_bookings
 for each row when (old.accepted_at is null and new.accepted_at is not null and new.demo_amount=0
                    and new.opponent_id is not null and new.opponent_id<>new.host_id)
 execute function nardino_internal.friendly_acceptance_notices_v1();

-- Same viewer/member authorization as V315; declined capability appears only in the host's item.
create or replace function public.nardino_friendly_invitations(p_booking uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'host',nardino_internal.friendly_profile(b.host_id),
 'host_avatar',profile.avatar_url,
 'opponent',nardino_internal.friendly_profile(b.opponent_id),'starts_at',b.starts_at,'accepted',b.accepted_at is not null,
 'length',b.match_length,'style',b.board_style,'doubling',b.doubling_enabled,'amount',b.demo_amount,'room',b.room_id,
 'role',case auth.uid() when b.host_id then 'host' when b.opponent_id then 'opponent' else 'viewer' end,
 'opponent_link_status',case when auth.uid()=b.host_id and link.declined_at is not null then 'declined' end,
 'reminder',now()>=b.starts_at-interval '3 minutes' and now()<b.starts_at,
 'checked_in',case auth.uid() when b.host_id then b.host_checked_in_at is not null when b.opponent_id then b.opponent_checked_in_at is not null else false end,
 'expired',b.room_id is null and now()>=b.starts_at and (b.host_checked_in_at is null or b.opponent_checked_in_at is null),
 'finished',b.room_id is not null and (r.last_result is not null or m.state->>'matchFinished'='true' or r.expires_at<=now()))
 order by b.starts_at),'[]')
 from nardino_internal.friendly_bookings b
 left join public.nardino_card_player_profiles profile on profile.user_id=b.host_id
 left join nardino_internal.friendly_opponent_links link on link.booking_id=b.id
 left join public.nardino_lobby_rooms r on r.id=b.room_id
 left join public.nardino_live_matches m on m.room_id=b.room_id
 where (p_booking is null and b.starts_at>=now()-interval '12 hours' or b.id=p_booking)
 and nardino_internal.friendly_member(b.id,auth.uid())
$$;

commit;
