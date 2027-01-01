-- Staging metadata only: hide any managed display entry without deleting routes.
-- Existing draft/published state and grants remain unchanged.
begin;
create or replace function nardino_internal.nardino_menu_valid(config jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare grp text;entry jsonb;id text;seen text[];expected text[];with_subtitles text[]:=array['play-now','play-online','private-match','tournament','shop-launcher'];
begin
 if jsonb_typeof(config) is distinct from 'object' or octet_length(config::text)>100000 or (select count(*) from jsonb_object_keys(config))<>2 or not(config?'launcher' and config?'tools') then return false;end if;
 foreach grp in array array['launcher','tools'] loop
  seen:='{}';expected:=case when grp='launcher' then array['play-now','play-online','private-match','tournament','shop-launcher'] else array['main-menu','account','friends','shop','board','dice','history','learning','news','feedback','contact','share','legal','sounds','language'] end;
  if jsonb_typeof(config->grp) is distinct from 'array' then return false;end if;
  if jsonb_array_length(config->grp)<>cardinality(expected) then return false;end if;
  for entry in select value from jsonb_array_elements(config->grp) loop
   id:=entry->>'id';
   if jsonb_typeof(entry) is distinct from 'object' or id is null or not(id=any(expected)) or id=any(seen) or (select count(*) from jsonb_object_keys(entry))<>4 or not(entry?'id' and entry?'hidden' and entry?'titles' and entry?'subtitles') or jsonb_typeof(entry->'hidden') is distinct from 'boolean' then return false;end if;
   if not nardino_internal.nardino_menu_valid_localized(entry->'titles',80) then return false;end if;
   if id=any(with_subtitles) then if not nardino_internal.nardino_menu_valid_localized(entry->'subtitles',120) then return false;end if;
   elsif entry->'subtitles' is distinct from 'null'::jsonb then return false;end if;
   seen:=array_append(seen,id);
  end loop;
 end loop;
 return true;
end $$;
commit;
