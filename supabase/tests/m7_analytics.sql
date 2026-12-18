-- M7 checks (ANL-1, ANL-2, USE-1, USE-2): the app's upserts work under RLS, users reach only their own
-- rows, the analytics switch drops new rows, opt-out still deletes command text, setup funnel rows,
-- export and cascade delete, the price table seed, and the admin views are owner-only.
-- Run with scripts/test-db.sh. Each check raises on failure.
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
exception when insufficient_privilege then null;
end $$;

create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', label; end if;
end $$;

insert into auth.users (id, email) values
  ('a7a7a7a7-0000-0000-0000-000000000001', 'a7@example.com'),
  ('b7b7b7b7-0000-0000-0000-000000000002', 'b7@example.com');

-- ---- A: the app's own requests (PostgREST upsert = insert … on conflict)
select pg_temp.as_user('a7a7a7a7-0000-0000-0000-000000000001');
-- task started ("running")
insert into public.tasks (id, user_id, started_at, status, steps, input_tokens, output_tokens, provider, model, app_packages, app_version)
values ('7a000000-0000-0000-0000-000000000001', 'a7a7a7a7-0000-0000-0000-000000000001', now() - interval '1 minute', 'running', 0, 0, 0, 'gemini', 'gemini-3.5-flash-lite', '{}', '0.1.0')
on conflict (id) do update set status = excluded.status;
-- task finished (same id, merge)
insert into public.tasks (id, user_id, started_at, finished_at, status, failure_category, steps, duration_ms, input_tokens, output_tokens,
                          provider, model, quick_action, app_packages, app_version, prompt_version, command_text)
values ('7a000000-0000-0000-0000-000000000001', 'a7a7a7a7-0000-0000-0000-000000000001', now() - interval '1 minute', now(), 'failed', 'ELEMENT_NOT_FOUND', 4, 41000, 5200, 120,
        'gemini', 'gemini-3.5-flash-lite', 'youtube_search', '{com.google.android.youtube}', '0.1.0', 'agent-v5', 'play #')
on conflict (id) do update set finished_at = excluded.finished_at, status = excluded.status, failure_category = excluded.failure_category,
  steps = excluded.steps, duration_ms = excluded.duration_ms, input_tokens = excluded.input_tokens, output_tokens = excluded.output_tokens,
  quick_action = excluded.quick_action, app_packages = excluded.app_packages, prompt_version = excluded.prompt_version, command_text = excluded.command_text;
select pg_temp.check((select status from public.tasks where id = '7a000000-0000-0000-0000-000000000001') = 'failed', 'finished row replaced the running row');
select pg_temp.check((select prompt_version from public.tasks where id = '7a000000-0000-0000-0000-000000000001') = 'agent-v5', 'prompt_version stored');
select pg_temp.check((select command_text from public.tasks where id = '7a000000-0000-0000-0000-000000000001') is null, 'command text dropped without opt-in (upsert path)');
-- AI calls (ignore duplicates: a retried batch is harmless)
insert into public.ai_calls (id, task_id, user_id, created_at, provider, model, input_tokens, output_tokens, latency_ms) values
  ('7c000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000001', 'a7a7a7a7-0000-0000-0000-000000000001', now(), 'gemini', 'gemini-3.5-flash-lite', 2600, 60, 900),
  ('7c000000-0000-0000-0000-000000000002', '7a000000-0000-0000-0000-000000000001', 'a7a7a7a7-0000-0000-0000-000000000001', now(), 'gemini', 'gemini-3.5-flash-lite', 2600, 60, 800)
on conflict (id) do nothing;
insert into public.ai_calls (id, task_id, user_id, created_at, provider, model, input_tokens, output_tokens, latency_ms) values
  ('7c000000-0000-0000-0000-000000000001', '7a000000-0000-0000-0000-000000000001', 'a7a7a7a7-0000-0000-0000-000000000001', now(), 'gemini', 'gemini-3.5-flash-lite', 2600, 60, 900)
