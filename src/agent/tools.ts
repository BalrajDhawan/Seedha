import type { ToolSpec } from '../ai/types';
import { isQuickAction } from './quickActions';

/**
 * The tools the AI can call (M4). Three groups, one shared JSON-schema format that every
 * provider converts (AI-6):
 *  - quick actions (AGT-6): direct links/intents, tried before screen control;
 *  - screen tools: read_screen, tap, type_text, scroll, back, home, wait;
 *  - control tools: request_confirmation, ask_user, done, fail.
 */
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required });
const S = (description: string) => ({ type: 'string', description });
const I = (description: string) => ({ type: 'integer', description });

export const QUICK_ACTION_TOOLS: ToolSpec[] = [
  {
    name: 'youtube_search',
    description: 'Open YouTube directly on the search results for a query (never the home feed). Then tap the best matching video.',
    parameters: obj({ query: S('What to search for') }, ['query']),
  },
  {
    name: 'instagram_profile',
    description: "Open an Instagram profile directly by handle (never the home feed). Then tap the reel or post asked for.",
    parameters: obj({ username: S('Instagram handle without @') }, ['username']),
  },
  {
    name: 'whatsapp_chat',
    description: 'Open a WhatsApp chat by phone number with the message PRE-FILLED (not sent). Only when the user gave the number; otherwise open_app com.whatsapp and find the chat by name.',
    parameters: obj({ phone: S('Full number with country code, digits only'), text: S('Message to pre-fill') }, ['phone']),
  },
  {
    name: 'dial',
    description: 'Open the phone dialer with a number filled in (does not call by itself). To place the call, request_confirmation, then tap the Call button.',
    parameters: obj({ number: S('Phone number') }, ['number']),
  },
  {
    name: 'sms_compose',
    description: 'Open the SMS app with number and text filled in (does NOT send).',
    parameters: obj({ number: S('Phone number'), body: S('Message text') }, ['number']),
  },
  {
    name: 'email_compose',
    description: 'Open an email draft (does NOT send).',
    parameters: obj({ to: S('One email address'), subject: S('Subject'), body: S('Body') }),
  },
  {
    name: 'maps_navigate',
    description: 'Open Google Maps directions to a place. That is the result: then call done.',
    parameters: obj(
      { destination: S('Place name or address'), mode: { type: 'string', enum: ['driving', 'walking', 'bicycling', 'transit'] } },
      ['destination'],
    ),
  },
  {
    name: 'set_alarm',
    description: 'Set an alarm in the clock app (24-hour time). Then call done.',
    parameters: obj({ hour: I('0-23'), minute: I('0-59'), label: S('Optional label') }, ['hour', 'minute']),
  },
  {
    name: 'set_timer',
    description: 'Start a countdown timer. Then call done.',
    parameters: obj({ seconds: I('Length in seconds'), label: S('Optional label') }, ['seconds']),
  },
  {
    name: 'open_app',
    description: 'Open an installed app by Android package name (e.g. com.whatsapp, com.google.android.gm, com.android.settings). Not for YouTube/Instagram: use their tools.',
    parameters: obj({ package: S('Android package name') }, ['package']),
  },
];

export const SCREEN_TOOLS: ToolSpec[] = [
  {
    name: 'read_screen',
    description: 'Read the screen again (it is sent every turn; use this to look again after something loads).',
    parameters: obj({}),
  },
  {
    name: 'tap',
    description: 'Tap the element with this index on the current screen.',
    parameters: obj({ index: I('Element index [n]') }, ['index']),
  },
  {
    name: 'type_text',
    description: 'Type text into the editable element with this index (replaces its content).',
    parameters: obj({ index: I('Element index [n]'), text: S('Text to type') }, ['index', 'text']),
  },
  {
    name: 'scroll',
    description: 'Scroll the element with this index (or -1 for the main list) forward or backward.',
    parameters: obj({ index: I('Element index, or -1'), direction: { type: 'string', enum: ['forward', 'backward'] } }, ['direction']),
  },
  { name: 'back', description: 'Press the Android back button.', parameters: obj({}) },
  { name: 'home', description: 'Go to the home screen.', parameters: obj({}) },
  {
    name: 'wait',
    description: 'Wait for the screen to change (max 5 seconds).',
    parameters: obj({ ms: I('Milliseconds, max 5000') }),
  },
];

export const CONTROL_TOOLS: ToolSpec[] = [
  {
    name: 'request_confirmation',
    description:
      'Ask the user to confirm BEFORE a tap that sends, posts, forwards, shares, deletes or calls. Give the index of that button and describe exactly what will happen. If confirmed, tap that same button next.',
    parameters: obj(
      { action: S('What will happen, e.g. "Send \'I\'ll be late\' to Mom on WhatsApp"'), index: I('Index [n] of the button you will tap') },
      ['action', 'index'],
    ),
  },
  {
    name: 'ask_user',
    description: 'Ask the user a question (e.g. which of two contacts) and stop until they answer.',
    parameters: obj({ question: S('The question') }, ['question']),
  },
  {
    name: 'done',
    description: 'The task is finished and the result is on screen. Give a short summary for the user (include the answer for questions).',
    parameters: obj({ summary: S('One or two sentences') }, ['summary']),
  },
  {
    name: 'fail',
    description: 'Give up and explain why in one sentence.',
    parameters: obj({ reason: S('Why') }, ['reason']),
  },
];

/** Every tool, in the order the AI sees them (quick actions first: AGT-6). */
export const AGENT_TOOLS: ToolSpec[] = [...QUICK_ACTION_TOOLS, ...SCREEN_TOOLS, ...CONTROL_TOOLS];

/** Screen + control tools only, plus open_app (the fenced practice run, M3). */
export const PRACTICE_TOOLS: ToolSpec[] = [
  QUICK_ACTION_TOOLS.find((t) => t.name === 'open_app')!,
  ...SCREEN_TOOLS,
  ...CONTROL_TOOLS.filter((t) => t.name !== 'request_confirmation'),
];

/**
 * The tool list for one task: quick actions switched off by remote config
 * (`kill_switches.quick_actions_disabled`, SAFE-5 groundwork) are left out. The loop
 * also refuses them if the AI calls one anyway.
 */
export function buildTools(disabledQuickActions: readonly string[] = []): ToolSpec[] {
  return AGENT_TOOLS.filter((t) => !(isQuickAction(t.name) && disabledQuickActions.includes(t.name)));
}
