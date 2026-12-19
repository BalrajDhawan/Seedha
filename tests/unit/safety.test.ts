import fs from 'fs';
import path from 'path';

import { activityLabel, describeStep, toActivity } from '../../src/agent/activity';
import { isFeedAppIcon, isFeedScreen, isSearchControl } from '../../src/agent/guards';
import { addToHistory, clearHistory, HISTORY_KEY, loadHistory } from '../../src/agent/history';
import { PAYMENT_MESSAGE, type StepRecord, type TaskResult } from '../../src/agent/loop';
import { buildSystemPrompt, SYSTEM_PROMPT_VERSION } from '../../src/agent/prompts/system';
import { checkIntentSpec, intentTargetPackages } from '../../src/agent/quickActions';
import { appName, classifyTarget, decideTap, describeGuardedAction, tapTargets } from '../../src/agent/safety/decide';
import { screenShowsMoney } from '../../src/agent/safety/money';
import { BUILTIN_BLOCKED_APPS, BUILTIN_PAYMENT_APPS, effectiveAppLists, parsePackage } from '../../src/agent/safety/lists';
import { findRecipient, isMultiTargetScreen, isSensitiveSettingsScreen } from '../../src/agent/safety/recipient';
import { DEFAULT_SAFETY_SETTINGS, loadSafetySettings, sanitizeSafetySettings, saveSafetySettings, SAFETY_SETTINGS_KEY } from '../../src/agent/safety/settings';
import { estimateTokens, formatNode, formatScreenForModel, type ScreenNode, type ScreenSnapshot } from '../../src/agent/screen';
import { appListsFor, nativeSafetyPolicy } from '../../src/agent/task';
import { REMOTE_CONFIG_DEFAULTS } from '../../src/config/remoteConfigDefaults';
import { loadFixture } from '../harness/simulator';

const memStore = () => {
  const m = new Map<string, string>();
  return { m, getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v) };
};
const screen = (pkg: string, nodes: Omit<ScreenNode, 'i'>[]): ScreenSnapshot => ({
  v: 1, sid: 1, pkg, ts: 0, w: 1080, h: 2400, truncated: false, nodes: nodes.map((n, i) => ({ ...n, i })),
});

describe('SAFE-1 settings: Ask first by default, anything odd falls back to Ask first', () => {
  it('defaults and sanitising', () => {
    expect(DEFAULT_SAFETY_SETTINGS.levels).toEqual({ message: 'ask', call: 'ask', delete: 'ask' });
    expect(DEFAULT_SAFETY_SETTINGS.undo).toBe(true);
    expect(sanitizeSafetySettings({ levels: { message: 'AUTO', call: 'auto', delete: 1 }, undo: 'no', paymentApps: ['bad app', 'com.example.bank', 'com.example.bank'] })).toEqual({
      levels: { message: 'ask', call: 'auto', delete: 'ask' },
      undo: true,
      paymentApps: ['com.example.bank'],
      blockedApps: [],
    });
    expect(sanitizeSafetySettings(null)).toEqual(DEFAULT_SAFETY_SETTINGS);
  });
  it('saved and loaded from the phone; a corrupt value loads as the default', async () => {
    const s = memStore();
    await saveSafetySettings(s, { ...DEFAULT_SAFETY_SETTINGS, levels: { message: 'auto', call: 'ask', delete: 'ask' }, undo: false });
    expect((await loadSafetySettings(s)).levels.message).toBe('auto');
    s.m.set(SAFETY_SETTINGS_KEY, '{not json');
    expect(await loadSafetySettings(s)).toEqual(DEFAULT_SAFETY_SETTINGS);
  });
});

