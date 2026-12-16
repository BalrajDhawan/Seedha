-- M1 core tables: profiles, devices, consents, tasks, ai_calls, remote_config, app_versions.
--
-- Rules (CLAUDE.md, PRD §5.7 / §10, OSS-5):
--  * Row Level Security on EVERY table. Users only ever see their own rows (auth.uid()).
--  * No screen contents and no AI keys are ever stored here.
--  * Command text (tasks.command_text) is stored ONLY if the user opted in
--    (profiles.share_command_text). A trigger enforces it, whatever the client sends.
--  * Deleting the auth user deletes everything (ON DELETE CASCADE) — PRIV-1.
--  * remote_config and app_versions are public read-only; only the service role writes.

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  display_name text check (char_length(display_name) <= 100),
  -- "Help improve": upload command text with task analytics (ANL-1). Off unless the user opts in.
  share_command_text boolean not null default false,
  -- One switch to turn anonymous usage analytics off (OSS-7, used from M7).
  analytics_enabled boolean not null default true
);
alter table public.profiles enable row level security;
alter table public.profiles force row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, update (display_name, share_command_text, analytics_enabled, updated_at) on public.profiles to authenticated;
create policy profiles_select_own on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Every new auth user gets a profile row.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
revoke all on function private.handle_new_user() from public;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------- devices
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Random id created by the app on first launch (NOT a hardware id).
  install_id text not null check (char_length(install_id) between 8 and 64),
  platform text not null check (platform in ('android', 'web')),
  os_version text check (char_length(os_version) <= 40),
  model text check (char_length(model) <= 100),
  manufacturer text check (char_length(manufacturer) <= 100),
  app_version text check (char_length(app_version) <= 50),
  native_build integer,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, install_id)
);
alter table public.devices enable row level security;
alter table public.devices force row level security;
revoke all on public.devices from public, anon, authenticated;
grant select, insert, update, delete on public.devices to authenticated;
create policy devices_own on public.devices for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- consents (ONB-3)
-- Append-only log: accepting or withdrawing is a new row. No updates, no deletes.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('agent_data', 'command_text')),
  version text not null check (char_length(version) between 1 and 40),
  accepted boolean not null,
  created_at timestamptz not null default now()
);
create index consents_user_kind_idx on public.consents (user_id, kind, created_at desc);
alter table public.consents enable row level security;
alter table public.consents force row level security;
revoke all on public.consents from public, anon, authenticated;
grant select, insert on public.consents to authenticated;
create policy consents_select_own on public.consents for select to authenticated using (user_id = (select auth.uid()));
create policy consents_insert_own on public.consents for insert to authenticated with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- tasks (filled from M4/M7)
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  device_id uuid references public.devices (id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'done', 'failed', 'cancelled', 'needs_user')),
  failure_category text check (failure_category in (
    'PERMISSION_MISSING', 'AI_AUTH', 'AI_RATE_LIMIT', 'AI_NETWORK', 'STEP_LIMIT', 'TIMEOUT',
    'BLOCKED_APP', 'BLOCKED_ACTION', 'USER_CANCELLED', 'ELEMENT_NOT_FOUND', 'UNKNOWN')),
  steps integer not null default 0 check (steps >= 0),
  duration_ms integer check (duration_ms >= 0),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  provider text check (char_length(provider) <= 40),
  model text check (char_length(model) <= 100),
  quick_action text check (char_length(quick_action) <= 60),
  app_packages text[] not null default '{}' check (cardinality(app_packages) <= 20),
  app_version text check (char_length(app_version) <= 50),
  -- Only kept when the user opted in; see trigger below.
  command_text text check (char_length(command_text) <= 1000)
);
create index tasks_user_started_idx on public.tasks (user_id, started_at desc);
alter table public.tasks enable row level security;
alter table public.tasks force row level security;
revoke all on public.tasks from public, anon, authenticated;
grant select, insert, update on public.tasks to authenticated;
create policy tasks_own on public.tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Drop command text unless the owner of the row opted in. Runs for every insert/update,
-- so a buggy or modified client cannot store command text without consent.
create or replace function private.strip_command_text()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.command_text is not null and not coalesce(
       (select p.share_command_text from public.profiles p where p.id = new.user_id), false) then
    new.command_text := null;
  end if;
  return new;
