import type { StepRecord } from './loop';
import { stripControl, type ScreenNode } from './screen';

/**
 * SAFE-6 activity log: one plain line per action the agent took, kept with each task in the
 * on-device history (src/agent/history.ts: last 50 tasks, AsyncStorage only, wiped with the
 * account, never uploaded, never in debug reports). Only what is needed to see what happened:
 * the tool, the button's own label, typed text (the user's own words), and how a guarded tap was
 * allowed or refused — never the screen's contents.
 */
/**
 * What the log keeps about a tapped / typed-into element (review M5-round1 SHOULD-6): its own short
 * label ("Send", "Message", "Video call") — never a whole list row (a chat preview, an email subject).
 * Labels longer than 5 words become "an item in the list".
 */
export function activityLabel(n: Pick<ScreenNode, 'text' | 'desc' | 'id' | 'cls'>): string {
  const l = stripControl((n.desc || n.text || n.id || n.cls || 'an element').replace(/\s+/g, ' ')).trim();
  return l.split(' ').length > 5 || l.length > 40 ? 'an item in the list' : `"${l}"`;
}

export type ActivityAction = { step: number; text: string; ok: boolean };

const s = (v: unknown) => (typeof v === 'string' ? v : '');
const cut = (v: string, n = 80) => (v.length > n ? `${v.slice(0, n - 1)}…` : v);

export function describeStep(r: StepRecord): string {
  const a = r.args;
  const d = r.detail ? ` ${r.detail}` : '';
  const failed = !r.result.ok && 'error' in r.result ? ` (not done: ${cut(r.result.message ?? r.result.error, 120)})` : '';
  switch (r.tool) {
    case 'tap':
      return `Tapped${d}${failed}`;
    case 'type_text':
      return `Typed "${cut(s(a.text))}" into${d}${failed}`;
    case 'scroll':
      return `Scrolled${failed}`;
    case 'back':
      return 'Went back';
    case 'home':
      return 'Went to the home screen';
    case 'open_app':
      return `Opened${d || ` ${s(a.package)}`}${failed}`;
    case 'read_screen':
    case 'wait':
      return 'Looked at the screen';
    case 'request_confirmation':
      return `Confirmation for${d}: ${cut(s(a.action), 120)}${failed}`;
    case 'ask_user':
      return 'Asked you a question';
    case 'done':
      return 'Finished';
    case 'fail':
      return 'Gave up';
    default:
      return `${r.tool}${d ? `:${d}` : ''}${failed}`;
  }
}

export const toActivity = (steps: StepRecord[]): ActivityAction[] =>
  steps.slice(0, 100).map((r) => ({ step: r.step, text: describeStep(r), ok: r.result.ok }));