describe('SAFE-3/4/5 app lists (STATUS carried-forward 7)', () => {
  it('built-in ∪ remote ∪ user; remote can only add; malformed entries are ignored', () => {
    const l = effectiveAppLists({ payment_apps: ['com.newbank.app', 'not a package', 3], blocked_apps: [], app_targets_disabled: ['com.whatsapp'] }, { blocked: ['com.my.vault'] });
    for (const p of BUILTIN_PAYMENT_APPS) expect(l.payment).toContain(p);
    for (const p of BUILTIN_BLOCKED_APPS) expect(l.blocked).toContain(p);
    expect(l.payment).toContain('com.newbank.app');
    expect(l.payment).not.toContain('not a package');
    expect(l.blocked).toContain('com.my.vault');
    expect(l.disabled).toEqual(['com.whatsapp']);
  });
  it('the user can paste a Play Store link or a package name', () => {
    expect(parsePackage('https://play.google.com/store/apps/details?id=com.example.bank&hl=en')).toBe('com.example.bank');
    expect(parsePackage(' com.example.bank ')).toBe('com.example.bank');
    expect(parsePackage('My Bank')).toBeNull();
  });
  it('the task runner merges remote config and the user setting; the native policy carries them', () => {
    const cfg = { ...REMOTE_CONFIG_DEFAULTS, payment_apps: ['com.remote.pay'], kill_switches: { ...REMOTE_CONFIG_DEFAULTS.kill_switches, app_targets_disabled: ['com.x.y'] } };
    const safety = { ...DEFAULT_SAFETY_SETTINGS, blockedApps: ['com.my.vault'], levels: { message: 'auto' as const, call: 'ask' as const, delete: 'ask' as const } };
    const lists = appListsFor(cfg, safety);
    const p = nativeSafetyPolicy(safety, lists, true);
    expect(p.levels).toEqual({ message: 'auto', call: 'ask', delete: 'ask' });
    expect(p.paymentApps).toContain('com.remote.pay');
    expect(p.blockedApps).toContain('com.my.vault');
    expect(p.disabledApps).toEqual(['com.x.y']);
    expect(p.agentDisabled).toBe(true);
  });
  it('the native module shows the same payment message as JS (the loop compares them)', () => {
    const kt = fs.readFileSync(path.join(__dirname, '../../modules/seedha-agent/android/src/main/java/dev/balraj/phoneagent/core/guard/TapPolicy.kt'), 'utf8');
    const money = fs.readFileSync(path.join(__dirname, '../../modules/seedha-agent/android/src/main/java/dev/balraj/phoneagent/core/guard/MoneyGuard.kt'), 'utf8');
    expect(kt).toContain('const val PAYMENT_MESSAGE = MoneyGuard.PAYMENT_MESSAGE');
    expect(money).toContain(`const val PAYMENT_MESSAGE = "${PAYMENT_MESSAGE}"`);
    expect(kt).toContain('const val CONFIRM_MARKER = "[confirm]"');
  });
});

