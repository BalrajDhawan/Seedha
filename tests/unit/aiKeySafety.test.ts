import AsyncStorage from '@react-native-async-storage/async-storage';

import { testConnection } from '../../src/ai/connection';
import { createProvider, KEY_SECRET } from '../../src/ai/registry';
import { clearAllSecrets, createChunkedStore, createMemoryKv, maskSecret, SECRET_NAMES, setSecretStoreForTests } from '../../src/ai/secrets';
import { saveAiSettings } from '../../src/ai/settings';
import { ChatGptSession } from '../../src/ai/siwc/flow';
import { runAgent } from '../../src/agent/loop';
import { wipeLocalData } from '../../src/backend/account';
import { createHttpFetcher } from '../../src/config/remoteConfig';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';
import { getLogLines, log } from '../../src/debug/log';
import { buildDebugReport } from '../../src/debug/report';
import type { AgentDevice } from '../../src/agent/device';

/**
 * AI-2 acceptance: "grep of logs/network to backend shows no key".
 * We save real-looking keys, run connection tests and an agent task (including failures
 * whose error text echoes the key), then check every log line, the debug report, every
 * request to our backend, AsyncStorage, and the URLs of AI requests.
 */
jest.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: async (k: string) => m.get(k) ?? null,
      setItem: async (k: string, v: string) => void m.set(k, v),
      clear: async () => m.clear(),
      getAllKeys: async () => [...m.keys()],
      __dump: () => Object.fromEntries(m),
    },
  };
});

const KEYS = {
  // Fake keys, split so secret scanners do not flag the test file.
  gemini: 'AIza' + 'SyD-EXAMPLE-not-a-real-key-1234567890',
  openai: 'sk-' + 'proj-EXAMPLEnotARealKey1234567890abcdef',
  anthropic: 'sk-' + 'ant-api03-EXAMPLEnotARealKey1234567890abcd',
} as const;
const ALL = Object.values(KEYS);

type Req = { url: string; headers: Record<string, string>; body: string };

