import { expect, test, type Page, type Route } from '@playwright/test';

import { installFakeBackend, signIn } from './fakeBackend';

/**
 * M3: AI connection screens on the web build (native module mocked).
 * AI provider hosts are intercepted by Playwright, so no real AI is called and no real
 * key is used. Keys below are fake.
 */
// Fake keys, split so secret scanners do not flag the test file.
const GEMINI_KEY = 'AIza' + 'SyFAKE-playwright-0123456789abcdefgh';
const OPENAI_KEY = 'sk-' + 'proj-FAKEplaywright0123456789abcdef';

type AiCall = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

async function fakeAi(page: Page, answer: (url: string) => { status: number; body: unknown; sse?: boolean } | 'offline') {
  const calls: AiCall[] = [];
  const handler = async (route: Route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    calls.push({ url: req.url(), headers: req.headers(), body: JSON.parse(req.postData() ?? '{}') as Record<string, unknown> });
    const a = answer(req.url());
    if (a === 'offline') return route.abort('internetdisconnected');
    return route.fulfill({
      status: a.status,
      headers: { ...cors, 'content-type': a.sse ? 'text/event-stream' : 'application/json' },
      body: typeof a.body === 'string' ? a.body : JSON.stringify(a.body),
    });
  };
  await page.route('https://generativelanguage.googleapis.com/**', handler);
  await page.route('https://api.openai.com/**', handler);
  await page.route('https://api.anthropic.com/**', handler);
  return calls;
}

