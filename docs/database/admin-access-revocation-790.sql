begin;
-- Own-user change signal only. Neither permissions nor messages are exposed.
create table if not exists public.nardino_admin_access_signals(
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 1,
 updated_at timestamptz not null default now()
);
alter table public.nardino_admin_access_signals enable row level security;
revoke all on public.nardino_admin_access_signals from public,anon,authenticated;
grant select on public.nardino_admin_access_signals to authenticated;
drop policy if exists admin_signal_own on public.nardino_admin_access_signals;
create policy admin_signal_own on public.nardino_admin_access_signals for select to authenticated using (user_id=(select auth.uid()));
create or replace function nardino_internal.signal_admin_access_change() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 target:=case when TG_OP='DELETE' then OLD.user_id else NEW.user_id end;
 if exists(select 1 from auth.users where id=target) then
  insert into public.nardino_admin_access_signals(user_id) values(target)
  on conflict(user_id) do update set revision=public.nardino_admin_access_signals.revision+1,updated_at=now();
 end if;
 if TG_OP='DELETE' then return OLD;else return NEW;end if;
end $$;
revoke all on function nardino_internal.signal_admin_access_change() from public,anon,authenticated;
drop trigger if exists admin_access_role_signal on public.nardino_admins;
create trigger admin_access_role_signal after insert or update or delete on public.nardino_admins for each row execute function nardino_internal.signal_admin_access_change();
drop trigger if exists admin_access_permission_signal on nardino_internal.admin_section_permissions;
create trigger admin_access_permission_signal after insert or update or delete on nardino_internal.admin_section_permissions for each row execute function nardino_internal.signal_admin_access_change();
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='nardino_admin_access_signals') then
  alter publication supabase_realtime add table public.nardino_admin_access_signals;
 end if;
end $$;
commit;