describe('AI-2: keys never reach logs, debug reports, our backend or plain storage', () => {
  const kv = createMemoryKv();
  const secrets = createChunkedStore(kv);
  const requests: Req[] = [];
  const BACKEND = 'https://backend.test';

  // Every network call in this test goes through here. Provider calls answer with
  // errors that echo the key (some APIs do), to prove redaction.
  const fetchImpl = async (url: string, init: RequestInit): Promise<Response> => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    requests.push({ url, headers, body: String(init.body ?? '') });
    if (url.startsWith(BACKEND)) return new Response(JSON.stringify({ version: 1, etag: 'e', config: {} }), { status: 200 });
    const key = headers['x-goog-api-key'] ?? headers['x-api-key'] ?? headers.authorization ?? '';
    return new Response(JSON.stringify({ error: { message: `Invalid key: ${key}`, code: 'invalid_api_key' } }), { status: 401 });
  };

  const env = {
    config: REMOTE_CONFIG_DEFAULTS,
    secrets,
    fetchImpl,
    chatgpt: new ChatGptSession({
      config: REMOTE_CONFIG_DEFAULTS.siwc,
      secrets,
      agentName: 'x',
      returnUrl: 'x://y',
      openBrowser: async () => {},
      awaitCallback: async () => ({ ok: false, error: 'TIMEOUT' }),
      cancelCallback: () => {},
    }),
  };

  beforeAll(async () => {
    for (const id of ['gemini', 'openai', 'anthropic'] as const) await secrets.set(KEY_SECRET[id], KEYS[id]);
    await saveAiSettings({ provider: 'gemini', models: { gemini: 'gemini-3.5-flash' } });

    for (const id of ['gemini', 'openai', 'anthropic'] as const) {
      const r = await testConnection(createProvider(id, env), id, 'm');
      log(`test ${id}: ${JSON.stringify(r)}`);
      const device: AgentDevice = {
        readScreen: async () => ({ v: 1, sid: 1, pkg: 'p', ts: 0, w: 1, h: 1, truncated: false, nodes: [] }),
        tap: async () => ({ ok: true }),
        typeText: async () => ({ ok: true }),
        scroll: async () => ({ ok: true }),
        back: async () => ({ ok: true }),
        home: async () => ({ ok: true }),
        openIntent: async () => ({ ok: true }),
        openApp: async () => ({ ok: true }),
        waitForChange: async () => true,
        sleep: async () => {},
        isStopRequested: () => false,
        isReady: () => true,
      };
      const t = await runAgent({ command: 'x', device, provider: createProvider(id, env), model: 'm', log });
      log(`task ${id}: ${JSON.stringify(t)}`);
    }
    // Defence in depth: even if some code tried to log a key, the log redacts it.
    log(`oops ${KEYS.gemini} ${KEYS.openai} ${KEYS.anthropic} Bearer ${KEYS.openai}`);
    // A remote-config refresh: a real call to our backend in this test.
    await createHttpFetcher(BACKEND, 'public-anon-key', ((u: string, i?: RequestInit) => fetchImpl(u, i ?? {})) as typeof fetch)(null);
  });

  it('no key in any log line', () => {
    const text = getLogLines().join('\n');
    expect(text).toContain('test gemini'); // logs were written
    for (const k of ALL) expect(text).not.toContain(k);
  });

  it('no key in a debug report built from those logs', () => {
    const row = buildDebugReport({ appVersion: '1', buildProfile: 'preview', device: {}, logs: getLogLines(), screens: [] });
    const text = JSON.stringify(row);
    for (const k of ALL) expect(text).not.toContain(k);
  });

  it('no key in any request to our backend', () => {
    const backend = requests.filter((r) => r.url.startsWith(BACKEND));
    expect(backend.length).toBeGreaterThan(0);
    for (const r of backend) for (const k of ALL) expect(JSON.stringify(r)).not.toContain(k);
  });

  it('each key goes only to its own provider, only in a header, never in a URL', () => {
    const hosts: Record<string, string> = {
      [KEYS.gemini]: 'generativelanguage.googleapis.com',
      [KEYS.openai]: 'api.openai.com',
      [KEYS.anthropic]: 'api.anthropic.com',
    };
    for (const r of requests) {
      for (const k of ALL) {
        expect(r.url).not.toContain(k);
        expect(r.body).not.toContain(k);
        if (JSON.stringify(r.headers).includes(k)) expect(new URL(r.url).host).toBe(hosts[k]);
      }
    }
  });

  it('no key in AsyncStorage (settings hold provider + model only)', async () => {
    const dump = JSON.stringify((AsyncStorage as unknown as { __dump(): unknown }).__dump());
    expect(dump).toContain('gemini-3.5-flash');
    for (const k of ALL) expect(dump).not.toContain(k);
  });

  it('the UI mask never shows the key', () => {
    for (const k of ALL) {
      const m = maskSecret(k);
      expect(m).not.toContain(k.slice(0, -4));
      expect(m.endsWith(k.slice(-4))).toBe(true);
    }
    expect(maskSecret('short')).toBe('••••••••');
  });

  it('deleting the account wipes every AI secret (registered wiper)', async () => {
    setSecretStoreForTests(secrets);
    await secrets.set(SECRET_NAMES.chatgptTokens, 'x'.repeat(5000));
    await secrets.set(SECRET_NAMES.chatgptHostId, 'urn:uuid:1');
    expect(Object.keys(kv.dump()).length).toBeGreaterThan(3);
    await wipeLocalData();
    expect(kv.dump()).toEqual({});
    await clearAllSecrets(secrets); // idempotent
    setSecretStoreForTests(null);
  });
});