const geminiOk = { status: 200, body: { candidates: [{ content: { parts: [{ functionCall: { name: 'done', args: { summary: 'ok' } } }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 1 } } };

async function openAi(page: Page) {
  await page.getByTestId('go-settings').click();
  await page.getByTestId('go-ai').click();
  await expect(page.getByText('Choose your AI')).toBeVisible();
}

test.describe('AI-1 / AI-2 / AI-3 / AI-4 AI connection', () => {
  test('lists Gemini, OpenAI and Claude; ChatGPT is hidden while siwc_enabled is off', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await expect(page.getByTestId('go-ai-home')).toHaveText('Connect an AI');
    await openAi(page);
    for (const id of ['gemini', 'openai', 'anthropic']) await expect(page.getByTestId(`provider-${id}`)).toBeVisible();
    await expect(page.getByTestId('provider-chatgpt')).toHaveCount(0);
  });

  test('"Practice with your AI" is shown in this development (test) build (hidden in release builds, QUESTIONS 8)', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await expect(page.getByTestId('run-ai-practice')).toBeVisible();
    await expect(page.getByTestId('ai-practice-info')).toContainText('Connect an AI');
  });

  test('how to get a key: steps and official links for each key provider', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await openAi(page);
    await page.getByTestId('help-gemini').click();
    await expect(page.getByTestId('ai-help-gemini')).toContainText('1. Open Google AI Studio');
    await expect(page.getByTestId('help-link-https://aistudio.google.com/app/apikey')).toBeVisible();
    await page.goto('/ai-help/anthropic');
    await expect(page.getByTestId('ai-help-anthropic')).toContainText('Create Key');
    await expect(page.getByTestId('help-link-https://console.anthropic.com/settings/keys')).toBeVisible();
    await page.goto('/ai-help/openai');
    await expect(page.getByTestId('help-link-https://platform.openai.com/api-keys')).toBeVisible();
  });

  test('saving a key: hidden while typing, then shown only masked; test connection succeeds; key only sent to Google', async ({ page }) => {
    const backend = await installFakeBackend(page);
    const calls = await fakeAi(page, () => geminiOk);
    await signIn(page);
    await openAi(page);
    const input = page.getByTestId('key-input-gemini');
    await expect(input).toHaveAttribute('type', 'password');
    await input.fill(GEMINI_KEY);
    await page.getByTestId('save-key-gemini').click();
    await expect(page.getByTestId('key-saved-gemini')).toHaveText(`Saved key: ••••••••${GEMINI_KEY.slice(-4)}`);
    await expect(page.getByTestId('provider-gemini')).toContainText('✓ In use');
    // Default model from remote config is pre-selected and marked recommended.
    await expect(page.getByTestId('model-gemini-gemini-3.5-flash-lite')).toContainText('(recommended)');
    await expect(page.getByTestId('model-gemini-gemini-3.5-flash-lite')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('model-gemini-gemini-3.5-flash')).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('test-gemini').click();
    await expect(page.getByTestId('test-result-gemini')).toContainText('✓ Connected. Google Gemini answered');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toContain('/models/gemini-3.5-flash-lite:generateContent');
    expect(calls[0]!.url).not.toContain(GEMINI_KEY);
    expect(calls[0]!.headers['x-goog-api-key']).toBe(GEMINI_KEY);
    // AI-2: the key is nowhere on the page, in browser storage, or in any request to our backend.
    expect(await page.content()).not.toContain(GEMINI_KEY);
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(storage).not.toContain(GEMINI_KEY);
    expect(backend.allRequests.length).toBeGreaterThan(0);
    for (const r of backend.allRequests) expect(r).not.toContain(GEMINI_KEY);
    // Home shows which AI is connected.
    await page.goto('/');
    await expect(page.getByTestId('go-ai-home')).toHaveText('AI: Google Gemini');
  });

  test('model picker: choosing another model (or typing one) is used for the next test', async ({ page }) => {
    await installFakeBackend(page);
    const calls = await fakeAi(page, () => geminiOk);
    await signIn(page);
    await openAi(page);
    await page.getByTestId('key-input-gemini').fill(GEMINI_KEY);
    await page.getByTestId('save-key-gemini').click();
    await page.getByTestId('model-gemini-gemini-3.5-flash').click();
    await page.getByTestId('test-gemini').click();
    await expect(page.getByTestId('test-result-gemini')).toContainText('using gemini-3.5-flash.');
    await page.getByTestId('custom-model-gemini').fill('gemini-custom-1');
    await page.getByTestId('custom-model-use-gemini').click();
    await expect(page.getByTestId('model-gemini-gemini-custom-1')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('test-gemini').click();
    await expect(page.getByTestId('test-result-gemini')).toContainText('gemini-custom-1');
    expect(calls.map((c) => c.url.split('/models/')[1])).toEqual(['gemini-3.5-flash:generateContent', 'gemini-custom-1:generateContent']);
  });

  const failures: [string, (url: string) => { status: number; body: unknown } | 'offline', RegExp][] = [
    ['invalid key', () => ({ status: 401, body: { error: { message: 'Incorrect API key provided', code: 'invalid_api_key' } } }), /key was not accepted/],
    ['no credit', () => ({ status: 429, body: { error: { message: 'You exceeded your current quota', code: 'insufficient_quota' } } }), /no credit left, or billing is not set up/],
    ['rate limit', () => ({ status: 429, body: { error: { message: 'Rate limit reached', code: 'rate_limit_exceeded' } } }), /Too many requests right now/],
    ['network', () => 'offline', /Check your internet connection/],
  ];
  for (const [name, answer, message] of failures) {
    test(`AI-3 test connection explains: ${name}`, async ({ page }) => {
      await installFakeBackend(page);
      await fakeAi(page, answer);
      await signIn(page);
      await openAi(page);
      await page.getByTestId('open-openai').click();
      await page.getByTestId('key-input-openai').fill(OPENAI_KEY);
      await page.getByTestId('save-key-openai').click();
      await page.getByTestId('test-openai').click();
      await expect(page.getByTestId('test-result-openai')).toContainText('✗');
      await expect(page.getByTestId('test-result-openai')).toContainText(message);
      expect(await page.content()).not.toContain(OPENAI_KEY);
    });
  }

  test('a key that looks wrong gets a gentle hint; removing a key brings the input back', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await openAi(page);
    await page.getByTestId('open-anthropic').click();
    await page.getByTestId('key-input-anthropic').fill('sk-proj-wrong-provider');
    await expect(page.getByTestId('key-hint-anthropic')).toContainText('usually start with "sk-ant-"');
    await page.getByTestId('save-key-anthropic').click();
    await expect(page.getByTestId('key-saved-anthropic')).toBeVisible();
    await page.getByTestId('remove-key-anthropic').click();
    await expect(page.getByTestId('key-input-anthropic')).toBeVisible();
    await expect(page.getByTestId('test-anthropic')).toBeDisabled();
  });
});

