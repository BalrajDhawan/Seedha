import { DEMO_MESSAGE, withScreenTap } from '../agent/demo';
import type { ActionResult, AgentDevice } from '../agent/device';
import { runAgent, type RunOptions, type TaskResult } from '../agent/loop';
import type { ScreenNode } from '../agent/screen';
import { PRACTICE_TOOLS } from '../agent/tools';
import type { AIProvider } from './types';

/**
 * "Practice with your AI" (M3): the same task as the scripted practice demo, but the
 * user's real AI decides each step. Until the safety layer (M5) exists, this run is
 * fenced in: it may only open and touch the practice (sandbox) app, and it may never
 * tap a Send or Pay button. Used on the phone to prove a provider end to end
 * (PHONE-CHECKLIST M3), including "Continue with ChatGPT".
 */
const FORBIDDEN = /\b(send|pay|pay now|buy|place order|checkout|delete)\b|भेजें|भेजो|भुगतान|खरीदें/i;

/**
 * Owner decision (QUESTIONS 8): a test tool, shown only in test builds (development /
 * preview — the same switch as the Debug screen), hidden in release builds unless the
 * PRD is changed.
 */
export const isAiPracticeVisible = (build: { debugTools: boolean }): boolean => build.debugTools === true;

export function practiceCommand(): string {
  return `Open the practice app, open Contacts, open the chat with Mom and type "${DEMO_MESSAGE}" in the message box. Do NOT tap Send. Then call done.`;
}

export function fenceToApp(device: AgentDevice, pkg: string): AgentDevice {
  const tapped = withScreenTap(device);
  const inner = tapped.device;
  const onApp = () => tapped.latest()?.pkg === pkg;
  const nodeAt = (i: number): ScreenNode | undefined => tapped.latest()?.nodes.find((n) => n.i === i);
  const blockedApp: ActionResult = { ok: false, error: 'BLOCKED_APP', message: 'Practice runs may only use the practice app.' };
  return {
    ...inner,
    openApp: (p) => (p === pkg ? inner.openApp(p) : Promise.resolve(blockedApp)),
    // No links or intents in practice runs: they could open other apps.
    openIntent: () => Promise.resolve(blockedApp),
    tap: (sid, i) => {
      if (!onApp()) return Promise.resolve(blockedApp);
      const n = nodeAt(i);
      // Fail closed: an index that is not on the latest screen could be anything (e.g. Send).
      if (!n) return Promise.resolve({ ok: false, error: 'ELEMENT_NOT_FOUND', message: 'That element is not on the current screen. Read the screen again.' });
      if (FORBIDDEN.test(`${n.text ?? ''} ${n.desc ?? ''} ${(n.id ?? '').replace(/[_.:/-]/g, ' ')}`)) {
        return Promise.resolve({ ok: false, error: 'BLOCKED_ACTION', message: 'Practice runs never press Send or Pay.' });
      }
      return inner.tap(sid, i);
    },
    typeText: (sid, i, t) => (onApp() ? inner.typeText(sid, i, t) : Promise.resolve(blockedApp)),
    scroll: (sid, i, d) => (onApp() ? inner.scroll(sid, i, d) : Promise.resolve(blockedApp)),
    // Back/home are harmless; keep them so the AI can recover.
  };
}

export function runPractice(
  device: AgentDevice,
  sandboxPackage: string,
  ai: { provider: AIProvider; model: string },
  extra: Partial<RunOptions> = {},
): Promise<TaskResult> {
  return runAgent({
    command: `${practiceCommand()} (The practice app's package is ${sandboxPackage}.)`,
    device: fenceToApp(device, sandboxPackage),
    provider: ai.provider,
    model: ai.model,
    maxSteps: 12,
    tools: PRACTICE_TOOLS,
    ...extra,
  });
}
