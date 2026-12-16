-- RLS + behaviour tests for the M1 tables. Run with scripts/test-db.sh.
-- Each check raises on failure (psql ON_ERROR_STOP=1 makes the script exit non-zero).
begin;

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', uid, 'role', 'authenticated',
    'email', case when uid::text like 'aaaa%' then 'a@example.com' else 'b@example.com' end,
    'app_metadata', json_build_object('provider', 'email', 'providers', json_build_array('email', 'google')),
    'user_metadata', json_build_object('full_name', 'Test Person', 'avatar_url', 'https://example.com/p.png')
  )::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function pg_temp.expect_denied(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'NOT DENIED: %', label;
exception when insufficient_privilege then null;
end $$;

create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', label; end if;
end $$;

-- Users A and B. The trigger must create their profiles.
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@example.com');
select pg_temp.check((select count(*) from public.profiles) = 2, 'profiles created by trigger');
select pg_temp.check((select bool_and(not share_command_text) from public.profiles), 'command text opt-in defaults to off');

-- ---- A writes own rows
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into public.devices (id, install_id, platform, model) values ('d0000000-0000-0000-0000-00000000000a', 'install-a-123', 'android', 'Pixel 8');
insert into public.consents (kind, version, accepted) values ('agent_data', '2026-12-17', true);
insert into public.tasks (id, device_id, status, command_text) values ('70000000-0000-0000-0000-00000000000a', 'd0000000-0000-0000-0000-00000000000a', 'done', 'WhatsApp Mom I will be late');
insert into public.ai_calls (task_id, provider, model, input_tokens, output_tokens, latency_ms) values ('70000000-0000-0000-0000-00000000000a', 'gemini', 'm', 100, 10, 500);
select pg_temp.check((select command_text from public.tasks where id = '70000000-0000-0000-0000-00000000000a') is null, 'command text dropped without opt-in');
update public.profiles set share_command_text = true where id = 'aaaaaaaa-0000-0000-0000-000000000001';
insert into public.tasks (id, status, command_text) values ('70000000-0000-0000-0000-00000000000b', 'done', 'Play meditation');
select pg_temp.check((select command_text from public.tasks where id = '70000000-0000-0000-0000-00000000000b') = 'Play meditation', 'command text kept after opt-in');
select pg_temp.check((select count(*) from public.profiles) = 1, 'A sees only own profile');
select pg_temp.expect_denied($$insert into public.devices (user_id, install_id, platform) values ('bbbbbbbb-0000-0000-0000-000000000002', 'spoofed-123', 'android')$$, 'A inserting a device for B');
select pg_temp.expect_denied($$update public.consents set accepted = false$$, 'consents are append-only (update)');
select pg_temp.expect_denied($$delete from public.consents$$, 'consents are append-only (delete)');
select pg_temp.expect_denied($$update public.profiles set id = 'bbbbbbbb-0000-0000-0000-000000000002'$$, 'profile id cannot change');
select pg_temp.expect_denied($$insert into public.remote_config (key, value) values ('evil', '1')$$, 'users cannot write remote_config');
select pg_temp.expect_denied($$update public.remote_config set value = '{"agent_disabled": true}' where key = 'kill_switches'$$, 'users cannot change the kill switch');
select pg_temp.expect_denied($$insert into public.app_versions (version, native_build) values ('9', 9)$$, 'users cannot write app_versions');
select pg_temp.check((select count(*) from public.remote_config) >= 10, 'remote_config readable when signed in');
select pg_temp.check((select (value->>'max_steps')::int from public.remote_config where key = 'limits') = 25, 'default step limit seeded');
-- export_my_data returns A's rows only
select pg_temp.check((select jsonb_array_length(public.export_my_data()->'tasks')) = 2, 'export has A tasks');
select pg_temp.check((select jsonb_array_length(public.export_my_data()->'ai_calls')) = 1, 'export has A ai_calls');
select pg_temp.check((select public.export_my_data()->'profile'->>'id') = 'aaaaaaaa-0000-0000-0000-000000000001', 'export profile is A');
select pg_temp.check((select public.export_my_data()->'account'->>'email') = 'a@example.com', 'export includes email');
select pg_temp.check((select public.export_my_data()->'account'->>'sign_in_method') = 'email', 'export includes sign-in method');
select pg_temp.check((select public.export_my_data()->'account'->'sign_in_methods') = '["email", "google"]'::jsonb, 'export includes all sign-in methods');
select pg_temp.check((select public.export_my_data()->'account'->>'name') = 'Test Person', 'export includes name shared by Google');
select pg_temp.check((select public.export_my_data()->'account'->>'picture_url') = 'https://example.com/p.png', 'export includes picture shared by Google');
-- extra cross-user attempts
select pg_temp.expect_denied($$insert into public.consents (user_id, kind, version, accepted) values ('bbbbbbbb-0000-0000-0000-000000000002', 'agent_data', 'x', true)$$, 'A inserting a consent for B');
update public.profiles set display_name = 'hacked by A' where id = 'bbbbbbbb-0000-0000-0000-000000000002';
-- opting out deletes stored command text (privacy policy: "until you switch it off")
update public.profiles set share_command_text = false where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.tasks where command_text is not null) = 0, 'opt-out deleted stored command text');
reset role;
select pg_temp.check((select display_name from public.profiles where id = 'bbbbbbbb-0000-0000-0000-000000000002') is null, 'A could not update B profile');

