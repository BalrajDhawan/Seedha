-- Debug reports from dev / preview builds (M0). Used to debug phone problems remotely.
--
-- Who can write: only signed-in users whose verified email is on the private
-- allowlist `private.debug_reporters` (the owner adds his own email by hand).
-- Who can read: nobody through the public API. The owner reads rows in the
-- Supabase dashboard (or with the service role). There is no select policy.
--
-- What is stored: app log lines (already redacted on the device; never API keys)
-- and the last 20 compact screen trees the agent read (password-field text is never
-- captured). This table exists for the owner's own debug sessions only; release
-- builds cannot reach the Debug screen.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.debug_reporters (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
comment on table private.debug_reporters is
  'Emails allowed to upload debug reports. Insert your own email (lowercase) by hand.';

-- security definer so the insert policy can consult the private allowlist
-- without granting anyone access to it.
create or replace function private.is_debug_reporter()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.debug_reporters r
    where r.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function private.is_debug_reporter() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_debug_reporter() to authenticated;

create table public.debug_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  app_version text not null check (char_length(app_version) <= 50),
  build_profile text not null check (build_profile in ('development', 'preview')),
  device jsonb not null default '{}'::jsonb,
  logs jsonb not null default '[]'::jsonb check (jsonb_typeof(logs) = 'array'),
  screens jsonb not null default '[]'::jsonb check (jsonb_typeof(screens) = 'array'),
  agt9 jsonb,
  note text check (char_length(note) <= 2000),
  -- Keep one report under ~3 MB so a buggy client cannot fill the database.
  constraint debug_reports_size check (pg_column_size(logs) + pg_column_size(screens) < 3000000)
);
comment on table public.debug_reports is
  'Debug uploads from dev/preview builds. Insert-only for allowlisted users; no API reads.';

create index debug_reports_user_created_idx on public.debug_reports (user_id, created_at desc);

alter table public.debug_reports enable row level security;
alter table public.debug_reports force row level security;

revoke all on public.debug_reports from public, anon, authenticated;
grant insert on public.debug_reports to authenticated;

create policy debug_reports_insert_allowlisted
  on public.debug_reports
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_debug_reporter())
  );