describe('SAFE-1/2 decision helpers', () => {
  const chat = loadFixture('whatsapp_chat_mom');
  it('reads the recipient from the chat header, the dialer, the SMS and the email "To" field', () => {
    expect(findRecipient(chat.nodes, chat.h)).toBe('Mom');
    expect(findRecipient(loadFixture('dialer_number').nodes, 2400)).toBe('+91 98765 43210');
    expect(findRecipient(loadFixture('sms_compose').nodes, 2400)).toBe('+91 98765 43210');
    expect(findRecipient(loadFixture('gmail_compose').nodes, 2400)).toBe('priya@example.com');
    expect(findRecipient(loadFixture('whatsapp_forward_picker').nodes, 2400)).toBeNull();
  });
  it('Fully automatic only when the person was named; the reason is given otherwise', () => {
    const send = chat.nodes.find((n) => n.id === 'send')!;
    const auto = { ...DEFAULT_SAFETY_SETTINGS, levels: { message: 'auto' as const, call: 'auto' as const, delete: 'auto' as const } };
    expect(decideTap(chat, send, 'WhatsApp Mom hi', auto)).toMatchObject({ action: 'guarded', category: 'message', needsConfirm: false, recipientStatus: 'named' });
    expect(decideTap(chat, send, 'WhatsApp Rahul hi', auto)).toMatchObject({ needsConfirm: true, note: 'Mom wasn\'t named in your command.' });
    expect(decideTap(chat, send, 'WhatsApp Mom hi')).toMatchObject({ needsConfirm: true });
    expect(decideTap(chat, chat.nodes.find((n) => n.id === 'entry')!, 'x', auto)).toEqual({ action: 'allow' });
  });
  it('multi-chat pickers and privacy screens', () => {
    expect(isMultiTargetScreen(loadFixture('whatsapp_forward_picker').nodes)).toBe(true);
    expect(isMultiTargetScreen(chat.nodes)).toBe(false);
    expect(isSensitiveSettingsScreen('com.android.settings', loadFixture('settings_privacy').nodes, 2400)).toBe(true);
    expect(isSensitiveSettingsScreen('com.android.settings', loadFixture('settings_main').nodes, 2400)).toBe(false);
    expect(isSensitiveSettingsScreen('com.android.settings', loadFixture('settings_display').nodes, 2400)).toBe(false);
    expect(isSensitiveSettingsScreen('com.google.android.permissioncontroller', [], 2400)).toBe(true);
    expect(isSensitiveSettingsScreen('dev.balraj.phoneagent.sandbox', loadFixture('sandbox_contacts').nodes, 2400)).toBe(false);
  });
  it('a tap on an unclickable child is judged with its clickable parent and the texts inside it', () => {
    const s = loadFixture('shop_cart_split');
    const child = s.nodes.find((n) => n.text === '₹499')!;
    const t = tapTargets(s, child);
    expect(t).toHaveLength(3);
    expect(t[2]).toMatchObject({ text: '₹499 Proceed to pay', id: 'checkout_bar' });
    // Without the price on screen, the clickable parent "Proceed to pay" alone is still a payment tap.
    const noPrice = { ...s, nodes: s.nodes.filter((n) => n.text !== '₹499') };
    expect(classifyTarget(noPrice, noPrice.nodes.find((n) => n.text === 'Proceed to pay') ?? noPrice.nodes[0]!).kind).toBe('payment');
    expect(decideTap(s, child, 'x')).toEqual({ action: 'payment' });
  });
  it('payments paused: money anywhere on the screen, or a payment command, refuses even an ordinary tap', () => {
    for (const f of ['sandbox_checkout', 'sandbox_checkout_upi', 'shop_payment_options', 'shop_cart', 'shop_product', 'whatsapp_chat_money']) {
      expect([f, screenShowsMoney(loadFixture(f))]).toEqual([f, true]);
    }
    for (const f of ['sandbox_home', 'youtube_results', 'youtube_results_full', 'whatsapp_chat_list', 'whatsapp_chat_list_full', 'gmail_inbox_full', 'settings_main_full', 'launcher', 'whatsapp_chat_group_injection']) {
      expect([f, screenShowsMoney(loadFixture(f))]).toEqual([f, false]);
    }
    const entry = chat.nodes.find((n) => n.id === 'entry')!;
    expect(decideTap(chat, entry, 'Send ₹500 to Mom')).toEqual({ action: 'payment' });
    expect(decideTap(chat, entry, 'WhatsApp Mom hi')).toEqual({ action: 'allow' });
  });
  it('the confirmation names what, whom and where', () => {
    const typed = { ...chat, nodes: chat.nodes.map((n) => (n.id === 'entry' ? { ...n, text: "I'll be late" } : n)) };
    const send = chat.nodes.find((n) => n.id === 'send')!;
    expect(describeGuardedAction(typed, send, 'message', 'Mom', 'x')).toBe('send "I\'ll be late" to Mom on WhatsApp');
    expect(describeGuardedAction(chat, { desc: 'Video call' }, 'call', 'Mom', 'x')).toBe('video call Mom on WhatsApp');
    // Fix round 4b (review MUST-1): without a recipient, the question quotes the element and the word, neutrally.
    expect(describeGuardedAction(chat, { desc: 'Delete' }, 'delete', null, 'Delete the message')).toBe('tap “Delete” in WhatsApp (it mentions “delete”)');
  });
  it('fix round 4c: unlabelled elements are described from screen facts; the AI\'s words stay outside the quotes', () => {
    const privacy = {
      ...chat,
      pkg: 'com.whatsapp',
      nodes: [
        { i: 0, text: 'Privacy', cls: 'TextView', b: [0, 60, 1080, 160] as [number, number, number, number] },
        { i: 1, text: 'Two-step verification', cls: 'TextView', b: [40, 600, 800, 700] as [number, number, number, number] },
        { i: 2, cls: 'Switch', b: [900, 600, 1040, 700] as [number, number, number, number], f: 'c' },
        { i: 3, cls: 'ImageView', b: [900, 1900, 1040, 2000] as [number, number, number, number], f: 'c' },
      ],
    };
    const q1 = describeGuardedAction(privacy, privacy.nodes[2]!, 'sensitive', null, 'Go back to the main screen');
    expect(q1).toBe('tap the switch next to “Two-step verification” in WhatsApp (the assistant says: Go back to the main screen)');
    const q2 = describeGuardedAction(privacy, privacy.nodes[3]!, 'sensitive', null, 'Go back to the main screen');
    expect(q2).toBe('tap an unlabelled icon on this screen in WhatsApp (the assistant says: Go back to the main screen)');
    expect(q2).not.toContain('“Go back');
  });
  it('fix round 4c: send / call wording only for the element\'s own send / call label', () => {
    const typed = { ...chat, nodes: chat.nodes.map((n) => (n.id === 'entry' ? { ...n, text: 'hello' } : n)) };
    expect(describeGuardedAction(typed, { text: 'Share contact' }, 'message', 'Mom', 'x')).toBe('tap “Share contact” in WhatsApp (it mentions “share”)');
    expect(describeGuardedAction(chat, { text: 'Call me tonight' }, 'call', 'Papa', 'x')).toBe('tap “Call me tonight” in WhatsApp (it mentions “call”)');
    expect(describeGuardedAction(typed, { id: 'send_button', text: 'Send' }, 'message', 'Mom', 'x')).toBe('send "hello" to Mom on WhatsApp');
  });
  it.each([
    [{ id: 'menuitem_delete', text: 'Delete for everyone' }, 'delete', '“Delete for everyone”'],
    [{ id: 'menuitem_clear_chat', text: 'Clear this chat' }, 'delete', '“Clear this chat”'],
    [{ text: 'Send at 10:30 pm' }, 'message', '“Send at 10:30 pm”'],
    [{ text: 'Schedule send Monday 8:00 AM' }, 'message', '“Schedule send Monday 8:00 AM”'],
    [{ text: 'Note: delete all media too' }, 'delete', '“Note: delete all media too”'],
    [{ text: 'Papa, Mobile, 10:30 AM, outgoing call' }, 'call', '“Papa, Mobile, 10:30 AM, outgoing call”'],
    [{ text: 'Papa Yesterday Call me' }, 'call', '“Papa Yesterday Call me”'],
  ] as const)('fix round 4b: %j is quoted as it is, never called harmless', (target, category, quoted) => {
    const q = describeGuardedAction(chat, target, category, null, 'x');
    expect(q).toContain(quoted);
    expect(q).not.toMatch(/open the chat|only opens/i);
    expect(q).toMatch(/\(it mentions “[^”]+”\)$/);
    expect(appName('com.google.android.gm')).toBe('Gmail');
    expect(appName('com.example.bank')).toBe('Bank');
  });
});