end $$;
revoke all on function private.strip_command_text() from public;
create trigger tasks_strip_command_text before insert or update on public.tasks
  for each row execute function private.strip_command_text();

-- ---------------------------------------------------------------- ai_calls (USE-1, from M7)
create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  provider text not null check (char_length(provider) <= 40),
  model text not null check (char_length(model) <= 100),
  input_tokens integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  latency_ms integer not null check (latency_ms >= 0)
);
create index ai_calls_task_idx on public.ai_calls (task_id);
alter table public.ai_calls enable row level security;
alter table public.ai_calls force row level security;
revoke all on public.ai_calls from public, anon, authenticated;
grant select, insert on public.ai_calls to authenticated;
create policy ai_calls_select_own on public.ai_calls for select to authenticated using (user_id = (select auth.uid()));
-- The task must belong to the same user.
create policy ai_calls_insert_own on public.ai_calls for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid()))
);

-- ---------------------------------------------------------------- remote_config
create table public.remote_config (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{0,62}$'),
  value jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  description text
);
alter table public.remote_config enable row level security;
alter table public.remote_config force row level security;
revoke all on public.remote_config from public, anon, authenticated;
grant select on public.remote_config to anon, authenticated;
create policy remote_config_public_read on public.remote_config for select to anon, authenticated using (true);

-- Defaults. The app ships the same values (src/config/remoteConfigDefaults.ts) for offline use.
insert into public.remote_config (key, value, description) values
  ('limits', '{"max_steps": 25, "max_duration_ms": 180000}', 'Agent step and time limits (AGT-2)'),
  ('default_models', '{}', 'Default model per provider (AI-4). Filled in M3.'),
  ('kill_switches', '{"agent_disabled": false, "quick_actions_disabled": [], "app_targets_disabled": []}', 'Remote kill switch (SAFE-5)'),
  ('blocked_apps', '[]', 'Apps the agent must never operate (SAFE-4). Filled in M5.'),
  ('payment_apps', '[]', 'Payment / UPI / banking apps: open only, then stop (SAFE-3). Filled in M5.'),
  ('feature_flags', '{"siwc_enabled": false}', 'Feature flags (AI-5 "Continue with ChatGPT" off until proven)'),
  ('price_table', '{}', 'AI provider token prices for the cost ESTIMATE on the usage screen (USE-2). Not app pricing.'),
  ('min_native_version', '1', 'Builds below this native build number must update (UPD-2)'),
  ('recommended_native_version', '1', 'Builds below this see an "update available" banner (UPD-2)'),
  ('system_prompt_version', '"m0-placeholder"', 'Agent system prompt version (M4)');

-- ---------------------------------------------------------------- app_versions
create table public.app_versions (
  id uuid primary key default gen_random_uuid(),
  platform text not null default 'android' check (platform in ('android')),
  version text not null check (char_length(version) <= 50),
  native_build integer not null check (native_build > 0),
  channel text not null default 'production' check (channel in ('beta', 'production')),
  released_at timestamptz not null default now(),
  download_url text check (download_url ~ '^https://'),
  apk_sha256 text check (apk_sha256 ~ '^[0-9a-f]{64}$'),
  notes text check (char_length(notes) <= 2000),
  unique (platform, native_build, channel)
);
alter table public.app_versions enable row level security;
alter table public.app_versions force row level security;
revoke all on public.app_versions from public, anon, authenticated;
grant select on public.app_versions to anon, authenticated;
create policy app_versions_public_read on public.app_versions for select to anon, authenticated using (true);

-- ---------------------------------------------------------------- export (PRIV-2)
-- Everything stored about the calling user, as one JSON document. security invoker:
-- RLS still applies, so it can only ever return the caller's own rows.
create or replace function public.export_my_data()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'user_id', auth.uid(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'devices', coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at) from public.devices d where d.user_id = auth.uid()), '[]'::jsonb),
    'consents', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.consents c where c.user_id = auth.uid()), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) order by t.started_at) from public.tasks t where t.user_id = auth.uid()), '[]'::jsonb),
    'ai_calls', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at) from public.ai_calls a where a.user_id = auth.uid()), '[]'::jsonb)
  );
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
