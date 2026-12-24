BEGIN;
-- An explicit self-selected public profile field; existing profile RLS applies.
GRANT INSERT (country_code) ON public.nardino_card_player_profiles TO authenticated;

CREATE FUNCTION public.nardino_backgammon_room_profiles_v1(p_room_ids uuid[])
RETURNS TABLE(room_id uuid, avatar_url text, country_code text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 select r.id,p.avatar_url,p.country_code
 from public.nardino_lobby_rooms r
 join public.nardino_card_player_profiles p on p.user_id=r.host_id
 where nardino_internal.confirmed_card_email()
   and r.id=any(p_room_ids)
   and cardinality(p_room_ids)<=150
   and (auth.uid() in (r.host_id,r.guest_id,r.pending_guest_id)
        or (not r.friendly_private and not r.app_friendly and r.tournament_match_id is null
            and r.waiting_paused_at is null
            and r.status in ('waiting','requested')
            and (r.expires_at>now() or
                 (r.status='requested' and r.requested_at+interval '15 seconds'>now()))));
$$;
REVOKE ALL ON FUNCTION public.nardino_backgammon_room_profiles_v1(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.nardino_backgammon_room_profiles_v1(uuid[]) TO authenticated;
COMMIT;
