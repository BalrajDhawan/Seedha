import { ChatGptProvider } from '../../src/ai/chatgpt';
import { createChunkedStore, createMemoryKv, SECRET_NAMES } from '../../src/ai/secrets';
import { buildAuthorizeUrl, ChatGptSession, DYNAMIC_CLIENT_ID, emailFromIdToken, type CallbackResult, type SiwcDeps } from '../../src/ai/siwc/flow';
import { base64Url, createPkce, s256 } from '../../src/ai/siwc/pkce';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';

/** AI-5 "Continue with ChatGPT": PKCE, authorize URL, loopback callback, tokens, refresh, sign-out. */
const config = REMOTE_CONFIG_DEFAULTS.siwc;

const jwt = (claims: object) => `h.${base64Url(new TextEncoder().encode(JSON.stringify(claims)))}.s`;
const tokenBody = (over: object = {}) => ({
  access_token: 'AT1',
  refresh_token: 'RT1',
  expires_in: 3600,
  scope: 'openid offline_access chatgpt.tokens.use.direct',
  id_token: jwt({ email: 'user@example.com' }),
  ...over,
});

function setup(opts: { callback?: (state: string) => CallbackResult | Promise<CallbackResult>; token?: { status: number; body: unknown }[] } = {}) {
  const kv = createMemoryKv();
  const secrets = createChunkedStore(kv);
  const opened: string[] = [];
  const requests: { url: string; body: string }[] = [];
  const tokenQueue = [...(opts.token ?? [{ status: 200, body: tokenBody() }])];
  let now = 1_000_000;
  const keepAlive = { start: jest.fn(), stop: jest.fn() };
  const cancelCallback = jest.fn();
  const deps: SiwcDeps = {
    config,
    secrets,
    agentName: 'TestApp',
    returnUrl: 'phoneagent://ai',
    openBrowser: async (url) => {
      opened.push(url);
    },
    awaitCallback: async (o) => {
      const state = o.state;
      return opts.callback ? opts.callback(state) : { ok: true, query: { code: 'C1', state, client_id: 'app_issued_1' } };
    },
    cancelCallback,
    keepAlive,
    now: () => now,
    fetchImpl: async (url, init) => {
      requests.push({ url, body: String(init.body) });
      const next = tokenQueue.shift() ?? { status: 500, body: {} };
      return new Response(JSON.stringify(next.body), { status: next.status });
    },
  };
  const session = new ChatGptSession(deps);
  return { session, kv, secrets, opened, requests, keepAlive, cancelCallback, advance: (ms: number) => (now += ms) };
}

const params = (url: string) => Object.fromEntries(new URL(url).searchParams.entries());

