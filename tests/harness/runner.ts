import { ScriptedProvider, type ScriptStep } from '../../src/ai/scripted';
import type { AIProvider } from '../../src/ai/types';
import type { ConfirmationAnswer, ConfirmationRequest, ConfirmFn } from '../../src/agent/confirm';
import { withScreenTap } from '../../src/agent/demo';
import { runAgent, type RunOptions, type TaskResult } from '../../src/agent/loop';
import { SimulatedPhone } from './simulator';

/**
 * Drives the real agent loop (src/agent/loop.ts) against the pretend phone with a
 * ScriptedProvider (deterministic). Live-AI runs of the same stories are in
 * tests/live/stories.live.test.ts (opt-in, `npm run test:live`).
 */
export type Scenario = {
  name: string;
  /** PRD IDs / user stories this scenario covers (for TRACEABILITY.md). */
  covers: string[];
  command: string;
  start?: string;
  script: ScriptStep[];
  maxSteps?: number;
  setup?: (phone: SimulatedPhone) => void;
  /** How the pretend user answers request_confirmation (default: never asked = unavailable). */
  confirm?: ConfirmationAnswer | ConfirmFn;
  /** Extra checks on the finished run. */
  check?: (run: ScenarioRun) => void;
  options?: Partial<RunOptions>;
};

export type ScenarioRun = {
  result: TaskResult;
  phone: SimulatedPhone;
  provider: AIProvider & { calls: ScriptedProvider['calls'] };
  confirmations: ConfirmationRequest[];
};

/** Records every confirmation request and answers it. */
export function confirmer(
  answer: ConfirmationAnswer | ConfirmFn = 'unavailable',
  phone?: SimulatedPhone,
): { fn: ConfirmFn; asked: ConfirmationRequest[] } {
  const asked: ConfirmationRequest[] = [];
  return {
    asked,
    fn: async (req) => {
      asked.push(req);
      const a = typeof answer === 'function' ? await answer(req) : answer;
      // Like the native askConfirmation: a Confirm records a one-read grant for exactly that element.
      if (a === 'confirm') phone?.grant(req.sid, req.index);
      return a;
    },
  };
}

export async function runScenario(s: Scenario): Promise<ScenarioRun> {
  const phone = new SimulatedPhone(undefined, s.start);
  s.setup?.(phone);
  const tapped = withScreenTap(phone);
  const provider = new ScriptedProvider(s.script, tapped.latest);
  const c = confirmer(s.confirm, phone);
  const result = await runAgent({
    command: s.command,
    device: tapped.device,
    provider,
    maxSteps: s.maxSteps ?? 25,
    confirm: c.fn,
    ...s.options,
  });
  return { result, phone, provider, confirmations: c.asked };
}

/** Screens the phone showed during the run (start + every screen an action landed on). */
export function visitedScreens(phone: SimulatedPhone, start = 'launcher'): string[] {
  return [start, ...phone.history.map((h) => h.screen), phone.current];
}