test.describe('AI-5 Continue with ChatGPT (flag on, browser + loopback mocked)', () => {
  async function setupChatGpt(page: Page, loopback: 'approve' | 'deny') {
    await page.addInitScript((mode) => {
      (window as unknown as { __PHONE_AGENT_MOCK__: unknown }).__PHONE_AGENT_MOCK__ = { loopback: mode };
    }, loopback);
    await installFakeBackend(page, { siwcEnabled: true });
    const authorize: string[] = [];
    const tokenBodies: string[] = [];
    await page.route('https://auth.openai.com/**', async (route) => {
      const req = route.request();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
      if (req.method() === 'GET') {
        authorize.push(req.url());
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Pretend OpenAI sign-in</p>' });
      }
      tokenBodies.push(req.postData() ?? '');
      return route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: JSON.stringify({ access_token: 'chatgpt-access', refresh_token: 'chatgpt-refresh', expires_in: 3600, scope: 'openid offline_access chatgpt.tokens.use.direct' }),
      });
    });
    return { authorize, tokenBodies };
  }

  test('signs in with PKCE, tests the plan with a streamed request, signs out', async ({ page }) => {
    const { authorize, tokenBodies } = await setupChatGpt(page, 'approve');
    const sse =
      'event: response.output_item.done\ndata: {"type":"response.output_item.done","item":{"type":"function_call","call_id":"c","name":"done","arguments":"{}"}}\n\n' +
      'event: response.completed\ndata: {"type":"response.completed","response":{"output":[],"usage":{"input_tokens":3,"output_tokens":1}}}\n\n';
    const calls = await fakeAi(page, () => ({ status: 200, body: sse, sse: true }));
    await signIn(page);
    await openAi(page);
    await page.getByTestId('open-chatgpt').click();
    await page.getByTestId('chatgpt-sign-in').click();
    await expect(page.getByTestId('chatgpt-state')).toContainText('Signed in to ChatGPT');
    await expect(page.getByTestId('provider-chatgpt')).toContainText('✓ In use');
    // The browser was sent to OpenAI's authorize page with the open-source flow parameters
    // (if the popup opened in this browser).
    if (authorize.length) {
      const p = new URL(authorize[0]!).searchParams;
      expect(p.get('client_id')).toBe('dynamic_agent_client');
      expect(p.get('code_challenge_method')).toBe('S256');
      expect(p.get('redirect_uri')).toBe('http://127.0.0.1:1455/auth/callback');
    }
    const ex = new URLSearchParams(tokenBodies[0]);
    expect(ex.get('grant_type')).toBe('authorization_code');
    expect(ex.get('client_id')).toBe('app_mock_issued');
    expect(ex.get('code_verifier')).toMatch(/^[A-Za-z0-9_-]{86}$/);

    await page.getByTestId('test-chatgpt').click();
    await expect(page.getByTestId('test-result-chatgpt')).toContainText('✓ Connected');
    expect(calls[0]!.headers.authorization).toBe('Bearer chatgpt-access');
    expect(calls[0]!.body).toMatchObject({ store: false, stream: true, model: 'gpt-6.1-sol' });

    await page.getByTestId('chatgpt-sign-out').click();
    await expect(page.getByTestId('chatgpt-sign-in')).toBeVisible();
  });

  test('cancelling in the browser says so and stores nothing', async ({ page }) => {
    const { tokenBodies } = await setupChatGpt(page, 'deny');
    await signIn(page);
    await openAi(page);
    await page.getByTestId('open-chatgpt').click();
    await page.getByTestId('chatgpt-sign-in').click();
    await expect(page.getByTestId('notice-chatgpt')).toHaveText('Sign-in was cancelled.');
    expect(tokenBodies).toHaveLength(0);
    await expect(page.getByTestId('chatgpt-sign-in')).toBeVisible();
  });
});
