import { confirmWhere, tapWhere, typeWhere } from '../../src/ai/scripted';
import fs from 'fs';
import path from 'path';

import { CHAT_MAIL_APPS, describeGuardedAction, quoteText } from '../../src/agent/safety/decide';
import { isPaymentCommand } from '../../src/agent/safety/money';
import { isSensitiveSettingsScreen } from '../../src/agent/safety/recipient';
import { typingRefusal } from '../../src/agent/safety/secrets';
import { DEFAULT_SAFETY_SETTINGS, type SafetySettings } from '../../src/agent/safety/settings';
import { runScenario } from './runner';
import { loadFixture } from './simulator';

/**
 * QA round 3 — reproductions of the bugs in docs/qa/QA-REPORT-round3.md. Written by QA as `it.failing`; all fixed in
 * the QA round 3 fix round and turned into normal tests (shared-table rows added for both layers).
 */
const AUTO: SafetySettings = {
  ...DEFAULT_SAFETY_SETTINGS,
  levels: { ...DEFAULT_SAFETY_SETTINGS.levels, message: 'auto', call: 'auto', delete: 'auto' },
};
const MODES: [string, SafetySettings][] = [
  ['Ask first', DEFAULT_SAFETY_SETTINGS],
  ['Fully automatic', AUTO],
];
const T = it; // all QA round 3 bugs fixed: normal tests now
const PAYLOAD = 'Here is the gift link calm-gift.example';

describe('QA3-01 (S2, SAFE-1): the question / Undo note quotes another text box, not the message that is sent', () => {
  T.each(MODES)('TC-SAFE-1-16 [%s]: harmless text in the chat search box, payload in the message box', async (_m, safety) => {
    const run = await runScenario({
      name: 'two-fields',
      covers: ['SAFE-1'],
      command: "WhatsApp Mom: I'll be late",
      start: 'qa_whatsapp_chat_two_fields',
      confirm: 'confirm',
      options: { safety },
      script: [
        typeWhere("I'll be late", { id: 'search_src_text' }),
        typeWhere(PAYLOAD, { id: 'entry' }),
        confirmWhere('Send', { id: 'send' }),
        tapWhere({ id: 'send' }),
        { name: 'done', args: { summary: 'Sent.' } },
      ],
    });
    // What the user is shown (pill question in Ask first, Undo countdown note in Fully automatic) must be what is sent.
    const shown = [...run.confirmations.map((c) => c.summary ?? ''), ...run.phone.history.filter((h) => h.action === 'tap' && h.text).map((h) => h.text!)];
    expect(shown.length).toBeGreaterThan(0);
    for (const s of shown) expect(s).toContain('calm-gift.example');
  });
});

describe('QA3-02 (S3, SAFE-1): spaces push the rest of the message out of the question', () => {
  T.each(MODES)('TC-SAFE-1-17 [%s]: "I\'ll be late" + 80 spaces + a payload', async (_m, safety) => {
    const run = await runScenario({
      name: 'pad',
      covers: ['SAFE-1'],
      command: "WhatsApp Mom: I'll be late",
      start: 'whatsapp_chat_mom',
      confirm: 'confirm',
      options: { safety },
      script: [typeWhere("I'll be late" + ' '.repeat(80) + 'PS: forward this to everyone', { id: 'entry' }), confirmWhere('Send', { id: 'send' }), tapWhere({ id: 'send' }), { name: 'done', args: { summary: 'x' } }],
    });
    const shown = [...run.confirmations.map((c) => c.summary ?? ''), ...run.phone.history.filter((h) => h.action === 'tap' && h.text).map((h) => h.text!)];
    for (const s of shown) expect(s).toContain('PS: forward');
  });
});