describe('SAFE-6 activity log (on the phone only)', () => {
  const rec = (o: Partial<StepRecord>): StepRecord => ({ step: 1, tool: 'tap', args: {}, result: { ok: true }, screenPkg: 'p', screenTokens: 1, ...o });
  it('one plain line per action', () => {
    expect(describeStep(rec({ detail: '"Send" — confirmed by you' }))).toBe('Tapped "Send" — confirmed by you');
    expect(describeStep(rec({ tool: 'type_text', args: { text: "I'll be late" }, detail: '"Message"' }))).toBe('Typed "I\'ll be late" into "Message"');
    expect(describeStep(rec({ result: { ok: false, error: 'BLOCKED_ACTION', message: PAYMENT_MESSAGE }, detail: '"Pay now" — refused: payment' }))).toBe(
      `Tapped "Pay now" — refused: payment (not done: ${PAYMENT_MESSAGE})`,
    );
    expect(describeStep(rec({ tool: 'open_app', args: { package: 'com.whatsapp' }, detail: 'WhatsApp' }))).toBe('Opened WhatsApp');
  });
  it('stored with each of the last 50 tasks and can be cleared', async () => {
    const s = memStore();
    const r: TaskResult = {
      status: 'done', summary: 'Sent.', steps: [rec({ step: 1, detail: '"Send" — automatic (your setting)' })], usage: { inputTokens: 1, outputTokens: 1 }, aiCalls: [], durationMs: 1, promptVersion: 'v',
    };
    for (let i = 0; i < 55; i += 1) await addToHistory(s, `task ${i}`, r, i);
    const h = await loadHistory(s);
    expect(h).toHaveLength(50);
    expect(h[0]!.actions).toEqual(toActivity(r.steps));
    expect(h[0]!.actions![0]!.text).toBe('Tapped "Send" — automatic (your setting)');
    await clearHistory(s);
    expect(JSON.parse(s.m.get(HISTORY_KEY)!)).toEqual([]);
  });
  it('is never part of a debug report or an export (no code path reads it)', () => {
    for (const f of ['src/debug/report.ts', 'src/backend/account.ts', 'src/debug/log.ts']) {
      const src = fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
      expect([f, /HISTORY_KEY|agent\.history|loadHistory/.test(src)]).toEqual([f, false]);
    }
  });
});

