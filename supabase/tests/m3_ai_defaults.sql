-- M3 checks: AI_QUOTA is an accepted failure category, unknown categories are refused,
-- only one check constraint guards the column, and the AI remote-config keys exist.
-- Run with scripts/test-db.sh. Each check raises on failure.
begin;

create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', label; end if;
end $$;

insert into auth.users (id, email) values ('cccccccc-0000-0000-0000-000000000003', 'c@example.com');

-- Exactly one check constraint on tasks.failure_category (a rename must not leave the old one behind).
select pg_temp.check((
  select count(*) from pg_constraint c
  join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
  where c.conrelid = 'public.tasks'::regclass and c.contype = 'c' and a.attname = 'failure_category'
) = 1, 'exactly one check constraint on tasks.failure_category');

-- AI_QUOTA accepted (as the table owner; RLS is tested in m1_core_rls.sql).
insert into public.tasks (user_id, status, failure_category) values ('cccccccc-0000-0000-0000-000000000003', 'failed', 'AI_QUOTA');
select pg_temp.check((select count(*) from public.tasks where failure_category = 'AI_QUOTA') = 1, 'AI_QUOTA accepted');

-- Every category the app knows is accepted (keep in step with src/agent/errors.ts).
insert into public.tasks (user_id, status, failure_category)
select 'cccccccc-0000-0000-0000-000000000003', 'failed', c from unnest(array[
  'PERMISSION_MISSING', 'AI_AUTH', 'AI_QUOTA', 'AI_RATE_LIMIT', 'AI_NETWORK', 'STEP_LIMIT', 'TIMEOUT',
  'BLOCKED_APP', 'BLOCKED_ACTION', 'USER_CANCELLED', 'ELEMENT_NOT_FOUND', 'UNKNOWN']) as c;

-- Unknown category refused.
do $$
begin
  insert into public.tasks (user_id, status, failure_category) values ('cccccccc-0000-0000-0000-000000000003', 'failed', 'AI_SOMETHING_ELSE');
  raise exception 'NOT REFUSED: unknown failure category';
exception when check_violation then null;
end $$;

-- Remote config keys for AI-4 / AI-5.
select pg_temp.check((select value->>'gemini' from public.remote_config where key = 'default_models') is not null, 'default_models.gemini seeded');
select pg_temp.check((select jsonb_typeof(value->'gemini') from public.remote_config where key = 'model_options') = 'array', 'model_options seeded');
select pg_temp.check((select value->>'scope' from public.remote_config where key = 'siwc') like '%chatgpt.tokens.use.direct%', 'siwc seeded');
select pg_temp.check((select (value->>'siwc_enabled')::boolean from public.remote_config where key = 'feature_flags') = false, 'siwc_enabled off by default');

select 'm3 ai defaults: all checks passed';
rollback;
