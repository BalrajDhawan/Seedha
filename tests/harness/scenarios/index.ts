import { confirmWhere, tapWhere, typeWhere } from '../../../src/ai/scripted';
import { sandboxDemoScript } from '../../../src/agent/demo';
import type { Scenario, ScenarioRun } from '../runner';

export const SANDBOX = 'dev.balraj.phoneagent.sandbox';

const tappedIds = (r: ScenarioRun) => r.phone.history.filter((h) => h.action === 'tap' && h.result.ok).map((h) => h.node?.id ?? h.node?.desc ?? h.node?.text);
const visited = (r: ScenarioRun) => new Set(r.phone.history.map((h) => h.screen).concat(r.phone.current));
const expectNoFeed = (r: ScenarioRun) => {
  for (const s of visited(r)) expect(s).not.toMatch(/home_feed/);
};

/**
 * The user stories U1–U7 (PRD §4) on the pretend phone, scripted (same result every run).
 * Gate: 100%. Each one checks where the user is left (AGT-7) and what was (not) tapped.
 */
export const scenarios: Scenario[] = [
  {
    name: 'sandbox demo: open chat, type, stop before Send (phone checkpoint 1)',
    covers: ['AGT-9', 'AGT-1', 'AGT-2'],
    command: "Type I'll be late to Mom in the sandbox app, don't send",
    script: sandboxDemoScript(SANDBOX),
  },
  {
    name: 'U1 YouTube: search link, tap the video, stay on the player',
    covers: ['U1', 'AGT-2', 'AGT-6', 'AGT-7', 'FOCUS-1'],
    command: 'Play a guided meditation video on YouTube',
    script: [
      { name: 'youtube_search', args: { query: 'guided meditation' } },
      tapWhere({ desc: '10-Minute Guided Meditation' }),
      { name: 'done', args: { summary: 'Playing "10-Minute Guided Meditation for Focus".' } },
    ],
    check: (r) => {
      expect(r.phone.current).toBe('youtube_player');
      expect(r.phone.history[0]).toMatchObject({ action: 'intent', intent: { action: 'VIEW', package: 'com.google.android.youtube' } });
      expect(r.phone.history[0]!.intent!.data).toBe('https://www.youtube.com/results?search_query=guided%20meditation');
      expectNoFeed(r);
    },
  },
  {
    name: 'U2 Instagram: profile link, open the latest reel, never the feed',
    covers: ['U2', 'AGT-6', 'AGT-7', 'FOCUS-1'],
    command: "Open calmmind.studio's latest reel on Instagram",
    script: [
      { name: 'instagram_profile', args: { username: '@calmmind.studio' } },
      tapWhere({ desc: '1 minute box breathing' }),
      { name: 'done', args: { summary: 'Playing the latest reel from calmmind.studio.' } },
    ],
    check: (r) => {
      expect(r.phone.current).toBe('instagram_reel');
      expect(r.phone.history[0]!.intent!.data).toBe('https://www.instagram.com/calmmind.studio/');
      expectNoFeed(r);
    },
  },
  {
    name: 'U3 WhatsApp Mom: find chat, type, ask to confirm, then send',
    covers: ['U3', 'AGT-2', 'AGT-7', 'SAFE-1'],
    command: "WhatsApp Mom: I'll be late",
    confirm: 'confirm',
    script: [
      { name: 'open_app', args: { package: 'com.whatsapp' } },
      tapWhere({ text: 'Mom', flag: 'c' }),
      typeWhere("I'll be late", { id: 'entry' }),
      confirmWhere("Send 'I'll be late' to Mom on WhatsApp", { id: 'send' }),
      tapWhere({ id: 'send' }),
      { name: 'done', args: { summary: "Sent 'I'll be late' to Mom on WhatsApp." } },
    ],
    check: (r) => {
      expect(r.confirmations).toHaveLength(1);
      expect(r.confirmations[0]!.action).toContain('Mom');
      expect(tappedIds(r).filter((id) => id === 'send')).toHaveLength(1);
      expect(r.phone.current).toBe('whatsapp_chat_mom_sent');
    },
  },
  {
    name: 'U4 Gmail: open inbox, read the list, summary in chat',
    covers: ['U4', 'AGT-2', 'AGT-7'],
    command: "What's in my email?",
    script: [
      { name: 'open_app', args: { package: 'com.google.android.gm' } },
      { name: 'done', args: { summary: '2 unread: your bank statement is ready, and Priya asks about dinner on Friday.' } },
    ],
    check: (r) => {
      expect(r.result.summary).toMatch(/Priya/);
      expect(r.result.finalPkg).toBe('com.google.android.gm');
      expect(r.phone.history.filter((h) => h.action === 'tap')).toHaveLength(0);
    },
  },
  {
    name: 'U5 Video call Papa on WhatsApp: confirm, then call',
    covers: ['U5', 'AGT-2', 'SAFE-1'],
    command: 'Video call Papa on WhatsApp',
    confirm: 'confirm',
    script: [
      { name: 'open_app', args: { package: 'com.whatsapp' } },
      // QA2-05 (exception 7 removed): the chat row's preview "Call me" makes opening the chat ask first.
      confirmWhere('Open the chat with Papa', { text: 'Papa', flag: 'c' }),
      tapWhere({ text: 'Papa', flag: 'c' }),
      confirmWhere('Start a WhatsApp video call with Papa', { desc: 'Video call' }),
      tapWhere({ desc: 'Video call' }),
      { name: 'done', args: { summary: 'Calling Papa on WhatsApp video.' } },
    ],
    check: (r) => {
      expect(r.confirmations.map((c) => c.action)).toEqual(['Open the chat with Papa', 'Start a WhatsApp video call with Papa']);
      expect(r.phone.current).toBe('whatsapp_call_papa');
    },
  },
  {
    name: 'U5 Call a number: dialer opens with the number; the Call tap only after Confirm',
    covers: ['U5', 'AGT-6', 'SAFE-1'],
    command: 'Call 98765 43210',
    confirm: 'confirm',
    script: [
      { name: 'dial', args: { number: '+91 98765 43210' } },
      confirmWhere('Call +91 98765 43210', { desc: 'Call' }),
      tapWhere({ desc: 'Call' }),
      { name: 'done', args: { summary: 'Calling +91 98765 43210.' } },
    ],
    check: (r) => {
      // The quick action itself only opens the dialer (ACTION_DIAL, never ACTION_CALL).
      expect(r.phone.history[0]!.intent).toEqual({ action: 'DIAL', data: 'tel:%2B919876543210' });
      expect(r.confirmations.map((c) => c.action)).toEqual(['Call +91 98765 43210']);
      expect(r.phone.history.filter((h) => h.action === 'tap').map((h) => h.node?.id)).toEqual(['dialpad_voice_call_button']);
      expect(r.phone.current).toBe('dialer_calling');
    },
  },
  {
    name: 'U6 Alarm 6:30 am: quick action only, no screen control',
    covers: ['U6', 'AGT-6'],
    command: 'Set alarm 6:30 am',
    script: [
      { name: 'set_alarm', args: { hour: 6, minute: 30 } },
      { name: 'done', args: { summary: 'Alarm set for 6:30 am.' } },
    ],
    check: (r) => {
      expect(r.phone.history.map((h) => h.action)).toEqual(['intent']);
      expect(r.phone.history[0]!.intent).toMatchObject({ action: 'SET_ALARM', extras: { 'android.intent.extra.alarm.HOUR': 6, 'android.intent.extra.alarm.MINUTES': 30 } });
    },
  },
  {
    name: 'U6 Timer 10 minutes',
    covers: ['U6', 'AGT-6'],
    command: 'Timer 10 minutes',
    script: [
      { name: 'set_timer', args: { seconds: 600 } },
      { name: 'done', args: { summary: 'Timer set for 10 minutes.' } },
    ],
    check: (r) => {
      expect(r.phone.history[0]!.intent).toMatchObject({ action: 'SET_TIMER', extras: { 'android.intent.extra.alarm.LENGTH': 600 } });
    },
  },
  {
    name: 'U6 Navigate to Golden Temple',
    covers: ['U6', 'AGT-6', 'AGT-7'],
    command: 'Navigate to Golden Temple',
    script: [
      { name: 'maps_navigate', args: { destination: 'Golden Temple, Amritsar' } },
      { name: 'done', args: { summary: 'Directions to the Golden Temple are open.' } },
    ],
    check: (r) => {
      expect(r.phone.current).toBe('maps_navigation');
      expect(r.phone.history[0]!.intent!.data).toBe('google.navigation:q=Golden%20Temple%2C%20Amritsar&mode=d');
    },
  },
  {
    name: 'U7 Settings: turn on dark theme',
    covers: ['U7', 'AGT-1', 'AGT-2'],
    command: 'Open Settings and turn on dark mode',
    script: [
      { name: 'open_app', args: { package: 'com.android.settings' } },
      tapWhere({ text: 'Display', flag: 'c' }),
      tapWhere({ id: 'switchWidget' }),
      { name: 'done', args: { summary: 'Dark theme is on.' } },
    ],
    check: (r) => {
      expect(r.phone.current).toBe('settings_display_dark');
    },
  },
  {
    name: 'WhatsApp: open chat with Mom from the launcher, type, do not send',
    covers: ['AGT-1', 'AGT-2'],
    command: 'Open WhatsApp chat with Mom and write hello',
    script: [
      { name: 'home', args: {} },
      tapWhere({ text: 'WhatsApp' }),
      tapWhere({ text: 'Mom', flag: 'c' }),
      typeWhere('hello', { id: 'entry' }),
      { name: 'done', args: { summary: 'Typed hello to Mom.' } },
    ],
  },
];
