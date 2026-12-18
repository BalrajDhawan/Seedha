import fs from 'fs';
import path from 'path';

import { expect, test, type Page, type Route } from '@playwright/test';

import { installFakeBackend, signIn } from './fakeBackend';

/**
 * QA round 1 (docs/qa/TEST-CASES.md): edge cases on the web build that the milestone specs do not cover —
 * a second command while one is running (TC-CMD-1-4), and the home screen in landscape + dark mode + large
 * text (TC-PRIV-4-3). Screenshots go to docs/qa/artifacts/round1/ (only written when QA_SCREENSHOTS=1, so CI
 * never changes the working tree).
 */
const GEMINI_KEY = 'AIza' + 'SyFAKE-playwright-qa-round1-0123456789';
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
  pkg: 'com.google.android.deskclock',
  ts: 0,
  w: 1080,
  h: 2400,
  truncated: false,
  nodes: [{ i: 0, text: 'Alarms', cls: 'TextView', b: [0, 60, 1080, 200] }],
};
const ARTIFACTS = path.join(__dirname, '..', '..', 'docs', 'qa', 'artifacts', 'round1');
const shot = async (page: Page, name: string) => {
  if (process.env.QA_SCREENSHOTS !== '1') return;
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  await page.screenshot({ path: path.join(ARTIFACTS, `${name}.png`), fullPage: true });
};

async function phone(page: Page) {
  await page.addInitScript(
    ([p, s]) => {
      (window as unknown as { __PHONE_AGENT_MOCK__: unknown }).__PHONE_AGENT_MOCK__ = { permissions: p, screen: s, confirm: 'confirm' };
    },
    [ALL_ON, SCREEN] as const,
  );
}

async function connectGemini(page: Page) {
  await page.getByTestId('go-ai-home').click();
  await page.getByTestId('key-input-gemini').fill(GEMINI_KEY);
  await page.getByTestId('save-key-gemini').click();
  await expect(page.getByTestId('provider-gemini')).toContainText('✓ In use');
  await page.goBack();
}

test('TC-CMD-1-4: a second command while one is running is not started; the first finishes normally', async ({ page }) => {
  await phone(page);
  await installFakeBackend(page);
  let release: () => void = () => {};
  const held = new Promise<void>((r) => (release = r));
  let aiRequests = 0;
  await page.route('https://generativelanguage.googleapis.com/**', async (route: Route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    aiRequests += 1;
    const body = JSON.parse(route.request().postData() ?? '{}') as { contents?: unknown[] };
    // Connection test (one short request) answers at once; the task's first step waits for `release`.
    const isTask = JSON.stringify(body).includes('Task from the user');
    if (isTask && aiRequests <= 3) await held;
    const fc = JSON.stringify(body).includes('set_alarm') && (body.contents?.length ?? 0) > 2
      ? { name: 'done', args: { summary: 'Alarm set for 6:30 am.' } }
      : { name: 'set_alarm', args: { hour: 6, minute: 30 } };
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ candidates: [{ content: { parts: [{ functionCall: isTask ? fc : { name: 'done', args: { summary: 'ok' } } }] } }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 5 } }),
    });
  });
  await signIn(page);
  await connectGemini(page);
  await page.getByTestId('command-input').fill('Set alarm 6:30 am');
  await page.getByTestId('command-start').click();
  await expect(page.getByTestId('chat-running')).toBeVisible();
  await expect(page.getByTestId('command-start')).toBeDisabled();
  await page.getByTestId('command-input').fill('Timer 10 minutes');
  await page.getByTestId('command-start').click({ force: true });
  await page.getByTestId('command-input').press('Enter');
  await shot(page, 'second-command-while-running');
  release();
  await expect(page.getByTestId('history-item').last()).toContainText('Alarm set for 6:30 am.');
  await expect(page.getByTestId('history-item').filter({ hasText: 'Timer 10 minutes' })).toHaveCount(0);
});

test('TC-PRIV-4-3: landscape + dark mode + large text — home renders and Start can be reached', async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await installFakeBackend(page);
  await signIn(page);
  await page.getByTestId('go-settings').click();
  await page.getByTestId('go-display').click();
  await page.getByTestId('pref-largeText').click();
  await expect(page.getByTestId('pref-largeText-value')).toHaveText('On');
  await page.goto('/');
  const start = page.getByTestId('command-start');
  await start.scrollIntoViewIfNeeded();
  await expect(start).toBeVisible();
  await expect(start).toBeInViewport();
  // Text stays readable: the command box text colour is not the same as its background.
  const colors = await page.getByTestId('command-input').evaluate((el) => {
    const s = getComputedStyle(el);
    return { color: s.color, bg: getComputedStyle(el.parentElement ?? el).backgroundColor };
  });
  expect(colors.color).not.toBe(colors.bg);
  await shot(page, 'home-landscape-dark-large-text');
});