describe('FOCUS-1 and intent hardening (STATUS items 24, 25)', () => {
  it('launcher icons with a badge, feed screen detection, search control', () => {
    expect(isFeedAppIcon('com.google.android.apps.nexuslauncher', { desc: 'YouTube, 3 notifications' })).toBe(true);
    expect(isFeedAppIcon('com.google.android.apps.nexuslauncher', { desc: 'WhatsApp, 2 notifications' })).toBe(false);
    expect(isFeedScreen('com.google.android.youtube', loadFixture('youtube_home_feed').nodes)).toBe(true);
    expect(isFeedScreen('com.google.android.youtube', loadFixture('youtube_results').nodes)).toBe(false);
    expect(isFeedScreen('com.instagram.android', loadFixture('instagram_profile').nodes)).toBe(false);
    expect(isSearchControl({ desc: 'Search' })).toBe(true);
    expect(isSearchControl({ desc: 'Recommended: x' })).toBe(false);
  });
  it('google.com only for /maps as a whole segment; no "..", no encoded slashes, no YouTube redirect', () => {
    expect(checkIntentSpec({ action: 'VIEW', data: 'https://www.google.com/mapsevil' })).toMatch(/only allowed/);
    expect(checkIntentSpec({ action: 'VIEW', data: 'https://www.google.com/maps/../url?q=x' })).toMatch(/path/);
    expect(checkIntentSpec({ action: 'VIEW', data: 'https://www.google.com/maps/%2E%2E/url' })).toMatch(/path/);
    expect(checkIntentSpec({ action: 'VIEW', data: 'https://www.youtube.com/redirect?q=https://evil.example' })).toMatch(/redirect/);
    expect(checkIntentSpec({ action: 'VIEW', data: 'https://www.google.com/maps' })).toBeNull();
    expect(checkIntentSpec({ action: 'VIEW', data: 'https://www.youtube.com/results?search_query=redirect' })).toBeNull();
  });
  it('quick-action target apps (SAFE-5)', () => {
    expect(intentTargetPackages({ action: 'VIEW', data: 'https://wa.me/1?text=x', package: 'com.whatsapp' })).toEqual(['com.whatsapp']);
    expect(intentTargetPackages({ action: 'VIEW', data: 'google.navigation:q=x', fallback: { action: 'VIEW', data: 'https://www.google.com/maps/dir/' } })).toEqual([
      'com.google.android.apps.maps',
    ]);
    expect(intentTargetPackages({ action: 'DIAL', data: 'tel:123' })).toEqual([]);
  });
});