describe('PKCE', () => {
  it('matches the RFC 7636 test vector', async () => {
    expect(await s256('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
  it('makes a fresh 86-character verifier and S256 challenge each time', async () => {
    const a = await createPkce();
    const b = await createPkce();
    expect(a.verifier).toMatch(/^[A-Za-z0-9_-]{86}$/);
    expect(a.verifier).not.toBe(b.verifier);
    expect(a.challenge).toBe(await s256(a.verifier));
    expect(a.method).toBe('S256');
  });
});

describe('authorize URL', () => {
  it('has every parameter of the open-source flow', () => {
    const p = params(buildAuthorizeUrl(config, { clientId: DYNAMIC_CLIENT_ID, hostId: 'urn:uuid:x', agentName: 'My App', challenge: 'CH', state: 'ST', nonce: 'NO' }));
    expect(p).toEqual({
      response_type: 'code',
      client_id: 'dynamic_agent_client',
      redirect_uri: 'http://127.0.0.1:1455/auth/callback',
      scope: expect.stringContaining('chatgpt.tokens.use.direct') as unknown as string,
      resource: 'https://api.openai.com/v1',
      code_challenge: 'CH',
      code_challenge_method: 'S256',
      state: 'ST',
      nonce: 'NO',
      ext_agent_host_id: 'urn:uuid:x',
      agent_name_hint: 'My App',
    });
  });
});

describe('sign-in', () => {
  it('first sign-in registers with dynamic_agent_client, saves the issued client id and tokens', async () => {
    const t = setup();
    const r = await t.session.signIn();
    expect(r).toEqual({ status: 'signed_in', email: 'user@example.com' });
    const p = params(t.opened[0]!);
    expect(p.client_id).toBe(DYNAMIC_CLIENT_ID);
    expect(p.ext_agent_host_id).toMatch(/^urn:uuid:[0-9a-f-]{36}$/);
    expect(p.agent_name_hint).toBe('TestApp');
    const ex = new URLSearchParams(t.requests[0]!.body);
    expect(t.requests[0]!.url).toBe(config.token_url);
    expect(ex.get('grant_type')).toBe('authorization_code');
    expect(ex.get('client_id')).toBe('app_issued_1');
    expect(ex.get('code')).toBe('C1');
    expect(ex.get('redirect_uri')).toBe('http://127.0.0.1:1455/auth/callback');
    expect(await createPkceCheck(ex.get('code_verifier')!, p.code_challenge!)).toBe(true);
    expect(await t.secrets.get(SECRET_NAMES.chatgptClientId)).toBe('app_issued_1');
    expect(await t.session.getAccessToken()).toBe('AT1');
    expect(t.keepAlive.start).toHaveBeenCalled();
    expect(t.keepAlive.stop).toHaveBeenCalled();
    expect(t.cancelCallback).toHaveBeenCalled();
  });

  it('the host id is stable and later sign-ins reuse the issued client id', async () => {
    const t = setup({ token: [{ status: 200, body: tokenBody() }, { status: 200, body: tokenBody() }] });
    await t.session.signIn();
    await t.session.signOut();
    await t.session.signIn();
    const [a, b] = t.opened.map(params);
    expect(b!.client_id).toBe('app_issued_1');
    expect(b!.ext_agent_host_id).toBe(a!.ext_agent_host_id);
    expect(b!.state).not.toBe(a!.state);
  });

  it('user cancels in the browser → cancelled, nothing stored', async () => {
    const t = setup({ callback: (state) => ({ ok: true, query: { error: 'access_denied', state } }) });
    expect(await t.session.signIn()).toEqual({ status: 'cancelled' });
    expect(await t.session.isSignedIn()).toBe(false);
    expect(t.requests).toHaveLength(0);
  });

  it('a busy port fails before the browser opens', async () => {
    const t = setup({ callback: () => ({ ok: false, error: 'PORT_BUSY' }) });
    const r = await t.session.signIn();
    expect(r.status).toBe('failed');
    expect(t.opened).toHaveLength(0);
  });

  it('timeout and state mismatch fail with plain messages', async () => {
    const slow = setup({ callback: () => new Promise((r) => setTimeout(() => r({ ok: false, error: 'TIMEOUT' }), 300)) });
    expect(await slow.session.signIn()).toEqual({ status: 'failed', message: 'Sign-in took too long. Please try again.' });
    const forged = setup({ callback: () => ({ ok: true, query: { code: 'C', state: 'not-ours', client_id: 'x' } }) });
    expect((await forged.session.signIn()).status).toBe('failed');
    expect(forged.requests).toHaveLength(0);
  });

  it('refuses to exchange with the reserved dynamic client id', async () => {
    const t = setup({ callback: (state) => ({ ok: true, query: { code: 'C', state } }) });
    expect((await t.session.signIn()).status).toBe('failed');
    expect(t.requests).toHaveLength(0);
  });

  it('refuses tokens without the plan-usage scope or without a refresh token', async () => {
    const noScope = setup({ token: [{ status: 200, body: tokenBody({ scope: 'openid' }) }] });
    expect((await noScope.session.signIn()).status).toBe('failed');
    expect(await noScope.session.isSignedIn()).toBe(false);
    const noRefresh = setup({ token: [{ status: 200, body: tokenBody({ refresh_token: undefined }) }] });
    expect((await noRefresh.session.signIn()).status).toBe('failed');
  });
});

async function createPkceCheck(verifier: string, challenge: string): Promise<boolean> {
  return (await s256(verifier)) === challenge;
}

describe('tokens', () => {
  it('refreshes shortly before expiry, rotating the refresh token, only once for parallel callers', async () => {
    const t = setup({ token: [{ status: 200, body: tokenBody() }, { status: 200, body: tokenBody({ access_token: 'AT2', refresh_token: 'RT2' }) }] });
    await t.session.signIn();
    t.advance(3600_000 - 60_000);
    const [a, b] = await Promise.all([t.session.getAccessToken(), t.session.getAccessToken()]);
    expect([a, b]).toEqual(['AT2', 'AT2']);
    expect(t.requests).toHaveLength(2);
    const rf = new URLSearchParams(t.requests[1]!.body);
    expect(rf.get('grant_type')).toBe('refresh_token');
    expect(rf.get('refresh_token')).toBe('RT1');
    expect(rf.get('client_id')).toBe('app_issued_1');
    expect(rf.get('resource')).toBe('https://api.openai.com/v1');
    expect(JSON.parse((await t.secrets.get(SECRET_NAMES.chatgptTokens))!).refreshToken).toBe('RT2');
  });

  it('a rejected refresh signs the user out (tokens removed)', async () => {
    const t = setup({ token: [{ status: 200, body: tokenBody() }, { status: 400, body: { error: 'invalid_grant' } }] });
    await t.session.signIn();
    await expect(t.session.getAccessToken(true)).rejects.toMatchObject({ category: 'AI_AUTH' });
    expect(await t.session.isSignedIn()).toBe(false);
  });

  it('sign-out removes the tokens from secure storage (chunks too) but keeps the registration', async () => {
    const t = setup({ token: [{ status: 200, body: tokenBody({ access_token: 'A'.repeat(5000) }) }] });
    await t.session.signIn();
    expect(Object.keys(t.kv.dump()).some((k) => k.startsWith(`${SECRET_NAMES.chatgptTokens}.`))).toBe(true);
    await t.session.signOut();
    expect(Object.keys(t.kv.dump()).filter((k) => k.startsWith(SECRET_NAMES.chatgptTokens))).toEqual([]);
    expect(await t.session.getAccessToken()).toBeNull();
    expect(await t.secrets.get(SECRET_NAMES.chatgptClientId)).toBe('app_issued_1');
  });

  it('reads the email claim from the id token for display only', () => {
    expect(emailFromIdToken(jwt({ email: 'a@b.c' }))).toBe('a@b.c');
    expect(emailFromIdToken('garbage')).toBeUndefined();
    expect(emailFromIdToken(undefined)).toBeUndefined();
  });
});

describe('ChatGPT provider', () => {
  const sse = (name: string) =>
    `event: response.output_item.done\ndata: ${JSON.stringify({ type: 'response.output_item.done', item: { type: 'function_call', call_id: 'c', name, arguments: '{}' } })}\n\n` +
    `event: response.completed\ndata: ${JSON.stringify({ type: 'response.completed', response: { output: [], usage: { input_tokens: 1, output_tokens: 1 } } })}\n\n`;

  it('streams the Responses API with the access token, store:false, stream:true', async () => {
    const t = setup();
    await t.session.signIn();
    const calls: { url: string; init: RequestInit }[] = [];
    const p = new ChatGptProvider(t.session, {
      baseUrl: config.api_base_url,
      fetchImpl: async (url, init) => {
        calls.push({ url, init });
        return new Response(sse('done'), { status: 200 });
      },
    });
    const r = await p.complete({ messages: [{ role: 'user', content: 'hi' }], tools: [], model: 'gpt-6.1-sol' });
    expect(r.toolCall?.name).toBe('done');
    expect(calls[0]!.url).toBe('https://api.openai.com/v1/responses');
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer AT1');
    expect(JSON.parse(String(calls[0]!.init.body))).toMatchObject({ store: false, stream: true });
  });

  it('on 401 refreshes once and retries', async () => {
    const t = setup({ token: [{ status: 200, body: tokenBody() }, { status: 200, body: tokenBody({ access_token: 'AT2', refresh_token: 'RT2' }) }] });
    await t.session.signIn();
    const auths: string[] = [];
    const p = new ChatGptProvider(t.session, {
      baseUrl: config.api_base_url,
      fetchImpl: async (_url, init) => {
        auths.push((init.headers as Record<string, string>).authorization!);
        return auths.length === 1 ? new Response('{"error":{"message":"expired"}}', { status: 401 }) : new Response(sse('back'), { status: 200 });
      },
    });
    const r = await p.complete({ messages: [{ role: 'user', content: 'hi' }], tools: [], model: 'm' });
    expect(r.toolCall?.name).toBe('back');
    expect(auths).toEqual(['Bearer AT1', 'Bearer AT2']);
  });

  it('plan usage limit is a rate limit; not signed in is AI_AUTH', async () => {
    const t = setup();
    const p = new ChatGptProvider(t.session, { baseUrl: config.api_base_url, fetchImpl: async () => new Response('{}', { status: 200 }) });
    await expect(p.complete({ messages: [], tools: [], model: 'm' })).rejects.toMatchObject({ category: 'AI_AUTH' });
    await t.session.signIn();
    const limited = new ChatGptProvider(t.session, {
      baseUrl: config.api_base_url,
      fetchImpl: async () => new Response('{"error":{"type":"usage_limit_reached","message":"The usage limit has been reached"}}', { status: 429 }),
    });
    await expect(limited.complete({ messages: [], tools: [], model: 'm' })).rejects.toMatchObject({ category: 'AI_RATE_LIMIT' });
  });
});
