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
