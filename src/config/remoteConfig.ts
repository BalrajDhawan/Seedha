import { brand } from '../brand';
import { sanitizePriceTable } from '../usage/prices';
import { REMOTE_CONFIG_DEFAULTS, type RemoteConfig, type SiwcConfig } from './remoteConfigDefaults';

/**
 * Remote config client: fetched at launch and every 15 minutes, cached on the device,
 * validated value by value (a bad server value falls back to the built-in default, so
 * a typo can never switch safety limits off).
 */
export const REFRESH_INTERVAL_MS = 15 * 60 * 1000;
export const CACHE_KEY = 'remote_config.v1';

export type ConfigSource = 'default' | 'cache' | 'network';

export type ConfigState = {
  config: RemoteConfig;
  source: ConfigSource;
  version: number;
  etag: string | null;
  fetchedAt: number | null;
};

export type FetchResult =
  | { status: 200; payload: { version: number; etag: string; config: Record<string, unknown> } }
  | { status: 304 };

export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Validates every key against the defaults' shape. Unknown keys are ignored. */
export function sanitizeConfig(raw: Record<string, unknown>): RemoteConfig {
  const d = REMOTE_CONFIG_DEFAULTS;
  const out: RemoteConfig = structuredCloneSafe(d);

  const limits = raw.limits;
  if (isObj(limits)) {
    // Clamped so remote config can tighten or relax limits, but never remove them.
    if (isNum(limits.max_steps)) out.limits.max_steps = clamp(Math.round(limits.max_steps), 1, 100);
    if (isNum(limits.max_duration_ms)) out.limits.max_duration_ms = clamp(limits.max_duration_ms, 10_000, 15 * 60_000);
  }
  if (isObj(raw.default_models)) {
    out.default_models = Object.fromEntries(
      Object.entries(raw.default_models).filter((e): e is [string, string] => typeof e[1] === 'string' && MODEL_ID.test(e[1])),
    );
    // Keep built-in defaults for providers the server does not mention.
    out.default_models = { ...d.default_models, ...out.default_models };
  }
  if (isObj(raw.model_options)) {
    for (const [k, v] of Object.entries(raw.model_options)) {
      if (isStrArr(v)) out.model_options[k] = v.filter((m) => MODEL_ID.test(m)).slice(0, 20);
    }
  }
  if (isObj(raw.siwc)) out.siwc = sanitizeSiwc(raw.siwc, out.siwc);
  const ks = raw.kill_switches;
  if (isObj(ks)) {
    if (typeof ks.agent_disabled === 'boolean') out.kill_switches.agent_disabled = ks.agent_disabled;
    if (isStrArr(ks.quick_actions_disabled)) out.kill_switches.quick_actions_disabled = ks.quick_actions_disabled;
    if (isStrArr(ks.app_targets_disabled)) out.kill_switches.app_targets_disabled = ks.app_targets_disabled;
  }
  if (isStrArr(raw.blocked_apps)) out.blocked_apps = raw.blocked_apps;
  if (isStrArr(raw.payment_apps)) out.payment_apps = raw.payment_apps;
  if (isObj(raw.feature_flags)) {
    for (const [k, v] of Object.entries(raw.feature_flags)) if (typeof v === 'boolean') out.feature_flags[k] = v;
  }
  // USE-2: validated price by price; anything malformed keeps the built-in rough defaults.
  out.price_table = sanitizePriceTable(raw.price_table);
  // UPD-2: whole build numbers in a sane range (a typo like 1e9 is ignored rather than locking everyone out).
  if (isNum(raw.min_native_version) && raw.min_native_version >= 0 && raw.min_native_version <= MAX_NATIVE_BUILD) {
    out.min_native_version = Math.floor(raw.min_native_version);
  }
  if (isNum(raw.recommended_native_version) && raw.recommended_native_version >= 0 && raw.recommended_native_version <= MAX_NATIVE_BUILD) {
    out.recommended_native_version = Math.floor(raw.recommended_native_version);
  }
  if (typeof raw.update_download_url === 'string' && isOfficialDownloadUrl(raw.update_download_url)) {
    out.update_download_url = raw.update_download_url;
  }
  if (isObj(raw.critical_updates)) {
    for (const ch of ['beta', 'production'] as const) {
      const v = raw.critical_updates[ch];
      if (v === null || (typeof v === 'string' && isIsoTime(v))) out.critical_updates[ch] = v;
    }
  }
  if (typeof raw.system_prompt_version === 'string') out.system_prompt_version = raw.system_prompt_version;
  return out;
}

