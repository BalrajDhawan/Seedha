-- M3 (AI connection): default models per provider (AI-4), the model picker lists, the
-- "Continue with ChatGPT" endpoints (AI-5, still off by feature flag), and the new
-- AI_QUOTA failure category (no credit / billing on the user's AI account, AI-3).
-- The app ships the same values in src/config/remoteConfigDefaults.ts for offline use.

update public.remote_config
set value = '{"gemini": "gemini-3.5-flash-lite", "openai": "gpt-5.6-luna", "anthropic": "claude-haiku-5-5", "chatgpt": "gpt-6.1-sol"}',
    version = version + 1,
    updated_at = now(),
    description = 'Default model per provider (AI-4): fast, cheap, good at tool use'
where key = 'default_models';

insert into public.remote_config (key, value, description) values
  ('model_options',
   '{"gemini": ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-latest", "gemini-2.5-flash"],
     "openai": ["gpt-5.6-luna", "gpt-5.6-terra", "gpt-5-mini"],
     "anthropic": ["claude-haiku-5-5", "claude-sonnet-5-5"],
     "chatgpt": ["gpt-6.1-sol", "gpt-6-luna"]}',
   'Models offered in the AI model picker per provider (AI-4)'),
  ('siwc',
   '{"authorize_url": "https://auth.openai.com/api/accounts/authorize",
     "token_url": "https://auth.openai.com/api/accounts/oauth/token",
     "api_base_url": "https://api.openai.com/v1",
     "redirect_port": 1455,
     "redirect_path": "/auth/callback",
     "scope": "openid profile email offline_access chatgpt.tokens.use.direct",
     "resource": "https://api.openai.com/v1"}',
   'Continue with ChatGPT (AI-5) endpoints; the app accepts only OpenAI hosts. Feature flag siwc_enabled')
on conflict (key) do nothing;

alter table public.tasks drop constraint if exists tasks_failure_category_check;
alter table public.tasks add constraint tasks_failure_category_check check (failure_category in (
  'PERMISSION_MISSING', 'AI_AUTH', 'AI_QUOTA', 'AI_RATE_LIMIT', 'AI_NETWORK', 'STEP_LIMIT', 'TIMEOUT',
  'BLOCKED_APP', 'BLOCKED_ACTION', 'USER_CANCELLED', 'ELEMENT_NOT_FOUND', 'UNKNOWN'));
