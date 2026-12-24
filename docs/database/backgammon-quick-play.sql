-- Additive Quick Play pilot. The ordinary room lobby and invitation RPCs are unchanged.
begin;
create table if not exists nardino_internal.backgammon_quick_queue (
 user_id uuid primary key references auth.users(id) on delete cascade,
 ticket uuid not null,
 rule_style text not null check (rule_style in ('modern','traditional')),
 queued_at timestamptz not null,
 heartbeat_at timestamptz not null,
 room_id uuid references public.nardino_lobby_rooms(id) on delete set null,
 cancelled_at timestamptz,
 matched_at timestamptz
);
alter table nardino_internal.backgammon_quick_queue enable row level security;
revoke all on nardino_internal.backgammon_quick_queue from public,anon,authenticated;
create index if not exists nardino_quick_waiting_fifo on nardino_internal.backgammon_quick_queue(rule_style,queued_at,user_id)
 where room_id is null and cancelled_at is null and matched_at is null;

create or replace function nardino_internal.backgammon_quick_play(p_action text,p_rule text,p_ticket uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); self nardino_internal.backgammon_quick_queue;
 first_player nardino_internal.backgammon_quick_queue;
 second_player nardino_internal.backgammon_quick_queue; stamp timestamptz; game_id uuid; opponent uuid;
 my_name text; opponent_name text; photo text; active jsonb; changed integer;
begin
 if me is null or p_ticket is null then raise insufficient_privilege; end if;
 if p_action is null or p_action not in ('start','poll','cancel') or p_rule is null or p_rule not in ('modern','traditional') then
  raise exception 'Invalid Quick Play request' using errcode='22023';
 end if;
 if p_action='start' and p_rule<>'modern' then raise exception 'Quick Play uses International rules only' using errcode='22023'; end if;
 my_name:=nardino_internal.friendly_profile(me);
 if my_name is null then raise insufficient_privilege; end if;
 perform pg_catalog.pg_advisory_xact_lock(490821,1);
 stamp:=clock_timestamp();
 select * into self from nardino_internal.backgammon_quick_queue where user_id=me;
 active:=nardino_internal.online_match(me);
 if self.room_id is not null and active->>'kind'='backgammon' and active->>'room'=self.room_id::text then
  game_id:=self.room_id;
 elsif p_action='cancel' then
  update nardino_internal.backgammon_quick_queue set cancelled_at=stamp where user_id=me and ticket=p_ticket and room_id is null;
  return jsonb_build_object('state','cancelled');
 elsif active is not null then
  return jsonb_build_object('state','already_playing');
 elsif p_rule<>'modern' then
  return jsonb_build_object('state','expired');
 elsif p_action='start' then
  if self.user_id is null or self.cancelled_at is not null or self.matched_at is not null or self.heartbeat_at<=stamp-interval '20 seconds' then
   insert into nardino_internal.backgammon_quick_queue(user_id,ticket,rule_style,queued_at,heartbeat_at)
    values(me,p_ticket,p_rule,stamp,stamp)
    on conflict(user_id) do update set ticket=excluded.ticket,rule_style=excluded.rule_style,queued_at=excluded.queued_at,
     heartbeat_at=excluded.heartbeat_at,room_id=null,cancelled_at=null,matched_at=null;
  elsif self.ticket is distinct from p_ticket or self.rule_style is distinct from p_rule then
   return jsonb_build_object('state','already_searching');
  else
   update nardino_internal.backgammon_quick_queue set heartbeat_at=stamp where user_id=me and ticket=p_ticket;
  end if;
 else
  update nardino_internal.backgammon_quick_queue set heartbeat_at=stamp where user_id=me and ticket=p_ticket and rule_style=p_rule
   and room_id is null and cancelled_at is null and matched_at is null and heartbeat_at>stamp-interval '20 seconds';
  get diagnostics changed=row_count;
  if changed=0 then return jsonb_build_object('state','expired'); end if;
 end if;
 if game_id is null then
  select q.* into first_player from nardino_internal.backgammon_quick_queue q
   where q.rule_style=p_rule and q.room_id is null and q.cancelled_at is null and q.matched_at is null
    and q.heartbeat_at>stamp-interval '20 seconds' and nardino_internal.online_match(q.user_id) is null
    and nardino_internal.friendly_profile(q.user_id) is not null
   order by q.queued_at,q.user_id limit 1;
  select q.* into second_player from nardino_internal.backgammon_quick_queue q
   where q.user_id is distinct from first_player.user_id and q.rule_style=p_rule and q.room_id is null
    and q.cancelled_at is null and q.matched_at is null and q.heartbeat_at>stamp-interval '20 seconds'
    and nardino_internal.online_match(q.user_id) is null and nardino_internal.friendly_profile(q.user_id) is not null
   order by q.queued_at,q.user_id limit 1;
  if first_player.user_id is not null and second_player.user_id is not null then
   begin
    game_id:=gen_random_uuid();
    perform nardino_internal.guard_online_start(array[first_player.user_id,second_player.user_id],'backgammon',game_id);
    insert into public.nardino_lobby_rooms(id,host_id,host_name,guest_id,guest_name,status,board_style,match_length,
     doubling_enabled,expires_at,friendly_private,friendly_amount,auto_roll)
    values(game_id,first_player.user_id,nardino_internal.friendly_profile(first_player.user_id),
     second_player.user_id,nardino_internal.friendly_profile(second_player.user_id),'active',p_rule,'1:1',
     false,stamp+interval '60 seconds',false,0,p_rule='traditional');
    update nardino_internal.backgammon_quick_queue set room_id=game_id,matched_at=stamp
      where user_id in (first_player.user_id,second_player.user_id);
    if me not in (first_player.user_id,second_player.user_id) then game_id:=null; end if;
   exception when raise_exception then
    if sqlerrm<>'NARDINO_ONLINE_MATCH_ACTIVE' then raise; end if;
    game_id:=null;
   end;
  end if;
 end if;
 if game_id is null then return jsonb_build_object('state','waiting'); end if;
 select case when r.host_id=me then r.guest_id else r.host_id end,
        case when r.host_id=me then r.guest_name else r.host_name end
 into opponent,opponent_name from public.nardino_lobby_rooms r where r.id=game_id and me in (r.host_id,r.guest_id);
 if opponent is null then return jsonb_build_object('state','expired'); end if;
 select avatar_url into photo from public.nardino_card_player_profiles where user_id=opponent;
 return jsonb_build_object('state','matched','room',game_id,'opponent_name',opponent_name,'opponent_avatar',photo);
end $$;

create or replace function public.nardino_backgammon_quick_play(p_action text,p_rule text,p_ticket uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select nardino_internal.backgammon_quick_play(p_action,p_rule,p_ticket)
$$;
revoke all on function nardino_internal.backgammon_quick_play(text,text,uuid),
 public.nardino_backgammon_quick_play(text,text,uuid) from public,anon,authenticated;
grant execute on function nardino_internal.backgammon_quick_play(text,text,uuid),
 public.nardino_backgammon_quick_play(text,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
