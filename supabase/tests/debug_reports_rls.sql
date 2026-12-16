-- RLS tests for public.debug_reports. Run with scripts/test-db.sh.
-- Every check raises an exception on failure, so psql -v ON_ERROR_STOP=1 exits non-zero.
begin;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'owner@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'stranger@example.com');
insert into private.debug_reporters (email) values ('owner@example.com');

create or replace function pg_temp.as_user(uid uuid, email text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'email', email, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $$;

-- 1. Allowlisted owner can insert.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111', 'owner@example.com');
insert into public.debug_reports (app_version, build_profile, logs, screens)
values ('0.1.0', 'preview', '["hello"]', '[]');
reset role;
do $$ begin
  if (select count(*) from public.debug_reports) <> 1 then raise exception 'owner insert failed'; end if;
end $$;

-- 2. Owner cannot read back through the API role (no select policy / grant).
select pg_temp.as_user('11111111-1111-1111-1111-111111111111', 'owner@example.com');
do $$ begin
  perform 1 from public.debug_reports;
  raise exception 'owner could read debug_reports';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 3. Signed-in stranger (not allowlisted) cannot insert.
select pg_temp.as_user('22222222-2222-2222-2222-222222222222', 'stranger@example.com');
do $$ begin
  insert into public.debug_reports (app_version, build_profile) values ('0.1.0', 'preview');
  raise exception 'stranger insert was allowed';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 4. Owner cannot insert a row claiming another user's id.
select pg_temp.as_user('11111111-1111-1111-1111-111111111111', 'owner@example.com');
do $$ begin
  insert into public.debug_reports (user_id, app_version, build_profile)
  values ('22222222-2222-2222-2222-222222222222', '0.1.0', 'preview');
  raise exception 'owner inserted a row for another user';
exception when insufficient_privilege then null;
end $$;

-- 5. Production builds are rejected by the check constraint.
do $$ begin
  insert into public.debug_reports (app_version, build_profile) values ('0.1.0', 'production');
  raise exception 'production build_profile accepted';
exception when check_violation then null;
end $$;
reset role;

-- 6. Anonymous (not signed in) cannot insert or read.
set local role anon;
do $$ begin
  insert into public.debug_reports (app_version, build_profile) values ('0.1.0', 'preview');
  raise exception 'anon insert was allowed';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform 1 from public.debug_reports;
  raise exception 'anon could read';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 7. The allowlist itself is not reachable by API roles.
set local role authenticated;
do $$ begin
  perform 1 from private.debug_reporters;
  raise exception 'authenticated could read the allowlist';
exception when insufficient_privilege then null;
end $$;
reset role;

select 'debug_reports RLS: all 7 checks passed' as result;
rollback;
