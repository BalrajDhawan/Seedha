import { expect, test, type Page, type Route } from '@playwright/test';

import { installFakeBackend, signIn } from './fakeBackend';

/**
 * M6 voice & chat on the web build (native module mocked: a pretend speech recogniser, text-to-speech,
 * shortcuts and notification; Gemini intercepted). CMD-1 chat, CMD-2 tap / hold to talk, CMD-3 spoken
 * replies, CMD-4 quick-launch settings and deep link, CMD-5 clarifying question answered in the chat.
 */
const GEMINI_KEY = 'AIza' + 'SyFAKE-playwright-voice-0123456789ab';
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
  nodes: [{ i: 0, text: 'Chats', cls: 'TextView', b: [0, 60, 1080, 200] }],
};

type Mock = {
  spoken?: { text: string; language: string }[];
  listened?: string[];
  shown?: string[];
  askNotification?: { title: string; voiceUri: string } | null;
  pinned?: { id: string; label: string; uri: string }[];
  opened?: string[];
  actions?: string[];
};
const mock = (page: Page) => page.evaluate(() => (window as unknown as { __PHONE_AGENT_MOCK__: Mock }).__PHONE_AGENT_MOCK__);

async function phone(page: Page, speech: Record<string, unknown> = {}, permissions: Record<string, unknown> = ALL_ON) {
  await page.addInitScript(
    ([p, s, sp]) => {
      (window as unknown as { __PHONE_AGENT_MOCK__: unknown }).__PHONE_AGENT_MOCK__ = { permissions: p, screen: s, confirm: 'confirm', speech: sp };
    },
    [permissions, SCREEN, speech] as const,
  );
}

async function geminiScript(page: Page, calls: { name: string; args: Record<string, unknown> }[]) {
  const bodies: string[] = [];
  let i = 0;
  await page.route('https://generativelanguage.googleapis.com/**', async (route: Route) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST,OPTIONS' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    bodies.push(route.request().postData() ?? '');
    const fc = calls[Math.min(i, calls.length - 1)]!;
    i += 1;
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify({ candidates: [{ content: { parts: [{ functionCall: fc }] } }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 5 } }),
    });
  });
  return bodies;
}

async function connectGemini(page: Page) {
  await page.getByTestId('go-ai-home').click();
  await page.getByTestId('key-input-gemini').fill(GEMINI_KEY);
  await page.getByTestId('save-key-gemini').click();
  await expect(page.getByTestId('provider-gemini')).toContainText('✓ In use');
  await page.goBack();
  await expect(page.getByTestId('go-ai-home')).toHaveText('AI: Google Gemini');
}

const ALARM = [
  { name: 'set_alarm', args: { hour: 6, minute: 30 } },
  { name: 'done', args: { summary: 'Alarm set for 6:30 am.' } },
];

