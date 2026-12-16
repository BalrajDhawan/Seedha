/**
 * Built-in remote config: used before the first fetch, offline, and whenever a server
 * value is missing or malformed. Keep in step with the seed rows in
 * supabase/migrations/20261217000000_m1_core.sql.
 */
export type RemoteConfig = {
  limits: { max_steps: number; max_duration_ms: number };
  default_models: Record<string, string>;
  kill_switches: { agent_disabled: boolean; quick_actions_disabled: string[]; app_targets_disabled: string[] };
  blocked_apps: string[];
  payment_apps: string[];
  feature_flags: Record<string, boolean>;
  /** AI token prices for the usage screen's cost ESTIMATE (USE-2). Not app pricing. */
  price_table: Record<string, unknown>;
  min_native_version: number;
  recommended_native_version: number;
  system_prompt_version: string;
};

export const REMOTE_CONFIG_DEFAULTS: RemoteConfig = {
  limits: { max_steps: 25, max_duration_ms: 180_000 },
  default_models: {},
  kill_switches: { agent_disabled: false, quick_actions_disabled: [], app_targets_disabled: [] },
  blocked_apps: [],
  payment_apps: [],
  feature_flags: { siwc_enabled: false },
  price_table: {},
  min_native_version: 1,
  recommended_native_version: 1,
  system_prompt_version: 'm0-placeholder',
};
