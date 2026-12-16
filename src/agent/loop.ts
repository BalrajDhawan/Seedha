import { isNetworkFailure } from '../ai/errors';
import type { AIProvider, ChatMessage, ProviderResponse, ToolCall, ToolSpec, Usage } from '../ai/types';
import { neverConfirm, type ConfirmFn, type ConfirmationAnswer } from './confirm';
import type { ActionResult, AgentDevice } from './device';
import { abortError, AgentError, type ErrorCategory } from './errors';
import { classifyTap, feedAppRefusal, isFeedAppIcon, isFeedTap } from './guards';
import { buildSystemPrompt, SYSTEM_PROMPT_VERSION } from './prompts/system';
import { buildQuickAction, checkIntentSpec, isQuickAction } from './quickActions';
import { estimateTokens, formatScreenForModel, hasFlag, stripControl, type ScreenNode, type ScreenSnapshot } from './screen';
import { AGENT_TOOLS } from './tools';

/**
 * The agent loop (AGT-2): look at the screen → ask the AI for ONE action (a tool call) →
 * check it → do it → look again. Ends with done / ask_user / fail, STOP, or a limit.
 *
 * Runs in JavaScript, kept alive by the native foreground service (AGT-9 option B, the
 * default until phone checkpoint 1 decides). Everything it needs from the phone goes
 * through `AgentDevice`, so the same loop drives the real phone, the pretend phone in
 * tests/harness, and could be swapped for a native loop without changing callers.
 *
 * Safety in this layer (M4; M5 adds native enforcement and user settings):
 *  - send/call/delete/post/forward/share taps need request_confirmation on the step
 *    right before (always "Ask first" in M4); payment taps end the task (SAFE-3);
 *  - password fields are never typed into (also refused natively);
 *  - FOCUS-1: feed apps are not opened directly and feed tabs are not tapped;
 *  - quick actions only open/pre-fill (src/agent/quickActions.ts);
 *  - remote kill switch checked before every step.
 */
export type StepRecord = {
  step: number;
  tool: string;
  args: Record<string, unknown>;
  result: ActionResult | { ok: true; final: true };
  screenPkg: string;
  screenTokens: number;
};

export type TaskStatus = 'done' | 'failed' | 'cancelled' | 'needs_user';

export type TaskResult = {
  status: TaskStatus;
  summary: string;
  error?: ErrorCategory;
  steps: StepRecord[];
  usage: Usage;
  durationMs: number;
  /** Version of the system prompt used (src/agent/prompts). */
  promptVersion: string;
  /** App on screen when the task ended (AGT-7: the user is left on the result). */
  finalPkg?: string;
};

export type RunOptions = {
  command: string;
  device: AgentDevice;
  provider: AIProvider;
  model?: string;
  /** From remote config `limits` (default 25 steps / 3 minutes). */
  maxSteps?: number;
  maxDurationMs?: number;
  /** Override for tests/practice; normally the versioned prompt in src/agent/prompts. */
  systemPrompt?: string;
  promptVersion?: string;
  /** Tool list (default: every tool). Use buildTools() to drop quick actions switched off remotely. */
  tools?: ToolSpec[];
  /** Quick actions switched off by remote config; refused even if the AI calls them. */
  disabledQuickActions?: readonly string[];
  /** Remote kill switch (remote config `kill_switches.agent_disabled`), checked before every step. */
  isKilled?: () => boolean;
  /**
   * The assistant's own Android package. Its screen (the home screen the user pressed Start on)
   * is sent to the AI as empty and cannot be tapped or typed into, so the agent never presses
   * its own buttons (e.g. Start, Delete account).
   */
  ownPackage?: string;
  /**
   * FOCUS-1 escape hatch (remote config `feature_flags.focus_allow_open_feed_apps`, default
   * false, owner decision QUESTIONS 9): when true, open_app and launcher icons may open a
   * feed app. Feed tabs inside the app stay refused.
   */
  allowOpenFeedApps?: boolean;
  /** Asks the user before a send/call/delete-like tap. Default: never confirms (fail closed). */
  confirm?: ConfirmFn;
  onStep?: (record: StepRecord, total: number) => void;
  log?: (line: string) => void;
  now?: () => number;
};

