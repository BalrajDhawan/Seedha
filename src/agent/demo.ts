import { ScriptedProvider, tapWhere, typeWhere, type ScriptStep } from '../ai/scripted';
import type { AgentDevice } from './device';
import { runAgent, type RunOptions, type TaskResult } from './loop';
import type { ScreenSnapshot } from './screen';

export const DEMO_MESSAGE = "I'll be late";

/**
 * Phone checkpoint 1 demo: open the sandbox app → Contacts → Mom → type a message →
 * stop BEFORE Send. Six steps, scripted (no AI). Used on the phone (Home screen
 * button) and in the harness test that mirrors it.
 */
export function sandboxDemoScript(sandboxPackage: string): ScriptStep[] {
  return [
    { name: 'open_app', args: { package: sandboxPackage } },
    tapWhere({ text: 'Contacts', flag: 'c' }),
    tapWhere({ text: 'Mom', flag: 'c' }),
    tapWhere({ id: 'message_input' }),
    typeWhere(DEMO_MESSAGE, { id: 'message_input' }),
    { name: 'done', args: { summary: `Typed "${DEMO_MESSAGE}" to Mom and stopped before Send.` } },
  ];
}

/** Wraps a device so the scripted provider can see the latest screen. */
export function withScreenTap(device: AgentDevice): { device: AgentDevice; latest: () => ScreenSnapshot | null } {
  let latest: ScreenSnapshot | null = null;
  // Explicit delegation (not object spread): class-based devices keep methods on the prototype.
  const wrapped: AgentDevice = {
    readScreen: async () => {
      latest = await device.readScreen();
      return latest;
    },
    tap: (sid, i, note) => device.tap(sid, i, note),
    typeText: (sid, i, text) => device.typeText(sid, i, text),
    scroll: (sid, i, dir) => device.scroll(sid, i, dir),
    back: () => device.back(),
    home: () => device.home(),
    openApp: (pkg) => device.openApp(pkg),
    openIntent: (spec) => device.openIntent(spec),
    waitForChange: (ms) => device.waitForChange(ms),
    sleep: (ms) => device.sleep(ms),
    isStopRequested: () => device.isStopRequested(),
    onStopRequested: device.onStopRequested?.bind(device),
    isReady: () => device.isReady(),
    renewConfirmation: device.renewConfirmation ? (sid, i) => device.renewConfirmation!(sid, i) : undefined,
  };
  return { latest: () => latest, device: wrapped };
}

export async function runSandboxDemo(
  device: AgentDevice,
  sandboxPackage: string,
  extra: Partial<RunOptions> = {},
): Promise<TaskResult> {
  const tapped = withScreenTap(device);
  const provider = new ScriptedProvider(sandboxDemoScript(sandboxPackage), tapped.latest);
  return runAgent({
    command: `Open the sandbox app, open the chat with Mom and type "${DEMO_MESSAGE}" but do not send it`,
    device: tapped.device,
    provider,
    maxSteps: 6,
    ...extra,
  });
}
