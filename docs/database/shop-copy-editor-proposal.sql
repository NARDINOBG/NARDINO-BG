-- REVIEW ONLY, additive test showroom copy. Existing product/catalogues untouched.
begin;
create table nardino_internal.shop_copy_manifest(anchor text primary key,revision uuid not null,blocks jsonb not null);
create table nardino_internal.shop_copy_history(anchor text not null,revision uuid not null,blocks jsonb not null,archived_at timestamptz default now(),primary key(anchor,revision));
create table public.nardino_shop_copy(anchor text not null,locale text not null,blocks jsonb not null,primary key(anchor,locale));
alter table nardino_internal.shop_copy_manifest enable row level security;
alter table nardino_internal.shop_copy_history enable row level security;
alter table public.nardino_shop_copy enable row level security;
revoke all on nardino_internal.shop_copy_manifest,nardino_internal.shop_copy_history,public.nardino_shop_copy from public,anon,authenticated;
grant select on public.nardino_shop_copy to anon,authenticated;
create policy nardino_shop_copy_read on public.nardino_shop_copy for select to anon,authenticated using(true);

create function nardino_internal.shop_copy_valid_anchor(a text) returns boolean language sql immutable set search_path='' as $$ select a=any(array['hero','collection','category-boards','category-gifts','category-dice','category-extras','product-persian','product-international','product-leather','product-gift-single','product-gift-pair','product-gift-loose','product-precision','product-kit']) $$;
revoke all on function nardino_internal.shop_copy_valid_anchor(text) from public,anon,authenticated;
create function public.nardino_shop_copy_admin(p_anchor text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not nardino_internal.is_nardino_admin() then raise insufficient_privilege;end if;
 if not nardino_internal.shop_copy_valid_anchor(p_anchor) then raise invalid_parameter_value;end if;
 return coalesce((select jsonb_build_object('revision',revision,'blocks',blocks) from nardino_internal.shop_copy_manifest where anchor=p_anchor),jsonb_build_object('revision',null,'blocks','[]'::jsonb));
end $$;
revoke all on function public.nardino_shop_copy_admin(text) from public,anon;grant execute on function public.nardino_shop_copy_admin(text) to authenticated;
create function public.nardino_shop_copy_reserve(p_request uuid,p_anchor text,p_base uuid,p_blocks jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare prior nardino_internal.shop_copy_manifest%rowtype;job nardino_internal.academy_note_jobs%rowtype;b jsonb;old jsonb;cost integer:=0;all_chars integer:=0;normalized jsonb;stamp timestamptz:=clock_timestamp();
begin
 if auth.uid() is null or not nardino_internal.is_nardino_admin() then raise insufficient_privilege;end if;
 if p_request is null or not nardino_internal.shop_copy_valid_anchor(p_anchor) or jsonb_typeof(p_blocks) is distinct from 'array' or jsonb_array_length(p_blocks)>20 then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(193204816);
 select * into prior from nardino_internal.shop_copy_manifest where anchor=p_anchor for update;
 normalized:=jsonb_build_object('base',p_base,'blocks',p_blocks);
 select * into job from nardino_internal.academy_note_jobs where request_id=p_request;
 if found then
 if job.actor<>auth.uid() or job.page_prefix<>'shop:'||p_anchor or job.source_text<>normalized::text then raise invalid_parameter_value;end if;
 return jsonb_build_object('state',job.status,'new',false);
 end if;
 if prior.revision is distinct from p_base then raise exception 'Copy changed; reload before publishing';end if;
 if (select count(distinct x->>'id') from jsonb_array_elements(p_blocks)x)<>jsonb_array_length(p_blocks) then raise invalid_parameter_value;end if;
 for b in select value from jsonb_array_elements(p_blocks) loop
 if jsonb_typeof(b) is distinct from 'object' or coalesce(b->>'id','') !~ '^[0-9a-fA-F-]{36}$' or jsonb_typeof(b->'hidden') is distinct from 'boolean' or jsonb_typeof(b->'title1') is distinct from 'string' or jsonb_typeof(b->'title2') is distinct from 'string' or jsonb_typeof(b->'message') is distinct from 'string' or length(trim(b->>'title1'))=0 or char_length(b->>'title1')>200 or char_length(b->>'title2')>200 or char_length(b->>'message')>3000 or (select count(*) from jsonb_object_keys(b))<>5 then raise invalid_parameter_value;end if;
 all_chars:=all_chars+char_length(b->>'title1')+char_length(b->>'title2')+char_length(b->>'message');
 select x into old from jsonb_array_elements(coalesce(prior.blocks,'[]'::jsonb))x where x->>'id'=b->>'id';
 if old is null or old->>'title1' is distinct from b->>'title1' or old->>'title2' is distinct from b->>'title2' or old->>'message' is distinct from b->>'message' then cost:=cost+12*(char_length(b->>'title1')+char_length(b->>'title2')+char_length(b->>'message'));end if;
 end loop;
 if all_chars>6000 or cost>100000 then raise invalid_parameter_value;end if;
 if exists(select 1 from nardino_internal.academy_note_jobs where page_prefix='shop:'||p_anchor and status='pending' and created_at>stamp-interval '5 minutes') then raise exception 'Publication already in progress';end if;
 if (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('month',stamp at time zone 'UTC') at time zone 'UTC')+cost>450000 or (select coalesce(sum(reserved_chars),0) from nardino_internal.academy_note_jobs where created_at>=date_trunc('day',stamp at time zone 'UTC') at time zone 'UTC')+cost>100000 or (select count(*) from nardino_internal.academy_note_jobs where actor=auth.uid() and created_at>stamp-interval '1 minute')>=3 then raise exception 'Publication quota reached';end if;
 insert into nardino_internal.academy_note_jobs(request_id,page_prefix,actor,source_text,reserved_chars) values(p_request,'shop:'||p_anchor,auth.uid(),normalized::text,cost);
 return jsonb_build_object('state','pending','new',true,'old',coalesce(prior.blocks,'[]'::jsonb));
end $$;
revoke all on function public.nardino_shop_copy_reserve(uuid,text,uuid,jsonb) from public,anon;grant execute on function public.nardino_shop_copy_reserve(uuid,text,uuid,jsonb) to authenticated;
create function public.nardino_shop_copy_commit(p_request uuid,p_blocks jsonb) returns boolean language plpgsql security definer set search_path='' as $$
declare j nardino_internal.academy_note_jobs%rowtype; prior nardino_internal.shop_copy_manifest%rowtype; a text; draft jsonb; b jsonb; t text; tr jsonb; public_blocks jsonb; idx integer; targets text[]:=array['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
begin
 perform pg_advisory_xact_lock(193204816);
 select * into j from nardino_internal.academy_note_jobs where request_id=p_request for update;
 if not found or j.page_prefix not like 'shop:%' then raise invalid_parameter_value;end if;
 if j.status='published' then return true;end if;
 a:=substring(j.page_prefix from 6);
 if j.status<>'pending' or j.created_at<now()-interval '5 minutes' or not exists(select 1 from public.nardino_admins where user_id=j.actor) then raise invalid_parameter_value;end if;
 select * into prior from nardino_internal.shop_copy_manifest where anchor=a for update;
 draft:=j.source_text::jsonb;
 if prior.revision is distinct from (draft->>'base')::uuid or jsonb_typeof(p_blocks) is distinct from 'array' or jsonb_array_length(p_blocks)<>jsonb_array_length(draft->'blocks') then raise invalid_parameter_value;end if;
 for idx in 0..jsonb_array_length(p_blocks)-1 loop
 b:=p_blocks->idx;
 if (b-'translations') is distinct from draft->'blocks'->idx or jsonb_typeof(b->'translations') is distinct from 'object' or (select count(*) from jsonb_object_keys(b->'translations'))<>11 then raise invalid_parameter_value;end if;
 foreach t in array targets loop
 tr:=b->'translations'->t;
 if jsonb_typeof(tr) is distinct from 'object' or jsonb_typeof(tr->'title1') is distinct from 'string' or length(trim(tr->>'title1'))=0 or char_length(tr->>'title1')>500 or jsonb_typeof(tr->'title2') is distinct from 'string' or char_length(tr->>'title2')>500 or jsonb_typeof(tr->'message') is distinct from 'string' or char_length(tr->>'message')>12000 or ((length(trim(b->>'title2'))=0)<>(length(trim(tr->>'title2'))=0)) or ((length(trim(b->>'message'))=0)<>(length(trim(tr->>'message'))=0)) then raise invalid_parameter_value;end if;
 end loop;end loop;
 if prior.revision is not null then insert into nardino_internal.shop_copy_history values(a,prior.revision,prior.blocks,now()) on conflict do nothing;end if;
 insert into nardino_internal.shop_copy_manifest values(a,p_request,p_blocks) on conflict(anchor) do update set revision=excluded.revision,blocks=excluded.blocks;
 foreach t in array targets loop
 select coalesce(jsonb_agg((x->'translations'->t)||jsonb_build_object('id',x->>'id') order by ord),'[]'::jsonb) into public_blocks from jsonb_array_elements(p_blocks) with ordinality as v(x,ord) where not (x->>'hidden')::boolean;
 insert into public.nardino_shop_copy values(a,t,public_blocks) on conflict(anchor,locale) do update set blocks=excluded.blocks;
 end loop;
 update nardino_internal.academy_note_jobs set status='published',completed_at=now() where request_id=p_request;
 return true;
end $$;
revoke all on function public.nardino_shop_copy_commit(uuid,jsonb) from public,anon,authenticated;grant execute on function public.nardino_shop_copy_commit(uuid,jsonb) to service_role;
commit;