describe('AI-2: ChatGPT access and refresh tokens never reach logs or debug reports', () => {
  // JWT-shaped fake tokens, split so secret scanners do not flag the file.
  const ACCESS_1 = 'eyJ' + 'hbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEiLCJleHAiOjF9.c2lnbmF0dXJlLW9uZS1hYmNkZWY';
  const ACCESS_2 = 'eyJ' + 'hbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyLTIiLCJleHAiOjJ9.c2lnbmF0dXJlLXR3by1hYmNkZWY';
  const REFRESH_1 = 'rt_' + 'EXAMPLErefreshTokenOne0123456789abcdef';
  const REFRESH_2 = 'rt_' + 'EXAMPLErefreshTokenTwo0123456789abcdef';
  const TOKENS = [ACCESS_1, ACCESS_2, REFRESH_1, REFRESH_2];

  it('a 401 → refresh → 401 path whose errors echo the tokens leaves no token in logs or reports', async () => {
    const kv = createMemoryKv();
    const secrets = createChunkedStore(kv);
    await secrets.set(SECRET_NAMES.chatgptClientId, 'app_issued_1');
    await secrets.set(SECRET_NAMES.chatgptTokens, JSON.stringify({ accessToken: ACCESS_1, refreshToken: REFRESH_1, expiresAt: Date.now() + 3600_000 }));
    const requests: Req[] = [];
    const fetchImpl = async (url: string, init: RequestInit): Promise<Response> => {
      const headers = (init.headers ?? {}) as Record<string, string>;
      requests.push({ url, headers, body: String(init.body ?? '') });
      if (url.startsWith('https://auth.openai.com')) {
        if (requests.filter((q) => q.url.startsWith('https://auth.openai.com')).length > 1) {
          // Second refresh: refused, echoing the refresh token it got (worst case).
          return new Response(JSON.stringify({ error: `invalid_grant for ${new URLSearchParams(String(init.body)).get('refresh_token')}` }), { status: 500 });
        }
        return new Response(JSON.stringify({ access_token: ACCESS_2, refresh_token: REFRESH_2, expires_in: 3600, scope: 'chatgpt.tokens.use.direct' }), { status: 200 });
      }
      // The API echoes whatever token it got (worst case) and refuses it.
      return new Response(JSON.stringify({ error: { message: `Invalid token ${headers.authorization}` } }), { status: 401 });
    };
    const chatgpt = new ChatGptSession({
      config: REMOTE_CONFIG_DEFAULTS.siwc,
      secrets,
      agentName: 'x',
      returnUrl: 'x://y',
      openBrowser: async () => {},
      awaitCallback: async () => ({ ok: false, error: 'TIMEOUT' }),
      cancelCallback: () => {},
      fetchImpl,
    });
    const provider = createProvider('chatgpt', { config: REMOTE_CONFIG_DEFAULTS, secrets, chatgpt, fetchImpl });
    const device: AgentDevice = {
      readScreen: async () => ({ v: 1, sid: 1, pkg: 'p', ts: 0, w: 1, h: 1, truncated: false, nodes: [] }),
      tap: async () => ({ ok: true }),
      typeText: async () => ({ ok: true }),
      scroll: async () => ({ ok: true }),
      back: async () => ({ ok: true }),
      home: async () => ({ ok: true }),
      openIntent: async () => ({ ok: true }),
      openApp: async () => ({ ok: true }),
      waitForChange: async () => true,
      sleep: async () => {},
      isStopRequested: () => false,
      isReady: () => true,
    };
    const r = await testConnection(provider, 'chatgpt', 'gpt-6.1-sol');
    log(`test chatgpt: ${JSON.stringify(r)}`);
    const t = await runAgent({ command: 'x', device, provider, model: 'gpt-6.1-sol', log });
    log(`task chatgpt: ${JSON.stringify(t)}`);
    log(`oops Bearer ${ACCESS_1} ${ACCESS_2}`);

    // The refresh really happened (the second token was used).
    expect(requests.some((q) => q.headers.authorization === `Bearer ${ACCESS_2}`)).toBe(true);
    const logs = getLogLines().join('\n');
    expect(logs).toContain('test chatgpt');
    const report = JSON.stringify(buildDebugReport({ appVersion: '1', buildProfile: 'preview', device: {}, logs: getLogLines(), screens: [] }));
    for (const tok of TOKENS) {
      expect(logs).not.toContain(tok);
      expect(report).not.toContain(tok);
    }
    // Tokens go only to OpenAI hosts, never in a URL.
    for (const q of requests) {
      for (const tok of TOKENS) expect(q.url).not.toContain(tok);
      if (TOKENS.some((tok) => JSON.stringify(q).includes(tok))) expect(['auth.openai.com', 'api.openai.com']).toContain(new URL(q.url).host);
    }
    // Nothing in AsyncStorage either.
    const dump = JSON.stringify((AsyncStorage as unknown as { __dump(): unknown }).__dump());
    for (const tok of TOKENS) expect(dump).not.toContain(tok);
  });
});
