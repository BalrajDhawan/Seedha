import { expect, test, type Page, type Route } from '@playwright/test';

import { installFakeBackend, signIn, type FakeState } from './fakeBackend';

/**
 * M7 on the web build: My usage (USE-2), the analytics rows a task sends (ANL-1: counts only, retried when
 * the server is down), the setup funnel steps (ANL-2) and the "Help improve" switch.
 */
const GEMINI_KEY = 'AIza' + 'SyFAKE-playwright-usage-0123456789ab';
const ALL_ON = {
  accessibilityInSettings: true,
  accessibilityConnected: true,
  restrictedSettings: 'allowed',
  microphone: true,
  notifications: true,
  batteryUnrestricted: true,
};
const SCREEN = {
  v: 1,
  sid: 1,
  pkg: 'com.whatsapp',
  ts: 0,
  w: 1080,
  h: 2400,
  truncated: false,
  nodes: [
    { i: 0, text: 'Mom', cls: 'TextView', b: [0, 60, 1080, 200], f: 'c' },
    { i: 1, id: 'entry', desc: 'Message', cls: 'EditText', b: [20, 2220, 860, 2360], f: 'ce' },
  ],
};

async function phone(page: Page) {
  await page.addInitScript(
    ([p, s]) => {
      (window as unknown as { __PHONE_AGENT_MOCK__: unknown }).__PHONE_AGENT_MOCK__ = { permissions: p, screen: s, confirm: 'confirm' };
    },
    [ALL_ON, SCREEN] as const,
  );
}

/** Gemini answers: alarm quick action, then done. Each answer reports 50 + 5 tokens. */
async function geminiAlarm(page: Page) {
  const calls = [
    { name: 'set_alarm', args: { hour: 6, minute: 30 } },
    { name: 'done', args: { summary: 'Alarm set for 6:30 am.' } },
  ];
  let i = 0;
  await page.route('https://generativelanguage.googleapis.com/**', async (route: Route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const fc = calls[Math.min(i, calls.length - 1)]!;
    i += 1;
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ candidates: [{ content: { parts: [{ functionCall: fc }] } }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 5 } }),
    });
  });
}

/** Client-side navigation only: on web, keys live in memory and a full page load forgets them. */
async function connectGemini(page: Page) {
  await page.getByTestId('go-ai-home').click();
  await page.getByTestId('key-input-gemini').fill(GEMINI_KEY);
  await page.getByTestId('save-key-gemini').click();
  await expect(page.getByTestId('provider-gemini')).toContainText('✓ In use');
  await page.goBack();
}

async function runAlarm(page: Page) {
  await page.getByTestId('command-input').fill('Set alarm 6:30 am');
  await page.getByTestId('command-start').click();
  await expect(page.getByTestId('history-item').last()).toContainText('Alarm set for 6:30 am.');
}

async function openUsage(page: Page) {
  await page.getByTestId('go-settings').click();
  await page.getByTestId('go-usage').click();
  await page.getByTestId('usage-screen').waitFor();
}

const analyticsBodies = (s: FakeState) => JSON.stringify([s.tasks, s.aiCalls, s.setupEvents]);

