-- M8 checks (UPD-1 / UPD-2): the update keys exist with safe defaults, anyone (signed in or not) can read
-- them like the rest of remote config, and nobody but the owner (service role / SQL editor) can change them.
-- Run with scripts/test-db.sh. Each check raises on failure.
begin;

create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', label; end if;
end $$;

create or replace function pg_temp.expect_denied(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'NOT DENIED: %', label;
exception when insufficient_privilege then null;
end $$;

select pg_temp.check((select value from public.remote_config where key = 'update_download_url') = 'null'::jsonb,
  'update_download_url defaults to null (built-in official link)');
select pg_temp.check((select value from public.remote_config where key = 'critical_updates') = '{"beta": null, "production": null}'::jsonb,
  'critical_updates defaults to none');
select pg_temp.check((select value from public.remote_config where key = 'min_native_version') = '1'::jsonb,
  'min_native_version stays 1 (never blocks the first builds)');
select pg_temp.check((select description from public.remote_config where key = 'min_native_version') like 'UPD-2:%versionCode%',
  'min_native_version description explains the build number');

set local role anon;
select pg_temp.check((select count(*) from public.remote_config where key in ('update_download_url', 'critical_updates')) = 2,
  'anon can read the update keys');
select pg_temp.expect_denied($$update public.remote_config set value = '99' where key = 'min_native_version'$$, 'anon cannot raise min_native_version');
select pg_temp.expect_denied($$insert into public.remote_config (key, value) values ('critical_updates_x', '{}')$$, 'anon cannot add keys');
reset role;

set local role authenticated;
select pg_temp.expect_denied($$update public.remote_config set value = '{"beta": "2026-01-01T00:00:00Z", "production": null}' where key = 'critical_updates'$$,
  'signed-in users cannot mark updates critical');
reset role;

select 'm8 updates: all checks passed';

rollback;
