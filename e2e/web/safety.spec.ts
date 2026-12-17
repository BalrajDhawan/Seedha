import { expect, test, type Page, type Route } from '@playwright/test';

import { installFakeBackend, signIn } from './fakeBackend';

/**
 * M5 safety screens on the web build (native module mocked): Settings → Safety (SAFE-1 levels,
 * Undo, the user's own payment / blocked apps, SAFE-3) and the activity log (SAFE-6), plus a task
 * in Ask first vs Fully automatic mode end to end through the mocked pill.
 */
const GEMINI_KEY = 'AIza' + 'SyFAKE-playwright-safety-0123456789a';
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
    { i: 0, id: 'conversation_contact_name', text: 'Mom', cls: 'TextView', b: [0, 60, 1080, 200], f: 'c' },
    { i: 1, id: 'entry', text: "I'll be late", desc: 'Message', cls: 'EditText', b: [20, 2220, 860, 2360], f: 'ce' },
    { i: 2, id: 'send', desc: 'Send', cls: 'ImageButton', b: [880, 2220, 1040, 2360], f: 'c' },
  ],
};
type Mock = { actions?: string[]; asked?: string[]; policy?: { levels: Record<string, string>; undo: boolean; paymentApps: string[] } };
const mock = (page: Page) => page.evaluate(() => (window as unknown as { __PHONE_AGENT_MOCK__: Mock }).__PHONE_AGENT_MOCK__);

async function phone(page: Page) {
  await page.addInitScript(
    ([p, s]) => {
      (window as unknown as { __PHONE_AGENT_MOCK__: unknown }).__PHONE_AGENT_MOCK__ = { permissions: p, screen: s, confirm: 'confirm' };
    },
    [ALL_ON, SCREEN] as const,
  );
}

async function geminiScript(page: Page, calls: { name: string; args: Record<string, unknown> }[]) {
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

async function connectGemini(page: Page) {
  await page.getByTestId('go-ai-home').click();
  await page.getByTestId('key-input-gemini').fill(GEMINI_KEY);
  await page.getByTestId('save-key-gemini').click();
  await expect(page.getByTestId('provider-gemini')).toContainText('✓ In use');
  await page.goBack();
}

const U3 = [
  { name: 'request_confirmation', args: { action: "Send 'I'll be late' to Mom on WhatsApp", index: 2 } },
  { name: 'tap', args: { index: 2 } },
  { name: 'done', args: { summary: "Sent 'I'll be late' to Mom." } },
];

test.describe('M5 safety on the web build', () => {
  test('Settings → Safety: Ask first is the default for messages, calls and deleting; the always-on limits are listed', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-safety').click();
    for (const k of ['message', 'call', 'delete']) {
      await expect(page.getByTestId(`level-${k}-ask`)).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByTestId(`level-${k}-auto`)).toHaveAttribute('aria-checked', 'false');
    }
    await expect(page.getByTestId('undo-value')).toHaveText('On');
    await expect(page.getByTestId('always-on')).toContainText('only messages or calls people you named');
    await expect(page.getByTestId('always-on')).toContainText('Payments aren’t supported yet');
    await expect(page.getByTestId('always-on')).toContainText('never opens payment, UPI, bank or wallet apps');
    await expect(page.getByTestId('always-on')).toContainText('If a screen shows money');
  });

  test('payments paused (owner decision): a payment task is refused before anything happens on the phone', async ({ page }) => {
    await phone(page);
    await installFakeBackend(page);
    await geminiScript(page, [{ name: 'open_app', args: { package: 'com.phonepe.app' } }]);
    await signIn(page);
    await connectGemini(page);
    await page.getByTestId('command-input').fill('Rahul ko 500 rupaye bhejo');
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('history-item').first()).toContainText("Payments aren't supported yet");
    const m = await mock(page);
    expect(m.actions ?? []).toEqual([]);
  });

  test('choosing Fully automatic for messages and switching Undo off are kept on the phone', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-safety').click();
    await page.getByTestId('level-message-auto').click();
    await expect(page.getByTestId('level-message-value')).toContainText('Does it without asking');
    await page.getByTestId('undo-switch').click();
    await expect(page.getByTestId('undo-value')).toHaveText('Off');
    await page.reload();
    await expect(page.getByTestId('level-message-auto')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('level-call-ask')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('undo-value')).toHaveText('Off');
  });

  test('the user can add a payment app from a Play Store link and remove it; nonsense is refused', async ({ page }) => {
    await installFakeBackend(page);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-safety').click();
    await page.getByTestId('app-input').fill('My bank');
    await page.getByTestId('add-payment-app').click();
    await expect(page.getByTestId('app-msg')).toContainText('not an app name');
    await page.getByTestId('app-input').fill('https://play.google.com/store/apps/details?id=com.example.bank&hl=en');
    await page.getByTestId('add-payment-app').click();
    await expect(page.getByTestId('list-paymentApps')).toContainText('com.example.bank');
    await expect(page.getByTestId('list-paymentApps')).toContainText('never opened');
    await page.getByTestId('remove-com.example.bank').click();
    await expect(page.getByTestId('list-paymentApps')).toHaveCount(0);
  });

  test('Ask first: the pill question says what, whom and where; the activity log shows the confirmed tap', async ({ page }) => {
    await phone(page);
    await installFakeBackend(page);
    await geminiScript(page, U3);
    await signIn(page);
    await connectGemini(page);
    await page.getByTestId('command-input').fill("WhatsApp Mom: I'll be late");
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('history-item').first()).toContainText("Sent 'I'll be late' to Mom.");
    const m = await mock(page);
    expect(m.asked).toEqual(['About to: send "I\'ll be late" to Mom on WhatsApp\nButton: "Send"']);
    expect(m.policy?.levels).toEqual({ message: 'ask', call: 'ask', delete: 'ask' });
    expect(m.policy?.paymentApps).toContain('com.phonepe.app');
    await page.getByTestId('go-activity-home').click();
    await expect(page.getByTestId('activity-task').first()).toContainText("WhatsApp Mom: I'll be late");
    await expect(page.getByTestId('activity-action').nth(1)).toHaveText('2. Tapped "Send" — confirmed by you');
  });

  test('Fully automatic: no question on the pill, the tap carries the Undo note; the log says automatic and can be cleared', async ({ page }) => {
    await phone(page);
    await installFakeBackend(page);
    await geminiScript(page, U3);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-safety').click();
    await page.getByTestId('level-message-auto').click();
    await page.goBack();
    await page.goBack();
    await connectGemini(page);
    await page.getByTestId('command-input').fill("WhatsApp Mom: I'll be late");
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('history-item').first()).toContainText("Sent 'I'll be late' to Mom.");
    const m = await mock(page);
    expect(m.asked ?? []).toEqual([]);
    expect(m.policy?.levels.message).toBe('auto');
    expect((m.actions ?? []).filter((a) => a.startsWith('tap:'))).toEqual(['tap:[1,2,"send \\"I\'ll be late\\" to Mom on WhatsApp"]']);
    await page.getByTestId('go-activity-home').click();
    await expect(page.getByTestId('activity-action').nth(1)).toHaveText('2. Tapped "Send" — automatic (your setting)');
    await page.getByTestId('activity-clear').click();
    await expect(page.getByTestId('activity-empty')).toBeVisible();
  });
});
