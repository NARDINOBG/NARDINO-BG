-- Review-only, additive staged support. Run AFTER admin-granular-permissions.sql.
-- Legacy public.nardino_support_messages and main-site sender remain unchanged.
begin;
create table public.nardino_support_messages_stage(
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 support_type text not null check(support_type in ('report','suggestion')),
 topic text not null,
 message text not null check(char_length(trim(message)) between 1 and 3000),
 page_context text not null check(page_context ~ '^[a-z0-9_-]{1,80}$'),
 sender_name text,
 sender_player_id text,
 attachment bytea check(attachment is null or octet_length(attachment) between 4 and 262144),
 has_attachment boolean generated always as (attachment is not null) stored,
 created_at timestamptz not null default now(),
 check((support_type='report' and topic in ('player','issue','bug','account','connection_match','inappropriate_content','other'))
    or (support_type='suggestion' and topic in ('play_now','play_online','private_match','tournament','shop','account','menus','articles','learning_rules','news_announcements','legal_policies','contacts','help','other')))
);
create index support_stage_actor_time on public.nardino_support_messages_stage(user_id,created_at desc);
create index support_stage_created_at on public.nardino_support_messages_stage(created_at desc,id);
alter table public.nardino_support_messages_stage enable row level security;
revoke all on public.nardino_support_messages_stage from public,anon,authenticated;
-- No direct participant INSERT/SELECT. Only scoped admins read, only submit RPC writes.
grant select on public.nardino_support_messages_stage to authenticated;
create function nardino_internal.support_stage_read() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(nardino_internal.is_test_origin(),false) and coalesce(nardino_internal.admin_scope_allowed('messages'),false)
$$;
revoke all on function nardino_internal.support_stage_read() from public,anon,authenticated;
grant execute on function nardino_internal.support_stage_read() to authenticated;
create policy support_stage_admin_read on public.nardino_support_messages_stage for select to authenticated
 using ((select nardino_internal.support_stage_read()));
create or replace function public.nardino_support_submit_stage(p_id uuid,p_type text,p_topic text,p_message text,p_context text,p_attachment text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); prior public.nardino_support_messages_stage%rowtype; photo bytea; player text; pid text; stamp timestamptz:=clock_timestamp();
begin
 if not coalesce(nardino_internal.is_test_origin(),false) or me is null or not coalesce(nardino_internal.confirmed_card_email(),false)
  or public.nardino_player_session_status()->>'status' is distinct from 'active' then raise insufficient_privilege;end if;
 if p_id is null or p_type is null or p_topic is null or p_message is null or p_context is null
  or char_length(trim(p_message)) not between 1 and 3000 or p_context !~ '^[a-z0-9_-]{1,80}$'
  or not ((p_type='report' and p_topic in ('player','issue','bug','account','connection_match','inappropriate_content','other'))
    or (p_type='suggestion' and p_topic in ('play_now','play_online','private_match','tournament','shop','account','menus','articles','learning_rules','news_announcements','legal_policies','contacts','help','other')))
  or p_message ~* '(https?://[^[:space:]]+[?&#](token|code|t|key|invite|opponent|spectator|viewer|watch|token_hash|password|session|access_token|refresh_token)=|sk-[A-Za-z0-9_-]{12,}|sb_secret_[A-Za-z0-9_-]+)'
 then raise invalid_parameter_value;end if;
 if p_attachment is not null then
  if char_length(p_attachment)>349528 or p_attachment !~ '^[A-Za-z0-9+/]+={0,2}$' then raise invalid_parameter_value;end if;
  photo:=decode(p_attachment,'base64');
  if octet_length(photo) not between 4 and 262144 or substring(photo from 1 for 3)<>decode('ffd8ff','hex') or substring(photo from octet_length(photo)-1 for 2)<>decode('ffd9','hex') then raise invalid_parameter_value;end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,78321));
 select * into prior from public.nardino_support_messages_stage where id=p_id;
 if found then
  if prior.user_id<>me or prior.support_type<>p_type or prior.topic<>p_topic or prior.message<>trim(p_message) or prior.page_context<>p_context or prior.attachment is distinct from photo then raise invalid_parameter_value;end if;
  return prior.id;
 end if;
 if (select count(*) from public.nardino_support_messages_stage where user_id=me and created_at>stamp-interval '10 minutes')>=3
  or (select count(*) from public.nardino_support_messages_stage where user_id=me and created_at>stamp-interval '24 hours')>=10
 then raise exception 'Support submission limit reached' using errcode='P0001';end if;
 if photo is not null then
  perform pg_advisory_xact_lock(783210);
  if (select coalesce(sum(octet_length(attachment)),0) from public.nardino_support_messages_stage)+octet_length(photo)>32*1024*1024
  then raise exception 'Support attachment limit reached' using errcode='P0001';end if;
 end if;
 select username,public_player_id into player,pid from public.nardino_card_player_profiles where user_id=me;
 insert into public.nardino_support_messages_stage(id,user_id,support_type,topic,message,page_context,sender_name,sender_player_id,attachment)
 values(p_id,me,p_type,p_topic,trim(p_message),p_context,player,pid,photo);
 return p_id;
end $$;
revoke all on function public.nardino_support_submit_stage(uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.nardino_support_submit_stage(uuid,text,text,text,text,text) to authenticated;
commit;
