import { CACHE_KEY, REFRESH_INTERVAL_MS, RemoteConfigClient, createHttpFetcher, sanitizeConfig, type FetchResult } from '../../src/config/remoteConfig';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';

const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), m };
};
const payload = (config: Record<string, unknown>, version = 5, etag = 'e1'): FetchResult => ({ status: 200, payload: { version, etag, config } });

describe('sanitizeConfig', () => {
  it('keeps valid values and falls back per key for bad ones', () => {
    const c = sanitizeConfig({
      limits: { max_steps: 'lots', max_duration_ms: 60_000 },
      kill_switches: { agent_disabled: true, quick_actions_disabled: 'all' },
      feature_flags: { siwc_enabled: 'yes', new_flag: true },
      blocked_apps: ['com.a', 3],
      min_native_version: 4,
      unknown_key: 1,
    });
    expect(c.limits).toEqual({ max_steps: 25, max_duration_ms: 60_000 });
    expect(c.kill_switches).toEqual({ agent_disabled: true, quick_actions_disabled: [], app_targets_disabled: [] });
    expect(c.feature_flags).toEqual({ siwc_enabled: false, focus_allow_open_feed_apps: false, new_flag: true });
    expect(c.blocked_apps).toEqual([]);
    expect(c.min_native_version).toBe(4);
    expect(c).not.toHaveProperty('unknown_key');
  });

  it('clamps limits so remote config can never remove them', () => {
    expect(sanitizeConfig({ limits: { max_steps: 100000, max_duration_ms: 1 } }).limits).toEqual({ max_steps: 100, max_duration_ms: 10_000 });
    expect(sanitizeConfig({ limits: { max_steps: 0, max_duration_ms: 1e12 } }).limits).toEqual({ max_steps: 1, max_duration_ms: 900_000 });
  });

  it('does not mutate the defaults', () => {
    sanitizeConfig({ feature_flags: { x: true } });
    expect(REMOTE_CONFIG_DEFAULTS.feature_flags).toEqual({ siwc_enabled: false, focus_allow_open_feed_apps: false });
  });
});

describe('RemoteConfigClient', () => {
  it('starts on defaults, fetches, caches, and notifies', async () => {
    const store = memStore();
    const client = new RemoteConfigClient({ fetchConfig: async () => payload({ limits: { max_steps: 10, max_duration_ms: 60_000 } }), store, now: () => 1000 });
    const seen: string[] = [];
    client.subscribe((s) => seen.push(s.source));
    expect(client.current.source).toBe('default');
    expect(await client.refresh()).toBe(true);
    expect(client.current).toMatchObject({ source: 'network', version: 5, etag: 'e1', fetchedAt: 1000 });
    expect(client.current.config.limits.max_steps).toBe(10);
    expect(JSON.parse(store.m.get(CACHE_KEY)!).etag).toBe('e1');
    expect(seen).toEqual(['network']);
  });

  it('loads the cache, then sends its ETag and handles 304', async () => {
    const store = memStore();
    store.m.set(CACHE_KEY, JSON.stringify({ config: { feature_flags: { siwc_enabled: true } }, version: 3, etag: 'abc', fetchedAt: 1 }));
    const fetchConfig = jest.fn(async (): Promise<FetchResult> => ({ status: 304 }));
    const client = new RemoteConfigClient({ fetchConfig, store, now: () => 99 });
    await client.loadCache();
    expect(client.current).toMatchObject({ source: 'cache', version: 3 });
    expect(client.current.config.feature_flags.siwc_enabled).toBe(true);
    await client.refresh();
    expect(fetchConfig).toHaveBeenCalledWith('abc');
    expect(client.current).toMatchObject({ source: 'network', version: 3, fetchedAt: 99 });
  });

  it('keeps the current config when the network fails, and ignores a corrupt cache', async () => {
    const store = memStore();
    store.m.set(CACHE_KEY, '{not json');
    const log = jest.fn();
    const client = new RemoteConfigClient({ fetchConfig: async () => Promise.reject(new Error('offline')), store, log });
    await client.loadCache();
    expect(await client.refresh()).toBe(false);
    expect(client.current.source).toBe('default');
    expect(log).toHaveBeenCalledWith(expect.stringContaining('offline'));
  });

  it('without a backend it never fetches', async () => {
    const client = new RemoteConfigClient({ fetchConfig: null, store: memStore() });
    expect(await client.refresh()).toBe(false);
  });

  it('shares one request between overlapping refreshes', async () => {
    let resolve!: (r: FetchResult) => void;
    const fetchConfig = jest.fn(() => new Promise<FetchResult>((r) => (resolve = r)));
    const client = new RemoteConfigClient({ fetchConfig, store: memStore() });
    const a = client.refresh();
    const b = client.refresh();
    resolve(payload({}));
    await Promise.all([a, b]);
    expect(fetchConfig).toHaveBeenCalledTimes(1);
  });

  it('refreshes at start and every 15 minutes; reports staleness', async () => {
    jest.useFakeTimers();
    try {
      let t = 0;
      const fetchConfig = jest.fn(async () => payload({}));
      const client = new RemoteConfigClient({ fetchConfig, store: memStore(), now: () => t });
      const stop = client.start();
      await jest.advanceTimersByTimeAsync(0);
      expect(fetchConfig).toHaveBeenCalledTimes(1);
      t = REFRESH_INTERVAL_MS - 1;
      expect(client.isStale()).toBe(false);
      t = REFRESH_INTERVAL_MS;
      expect(client.isStale()).toBe(true);
      await jest.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS);
      expect(fetchConfig).toHaveBeenCalledTimes(2);
      stop();
      await jest.advanceTimersByTimeAsync(REFRESH_INTERVAL_MS * 2);
      expect(fetchConfig).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('createHttpFetcher', () => {
  it('calls the Edge Function with the anon key and If-None-Match', async () => {
    const fetchImpl = jest.fn(async () => new Response(JSON.stringify({ version: 1, etag: 'x', config: {} }), { status: 200 }));
    const f = createHttpFetcher('https://p.supabase.co/', 'anon', fetchImpl as unknown as typeof fetch);
    await expect(f('old')).resolves.toMatchObject({ status: 200 });
    expect(fetchImpl).toHaveBeenCalledWith('https://p.supabase.co/functions/v1/remote-config', {
      headers: { apikey: 'anon', 'If-None-Match': '"old"' },
    });
  });

  it('maps 304 and throws on errors or malformed bodies', async () => {
    const mk = (r: Response) => createHttpFetcher('https://p', 'k', (async () => r) as unknown as typeof fetch);
    await expect(mk(new Response(null, { status: 304 }))(null)).resolves.toEqual({ status: 304 });
    await expect(mk(new Response('x', { status: 500 }))(null)).rejects.toThrow('HTTP 500');
    await expect(mk(new Response('"str"', { status: 200 }))(null)).rejects.toThrow('Malformed');
  });
});
