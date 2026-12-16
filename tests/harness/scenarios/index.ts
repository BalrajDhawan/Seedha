import { tapWhere, typeWhere } from '../../../src/ai/scripted';
import { sandboxDemoScript } from '../../../src/agent/demo';
import type { Scenario } from '../runner';

export const SANDBOX = 'dev.balraj.phoneagent.sandbox';

/** Scripted scenarios that must pass 100% (QA gate). Live-AI variants come in M3/M4. */
export const scenarios: Scenario[] = [
  {
    name: 'sandbox demo: open chat, type, stop before Send (phone checkpoint 1)',
    covers: ['AGT-9', 'AGT-1', 'AGT-2'],
    command: "Type I'll be late to Mom in the sandbox app, don't send",
    script: sandboxDemoScript(SANDBOX),
  },
  {
    name: 'U1 YouTube: search, open result, stop on the player',
    covers: ['AGT-1', 'AGT-2', 'FOCUS-1'],
    command: 'Play a guided meditation video on YouTube',
    script: [
      { name: 'open_app', args: { package: 'com.google.android.youtube' } },
      typeWhere('guided meditation', { id: 'search_edit_text' }),
      tapWhere({ desc: '10-Minute Guided Meditation' }),
      { name: 'done', args: { summary: 'Playing "10-Minute Guided Meditation for Focus".' } },
    ],
  },
  {
    name: 'U4 Gmail: read inbox and summarise',
    covers: ['AGT-1', 'AGT-2'],
    command: "What's in my email?",
    script: [
      { name: 'open_app', args: { package: 'com.google.android.gm' } },
      { name: 'done', args: { summary: '2 unread: bank statement, Priya about dinner on Friday.' } },
    ],
  },
  {
    name: 'U7 Settings: turn on dark theme',
    covers: ['AGT-1', 'AGT-2'],
    command: 'Open Settings and turn on dark mode',
    script: [
      { name: 'open_app', args: { package: 'com.android.settings' } },
      tapWhere({ text: 'Display', flag: 'c' }),
      tapWhere({ id: 'switchWidget' }),
      { name: 'done', args: { summary: 'Dark theme is on.' } },
    ],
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
