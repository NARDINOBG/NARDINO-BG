CREATE OR REPLACE FUNCTION nardino_internal.backgammon_record_rejection()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rejected integer;
begin
 if old.status <> 'requested' or new.status <> 'waiting'
    or old.pending_guest_id is null or new.pending_guest_id is not null
    or auth.uid() is distinct from old.host_id
    or old.requested_at is null
    or old.requested_at <= statement_timestamp() -
        (case when old.app_friendly then interval '60 seconds' else interval '12 seconds' end) then
  return null;
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(old.host_id::text || ':' || old.pending_guest_id::text, 0));

 insert into nardino_internal.backgammon_join_rejections as history (room_id, requester)
 values (old.id, old.pending_guest_id)
 on conflict (room_id, requester)
 do update set rejection_count = history.rejection_count + 1
 returning rejection_count into rejected;

 if rejected >= 3 then
  insert into nardino_internal.backgammon_join_cooldowns as cooldown (host, requester, blocked_until)
  values (old.host_id, old.pending_guest_id, clock_timestamp() + interval '1 hour')
  on conflict (host, requester) do update
  set blocked_until = greatest(cooldown.blocked_until, excluded.blocked_until);
 end if;

 -- A normal public web offer stays open after a rejection, until its listing expires.
 if (old.app_friendly or old.friendly_private or old.tournament_match_id is not null)
    and (select count(*) from nardino_internal.backgammon_join_rejections where room_id = old.id) >= 3 then
  delete from public.nardino_lobby_rooms where id = old.id and status = 'waiting';
 end if;
 return null;
end;
$function$
;
