-- M9 checks (OSS-7): the user can switch analytics off and on for their own profile only, each change is
-- logged as an append-only consent record (kind 'analytics'), analytics rows are skipped while off, and the
-- export includes the records. Run with scripts/test-db.sh. Each check raises on failure.
begin;

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function pg_temp.expect_denied(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'NOT DENIED: %', label;
exception when insufficient_privilege or check_violation then null;
end $$;

create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', label; end if;
end $$;

insert into auth.users (id, email) values
  ('a9a9a9a9-0000-0000-0000-000000000001', 'a9@example.com'),
  ('b9b9b9b9-0000-0000-0000-000000000002', 'b9@example.com');

select pg_temp.as_user('a9a9a9a9-0000-0000-0000-000000000001');
-- The app's two requests when the switch goes off (src/backend/privacyChoices.ts saveAnalyticsEnabled).
update public.profiles set analytics_enabled = false, updated_at = now() where id = 'a9a9a9a9-0000-0000-0000-000000000001';
insert into public.consents (kind, version, accepted) values ('analytics', '2026-12-19', false);
select pg_temp.check((select analytics_enabled from public.profiles where id = 'a9a9a9a9-0000-0000-0000-000000000001') = false, 'own switch saved');
select pg_temp.check((select count(*) from public.consents where kind = 'analytics' and not accepted) = 1, 'switch logged as a consent record');

-- While off, new analytics rows are silently skipped (M7 backstop).
insert into public.tasks (id, user_id, started_at, status, steps, input_tokens, output_tokens, app_packages)
values ('9a000000-0000-0000-0000-000000000001', 'a9a9a9a9-0000-0000-0000-000000000001', now(), 'running', 0, 0, 0, '{}');
insert into public.setup_events (user_id, step) values ('a9a9a9a9-0000-0000-0000-000000000001', 'accessibility');
select pg_temp.check((select count(*) from public.tasks) = 0, 'task row skipped while off');
select pg_temp.check((select count(*) from public.setup_events) = 0, 'setup row skipped while off');

-- Back on.
update public.profiles set analytics_enabled = true, updated_at = now() where id = 'a9a9a9a9-0000-0000-0000-000000000001';
insert into public.consents (kind, version, accepted) values ('analytics', '2026-12-19', true);
insert into public.setup_events (user_id, step) values ('a9a9a9a9-0000-0000-0000-000000000001', 'accessibility');
select pg_temp.check((select count(*) from public.setup_events) = 1, 'rows stored again when on');

-- The consent log stays append-only; unknown kinds are refused; the export has the records.
select pg_temp.expect_denied($$update public.consents set accepted = true where kind = 'analytics'$$, 'consent records cannot be changed');
select pg_temp.expect_denied($$delete from public.consents where kind = 'analytics'$$, 'consent records cannot be deleted');
select pg_temp.expect_denied($$insert into public.consents (kind, version, accepted) values ('tracking', '2026-12-19', true)$$, 'unknown consent kind refused');
select pg_temp.check((select jsonb_array_length(public.export_my_data() -> 'consents')) = 2, 'export includes the switch records');

-- Another user cannot switch A's analytics or see A's records.
select pg_temp.as_user('b9b9b9b9-0000-0000-0000-000000000002');
update public.profiles set analytics_enabled = false where id = 'a9a9a9a9-0000-0000-0000-000000000001';
reset role;
select pg_temp.check((select analytics_enabled from public.profiles where id = 'a9a9a9a9-0000-0000-0000-000000000001') = true, 'other users cannot change the switch');
select pg_temp.as_user('b9b9b9b9-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from public.consents) = 0, 'other users cannot read the records');
reset role;

select 'm9 analytics consent: all checks passed';

rollback;
