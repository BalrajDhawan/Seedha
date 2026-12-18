import { DEFAULT_PRICE_TABLE, type PriceTable } from '../usage/prices';

/**
 * Built-in remote config: used before the first fetch, offline, and whenever a server
 * value is missing or malformed. Keep in step with the seed rows in
 * supabase/migrations/20261217000000_m1_core.sql.
 */
export type RemoteConfig = {
  limits: { max_steps: number; max_duration_ms: number };
  /** Default model per provider (AI-4): fast, cheap, good at tool use. */
  default_models: Record<string, string>;
  /** Models offered in the picker per provider (AI-4). Users may also type another model id. */
  model_options: Record<string, string[]>;
  /** "Continue with ChatGPT" (AI-5) endpoints. Validated: only OpenAI hosts are accepted. */
  siwc: SiwcConfig;
  kill_switches: { agent_disabled: boolean; quick_actions_disabled: string[]; app_targets_disabled: string[] };
  blocked_apps: string[];
  payment_apps: string[];
  feature_flags: Record<string, boolean>;
  /**
   * AI provider token prices for the My usage screen's rough ESTIMATE of what the user's own AI provider
   * may charge them (USE-2). Not app pricing: the app never charges anything. Validated in src/usage/prices.ts.
   */
  price_table: PriceTable;
  /** UPD-2: installed native build numbers (Android versionCode) below this see the blocking "Update needed" screen. */
  min_native_version: number;
  /** UPD-2: installed native build numbers below this see a dismissible "update available" banner. */
  recommended_native_version: number;
  /**
   * UPD-2: where "Download the update" goes (https only, validated). Null = the built-in official releases page
   * (`brand.releasesUrl`).
   */
  update_download_url: string | null;
  /**
   * UPD-1: how an over-the-air update is marked "critical" (applied right away, with a short notice, once no
   * task is running). Per channel, an ISO time: an update published at or after it is critical for phones whose
   * running bundle is older than it. Null = no critical update on that channel. See DECISIONS (M8).
   */
  critical_updates: CriticalUpdates;
  system_prompt_version: string;
};

export type CriticalUpdates = { beta: string | null; production: string | null };

export type SiwcConfig = {
  authorize_url: string;
  token_url: string;
  api_base_url: string;
  redirect_port: number;
  redirect_path: string;
  scope: string;
  resource: string;
};

export const REMOTE_CONFIG_DEFAULTS: RemoteConfig = {
  limits: { max_steps: 25, max_duration_ms: 180_000 },
  default_models: {
    // Owner decision (QUESTIONS 7): flash-lite — faster, fewer "busy" answers on the free tier.
    gemini: 'gemini-3.5-flash-lite',
    openai: 'gpt-5.6-luna',
    anthropic: 'claude-haiku-5-5',
    chatgpt: 'gpt-6.1-sol',
  },
  model_options: {
    gemini: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash'],
    openai: ['gpt-5.6-luna', 'gpt-5.6-terra', 'gpt-5-mini'],
    anthropic: ['claude-haiku-5-5', 'claude-sonnet-5-5'],
    chatgpt: ['gpt-6.1-sol', 'gpt-6-luna'],
  },
  // ASSUMPTIONS (docs/QUESTIONS.md 6): taken from OpenAI's open-source "Sign in with
  // ChatGPT" guide as summarised by third parties; developers.openai.com was not reachable
  // from the build sandbox. Kept in remote config so they can be corrected without an update.
  siwc: {
    authorize_url: 'https://auth.openai.com/api/accounts/authorize',
    token_url: 'https://auth.openai.com/api/accounts/oauth/token',
    api_base_url: 'https://api.openai.com/v1',
    redirect_port: 1455,
    redirect_path: '/auth/callback',
    scope: 'openid profile email offline_access chatgpt.tokens.use.direct',
    resource: 'https://api.openai.com/v1',
  },
  kill_switches: { agent_disabled: false, quick_actions_disabled: [], app_targets_disabled: [] },
  blocked_apps: [],
  payment_apps: [],
  // focus_allow_open_feed_apps: owner decision QUESTIONS 9 — off: a bare "Open YouTube" is refused.
  feature_flags: { siwc_enabled: false, focus_allow_open_feed_apps: false },
  price_table: DEFAULT_PRICE_TABLE,
  min_native_version: 1,
  recommended_native_version: 1,
  update_download_url: null,
  critical_updates: { beta: null, production: null },
  system_prompt_version: 'm0-placeholder',
};
