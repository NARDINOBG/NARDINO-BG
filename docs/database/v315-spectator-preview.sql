begin;
-- Both entry paths are watch only. One validates the link token; the other
-- validates a previously invited booking member. Neither grants membership.
create function nardino_internal.friendly_spectator_preview(p_booking uuid) returns jsonb
language plpgsql stable set search_path='' as $$
declare b nardino_internal.friendly_bookings; r public.nardino_lobby_rooms; result jsonb; game jsonb;
begin
 select * into b from nardino_internal.friendly_bookings
 where id=p_booking and starts_at>now()-interval '12 hours';
 if not found then return null; end if;
 result:=jsonb_build_object('starts_at',b.starts_at,'server_now',now(),'style',b.board_style,
 'host',nardino_internal.friendly_profile(b.host_id),'guest',nardino_internal.friendly_profile(b.opponent_id),
 'avatars',(select jsonb_build_object(
   'host',(select p.avatar_url from public.nardino_card_player_profiles p where p.user_id=b.host_id),
   'guest',(select p.avatar_url from public.nardino_card_player_profiles p where p.user_id=b.opponent_id))),
 'amount',b.demo_amount);
 if b.room_id is null then
  return result||jsonb_build_object('status',case when b.starts_at<=now()
   and (b.host_checked_in_at is null or b.opponent_checked_in_at is null) then 'expired' else 'waiting' end);
 end if;
 select * into r from public.nardino_lobby_rooms where id=b.room_id and friendly_private;
 if not found or r.status<>'active' or r.guest_id is null then return result||'{"status":"ended"}'::jsonb; end if;
 select jsonb_build_object('version',m.version,'game',(select jsonb_object_agg(key,value)
  from jsonb_each(m.state) where key in ('points','barW','barB','offW','offB','turn','phase',
   'dice','remaining','openingWhite','openingBlack','cubeValue','cubeOwner','scoreWhite',
   'scoreBlack','gameNumber','matchFinished','winner'))) into game
 from public.nardino_live_matches m where m.room_id=r.id;
 if game->'game'->>'matchFinished'='true' then return result||game||'{"status":"ended"}'::jsonb; end if;
 if r.last_result is not null or r.expires_at<=now() then return result||'{"status":"ended"}'::jsonb; end if;
 return result||coalesce(game,'{}')||jsonb_build_object('status',case when game->'game'->'points' is not null then 'live' else 'waiting' end);
end $$;
revoke all on function nardino_internal.friendly_spectator_preview(uuid) from public,anon,authenticated;

create or replace function public.nardino_friendly_watch_link_state(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare booking uuid;
begin
 if nardino_internal.friendly_profile(auth.uid()) is null then raise insufficient_privilege; end if;
 select b.id into booking from nardino_internal.friendly_watch_links sl
 join nardino_internal.friendly_bookings b on b.id=sl.booking_id and b.demo_amount=0
 where sl.token=p_token;
 return nardino_internal.friendly_spectator_preview(booking);
end $$;

create function public.nardino_friendly_invited_watch_state(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if nardino_internal.friendly_profile(auth.uid()) is null then raise insufficient_privilege; end if;
 if not nardino_internal.friendly_member(p_booking,auth.uid()) then return null; end if;
 return nardino_internal.friendly_spectator_preview(p_booking);
end $$;
revoke all on function public.nardino_friendly_invited_watch_state(uuid) from public,anon;
grant execute on function public.nardino_friendly_invited_watch_state(uuid) to authenticated;
commit;
