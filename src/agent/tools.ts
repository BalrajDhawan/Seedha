import type { ToolSpec } from '../ai/types';

/**
 * M0 tool set: screen primitives + control tools. M4 adds quick actions
 * (youtube_search, whatsapp_chat, …), read_screen and request_confirmation.
 */
export const M0_TOOLS: ToolSpec[] = [
  {
    name: 'open_app',
    description: 'Open an installed app by Android package name.',
    parameters: { type: 'object', properties: { package: { type: 'string' } }, required: ['package'] },
  },
  {
    name: 'tap',
    description: 'Tap the element with this index on the current screen.',
    parameters: { type: 'object', properties: { index: { type: 'integer' } }, required: ['index'] },
  },
  {
    name: 'type_text',
    description: 'Type text into the editable element with this index (replaces its content).',
    parameters: {
      type: 'object',
      properties: { index: { type: 'integer' }, text: { type: 'string' } },
      required: ['index', 'text'],
    },
  },
  {
    name: 'scroll',
    description: 'Scroll the element with this index (or -1 for the main list) forward or backward.',
    parameters: {
      type: 'object',
      properties: { index: { type: 'integer' }, direction: { type: 'string', enum: ['forward', 'backward'] } },
      required: ['direction'],
    },
  },
  { name: 'back', description: 'Press the Android back button.', parameters: { type: 'object', properties: {} } },
  { name: 'home', description: 'Go to the home screen.', parameters: { type: 'object', properties: {} } },
  {
    name: 'wait',
    description: 'Wait for the screen to change (max 5 seconds).',
    parameters: { type: 'object', properties: { ms: { type: 'integer' } } },
  },
  {
    name: 'done',
    description: 'The task is finished. Give a one-sentence summary for the user.',
    parameters: { type: 'object', properties: { summary: { type: 'string' } }, required: ['summary'] },
  },
  {
    name: 'ask_user',
    description: 'Ask the user a question and stop until they answer.',
    parameters: { type: 'object', properties: { question: { type: 'string' } }, required: ['question'] },
  },
  {
    name: 'fail',
    description: 'Give up and explain why.',
    parameters: { type: 'object', properties: { reason: { type: 'string' } }, required: ['reason'] },
  },
];