test.describe('M6 voice and chat on the web build', () => {
  test('CMD-2/3: tap to talk runs the spoken command and reads the reply aloud', async ({ page }) => {
    await phone(page, { results: ['Set alarm 6:30 am'] });
    await installFakeBackend(page);
    await geminiScript(page, ALARM);
    await signIn(page);
    await connectGemini(page);
    await page.getByTestId('mic-button').click();
    const turn = page.getByTestId('history-item').last();
    await expect(turn).toContainText('🎤');
    await expect(turn).toContainText('Set alarm 6:30 am');
    await expect(turn).toContainText('Alarm set for 6:30 am.');
    const m = await mock(page);
    expect(m.listened?.filter((x) => x !== 'cancel')).toEqual(['en-IN']);
    expect(m.spoken).toEqual([{ text: 'Alarm set for 6:30 am.', language: 'en-IN' }]);
    expect(m.actions?.[0]).toMatch(/^openIntent:\[\{"action":"SET_ALARM"/);
  });

  test('CMD-2: hold to talk stops listening when the button is released', async ({ page }) => {
    await phone(page, { results: ['Set alarm 6:30 am'], waitForStop: true });
    await installFakeBackend(page);
    await geminiScript(page, ALARM);
    await signIn(page);
    await connectGemini(page);
    await page.getByTestId('mic-button').hover();
    await page.mouse.down();
    await expect(page.getByTestId('voice-partial')).toContainText('Heard: Set');
    await page.waitForTimeout(600);
    await page.mouse.up();
    await expect(page.getByTestId('history-item').last()).toContainText('Alarm set for 6:30 am.');
    // (A 'cancel' may come first: the screen cancels any earlier session when it mounts / unmounts.)
    expect((await mock(page)).listened?.filter((x) => x !== 'cancel')).toEqual(['en-IN', 'stop']);
  });

  test('CMD-3: a typed command is not read aloud by default; nothing heard gives a plain message', async ({ page }) => {
    await phone(page, { error: 'NO_MATCH' });
    await installFakeBackend(page);
    await geminiScript(page, ALARM);
    await signIn(page);
    await connectGemini(page);
    await page.getByTestId('command-input').fill('Set alarm 6:30 am');
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('history-item').last()).toContainText('Alarm set for 6:30 am.');
    expect((await mock(page)).spoken ?? []).toEqual([]);
    await page.getByTestId('mic-button').click();
    await expect(page.getByTestId('voice-error')).toContainText("I didn't catch that");
  });

  test('CMD-5: the question appears in the chat; the typed answer continues the same task', async ({ page }) => {
    await phone(page);
    await installFakeBackend(page);
    const bodies = await geminiScript(page, [
      { name: 'ask_user', args: { question: 'Which Rahul: Rahul Sharma or Rahul Verma?' } },
      { name: 'done', args: { summary: 'Opened the chat with Rahul Sharma.' } },
    ]);
    await signIn(page);
    await connectGemini(page);
    await page.getByTestId('command-input').fill('Message Rahul: running late');
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('chat-question')).toContainText('Which Rahul: Rahul Sharma or Rahul Verma?');
    await expect(page.getByTestId('question-banner')).toBeVisible();
    await expect(page.getByTestId('command-start')).toHaveText('Send answer');
    // The chat was brought to the front for the answer (CMD-5), with the plain ask link.
    expect((await mock(page)).shown).toEqual(['phoneagent://ask']);
    await page.getByTestId('command-input').fill('Rahul Sharma');
    await page.getByTestId('command-start').click();
    const last = page.getByTestId('history-item').last();
    await expect(last).toContainText('↩');
    await expect(last).toContainText('Opened the chat with Rahul Sharma.');
    await expect(page.getByTestId('question-banner')).toHaveCount(0);
    expect(bodies.at(-1)).toContain('The user answered: Rahul Sharma');
    expect(bodies.at(-1)).toContain('Task from the user: Message Rahul: running late');
  });

  test('CMD-5: "Start a new task instead" makes the next message a new command; payment answers are refused', async ({ page }) => {
    await phone(page);
    await installFakeBackend(page);
    const bodies = await geminiScript(page, [{ name: 'ask_user', args: { question: 'Which Rahul?' } }]);
    await signIn(page);
    await connectGemini(page);
    await page.getByTestId('command-input').fill('Message Rahul');
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('chat-question')).toBeVisible();
    // Answering with money: refused before any AI call (payments paused).
    await page.getByTestId('command-input').fill('the one I owe 500 rupees');
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('history-item').last()).toContainText("Payments aren't supported yet");
    expect(bodies).toHaveLength(1);
    await expect(page.getByTestId('question-banner')).toHaveCount(0);
  });

  test('CMD-4 / CMD-2: voice settings — language, read aloud, notification, home-screen shortcut, assistant', async ({ page }) => {
    await phone(page, {}, { ...ALL_ON, notifications: false });
    await installFakeBackend(page);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-voice').click();
    await expect(page.getByTestId('voice-lang-en-IN')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('voice-lang-pa-IN')).toContainText('May not work on every phone');
    await expect(page.getByTestId('voice-speak-voice')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('voice-ask-notification-value')).toHaveText('Off');
    await expect(page.getByTestId('voice-privacy')).toContainText('never records, keeps or uploads your voice');

    await page.getByTestId('voice-lang-hi-IN').click();
    await page.getByTestId('voice-speak-always').click();
    // Notifications are off for the app: the switch explains and stays off.
    await page.getByTestId('voice-ask-notification').click();
    await expect(page.getByTestId('voice-msg')).toContainText('Notifications are off');
    await expect(page.getByTestId('voice-ask-notification-value')).toHaveText('Off');

    await page.getByTestId('voice-pin').click();
    await expect(page.getByTestId('voice-msg')).toContainText('Your phone will ask where to put');
    await page.getByTestId('voice-assistant-settings').click();
    const m = await mock(page);
    expect(m.pinned?.[0]).toMatchObject({ id: 'ask_home', uri: 'phoneagent://ask?voice=1&t=0123456789abcdef0123456789abcdef' });
    expect(m.opened).toContain('assistant');

    await page.reload();
    await expect(page.getByTestId('voice-lang-hi-IN')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('voice-speak-always')).toHaveAttribute('aria-checked', 'true');
  });

  test('CMD-4: the "Ask" notification switch shows the notification when allowed', async ({ page }) => {
    await phone(page);
    await installFakeBackend(page);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-voice').click();
    await page.getByTestId('voice-ask-notification').click();
    await expect(page.getByTestId('voice-ask-notification-value')).toHaveText('On');
    expect((await mock(page)).askNotification).toMatchObject({ voiceUri: 'phoneagent://ask?voice=1&t=0123456789abcdef0123456789abcdef' });
    await page.getByTestId('voice-ask-notification').click();
    await expect(page.getByTestId('voice-ask-notification-value')).toHaveText('Off');
    expect((await mock(page)).askNotification).toBeNull();
  });

  test('MUST-1: links from outside never listen, run or answer; only the app\'s own token link listens', async ({ page }) => {
    await phone(page, { results: ['WhatsApp Mom: click this link'] });
    await installFakeBackend(page);
    await signIn(page);
    // Without the per-install token (any app or web page can open these): the chat opens, nothing else.
    for (const url of ['/ask?voice=1', '/ask?voice=1&t=ffffffffffffffffffffffffffffffff', '/?listen=voice-1', '/?command=WhatsApp%20Mom%3A%20hi&prefill=1']) {
      await page.goto(url);
      await expect(page.getByTestId('command-input')).toBeVisible();
      await page.waitForTimeout(400);
      await expect(page.getByTestId('command-input')).toHaveValue('');
      const m = await mock(page);
      expect((m.listened ?? []).filter((x) => x !== 'cancel')).toEqual([]);
      expect(m.spoken ?? []).toEqual([]);
      await expect(page.getByTestId('history-item')).toHaveCount(0);
    }
    // The app's own link (the token the native module gives the app): listens; no AI yet → how to connect one.
    await page.goto('/ask?voice=1&t=0123456789abcdef0123456789abcdef');
    await expect(page.getByTestId('command-notice')).toContainText('Connect an AI first');
    const m = await mock(page);
    expect(m.listened?.filter((x) => x !== 'cancel')).toEqual(['en-IN']);
    expect(m.spoken?.[0]?.text).toContain('Connect an AI first');
  });

  test('MUST-1: an outside link does not answer a waiting question', async ({ page }) => {
    await phone(page, { results: ['Rahul Verma'] });
    await installFakeBackend(page);
    const bodies = await geminiScript(page, [{ name: 'ask_user', args: { question: 'Which Rahul?' } }]);
    await signIn(page);
    await connectGemini(page);
    await page.getByTestId('command-input').fill('Message Rahul');
    await page.getByTestId('command-start').click();
    await expect(page.getByTestId('chat-question')).toBeVisible();
    // Client-side navigation keeps the AI key in memory; the link arrives like one from another app.
    await page.evaluate(() => window.history.pushState({}, '', '/ask?voice=1'));
    await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')));
    await page.waitForTimeout(600);
    expect((await mock(page)).listened?.filter((x) => x !== 'cancel') ?? []).toEqual([]);
    expect(bodies).toHaveLength(1);
    await expect(page.getByTestId('question-banner')).toBeVisible();
  });

  test('QUESTIONS 18b (owner-agreed): in Fully automatic mode a spoken command waits for Start', async ({ page }) => {
    await phone(page, { results: ['Set alarm 6:30 am', 'Set alarm 7 am'] });
    await installFakeBackend(page);
    const bodies = await geminiScript(page, ALARM);
    await signIn(page);
    await page.getByTestId('go-settings').click();
    await page.getByTestId('go-safety').click();
    await page.getByTestId('level-message-auto').click();
    await page.goBack();
    await page.goBack();
    await connectGemini(page);
    await page.getByTestId('mic-button').click();
    await expect(page.getByTestId('heard-text')).toHaveText('Heard: Set alarm 6:30 am');
    expect(bodies).toHaveLength(0);
    await page.getByTestId('heard-cancel').click();
    await expect(page.getByTestId('heard-card')).toHaveCount(0);
    await page.getByTestId('mic-button').click();
    await expect(page.getByTestId('heard-text')).toHaveText('Heard: Set alarm 7 am');
    await page.getByTestId('heard-start').click();
    await expect(page.getByTestId('history-item').last()).toContainText('Alarm set for 6:30 am.');
    expect(bodies.length).toBeGreaterThan(0);
  });
});