/** Highest accepted native build number (Android versionCode is far below this in practice). */
export const MAX_NATIVE_BUILD = 100_000;

/**
 * UPD-2 (review M8-round1 MUST-1): a download link is accepted only when it points into one of the official
 * places in `brand.officialDownloadPrefixes` (exact host, path at or below the prefix). It must be plain
 * printable ASCII (no spaces, control or bidi characters), https, with no user name, password or port, no
 * punycode host, no percent-encoding, backslashes, empty, "." or ".." path segments, at most 500 characters.
 * A tampered config can therefore never send people to a look-alike APK.
 */
export function isOfficialDownloadUrl(url: string): boolean {
  if (url.length > 500 || !/^[\x21-\x7E]+$/.test(url)) return false;
  const m = /^https:\/\/([A-Za-z0-9.-]+)(\/[^?#]*)(?:\?[^#]*)?(?:#.*)?$/.exec(url);
  if (!m) return false;
  const host = m[1]!.toLowerCase();
  const path = m[2]!;
  if (host.split('.').some((label) => label.startsWith('xn--'))) return false;
  if (/[%\\]/.test(url)) return false;
  const segments = path.split('/').slice(1);
  if (segments.some((seg, i) => seg === '.' || seg === '..' || (seg === '' && i < segments.length - 1))) return false;
  return brand.officialDownloadPrefixes.some(
    (p) => host === p.host && (path === p.path || path.startsWith(`${p.path}/`)),
  );
}

/** ISO 8601 time with a time zone (e.g. 2026-12-20T10:00:00Z). */
function isIsoTime(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v));
}

/** Model ids are short tokens like "gemini-3.5-flash" or "models/x"; anything else is ignored. */
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/;

/**
 * The ChatGPT sign-in endpoints may be corrected remotely, but only to OpenAI's own
 * https hosts, so a tampered config cannot send users' sign-ins elsewhere.
 */
