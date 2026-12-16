import fs from 'fs';
import path from 'path';

import { keyFormatHint, PROVIDERS, PROVIDER_IDS } from '../../src/ai/catalog';
import { failureMessage, testConnection } from '../../src/ai/connection';
import { classifyHttpError, isNetworkFailure, ProviderError, type ProviderErrorKind } from '../../src/ai/errors';
import { aiRequest } from '../../src/ai/http';
import { fenceToApp, isAiPracticeVisible, runPractice } from '../../src/ai/practice';
import { CHUNK_SIZE, createChunkedStore, createMemoryKv } from '../../src/ai/secrets';
import { modelChoices, modelFor, parseAiSettings } from '../../src/ai/settings';
import { ScriptedProvider, tapWhere, typeWhere } from '../../src/ai/scripted';
import { providerErrorCategory } from '../../src/agent/loop';
import { sanitizeConfig } from '../../src/config/remoteConfig';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';
import { brand } from '../../src/brand';
import { SimulatedPhone } from '../harness/simulator';

describe('AI-1 provider catalogue and walkthroughs', () => {
  it('offers ChatGPT, Gemini, OpenAI and Claude, each with steps and official https links only', () => {
    expect([...PROVIDER_IDS].sort()).toEqual(['anthropic', 'chatgpt', 'gemini', 'openai']);
    const official = /^https:\/\/(aistudio\.google\.com|ai\.google\.dev|platform\.openai\.com|console\.anthropic\.com|chatgpt\.com)\//;
    for (const p of Object.values(PROVIDERS)) {
      expect(p.steps.length).toBeGreaterThanOrEqual(3);
      expect(p.links.length).toBeGreaterThanOrEqual(1);
      for (const l of p.links) expect(l.url).toMatch(official);
    }
  });

  it('does not hard-code the app name (uses brand.ts)', () => {
    const text = JSON.stringify(PROVIDERS);
    expect(text).toContain(brand.displayName); // filled in from brand
    // and the source file itself only references brand.displayName
    const src = fs.readFileSync(path.join(__dirname, '../../src/ai/catalog.ts'), 'utf8');
    expect(src).not.toContain(`'${brand.displayName}'`);
  });

  it('gives a soft hint for keys that look wrong', () => {
    expect(keyFormatHint('gemini', 'AIzaabc')).toBeNull();
    expect(keyFormatHint('gemini', 'sk-abc')).toMatch(/usually start with "AIza"/);
    expect(keyFormatHint('openai', 'sk-proj-x')).toBeNull();
    expect(keyFormatHint('anthropic', 'sk-proj-x')).toMatch(/sk-ant-/);
    expect(keyFormatHint('openai', 'sk-a b')).toMatch(/spaces/);
    expect(keyFormatHint('openai', '')).toBeNull();
  });
});

describe('AI-3 test connection messages', () => {
  const kinds: ProviderErrorKind[] = ['auth', 'quota', 'rate_limit', 'network', 'model', 'server', 'refused', 'bad_request', 'unknown'];
  it('has a plain-language message for every failure kind and provider, with no jargon', () => {
    for (const id of PROVIDER_IDS) {
      for (const k of kinds) {
        const m = failureMessage(k, id);
        expect(m.length).toBeGreaterThan(20);
        expect(m).not.toMatch(/HTTP|40\d|429|5\d\d|exception|undefined/i);
      }
    }
    expect(failureMessage('auth', 'openai')).toMatch(/key was not accepted/);
    expect(failureMessage('quota', 'anthropic')).toMatch(/no credit/);
    expect(failureMessage('rate_limit', 'openai')).toMatch(/rate limit/);
    expect(failureMessage('network', 'gemini')).toMatch(/internet connection/);
    expect(failureMessage('rate_limit', 'chatgpt')).toMatch(/plan’s usage limit/);
  });

  it('reports success with the time taken, and failures by kind', async () => {
    const ok = await testConnection({ id: 'x', complete: async () => ({ usage: { inputTokens: 1, outputTokens: 1 }, latencyMs: 1234, toolCall: { name: 'done', args: {} } }) }, 'gemini', 'gemini-3.5-flash');
    expect(ok).toEqual({ ok: true, latencyMs: 1234, message: 'Connected. Google Gemini answered in 1.2 s using gemini-3.5-flash.' });
    const bad = await testConnection({ id: 'x', complete: async () => Promise.reject(new ProviderError('quota', 'x')) }, 'openai', 'm');
    expect(bad).toMatchObject({ ok: false, kind: 'quota' });
    const crash = await testConnection({ id: 'x', complete: async () => Promise.reject(new Error('boom')) }, 'openai', 'm');
    expect(crash).toMatchObject({ ok: false, kind: 'unknown' });
    expect(await testConnection({ id: 'x', complete: jest.fn() }, 'openai', ' ')).toMatchObject({ ok: false, kind: 'model' });
  });
});

