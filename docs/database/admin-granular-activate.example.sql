-- NOT an automatic migration. Owner must approve exact existing ordinary admin
-- assignments and actual Main Admin actor before running. Deliberately aborts
-- until both placeholders below are replaced in a private reviewed operation.
begin;
do $$
declare approved_plan jsonb:=null; -- Example shape: [{"email":"<approved admin>","sections":["messages"]}]; use [] for each explicitly unassigned admin.
 approved_main_email text:=null;
 main_id uuid; entry jsonb; target uuid; scope text; ordinary_count integer;
begin
 if approved_plan is null or jsonb_typeof(approved_plan)<>'array' or approved_main_email is null then raise exception 'Explicit owner-approved assignment plan required';end if;
 perform 1 from nardino_internal.admin_role_config where singleton and not granular_enforcement_ready for update;
 if not found then raise exception 'Permission config missing or already active';end if;
 select user_id into main_id from public.nardino_admins where role='super_admin' and lower(email)=lower(trim(approved_main_email));
 if main_id is null then raise exception 'Main Admin actor not verified';end if;
 select count(*) into ordinary_count from public.nardino_admins where role='admin';
 if jsonb_array_length(approved_plan)<>ordinary_count or (select count(distinct lower(trim(e->>'email'))) from jsonb_array_elements(approved_plan) e)<>ordinary_count then raise exception 'Plan must explicitly cover every current ordinary admin';end if;
 if exists(select 1 from nardino_internal.admin_section_permissions) then raise exception 'Existing permission rows need separate review';end if;
 for entry in select value from jsonb_array_elements(approved_plan) loop
  if jsonb_typeof(entry)<>'object' or jsonb_typeof(entry->'sections')<>'array' or entry->>'email' is null then raise invalid_parameter_value;end if;
  select user_id into target from public.nardino_admins where role='admin' and lower(email)=lower(trim(entry->>'email'));
  if target is null then raise exception 'An approved ordinary admin is missing';end if;
  for scope in select distinct value from jsonb_array_elements_text(entry->'sections') loop
   if scope not in ('analytics','tournament','messages','ratings','articles','learning','news','legal','shop','menus') then raise invalid_parameter_value;end if;
   insert into nardino_internal.admin_section_permissions(user_id,section,granted_by) values(target,scope,main_id);
   insert into nardino_internal.admin_section_audit(user_id,actor_id,section,enabled) values(target,main_id,scope,true);
  end loop;
 end loop;
 update nardino_internal.admin_role_config set granular_enforcement_ready=true where singleton;
end $$;
-- Legacy public production news should never be directly TRUNCATED by clients.
revoke truncate,trigger,references on public.nardino_news from anon,authenticated;
commit;