-- ---- B cannot see or touch A's rows
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from public.devices) = 0, 'B sees no devices of A');
select pg_temp.check((select count(*) from public.consents) = 0, 'B sees no consents of A');
select pg_temp.check((select count(*) from public.tasks) = 0, 'B sees no tasks of A');
select pg_temp.check((select count(*) from public.ai_calls) = 0, 'B sees no ai_calls of A');
update public.tasks set status = 'failed';
delete from public.devices;
select pg_temp.expect_denied($$insert into public.ai_calls (task_id, provider, model, input_tokens, output_tokens, latency_ms) values ('70000000-0000-0000-0000-00000000000a', 'x', 'y', 1, 1, 1)$$, 'B attaching an ai_call to A task');
select pg_temp.check((select jsonb_array_length(public.export_my_data()->'tasks')) = 0, 'B export is empty');
reset role;
select pg_temp.check((select count(*) from public.tasks where status = 'done') = 2, 'B update did not touch A tasks');
select pg_temp.check((select count(*) from public.devices) = 1, 'B delete did not touch A devices');

-- ---- anon: public config only
set local role anon;
select pg_temp.check((select count(*) from public.remote_config) >= 10, 'anon can read remote_config');
select pg_temp.check((select count(*) from public.app_versions) = 0, 'anon can read app_versions (empty)');
select pg_temp.expect_denied($$select 1 from public.profiles$$, 'anon reading profiles');
select pg_temp.expect_denied($$select 1 from public.tasks$$, 'anon reading tasks');
select pg_temp.expect_denied($$select 1 from public.devices$$, 'anon reading devices');
select pg_temp.expect_denied($$select 1 from public.consents$$, 'anon reading consents');
select pg_temp.expect_denied($$select 1 from public.ai_calls$$, 'anon reading ai_calls');
select pg_temp.expect_denied($$select public.export_my_data()$$, 'anon export');
reset role;

-- ---- every public table has RLS enabled
select pg_temp.check(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
), 'RLS enabled on every public table');

-- ---- PRIV-1: deleting the auth user removes all of their rows
delete from auth.users where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001') = 0, 'profile deleted');
select pg_temp.check((select count(*) from public.devices) = 0, 'devices deleted');
select pg_temp.check((select count(*) from public.consents) = 0, 'consents deleted');
select pg_temp.check((select count(*) from public.tasks) = 0, 'tasks deleted');
select pg_temp.check((select count(*) from public.ai_calls) = 0, 'ai_calls deleted');
select pg_temp.check((select count(*) from public.profiles) = 1, 'B profile untouched');

select 'm1 core RLS: all checks passed' as result;
rollback;