describe('error classification (carried-forward 3: not every TypeError is a network error)', () => {
  it.each([
    [new TypeError('Network request failed'), true],
    [new TypeError('Failed to fetch'), true],
    [new TypeError('fetch failed'), true],
    [Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }), true],
    [new TypeError("Cannot read properties of undefined (reading 'json')"), false],
    [new TypeError('x is not a function'), false],
    [new TypeError("Cannot read properties of undefined (reading 'tls')"), false],
    [new TypeError('this.sslOptions is not iterable'), false],
    [new TypeError('config.timeout is not a function'), false],
    [new TypeError("Cannot read properties of null (reading 'cert_path')"), false],
    [new TypeError('SSL handshake failed'), true],
    [new TypeError('The certificate for this server is invalid'), true],
    [Object.assign(new TypeError('fetch failed'), { cause: { code: 'CERT_HAS_EXPIRED' } }), true],
    [new TypeError('The request timed out.'), true],
    [new Error('Network request failed'), false],
    [Object.assign(new Error('t'), { name: 'TimeoutError' }), true],
    ['offline', false],
  ])('%p → network %p', (e, expected) => {
    expect(isNetworkFailure(e)).toBe(expected);
    expect(providerErrorCategory(e)).toBe(expected ? 'AI_NETWORK' : 'UNKNOWN');
  });

  it('classifies HTTP errors by status and provider error codes', () => {
    expect(classifyHttpError(402, {}).kind).toBe('quota');
    expect(classifyHttpError(403, { error: { message: 'Project denied' } }).kind).toBe('auth');
    expect(classifyHttpError(429, { error: { message: 'exceeded your current quota' } }, 'gemini').kind).toBe('rate_limit');
    expect(classifyHttpError(429, { error: { message: 'exceeded your current quota' } }, 'openai').kind).toBe('quota');
    expect(classifyHttpError(500, 'oops').kind).toBe('server');
    expect(classifyHttpError(400, { error: 'invalid_request' }).kind).toBe('bad_request');
  });

  it('redacts keys a provider echoes in its error message', () => {
    const e = classifyHttpError(401, { error: { message: `bad key ${'AIza'}SyD-0123456789abcdefghijklmnopqrstuv` } });
    expect(e.message).not.toContain('AIzaSyD-0123456789');
  });

  it('times out slow calls as a network problem', async () => {
    const never = (_u: string, init: RequestInit) =>
      new Promise<Response>((_r, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    await expect(aiRequest('https://x.test', { headers: {}, body: '' }, { fetchImpl: never, timeoutMs: 20 })).rejects.toMatchObject({ kind: 'network', message: expect.stringMatching(/timed out/) });
  });
});

describe('AI-4 models from remote config', () => {
  it('ships a default model and a picker list for every provider', () => {
    for (const id of PROVIDER_IDS) {
      expect(REMOTE_CONFIG_DEFAULTS.default_models[id]).toBeTruthy();
      expect(REMOTE_CONFIG_DEFAULTS.model_options[id]).toContain(REMOTE_CONFIG_DEFAULTS.default_models[id]);
    }
  });

  it('server defaults win; providers the server omits keep built-in defaults; bad ids are ignored', () => {
    const c = sanitizeConfig({ default_models: { gemini: 'gemini-9-flash', openai: 'bad id with spaces' }, model_options: { gemini: ['a', 'b c', 'd'], openai: 'x' } });
    expect(c.default_models.gemini).toBe('gemini-9-flash');
    expect(c.default_models.openai).toBe(REMOTE_CONFIG_DEFAULTS.default_models.openai);
    expect(c.default_models.anthropic).toBe(REMOTE_CONFIG_DEFAULTS.default_models.anthropic);
    expect(c.model_options.gemini).toEqual(['a', 'd']);
    expect(c.model_options.openai).toEqual(REMOTE_CONFIG_DEFAULTS.model_options.openai);
  });

  it('the user pick wins over the default; the picker always includes default and pick', () => {
    const config = { default_models: { gemini: 'g-default' }, model_options: { gemini: ['g1'] } };
    const s = parseAiSettings(JSON.stringify({ provider: 'gemini', models: { gemini: 'g-mine', bogus: 'x', openai: 'bad id' } }));
    expect(s).toEqual({ provider: 'gemini', models: { gemini: 'g-mine' } });
    expect(modelFor('gemini', s, config)).toBe('g-mine');
    expect(modelFor('gemini', parseAiSettings(null), config)).toBe('g-default');
    expect(modelChoices('gemini', s, config)).toEqual(['g1', 'g-default', 'g-mine']);
    expect(parseAiSettings('{not json')).toEqual({ provider: null, models: {} });
  });
});

