-- Delays the existing in-app invitation feed; no new external dispatch or timers.
create or replace function public.nardino_friendly_invitations(p_booking uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'host',nardino_internal.friendly_profile(b.host_id),
 'host_avatar',profile.avatar_url,
 'spectator_ready',case when auth.uid() not in (b.host_id,b.opponent_id) and b.opponent_link_enabled then true else false end,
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
 -- Only the new private-link flow delays selected spectator visibility. Host and
 -- opponent never wait for this gate. Explicitly shared watch links stay independent.
 and (not b.opponent_link_enabled or auth.uid()=b.host_id or auth.uid()=b.opponent_id
  or (b.accepted_at is not null and b.opponent_id is not null
      and b.accepted_at<=statement_timestamp()-interval '1 minute'
      and (b.room_id is not null or b.starts_at>statement_timestamp())))
$$;