test.describe('M7 usage and analytics on the web build', () => {
  test('My usage starts empty and says the estimate is the AI provider\'s, never a charge', async ({ page }) => {
    await phone(page);
    await installFakeBackend(page);
    await signIn(page);
    await openUsage(page);
    await expect(page.getByTestId('usage-tasks')).toHaveText('Tasks: 0 (0 done)');
    await expect(page.getByTestId('usage-empty')).toBeVisible();
    const note = page.getByTestId('usage-estimate-note');
    await expect(note).toContainText('what your AI provider (for example Google or OpenAI) may charge you');
    await expect(note).toContainText('is free and never charges you anything');
    await expect(page.getByTestId('usage-price-note')).toContainText('not verified');
    // No purchase / upgrade anything on the screen.
    await expect(page.getByTestId('usage-screen')).not.toContainText(/buy|upgrade|subscribe|purchase|pay now/i);
  });

  test('a task is counted on My usage and sent to the server as counts only', async ({ page }) => {
    await phone(page);
    const state = await installFakeBackend(page);
    await geminiAlarm(page);
    await signIn(page);
    await connectGemini(page);
    await runAlarm(page);

    // ANL-1: one task row (the finished one replaced "running"), one row per AI call.
    await expect.poll(() => state.tasks.find((t) => t.status === 'done')).toBeTruthy();
    await expect.poll(() => state.aiCalls.length).toBe(2);
    expect(state.tasks).toHaveLength(1);
    expect(state.tasks[0]).toMatchObject({
      status: 'done',
      failure_category: null,
      steps: 2,
      input_tokens: 100,
      output_tokens: 10,
      provider: 'gemini',
      quick_action: 'set_alarm',
      command_text: null,
      user_id: '11111111-2222-3333-4444-555555555555',
    });
    expect(state.aiCalls[0]).toMatchObject({ provider: 'gemini', input_tokens: 50, output_tokens: 5, task_id: state.tasks[0]!.id });
    // Nothing the user typed, the AI said or the screen showed.
    const sent = analyticsBodies(state);
    for (const bad of ['Set alarm 6:30', 'Alarm set for', 'Mom', GEMINI_KEY, '"hour"']) expect(sent).not.toContain(bad);
    // Idempotent upserts: tasks merge by id, AI calls and setup steps ignore duplicates.
    expect(state.upsertPrefer.find((p) => p.startsWith('/rest/v1/tasks'))).toContain('resolution=merge-duplicates');
    expect(state.upsertPrefer.find((p) => p.startsWith('/rest/v1/ai_calls'))).toContain('resolution=ignore-duplicates');
    // ANL-2 setup funnel: the checklist, each permission ✓, finished setup, AI connected — once each.
    await expect.poll(() => state.setupEvents.map((e) => e.step).sort()).toEqual(
      ['accessibility', 'ai_connected', 'battery', 'microphone', 'notifications', 'restricted_settings', 'setup_finished', 'setup_shown'].sort(),
    );

    // USE-2: My usage shows it, with a rough Gemini estimate.
    await openUsage(page);
    await expect(page.getByTestId('usage-tasks')).toHaveText('Tasks: 1 (1 done)');
    await expect(page.getByTestId('usage-tokens')).toHaveText('AI tokens: 110 (100 read, 10 written)');
    await expect(page.getByTestId('usage-provider-gemini')).toContainText('1 tasks · 2 AI calls · 110 tokens');
    await expect(page.getByTestId('usage-cost-gemini')).toHaveText('Estimated AI provider cost: less than $0.01');
    await page.getByTestId('usage-period-all').click();
    await expect(page.getByTestId('usage-tasks')).toHaveText('Tasks: 1 (1 done)');
  });

  test('server down: rows wait on the phone and are sent on the next launch; the task is unaffected', async ({ page }) => {
    await phone(page);
    const state = await installFakeBackend(page, { analyticsStatus: 503 });
    await geminiAlarm(page);
    await signIn(page);
    await connectGemini(page);
    await runAlarm(page);
    await expect.poll(() => state.upsertPrefer.filter((p) => p.startsWith('/rest/v1/tasks')).length).toBeGreaterThan(0);
    expect(state.tasks).toHaveLength(0);
    state.analyticsStatus = 201;
    await page.reload();
    await expect.poll(() => state.tasks.find((t) => t.status === 'done')).toBeTruthy();
    await expect.poll(() => state.aiCalls.length).toBe(2);
  });

  test('"Help improve" is off by default; switching it on shares the command with numbers removed', async ({ page }) => {
    await phone(page);
    const state = await installFakeBackend(page);
    await geminiAlarm(page);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await expect(page.getByTestId('share-value')).toHaveText('Off');
    await page.getByTestId('share-switch').click();
    await expect(page.getByTestId('share-value')).toHaveText('On');
    expect(state.profile.share_command_text).toBe(true);
    expect(state.consents.at(-1)).toMatchObject({ kind: 'command_text', accepted: true });
    await page.goBack();
    // Still not asked to consent again (the "Help improve" record is a different kind).
    await expect(page.getByTestId('command-input')).toBeVisible();
    await connectGemini(page);
    await runAlarm(page);
    await expect.poll(() => state.tasks.find((t) => t.status === 'done')?.command_text).toBe('Set alarm # am');
    // Switching it off again.
    await page.getByTestId('go-settings').click();
    await page.getByTestId('share-switch').click();
    await expect(page.getByTestId('share-value')).toHaveText('Off');
    await expect(page.getByTestId('share-msg')).toContainText('deleted');
    expect(state.profile.share_command_text).toBe(false);
  });

  test('today / last 7 days / all time, per provider, with the server price table', async ({ page }) => {
    await page.addInitScript(() => {
      const key = (daysAgo: number) => {
        const d = new Date();
        d.setDate(d.getDate() - daysAgo);
        const p = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
      };
      const c = (tasks: number, i: number, o: number) => ({ tasks, done: tasks, aiCalls: tasks * 2, inputTokens: i, outputTokens: o });
      const book = {
        v: 1,
        since: Date.now() - 40 * 86_400_000,
        days: {
          [key(0)]: { openai: { 'gpt-5.6-luna': c(1, 100_000, 10_000) } },
          [key(3)]: { chatgpt: { 'gpt-6.1-sol': c(2, 50_000, 5_000) } },
          [key(30)]: { openai: { 'gpt-5.6-luna': c(4, 400_000, 40_000) } },
        },
        total: { openai: { 'gpt-5.6-luna': c(5, 500_000, 50_000) }, chatgpt: { 'gpt-6.1-sol': c(2, 50_000, 5_000) } },
      };
      if (!localStorage.getItem('usage.seeded')) {
        localStorage.setItem('usage.book.v1', JSON.stringify(book));
        localStorage.setItem('usage.seeded', '1');
      }
    });
    await phone(page);
    await installFakeBackend(page, { priceTable: { currency: 'USD', as_of: '2026-12', providers: { openai: { models: { 'gpt-5.6-luna': { input: 10, output: 20 } } } } } });
    await signIn(page);
    await openUsage(page);
    // Today: 100k × $10/M + 10k × $20/M = $1.20
    await expect(page.getByTestId('usage-tasks')).toHaveText('Tasks: 1 (1 done)');
    await expect(page.getByTestId('usage-cost-openai')).toHaveText('Estimated AI provider cost: about $1.20');
    await expect(page.getByTestId('usage-estimate-note')).toContainText('as of 2026-12');
    await page.getByTestId('usage-period-week').click();
    await expect(page.getByTestId('usage-tasks')).toHaveText('Tasks: 3 (3 done)');
    await expect(page.getByTestId('usage-cost-chatgpt')).toHaveText('Estimated AI provider cost: included in your plan');
    await expect(page.getByTestId('usage-provider-chatgpt')).toContainText('ChatGPT plan');
    await page.getByTestId('usage-period-all').click();
    await expect(page.getByTestId('usage-tasks')).toHaveText('Tasks: 7 (7 done)');
    await expect(page.getByTestId('usage-cost-openai')).toHaveText('Estimated AI provider cost: about $6.00');
  });
});
