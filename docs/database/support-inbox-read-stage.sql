-- Review-only, additive per-admin read state. Run AFTER support-categories-stage.sql.
begin;
create table nardino_internal.support_message_reads_stage(
 admin_id uuid not null references auth.users(id) on delete cascade,
 message_id uuid not null references public.nardino_support_messages_stage(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key(admin_id,message_id)
);
alter table nardino_internal.support_message_reads_stage enable row level security;
revoke all on nardino_internal.support_message_reads_stage from public,anon,authenticated;
create function public.nardino_support_stage_snapshot(p_ids uuid[] default '{}'::uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); counts jsonb; reads jsonb;
begin
 if me is null or not coalesce(nardino_internal.support_stage_read(),false) then raise insufficient_privilege;end if;
 if p_ids is null or cardinality(p_ids)>100 then raise invalid_parameter_value;end if;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into counts
 from (select m.support_type,m.topic,count(*)::int total,count(*) filter(where r.message_id is null)::int unread
       from public.nardino_support_messages_stage m
       left join nardino_internal.support_message_reads_stage r on r.message_id=m.id and r.admin_id=me
       group by m.support_type,m.topic) x;
 select coalesce(jsonb_agg(message_id),'[]'::jsonb) into reads
 from nardino_internal.support_message_reads_stage where admin_id=me and message_id=any(p_ids);
 return jsonb_build_object('counts',counts,'read_ids',reads);
end $$;
revoke all on function public.nardino_support_stage_snapshot(uuid[]) from public,anon,authenticated;
grant execute on function public.nardino_support_stage_snapshot(uuid[]) to authenticated;
create function public.nardino_support_stage_mark_read(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or not coalesce(nardino_internal.support_stage_read(),false) then raise insufficient_privilege;end if;
 if p_id is null or not exists(select 1 from public.nardino_support_messages_stage where id=p_id) then raise invalid_parameter_value;end if;
 insert into nardino_internal.support_message_reads_stage(admin_id,message_id) values(me,p_id) on conflict do nothing;
 return public.nardino_support_stage_snapshot(array[p_id]);
end $$;
revoke all on function public.nardino_support_stage_mark_read(uuid) from public,anon,authenticated;
grant execute on function public.nardino_support_stage_mark_read(uuid) to authenticated;
commit;
