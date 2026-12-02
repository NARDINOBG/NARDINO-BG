create table public.nardino_news (
 id uuid primary key default gen_random_uuid(),
 title_en text not null check(length(title_en) between 1 and 140),
 title_fa text not null check(length(title_fa) between 1 and 140),
 body_en text not null check(length(body_en) between 1 and 3000),
 body_fa text not null check(length(body_fa) between 1 and 3000),
 category text not null default 'news' check(category in ('news','in_person')),
 location text,
 starts_at timestamptz,
 published boolean not null default false,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
alter table public.nardino_news enable row level security;
create policy "Public can read published NARDINO news" on public.nardino_news
 for select to anon,authenticated using (published=true);
create policy "Admins manage NARDINO news" on public.nardino_news
 for all to authenticated using (exists(select 1 from public.nardino_admins a where a.user_id=auth.uid()))
 with check (exists(select 1 from public.nardino_admins a where a.user_id=auth.uid()));
grant select on public.nardino_news to anon,authenticated;
grant insert,update,delete on public.nardino_news to authenticated;
