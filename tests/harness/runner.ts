import { ScriptedProvider, type ScriptStep } from '../../src/ai/scripted';
import type { AIProvider } from '../../src/ai/types';
import { withScreenTap } from '../../src/agent/demo';
import { runAgent, type TaskResult } from '../../src/agent/loop';
import { SimulatedPhone } from './simulator';

/**
 * Drives the real agent loop (src/agent/loop.ts) against the pretend phone.
 * Scripted scenarios use ScriptedProvider; M3/M4 add a live-Gemini mode that passes
 * a real provider instead of a script.
 */
export type Scenario = {
  name: string;
  /** PRD IDs this scenario covers (for TRACEABILITY.md). */
  covers: string[];
  command: string;
  start?: string;
  script: ScriptStep[];
  maxSteps?: number;
  setup?: (phone: SimulatedPhone) => void;
};

export type ScenarioRun = { result: TaskResult; phone: SimulatedPhone; provider: AIProvider & { calls: ScriptedProvider['calls'] } };

export async function runScenario(s: Scenario): Promise<ScenarioRun> {
  const phone = new SimulatedPhone(undefined, s.start);
  s.setup?.(phone);
  const tapped = withScreenTap(phone);
  const provider = new ScriptedProvider(s.script, tapped.latest);
  const result = await runAgent({
    command: s.command,
    device: tapped.device,
    provider,
    maxSteps: s.maxSteps ?? 25,
  });
  return { result, phone, provider };
}