on conflict (id) do nothing;
select pg_temp.check((select count(*) from public.ai_calls) = 2, 'retried AI-call batch stored once');
-- setup funnel
insert into public.setup_events (user_id, step) values ('a7a7a7a7-0000-0000-0000-000000000001', 'setup_shown'), ('a7a7a7a7-0000-0000-0000-000000000001', 'accessibility')
on conflict (user_id, step) do nothing;
insert into public.setup_events (user_id, step) values ('a7a7a7a7-0000-0000-0000-000000000001', 'accessibility') on conflict (user_id, step) do nothing;
select pg_temp.check((select count(*) from public.setup_events) = 2, 'each setup step stored once per user');
do $$ begin
  insert into public.setup_events (user_id, step) values ('a7a7a7a7-0000-0000-0000-000000000001', 'typed_password');
  raise exception 'NOT REFUSED: unknown setup step';
exception when check_violation then null;
end $$;
-- cross-user attempts
select pg_temp.expect_denied($$insert into public.setup_events (user_id, step) values ('b7b7b7b7-0000-0000-0000-000000000002', 'accessibility')$$, 'A inserting a setup step for B');
select pg_temp.expect_denied($$insert into public.tasks (id, user_id, status) values ('7a000000-0000-0000-0000-0000000000bb', 'b7b7b7b7-0000-0000-0000-000000000002', 'done')$$, 'A inserting a task for B');
select pg_temp.expect_denied($$update public.setup_events set step = 'battery'$$, 'setup events cannot be changed');
select pg_temp.expect_denied($$delete from public.setup_events$$, 'setup events cannot be deleted by the app');
-- export includes the new rows
select pg_temp.check((select jsonb_array_length(public.export_my_data()->'setup_events')) = 2, 'export has setup events');
select pg_temp.check((select jsonb_array_length(public.export_my_data()->'ai_calls')) = 2, 'export has AI calls');
-- the admin views are out of reach
select pg_temp.expect_denied($$select * from admin.daily_active_users$$, 'authenticated reading admin views');
select pg_temp.expect_denied($$select * from admin.setup_funnel$$, 'authenticated reading the setup funnel');

-- ---- Help improve on: scrubbed command text kept; off: deleted even while analytics is off
update public.profiles set share_command_text = true where id = 'a7a7a7a7-0000-0000-0000-000000000001';
insert into public.tasks (id, user_id, status, command_text) values ('7a000000-0000-0000-0000-000000000002', 'a7a7a7a7-0000-0000-0000-000000000001', 'done', 'play # songs');
select pg_temp.check((select command_text from public.tasks where id = '7a000000-0000-0000-0000-000000000002') = 'play # songs', 'command text kept after opt-in');

-- ---- analytics switched off: new rows silently dropped, existing rows untouched
update public.profiles set analytics_enabled = false where id = 'a7a7a7a7-0000-0000-0000-000000000001';
insert into public.tasks (id, user_id, status) values ('7a000000-0000-0000-0000-000000000003', 'a7a7a7a7-0000-0000-0000-000000000001', 'done')
on conflict (id) do update set status = excluded.status;
insert into public.ai_calls (id, task_id, user_id, provider, model, input_tokens, output_tokens, latency_ms)
values ('7c000000-0000-0000-0000-000000000003', '7a000000-0000-0000-0000-000000000001', 'a7a7a7a7-0000-0000-0000-000000000001', 'gemini', 'm', 1, 1, 1);
insert into public.setup_events (user_id, step) values ('a7a7a7a7-0000-0000-0000-000000000001', 'battery');
select pg_temp.check((select count(*) from public.tasks where id = '7a000000-0000-0000-0000-000000000003') = 0, 'analytics off: task row dropped');
select pg_temp.check((select count(*) from public.ai_calls) = 2, 'analytics off: AI-call row dropped');
select pg_temp.check((select count(*) from public.setup_events) = 2, 'analytics off: setup row dropped');
update public.profiles set share_command_text = false where id = 'a7a7a7a7-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.tasks where command_text is not null) = 0, 'opt-out deletes command text even with analytics off');
update public.profiles set analytics_enabled = true where id = 'a7a7a7a7-0000-0000-0000-000000000001';
reset role;