const SIWC_HOSTS: Record<string, string> = {
  authorize_url: 'auth.openai.com',
  token_url: 'auth.openai.com',
  api_base_url: 'api.openai.com',
};
function sanitizeSiwc(raw: Record<string, unknown>, base: SiwcConfig): SiwcConfig {
  const out = { ...base };
  for (const k of ['authorize_url', 'token_url', 'api_base_url'] as const) {
    const v = raw[k];
    if (typeof v === 'string' && httpsHost(v) === SIWC_HOSTS[k]) out[k] = v;
  }
  if (isNum(raw.redirect_port) && Number.isInteger(raw.redirect_port) && raw.redirect_port >= 1024 && raw.redirect_port <= 65535) {
    out.redirect_port = raw.redirect_port;
  }
  if (typeof raw.redirect_path === 'string' && /^\/[A-Za-z0-9/_-]{1,60}$/.test(raw.redirect_path)) out.redirect_path = raw.redirect_path;
  if (typeof raw.scope === 'string' && raw.scope.split(' ').includes('chatgpt.tokens.use.direct') && raw.scope.length <= 300) {
    out.scope = raw.scope;
  }
  if (typeof raw.resource === 'string' && httpsHost(raw.resource) === 'api.openai.com') out.resource = raw.resource;
  return out;
}
function httpsHost(url: string): string | null {
  const m = /^https:\/\/([^/?#:@]+)(?:[/?#]|$)/.exec(url);
  return m?.[1] ? m[1].toLowerCase() : null;
}

function structuredCloneSafe<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export class RemoteConfigClient {
  private state: ConfigState = {
    config: structuredCloneSafe(REMOTE_CONFIG_DEFAULTS),
    source: 'default',
    version: 0,
    etag: null,
    fetchedAt: null,
  };
  private readonly listeners = new Set<(s: ConfigState) => void>();
  private inFlight: Promise<boolean> | null = null;

  constructor(
    private readonly deps: {
      /** Null when no backend is configured: the client stays on defaults/cache. */
      fetchConfig: ((etag: string | null) => Promise<FetchResult>) | null;
      store: KeyValueStore;
      now?: () => number;
      log?: (line: string) => void;
    },
  ) {}

  get current(): ConfigState {
    return this.state;
  }

  subscribe(listener: (s: ConfigState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private set(next: ConfigState) {
    this.state = next;
    this.listeners.forEach((l) => l(next));
  }

  /** Loads the cached copy, if any (fast; call before the first refresh). */
  async loadCache(): Promise<void> {
    try {
      const raw = await this.deps.store.getItem(CACHE_KEY);
      if (!raw) return;
      const c = JSON.parse(raw) as { config: Record<string, unknown>; version: number; etag: string; fetchedAt: number };
      this.set({ config: sanitizeConfig(c.config), source: 'cache', version: c.version, etag: c.etag, fetchedAt: c.fetchedAt });
    } catch {
      // A corrupt cache is ignored; defaults stay.
    }
  }

  /** Fetches from the backend. Keeps the current config on any error. Returns true on success. */
  refresh(): Promise<boolean> {
    if (!this.deps.fetchConfig) return Promise.resolve(false);
    if (!this.inFlight) {
      this.inFlight = this.doRefresh().finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  private async doRefresh(): Promise<boolean> {
    const now = this.deps.now ?? Date.now;
    try {
      const r = await this.deps.fetchConfig!(this.state.etag);
      if (r.status === 304) {
        this.set({ ...this.state, source: 'network', fetchedAt: now() });
        return true;
      }
      const { payload } = r;
      const next: ConfigState = {
        config: sanitizeConfig(payload.config),
        source: 'network',
        version: payload.version,
        etag: payload.etag,
        fetchedAt: now(),
      };
      this.set(next);
      await this.deps.store.setItem(
        CACHE_KEY,
        JSON.stringify({ config: payload.config, version: payload.version, etag: payload.etag, fetchedAt: next.fetchedAt }),
      );
      return true;
    } catch (e) {
      this.deps.log?.(`remote config refresh failed: ${(e as Error).message}`);
      return false;
    }
  }

  isStale(maxAgeMs = REFRESH_INTERVAL_MS): boolean {
    const now = (this.deps.now ?? Date.now)();
    return this.state.fetchedAt === null || now - this.state.fetchedAt >= maxAgeMs;
  }

  /** Loads the cache, fetches now, then every [intervalMs]. Returns a stop function. */
  start(intervalMs = REFRESH_INTERVAL_MS): () => void {
    void this.loadCache().then(() => this.refresh());
    const timer = setInterval(() => void this.refresh(), intervalMs);
    return () => clearInterval(timer);
  }
}

/** Fetch implementation against the `remote-config` Edge Function. */
export function createHttpFetcher(
  supabaseUrl: string,
  anonKey: string,
  fetchImpl: typeof fetch = fetch,
): (etag: string | null) => Promise<FetchResult> {
  return async (etag) => {
    const headers: Record<string, string> = { apikey: anonKey };
    if (etag) headers['If-None-Match'] = `"${etag}"`;
    const res = await fetchImpl(`${supabaseUrl.replace(/\/$/, '')}/functions/v1/remote-config`, { headers });
    if (res.status === 304) return { status: 304 };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as { version: number; etag: string; config: Record<string, unknown> };
    if (typeof payload !== 'object' || payload === null || typeof payload.config !== 'object') {
      throw new Error('Malformed remote config');
    }
    return { status: 200, payload };
  };
}