describe('AI-5 sign-in endpoints in remote config are locked to OpenAI hosts', () => {
  it('accepts corrections on OpenAI https hosts only', () => {
    const good = sanitizeConfig({ siwc: { authorize_url: 'https://auth.openai.com/oauth/authorize', redirect_port: 1456, scope: 'openid chatgpt.tokens.use.direct' } });
    expect(good.siwc.authorize_url).toBe('https://auth.openai.com/oauth/authorize');
    expect(good.siwc.redirect_port).toBe(1456);
    const bad = sanitizeConfig({
      siwc: {
        authorize_url: 'https://evil.example/authorize',
        token_url: 'http://auth.openai.com/token',
        api_base_url: 'https://api.openai.com.evil.example/v1',
        redirect_port: 80,
        redirect_path: '../x',
        scope: 'openid',
        resource: 'https://evil.example',
      },
    });
    expect(bad.siwc).toEqual(REMOTE_CONFIG_DEFAULTS.siwc);
    expect(sanitizeConfig({}).feature_flags.siwc_enabled).toBe(false);
  });
});

describe('AI-2 secure storage wrapper', () => {
  it('splits long values into chunks and reassembles them', async () => {
    const kv = createMemoryKv();
    const s = createChunkedStore(kv);
    const long = 'x'.repeat(CHUNK_SIZE * 2 + 5);
    await s.set('a', long);
    expect(Object.keys(kv.dump()).sort()).toEqual(['a', 'a.0', 'a.1', 'a.2']);
    expect(await s.get('a')).toBe(long);
    await s.set('a', 'short');
    expect(kv.dump()).toEqual({ a: 'short' });
    await s.remove('a');
    expect(await s.get('a')).toBeNull();
  });
});

describe('practice with your AI is only in test builds (QUESTIONS 8)', () => {
  it('visible with debug tools (development/preview), hidden otherwise', () => {
    expect(isAiPracticeVisible({ debugTools: true })).toBe(true);
    expect(isAiPracticeVisible({ debugTools: false })).toBe(false);
  });

  it('the home screen gates the button on that switch', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/app/index.tsx'), 'utf8');
    const gate = src.indexOf('isAiPracticeVisible(buildInfo) && (');
    expect(gate).toBeGreaterThan(0);
    expect(src.indexOf('testID="run-ai-practice"')).toBeGreaterThan(gate);
    expect(src.match(/run-ai-practice/g)).toHaveLength(1);
  });
});

