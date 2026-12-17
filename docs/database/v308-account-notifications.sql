-- V308: account-scoped in-app notification state. No notification is sent by this migration.
create table public.nardino_news_reads (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 news_id uuid not null references public.nardino_news(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(user_id,news_id)
);
create index nardino_news_reads_news_id_idx on public.nardino_news_reads(news_id);
alter table public.nardino_news_reads enable row level security;
revoke all on public.nardino_news_reads from public,anon,authenticated;
grant select,insert on public.nardino_news_reads to authenticated;
create policy news_reads_own_select on public.nardino_news_reads for select to authenticated
 using ((select auth.uid())=user_id and (select nardino_internal.confirmed_card_email()));
create policy news_reads_own_insert on public.nardino_news_reads for insert to authenticated
 with check ((select auth.uid())=user_id and (select nardino_internal.confirmed_card_email())
 and exists(select 1 from public.nardino_news n where n.id=news_id and n.published));

create table public.nardino_account_notices (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references auth.users(id) on delete cascade,
 sender_id uuid references auth.users(id) on delete set null,
 title text not null check (char_length(btrim(title)) between 1 and 140),
 message text not null check (char_length(btrim(message)) between 1 and 3000),
 created_at timestamptz not null default now(),
 read_at timestamptz
);
create index nardino_account_notices_recipient_idx on public.nardino_account_notices(recipient_id,created_at desc);
create index nardino_account_notices_sender_idx on public.nardino_account_notices(sender_id);
alter table public.nardino_account_notices enable row level security;
revoke all on public.nardino_account_notices from public,anon,authenticated;
grant select on public.nardino_account_notices to authenticated;
grant update (read_at) on public.nardino_account_notices to authenticated;
create policy account_notices_own_select on public.nardino_account_notices for select to authenticated
 using ((select auth.uid())=recipient_id and (select nardino_internal.confirmed_card_email()));
create policy account_notices_own_update on public.nardino_account_notices for update to authenticated
 using ((select auth.uid())=recipient_id and (select nardino_internal.confirmed_card_email()))
 with check ((select auth.uid())=recipient_id and (select nardino_internal.confirmed_card_email()));

-- Private privileged lookup; only an authenticated NARDINO administrator can deliver.
create function nardino_internal.send_account_notice(recipient_email text, notice_title text, notice_message text)
returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if auth.uid() is null or not nardino_internal.is_nardino_admin() then
  raise exception 'Administrator permission required' using errcode='42501';
 end if;
 if char_length(btrim(coalesce(notice_title,''))) not between 1 and 140 or char_length(btrim(coalesce(notice_message,''))) not between 1 and 3000 then
  raise exception 'Invalid notice length' using errcode='22023';
 end if;
 select id into target from auth.users where lower(email)=lower(btrim(recipient_email))
   and email_confirmed_at is not null and not coalesce(is_anonymous,false) limit 1;
 if target is null then return false; end if;
 insert into public.nardino_account_notices(recipient_id,sender_id,title,message)
 values(target,auth.uid(),btrim(notice_title),btrim(notice_message));
 return true;
end $$;
revoke all on function nardino_internal.send_account_notice(text,text,text) from public,anon,authenticated;
grant execute on function nardino_internal.send_account_notice(text,text,text) to authenticated;
create function public.nardino_admin_send_account_notice(recipient_email text, notice_title text, notice_message text)
returns boolean language sql security invoker set search_path='' as $$
 select nardino_internal.send_account_notice(recipient_email,notice_title,notice_message)
$$;
revoke all on function public.nardino_admin_send_account_notice(text,text,text) from public,anon,authenticated;
grant execute on function public.nardino_admin_send_account_notice(text,text,text) to authenticated;
-- Explicit JWT guard complements the existing verified-account lookup.
alter policy news_reads_own_select on public.nardino_news_reads
 using ((select auth.uid())=user_id and (select nardino_internal.confirmed_card_email()) and coalesce((select auth.jwt()->>'is_anonymous'),'true')='false');
alter policy news_reads_own_insert on public.nardino_news_reads
 with check ((select auth.uid())=user_id and (select nardino_internal.confirmed_card_email()) and coalesce((select auth.jwt()->>'is_anonymous'),'true')='false' and exists(select 1 from public.nardino_news n where n.id=news_id and n.published));
alter policy account_notices_own_select on public.nardino_account_notices
 using ((select auth.uid())=recipient_id and (select nardino_internal.confirmed_card_email()) and coalesce((select auth.jwt()->>'is_anonymous'),'true')='false');
alter policy account_notices_own_update on public.nardino_account_notices
 using ((select auth.uid())=recipient_id and (select nardino_internal.confirmed_card_email()) and coalesce((select auth.jwt()->>'is_anonymous'),'true')='false')
 with check ((select auth.uid())=recipient_id and (select nardino_internal.confirmed_card_email()) and coalesce((select auth.jwt()->>'is_anonymous'),'true')='false');