export const DEFAULT_LIMITS = { maxSteps: 25, maxDurationMs: 180_000 } as const;

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const blocked = (message: string): ActionResult => ({ ok: false, error: 'BLOCKED_ACTION', message });

export const PAYMENT_MESSAGE = "Payments aren't automated — please finish this yourself.";

/** The user is asked at most this many times per task; a confused AI cannot keep asking. */
export const MAX_CONFIRMATIONS_PER_TASK = 5;

export async function runAgent(opts: RunOptions): Promise<TaskResult> {
  const {
    command,
    device,
    provider,
    model = 'scripted',
    maxSteps = DEFAULT_LIMITS.maxSteps,
    maxDurationMs = DEFAULT_LIMITS.maxDurationMs,
    tools = AGENT_TOOLS,
    disabledQuickActions = [],
    isKilled = () => false,
    confirm = neverConfirm,
    onStep,
    log = () => {},
    now = Date.now,
  } = opts;
  const promptVersion = opts.systemPrompt ? (opts.promptVersion ?? 'custom') : SYSTEM_PROMPT_VERSION;
  const toolNames = new Set(tools.map((t) => t.name));
  const started = now();
  const steps: StepRecord[] = [];
  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  const messages: ChatMessage[] = [
    { role: 'system', content: opts.systemPrompt ?? buildSystemPrompt() },
    // The user's command is the only trusted instruction (AGT-8).
    { role: 'user', content: `Task from the user: ${command}` },
  ];
  // STOP aborts the in-flight AI call and wakes any wait in this loop.
  const controller = new AbortController();
  const stopped = new Promise<void>((resolve) => controller.signal.addEventListener('abort', () => resolve()));
  const unsubscribe = device.onStopRequested?.(() => controller.abort()) ?? (() => {});
  const isStopped = () => controller.signal.aborted || device.isStopRequested();
  const waitOrStop = <T,>(p: Promise<T>) => Promise.race([p, stopped.then(() => undefined)]);
  log(`task start: prompt ${promptVersion}, model ${model}, limits ${maxSteps} steps / ${Math.round(maxDurationMs / 1000)} s`);

  try {
    return await loop();
  } finally {
    unsubscribe();
  }

  async function loop(): Promise<TaskResult> {
    let lastPkg: string | undefined;
    const finish = (status: TaskStatus, summary: string, error?: ErrorCategory): TaskResult => ({
      status,
      summary,
      error,
      steps,
      usage,
      durationMs: now() - started,
      promptVersion,
      finalPkg: lastPkg,
    });

    // ONB-2: no task may start until Accessibility is on. Enforced here, in the loop itself,
    // so every way of starting a task (home screen, demo, later chat/voice) is covered.
    if (!(await device.isReady())) {
      return finish('failed', 'Turn on screen access (Accessibility) first.', 'PERMISSION_MISSING');
    }

    /** Step on which the user last confirmed; allows ONE guarded tap on the next step. */
    let confirmedAtStep = -1;
    let confirmedAction = '';
    /** The element the user confirmed (app + index + its labels); the next tap must hit exactly it. */
    let confirmedTarget = '';
    let confirmationsAsked = 0;

    for (let step = 1; ; step += 1) {
      // Checked before every step: STOP pill, notification Stop, remote kill switch.
      if (isStopped()) return finish('cancelled', 'Stopped by you.', 'USER_CANCELLED');
      if (isKilled()) return finish('failed', 'The assistant is switched off for now. Please try again later.', 'BLOCKED_ACTION');
      if (step > maxSteps) return finish('failed', `Gave up after ${maxSteps} steps.`, 'STEP_LIMIT');
      if (now() - started > maxDurationMs) return finish('failed', 'Took too long.', 'TIMEOUT');

      let screen: ScreenSnapshot;
      try {
        screen = await device.readScreen();
      } catch (e) {
        const category = e instanceof AgentError ? e.category : 'UNKNOWN';
        return finish('failed', `Could not read the screen: ${(e as Error).message}`, category);
      }
      lastPkg = screen.pkg;
      if (opts.ownPackage && screen.pkg === opts.ownPackage) screen = { ...screen, nodes: [], truncated: false };
      const screenText = formatScreenForModel(screen);
      const screenTokens = estimateTokens(screenText);
      log(`step ${step}: screen ${screen.pkg} nodes=${screen.nodes.length} ~${screenTokens} tokens`);

      let response: ProviderResponse;
      try {
        // Race against STOP so even a provider that ignores the signal cannot delay it.
        response = await Promise.race([
          provider.complete({
            messages: [...messages, { role: 'user', content: screenText }],
            tools,
            model,
            signal: controller.signal,
          }),
          stopped.then((): never => {
            throw abortError();
          }),
        ]);
      } catch (e) {
        if (isStopped()) return finish('cancelled', 'Stopped by you.', 'USER_CANCELLED');
        const category = providerErrorCategory(e);
        log(`step ${step}: AI call failed (${category}): ${(e as Error).message}`);
        return finish('failed', 'The AI could not be reached.', category);
      }
      usage.inputTokens += response.usage.inputTokens;
      usage.outputTokens += response.usage.outputTokens;

      const call: ToolCall | undefined = response.toolCall;
      if (!call) return finish('failed', 'The AI did not choose an action.', 'UNKNOWN');
      // Keep the provider's own turn data (thought signatures, reasoning) for the next request.
      messages.push({ role: 'assistant', content: response.text ?? '', toolCall: call, raw: response.raw });

      if (isStopped()) return finish('cancelled', 'Stopped by you.', 'USER_CANCELLED');

      const record = (result: StepRecord['result']): StepRecord => {
        const r: StepRecord = { step, tool: call.name, args: call.args, result, screenPkg: screen.pkg, screenTokens };
        steps.push(r);
        onStep?.(r, maxSteps);
        log(`step ${step}: ${call.name} ${JSON.stringify(redactArgs(call))} -> ${JSON.stringify(result)}`);
        return r;
      };

      switch (call.name) {
        case 'done':
          record({ ok: true, final: true });
          // AGT-7: nothing more is done here, so the user stays on the result screen.
          return finish('done', str(call.args.summary) || 'Done.');
        case 'ask_user':
          record({ ok: true, final: true });
          return finish('needs_user', str(call.args.question));
        case 'fail':
          record({ ok: true, final: true });
          return finish('failed', str(call.args.reason) || 'Failed.', 'UNKNOWN');
        case 'request_confirmation': {
          const action = str(call.args.action).slice(0, 300) || 'Continue?';
          const target = screen.nodes.find((n) => n.i === num(call.args.index, -1));
          const targetKey = target ? elementKey(screen.pkg, target) : '';
          if (target && confirmedAtStep === step - 1 && action === confirmedAction && targetKey === confirmedTarget) {
            // The same action was confirmed on the step before: don't ask the user twice.
            confirmedAtStep = step;
            record({ ok: true });
            messages.push({ role: 'tool', name: call.name, content: JSON.stringify({ ok: true, confirmed: true, note: 'Already confirmed. Do that one tap now.' }) });
            continue;
          }
          // Every request counts, also malformed ones, so a confused AI cannot loop to the step limit.
          if (confirmationsAsked >= MAX_CONFIRMATIONS_PER_TASK) {
            record(blocked('Too many confirmation requests.'));
            return finish('failed', 'Stopped: the assistant kept asking for confirmation. Nothing more was done.', 'BLOCKED_ACTION');
          }
          confirmationsAsked += 1;
          if (!target) {
            // The question must name the real button: without it the user would confirm the AI's words only.
            const r: ActionResult = { ok: false, error: 'ELEMENT_NOT_FOUND', message: 'Give the index of the button you will tap next.' };
            record(r);
            messages.push({ role: 'tool', name: call.name, content: JSON.stringify(r) });
            continue;
          }
          let answer: ConfirmationAnswer | undefined;
          try {
            answer = await waitOrStop(confirm({ action, pkg: screen.pkg, step, target: elementLabel(target) }));
          } catch {
            answer = 'unavailable';
          }
          if (isStopped() || answer === undefined) return finish('cancelled', 'Stopped by you.', 'USER_CANCELLED');
          if (answer === 'confirm') {
            confirmedAtStep = step;
            confirmedAction = action;
            confirmedTarget = targetKey;
            record({ ok: true });
            messages.push({ role: 'tool', name: call.name, content: JSON.stringify({ ok: true, confirmed: true, note: 'Do that one tap now.' }) });
            continue;
          }
          if (answer === 'unavailable') {
            record(blocked('Could not ask for confirmation.'));
            return finish('failed', `I could not ask you to confirm: ${action}. Nothing was sent.`, 'BLOCKED_ACTION');
          }
          record({ ok: false, error: 'USER_CANCELLED', message: answer });
          return finish('cancelled', `Not done — you did not confirm: ${action}`, 'USER_CANCELLED');
        }
      }

      let result: ActionResult;
      if (isQuickAction(call.name) && disabledQuickActions.includes(call.name)) {
        result = blocked(`${call.name} is switched off for now. Use the screen instead.`);
      } else if (!toolNames.has(call.name)) {
        result = { ok: false, error: 'UNKNOWN', message: `Unknown tool ${call.name}` };
      } else {
        const outcome = await act(call, screen, step);
        if ('end' in outcome) {
          record(outcome.result);
          return finish(outcome.end.status, outcome.end.summary, outcome.end.error);
        }
        result = outcome.result;
      }
      record(result);
      messages.push({ role: 'tool', name: call.name, content: JSON.stringify(result) });
      if (!result.ok && result.error === 'PERMISSION_MISSING') {
        return finish('failed', result.message ?? 'Permission missing.', 'PERMISSION_MISSING');
      }
      if (!['wait', 'read_screen'].includes(call.name) && result.ok) await waitOrStop(device.waitForChange(1500));
    }

    type Outcome =
      | { result: ActionResult }
      | { result: ActionResult; end: { status: TaskStatus; summary: string; error: ErrorCategory } };

    async function act(call: ToolCall, screen: ScreenSnapshot, step: number): Promise<Outcome> {
      // On the assistant's own screen nothing is listed, so every tap / type / scroll index is refused below.
      const node = (i: number) => screen.nodes.find((n) => n.i === i);
      const notOnScreen: ActionResult = {
        ok: false,
        error: 'ELEMENT_NOT_FOUND',
        message: 'No element with that index on the current screen.',
      };
      switch (call.name) {
        case 'read_screen':
          return { result: { ok: true } };
        case 'open_app': {
          const pkg = str(call.args.package);
          const refusal = opts.allowOpenFeedApps ? null : feedAppRefusal(pkg);
          if (refusal) return { result: blocked(refusal) };
          return { result: await device.openApp(pkg) };
        }
        case 'tap': {
          const index = num(call.args.index, -1);
          const n = node(index);
          // Fail closed: an index that is not on the screen we checked could be anything.
          if (!n) return { result: notOnScreen };
          if (isFeedTap(screen.pkg, n) || (!opts.allowOpenFeedApps && isFeedAppIcon(screen.pkg, n))) {
            return { result: blocked('That opens a feed. Go straight to the item (search or profile) instead.') };
          }
          const kind = classifyTap(n);
          if (kind === 'payment') {
            // SAFE-3: payment buttons are never pressed, in any mode. The task ends here.
            return { result: blocked(PAYMENT_MESSAGE), end: { status: 'failed', summary: PAYMENT_MESSAGE, error: 'BLOCKED_ACTION' } };
          }
          if (kind === 'confirm') {
            if (confirmedAtStep !== step - 1) {
              return {
                result: blocked(
                  'This tap sends, calls, deletes, posts, forwards or shares. Call request_confirmation with its index first, then tap on the next step.',
                ),
              };
            }
            if (elementKey(screen.pkg, n) !== confirmedTarget) {
              confirmedAtStep = -1;
              return { result: blocked('That is not the button the user confirmed. Nothing was tapped.') };
            }
            confirmedAtStep = -1; // one confirmed tap only
          }
          return { result: await device.tap(screen.sid, index) };
        }
        case 'type_text': {
          const index = num(call.args.index, -1);
          const n = node(index);
          if (!n) return { result: notOnScreen };
          // SAFE-4: never type into a password field (the native guard refuses too).
          if (hasFlag(n, 'p')) return { result: blocked('Refusing to type into a password field.') };
          // SAFE-1: no line breaks, so typing can never press "Enter to send".
          return { result: await device.typeText(screen.sid, index, singleLine(str(call.args.text))) };
        }
        case 'scroll': {
          const index = num(call.args.index, -1);
          if (index >= 0 && !node(index)) return { result: notOnScreen };
          if (opts.ownPackage && screen.pkg === opts.ownPackage) return { result: blocked('Open the app for the task first.') };
          return { result: await device.scroll(screen.sid, index, call.args.direction === 'backward' ? 'backward' : 'forward') };
        }
        case 'back':
          return { result: await device.back() };
        case 'home':
          return { result: await device.home() };
        case 'wait':
          await waitOrStop(device.waitForChange(Math.min(Math.max(num(call.args.ms, 2000), 0), 5000)));
          return { result: { ok: true } };
      }
      if (isQuickAction(call.name)) {
        const built = buildQuickAction(call.name, call.args);
        if (!built.ok) return { result: { ok: false, error: 'ELEMENT_NOT_FOUND', message: built.message } };
        const problem = checkIntentSpec(built.spec);
        if (problem) return { result: blocked(problem) };
        const r = await device.openIntent(built.spec);
        return { result: r.ok ? { ok: true } : r };
      }
      return { result: { ok: false, error: 'UNKNOWN', message: `Unknown tool ${call.name}` } };
    }
  }
}