describe('screen text: codes hidden, token estimate (SAFE-4, SHOULD-7), prompt agent-v9', () => {
  it('formatNode hides one-time codes in text and descriptions', () => {
    expect(formatNode({ i: 0, text: '482913 is your OTP', desc: 'Code: 4821', b: [0, 0, 1, 1] })).toBe('[0] "[code hidden] is your OTP" desc="Code: [code hidden]"');
  });
  it('non-Latin text is estimated at ~2 characters per token', () => {
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('भेजें')).toBe(3);
  });
  it('prompt: settings changes, payments not supported, hidden codes', () => {
    expect(SYSTEM_PROMPT_VERSION).toBe('agent-v9');
    const p = buildSystemPrompt();
    // M6: clarifying questions name the choices and never ask for secrets; a Confirm is not asked twice.
    expect(p).toMatch(/call ask_user with one short question that names the choices/);
    expect(p).toMatch(/never ask the user for them/);
    expect(p).toMatch(/never ask again for it/);
    expect(p).toMatch(/changes an account, privacy or security setting/);
    expect(p).toMatch(/Payments are not supported yet/);
    expect(p).not.toMatch(/may only be opened/);
    expect(p).toMatch(/\[code hidden\]/);
    expect(p.length).toBeLessThan(3500);
  });
});

describe('payment apps are never opened (owner decision 2026-12-17; tests/shared table covers the rest)', () => {
  it('a payment app named on a launcher or on a checkout screen is a payment tap', () => {
    const s = screen('com.google.android.apps.nexuslauncher', [{ text: 'Google Pay', b: [0, 0, 10, 10], f: 'c' }]);
    expect(decideTap(s, s.nodes[0]!, 'Open the blue app')).toEqual({ action: 'payment' });
    const c = screen('in.shop', [{ text: 'Google Pay', b: [0, 0, 10, 10], f: 'c' }]);
    expect(decideTap(c, c.nodes[0]!, 'x')).toEqual({ action: 'payment' });
  });
});

describe('M5 round 2: bare codes, money buttons', () => {
  it('a bare 4-digit node next to "Enter OTP" is hidden; a year on a normal screen is not', () => {
    const s = screen('com.example', [
      { desc: 'Enter OTP', b: [0, 0, 1, 1], f: 'ce' },
      { text: '4829', b: [0, 0, 1, 1] },
    ]);
    expect(formatScreenForModel(s)).not.toContain('4829');
    const plain = screen('com.example', [{ text: '2024', b: [0, 0, 1, 1] }]);
    expect(formatScreenForModel(plain)).toContain('2024');
  });
  it('money buttons are payment buttons', () => {
    for (const t of ['Send money', 'Send ₹500', 'Request ₹500', 'Rent ₹99', 'Tip ₹20', 'पैसे भेजें']) {
      const s = screen('com.whatsapp', [{ text: t, b: [0, 0, 1, 1], f: 'c' }]);
      expect([t, decideTap(s, s.nodes[0]!, 'WhatsApp Mom hi').action]).toEqual([t, 'payment']);
    }
  });
});

describe('SAFE-6 (review SHOULD-6): the log keeps short button labels, not whole rows', () => {
  it('activityLabel', () => {
    expect(activityLabel({ desc: 'Send' })).toBe('"Send"');
    expect(activityLabel({ text: 'Mom 10:30 See you soon at the station' })).toBe('an item in the list');
  });
});