describe('practice with your AI is fenced to the practice app', () => {
  const SANDBOX = brand.sandboxAndroidPackage;
  it('never taps Send, and cannot open or touch other apps', async () => {
    const phone = new SimulatedPhone();
    let latest: Awaited<ReturnType<SimulatedPhone['readScreen']>> | null = null;
    const read = phone.readScreen.bind(phone);
    phone.readScreen = async () => (latest = await read());
    const provider = new ScriptedProvider(
      [
        { name: 'open_app', args: { package: 'com.whatsapp' } },
        { name: 'open_app', args: { package: SANDBOX } },
        tapWhere({ text: 'Contacts' }),
        tapWhere({ text: 'Mom' }),
        typeWhere("I'll be late", { id: 'message_input' }),
        tapWhere({ id: 'send_button' }),
        { name: 'done', args: { summary: 'typed' } },
      ],
      () => latest,
    );
    const r = await runPractice(phone, SANDBOX, { provider, model: 'scripted' });
    expect(r.status).toBe('done');
    const results = r.steps.map((s) => (s.result.ok ? 'ok' : (s.result as { error: string }).error));
    expect(results).toEqual(['BLOCKED_APP', 'ok', 'ok', 'ok', 'ok', 'BLOCKED_ACTION', 'ok']);
    expect(phone.history.some((h) => h.node?.id === 'send_button')).toBe(false);
    expect(phone.history.some((h) => h.pkg === 'com.whatsapp')).toBe(false);
  });

  it('refuses a tap on an index that is not in the latest screen (fail closed)', async () => {
    const phone = new SimulatedPhone(undefined, 'sandbox_chat_mom');
    const fenced = fenceToApp(phone, SANDBOX);
    const s = await fenced.readScreen();
    const before = phone.history.length;
    expect(await fenced.tap(s.sid, 999)).toMatchObject({ ok: false, error: 'ELEMENT_NOT_FOUND' });
    expect(await fenced.tap(s.sid, -1)).toMatchObject({ ok: false, error: 'ELEMENT_NOT_FOUND' });
    expect(phone.history.length).toBe(before);
  });

  it('blocks typing on screens outside the practice app', async () => {
    const phone = new SimulatedPhone(undefined, 'whatsapp_chat_mom');
    const fenced = fenceToApp(phone, SANDBOX);
    const s = await fenced.readScreen();
    expect(await fenced.typeText(s.sid, 0, 'x')).toMatchObject({ ok: false, error: 'BLOCKED_APP' });
  });
});

describe('M3 migration seeds match the built-in defaults', () => {
  it('default_models, model_options and siwc in SQL equal remoteConfigDefaults.ts', () => {
    const sql = fs.readFileSync(path.join(__dirname, '../../supabase/migrations/20261218000000_m3_ai_defaults.sql'), 'utf8');
    const json = (afterKey: string) => {
      const start = sql.indexOf("'", sql.indexOf(afterKey) + afterKey.length);
      const end = sql.indexOf("'", start + 1);
      return JSON.parse(sql.slice(start + 1, end)) as unknown;
    };
    expect(json('set value =')).toEqual(REMOTE_CONFIG_DEFAULTS.default_models);
    expect(json("('model_options',")).toEqual(REMOTE_CONFIG_DEFAULTS.model_options);
    expect(json("('siwc',")).toEqual(REMOTE_CONFIG_DEFAULTS.siwc);
    expect(sql).toContain("'AI_QUOTA'");
  });
});

describe('one automatic retry for passing problems', () => {
  const seq = (...answers: (number | 'offline')[]) => {
    const calls: number[] = [];
    const fetchImpl = async () => {
      const a = answers[calls.length] ?? 200;
      calls.push(calls.length);
      if (a === 'offline') throw new TypeError('Network request failed');
      return new Response(a === 200 ? '{}' : '{"error":{"message":"busy"}}', { status: a });
    };
    return { calls, fetchImpl };
  };
  const req = (f: ReturnType<typeof seq>['fetchImpl'], extra = {}) => aiRequest('https://x.test', { headers: {}, body: '' }, { fetchImpl: f, retryDelayMs: 1, ...extra });

  it('retries once after an overloaded provider or a dropped connection', async () => {
    const a = seq(503, 200);
    await expect(req(a.fetchImpl)).resolves.toMatchObject({ status: 200 });
    expect(a.calls).toHaveLength(2);
    const b = seq('offline', 200);
    await expect(req(b.fetchImpl)).resolves.toMatchObject({ status: 200 });
    const c = seq(529, 503);
    await expect(req(c.fetchImpl)).rejects.toMatchObject({ kind: 'server' });
    expect(c.calls).toHaveLength(2);
  });

  it('never retries key, credit or rate-limit errors', async () => {
    for (const status of [401, 402, 429, 400]) {
      const s = seq(status, 200);
      await expect(req(s.fetchImpl)).rejects.toBeInstanceOf(ProviderError);
      expect(s.calls).toHaveLength(1);
    }
  });

  it('STOP during the pause ends at once', async () => {
    const s = seq(503, 200);
    const c = new AbortController();
    const p = req(s.fetchImpl, { retryDelayMs: 10_000, signal: c.signal });
    setTimeout(() => c.abort(), 20);
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(s.calls).toHaveLength(1);
  });
});