-- ---- B sees nothing of A
select pg_temp.as_user('b7b7b7b7-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from public.setup_events) = 0, 'B sees no setup events of A');
select pg_temp.check((select count(*) from public.ai_calls) = 0, 'B sees no AI calls of A');
select pg_temp.check((select jsonb_array_length(public.export_my_data()->'setup_events')) = 0, 'B export has no setup events');
-- B cannot overwrite A's task through an upsert on A's id
do $$ begin
  insert into public.tasks (id, user_id, status) values ('7a000000-0000-0000-0000-000000000001', 'b7b7b7b7-0000-0000-0000-000000000002', 'done')
  on conflict (id) do update set status = excluded.status;
exception when insufficient_privilege or unique_violation then null;
end $$;
reset role;
select pg_temp.check((select status from public.tasks where id = '7a000000-0000-0000-0000-000000000001') = 'failed', 'B upsert did not change A task');

-- ---- anon
set local role anon;
select pg_temp.expect_denied($$select 1 from public.setup_events$$, 'anon reading setup events');
select pg_temp.expect_denied($$insert into public.setup_events (user_id, step) values ('a7a7a7a7-0000-0000-0000-000000000001', 'battery')$$, 'anon writing setup events');
select pg_temp.expect_denied($$select * from admin.tasks_per_user$$, 'anon reading admin views');
reset role;

-- ---- admin views work for the owner (dashboard SQL editor runs as postgres)
select pg_temp.check((select active_users from admin.daily_active_users where day = (now() at time zone 'utc')::date) = 1, 'DAU counts A');
select pg_temp.check((select tasks_all_time from admin.tasks_per_user where user_id = 'a7a7a7a7-0000-0000-0000-000000000001') = 2, 'tasks per user');
select pg_temp.check((select success_pct from admin.success_rate_daily where day = (now() at time zone 'utc')::date) = 50.0, 'success rate 1 of 2');
select pg_temp.check((select input_tokens from admin.tokens_daily where provider = 'gemini') = 5200, 'tokens per day from AI calls');
select pg_temp.check((select top_reason from admin.top_failing_apps_30d where app_package = 'com.google.android.youtube') = 'ELEMENT_NOT_FOUND', 'top failing app with reason');
select pg_temp.check((select tasks from admin.failure_categories_30d where failure_category = 'ELEMENT_NOT_FOUND') = 1, 'failure categories');
select pg_temp.check((select tasks from admin.quick_actions_30d where quick_action = 'youtube_search') = 1, 'quick actions');
select pg_temp.check((select users from admin.setup_funnel where step = 'signed_up') = 2, 'funnel: signed up');
select pg_temp.check((select users from admin.setup_funnel where step = 'accessibility') = 1, 'funnel: accessibility');
select pg_temp.check((select users from admin.setup_funnel where step = 'first_task') = 1, 'funnel: first task');
select pg_temp.check((select change_from_previous from admin.setup_funnel where step = 'first_success') = 0, 'funnel: drop from first task to first success');
select pg_temp.check(not exists (
  select 1 from information_schema.columns where table_schema = 'admin' and column_name = 'command_text'
), 'admin views never show command text');
select pg_temp.check(not has_schema_privilege('authenticated', 'admin', 'usage') and not has_schema_privilege('anon', 'admin', 'usage'), 'admin schema closed to app roles');

-- ---- USE-2 price table seeded, RLS everywhere, cascade
select pg_temp.check((select (value->'providers'->'gemini'->'default'->>'input')::numeric from public.remote_config where key = 'price_table') = 0.1, 'price table seeded');
select pg_temp.check((select (value->'providers'->'chatgpt'->>'included_in_plan')::boolean from public.remote_config where key = 'price_table'), 'ChatGPT plan has no per-token price');
select pg_temp.check((select (value->>'verified')::boolean = false and value->>'note' like 'Rough estimates%' from public.remote_config where key = 'price_table'), 'price table labelled as unverified estimates');
select pg_temp.check(not exists (
  select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
), 'RLS enabled on every public table');
delete from auth.users where id = 'a7a7a7a7-0000-0000-0000-000000000001';
select pg_temp.check((select count(*) from public.setup_events) = 0, 'setup events deleted with the account');
select pg_temp.check((select count(*) from public.ai_calls) = 0, 'AI calls deleted with the account');
select pg_temp.check((select count(*) from public.tasks) = 0, 'tasks deleted with the account');

select 'm7 analytics: all checks passed';
rollback;