/** Arguments that can be personal (messages, summaries, numbers, addresses): the log keeps only their length. */
const PERSONAL_ARGS = ['text', 'body', 'subject', 'query', 'action', 'summary', 'question', 'reason', 'number', 'phone', 'to', 'destination', 'username', 'label'];
function redactArgs(call: ToolCall): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(call.args)) {
    out[k] = typeof v === 'string' && PERSONAL_ARGS.includes(k) ? `<${v.length} chars>` : v;
  }
  return out;
}

/** Identity of a screen element for binding a confirmation to it. */
function elementKey(pkg: string, n: ScreenNode): string {
  return JSON.stringify([pkg, n.i, n.id ?? '', n.text ?? '', n.desc ?? '']);
}

/** What the confirmation shows as the real target: the element's own label (from the screen). */
export function elementLabel(n: ScreenNode): string {
  const l = stripControl((n.desc || n.text || n.id || n.cls || `element ${n.i}`).replace(/\s+/g, ' ')).trim();
  return l.length > 80 ? `${l.slice(0, 79)}…` : l;
}

/** Typed text on one line: line breaks become spaces, trailing ones are dropped. */
export function singleLine(s: string): string {
  return s.replace(/[\r\n\u2028\u2029]+/g, ' ').trimEnd();
}

/** Maps a provider failure to a typed category (AI_AUTH / AI_QUOTA / AI_RATE_LIMIT / AI_NETWORK / UNKNOWN). */
export function providerErrorCategory(e: unknown): ErrorCategory {
  if (e instanceof AgentError) return e.category;
  // Only real "could not reach the server" failures count as network errors; other
  // TypeErrors are bugs and must not be reported as the user's internet (STATUS item 3).
  if (isNetworkFailure(e)) return 'AI_NETWORK';
  return 'UNKNOWN';
}
