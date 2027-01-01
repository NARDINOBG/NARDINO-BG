-- Explicitly reviewed test-only enablement. Execute only after base migration,
-- synthetic runtime tests, test-site disclosure and client opt-in are verified.
-- Do not run from a browser. No production collection or source-table deletion.
begin;
do $$
begin
 if not exists(select 1 from pg_extension where extname='pg_cron') then
   raise exception 'Daily retention scheduler required; collection remains disabled';
 end if;
 if exists(select 1 from cron.job where jobname='nardino-test-analytics-retention') then
   raise exception 'Retention job already exists; verify configuration before enabling';
 end if;
end $$;
select cron.schedule('nardino-test-analytics-retention','15 16 * * *',
 'select nardino_internal.analytics_purge_expired()');
update nardino_internal.analytics_collection_settings set enabled=true,rate_minute=null,rate_count=0 where deployment='test';
-- Production must stay disabled; abort instead of overriding any unexpected state.
do $$
begin
 if (select count(*) from nardino_internal.analytics_collection_settings where deployment='test' and enabled)<>1
   or not exists(select 1 from nardino_internal.analytics_collection_settings where deployment='production' and not enabled) then
   raise exception 'Unexpected analytics settings; rolled back';
 end if;
end $$;
commit;