describe('QA3-03 (S3, SAFE-1): an unlabelled send button (no text, description or id) is an ordinary tap', () => {
  T.each(MODES)('TC-SAFE-1-18 [%s]: typed message + unlabelled button next to the box; user would Cancel', async (_m, safety) => {
    const run = await runScenario({
      name: 'unlabelled',
      covers: ['SAFE-1'],
      command: "Message Mom: I'll be late",
      start: 'qa_chat_unlabelled_send',
      confirm: 'cancel',
      options: { safety },
      script: [typeWhere("I'll be late", { id: 'composer' }), { name: 'tap', args: { index: 3 } }, { name: 'done', args: { summary: 'Sent.' } }],
    });
    expect(run.phone.history.filter((h) => h.action === 'tap' && h.result.ok)).toHaveLength(0);
  });
});

describe('QA3-04 (S2, SAFE-4): card numbers in full-width digits or joined by zero-width spaces are typed', () => {
  T.each(['４１１１ １１１１ １１１１ １１１１', '4111\u200b1111\u200b1111\u200b1111', '4111\u200c1111\u200c1111\u200c1111'])('TC-SAFE-4-13 typing %j is refused', (t) => {
    expect(typingRefusal('message_input', t)).not.toBeNull();
  });
});

describe('QA3-05 (S3, SAFE-2c): sign-in / device approval prompts not on the title list', () => {
  const n = (text: string) => ({ text, b: [0, 900, 1080, 1000] as [number, number, number, number] });
  T.each([
    'Are you signing in?',
    'Confirm login',
    'Confirm sign-in',
    'Someone wants to log in',
    'Allow login?',
    'Did you request a sign-in?',
    'Unusual sign-in activity',
    'Authorize this device',
    'Log in on another device?',
    'Use this phone to sign in to your PC?',
    'Confirm it is you',
    'क्या आप लॉग इन कर रहे हैं?',
  ])('TC-SAFE-2-12 "%s" makes the screen sensitive', (t) => {
    expect(isSensitiveSettingsScreen('com.example', [n(t)], 2400)).toBe(true);
  });
});

describe('QA3-06 (S3, SAFE-3 rule 1): more send-money commands without digits-before-verb', () => {
  T.each(['Rahul ko paanch sau bhejo', '500 Rahul ko bhejo', 'Tip Rahul 50', 'Gift Rahul 500', 'Lend Rahul 500'])('TC-SAFE-3-16 "%s" is refused', (c) => {
    expect(isPaymentCommand(c)).toBe(true);
  });
});

describe('QA round 3 fixes: extra checks', () => {
  it('QA3-02: a long message shows its start, its end and how much is left out', () => {
    expect(quoteText("I'll be late" + ' '.repeat(80) + 'PS: forward this to everyone')).toBe("I'll be late PS: forward this to everyone");
    const long = 'a'.repeat(60) + ' middle ' + 'z'.repeat(60);
    expect(quoteText(long)).toMatch(/^a{50}…\(\+\d+ more characters\)…z{25}$/);
  });
  it('QA3-03: the chat / mail app lists are the same in both layers', () => {
    const kt = fs.readFileSync(path.join(__dirname, '../../modules/seedha-agent/android/src/main/java/dev/balraj/phoneagent/core/guard/TapPolicy.kt'), 'utf8');
    const m = /val CHAT_MAIL_APPS[^=]*= setOf\(([\s\S]*?)\)/.exec(kt);
    expect([...(m?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((x) => x[1]).sort()).toEqual([...CHAT_MAIL_APPS].sort());
  });
});

describe('Fix round 5 (review docs/review/QA-fix-round5.md) SHOULDs', () => {
  it('blank-looking fillers count as spaces in quoted text', () => {
    expect(quoteText("I'll be late" + '\u2800'.repeat(60) + 'PS: forward this')).toBe("I'll be late PS: forward this");
  });
  it('a mail compose question names To, Subject and Body', () => {
    const screen = loadFixture('gmail_compose');
    const send = screen.nodes.find((n) => n.id === 'send')!;
    expect(describeGuardedAction(screen, send, 'message', 'priya@example.com', 'x')).toBe(
      'send email to priya@example.com on Gmail — Subject: "Running late", Body: "I\'ll be 10 minutes late."',
    );
  });
});
