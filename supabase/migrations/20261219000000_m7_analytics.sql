-- M7 (usage & analytics): ANL-1 task events, USE-1 AI calls, ANL-2 setup funnel, USE-2 price table.
--
-- Rules (PRD §5.7, CLAUDE.md, OSS-5/7):
--  * Still no screen contents, keys, recipient names, messages, codes or money amounts: the app sends
--    only counts, names of providers / models / quick actions and Android package names.
--  * RLS on every table; users insert / read only their own rows. Account deletion cascades.
--  * profiles.analytics_enabled = false → the server silently drops new analytics rows (backstop for
--    the app, which already stops sending). Command text stays opt-in only (M1 trigger).

-- ---------------------------------------------------------------- tasks: prompt version + indexes
alter table public.tasks add column if not exists prompt_version text check (char_length(prompt_version) <= 60);
create index if not exists tasks_started_idx on public.tasks (started_at);
create index if not exists ai_calls_user_created_idx on public.ai_calls (user_id, created_at);
create index if not exists ai_calls_created_idx on public.ai_calls (created_at);

-- ---------------------------------------------------------------- setup_events (ANL-2 funnel, ONB-2 steps)
-- One row per user and step, the first time the step was reached on any of their phones.
create table public.setup_events (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  step text not null check (step in (
    'setup_shown', 'restricted_settings', 'accessibility', 'microphone', 'notifications', 'battery',
    'setup_finished', 'ai_connected')),
  created_at timestamptz not null default now(),
  primary key (user_id, step)
);
alter table public.setup_events enable row level security;
alter table public.setup_events force row level security;
revoke all on public.setup_events from public, anon, authenticated;
grant select, insert on public.setup_events to authenticated;
create policy setup_events_select_own on public.setup_events for select to authenticated using (user_id = (select auth.uid()));
create policy setup_events_insert_own on public.setup_events for insert to authenticated with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- analytics switch (backstop)
-- BEFORE trigger returning NULL = the row is skipped without an error (the app's queue then forgets it).
create or replace function private.skip_if_analytics_off()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((select p.analytics_enabled from public.profiles p where p.id = new.user_id), true) then
    return null;
  end if;
  return new;
end $$;
revoke all on function private.skip_if_analytics_off() from public;
-- INSERT only (an upsert runs it too): updates must keep working, e.g. the M1 opt-out trigger that
-- deletes stored command text.
create trigger tasks_analytics_off before insert on public.tasks
  for each row execute function private.skip_if_analytics_off();
create trigger ai_calls_analytics_off before insert on public.ai_calls
  for each row execute function private.skip_if_analytics_off();
create trigger setup_events_analytics_off before insert on public.setup_events
  for each row execute function private.skip_if_analytics_off();

-- ---------------------------------------------------------------- price table (USE-2)
-- Rough list prices of the AI providers (USD per 1 million tokens), only for the My usage screen's
-- estimate of what the user's OWN AI provider may charge them. Not app pricing: the app is free.
-- The app ships the same defaults (src/usage/prices.ts). Owner: check against the providers' pricing
-- pages and update here (QUESTIONS 21). Marked "verified": false until then.
update public.remote_config
set value = '{"currency": "USD", "unit": "per_million_tokens", "verified": false,
              "note": "Rough estimates, not verified against the providers'' price pages (QUESTIONS 21).",
              "providers": {"gemini": {"default": {"input": 0.1, "output": 0.4}},
                            "openai": {"default": {"input": 0.25, "output": 2}},
                            "anthropic": {"default": {"input": 1, "output": 5}},
                            "chatgpt": {"included_in_plan": true}}}',
    version = version + 1,
    updated_at = now(),
    description = 'Rough AI provider token prices for the My usage cost ESTIMATE (USE-2) of what the user''s own AI provider may charge. Not app pricing.'
where key = 'price_table';

-- ---------------------------------------------------------------- export (PRIV-2) now lists setup steps
create or replace function public.export_my_data()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'exported_at', now(),
    'user_id', auth.uid(),
    'account', jsonb_build_object(
      'email', auth.jwt() ->> 'email',
      'sign_in_method', auth.jwt() -> 'app_metadata' ->> 'provider',
      'sign_in_methods', coalesce(auth.jwt() -> 'app_metadata' -> 'providers', '[]'::jsonb),
      'name', coalesce(auth.jwt() -> 'user_metadata' ->> 'full_name', auth.jwt() -> 'user_metadata' ->> 'name'),
      'picture_url', coalesce(auth.jwt() -> 'user_metadata' ->> 'avatar_url', auth.jwt() -> 'user_metadata' ->> 'picture')
    ),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = auth.uid()),
    'devices', coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at) from public.devices d where d.user_id = auth.uid()), '[]'::jsonb),
    'consents', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.consents c where c.user_id = auth.uid()), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(t) order by t.started_at) from public.tasks t where t.user_id = auth.uid()), '[]'::jsonb),
    'ai_calls', coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at) from public.ai_calls a where a.user_id = auth.uid()), '[]'::jsonb),
    'setup_events', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at) from public.setup_events s where s.user_id = auth.uid()), '[]'::jsonb)
  );
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
