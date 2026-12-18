import type { NativeSafetyPolicy, PhoneAgentCoreNative } from '../../modules/seedha-agent/src/PhoneAgentCore.types';
import type { AIProvider } from '../ai/types';
import { brand } from '../brand';
import type { RemoteConfig } from '../config/remoteConfigDefaults';
import { CONFIRM_TIMEOUT_MS, type ConfirmationRequest, type ConfirmFn } from './confirm';
import type { AgentDevice } from './device';
import { runAgent, type Clarification, type DoneAction, type StepRecord, type TaskResult } from './loop';
import { SYSTEM_PROMPT_VERSION } from './prompts/system';
import { appName } from './safety/decide';
import { effectiveAppLists, type AppLists } from './safety/lists';
import { DEFAULT_SAFETY_SETTINGS, type SafetySettings } from './safety/settings';
import { buildTools } from './tools';

/**
 * Runs one user command as a background task (AGT-2, AGT-3, AGT-4, AGT-7):
 *  - remote config: kill switch, step/time limits, quick actions switched off;
 *  - foreground service + notification keep the app alive while it works in other apps;
 *  - floating pill "Step 4/25 · Opening YouTube" with STOP; confirmations on the pill;
 *  - at the end: the user stays where the task left them (the result screen); the summary
 *    goes to a notification and back to the caller (home screen history).
 */
export type TaskUi = Pick<
  PhoneAgentCoreNative,
  | 'clearStop'
  | 'startForeground'
  | 'updateForeground'
  | 'stopForeground'
  | 'showPill'
  | 'updatePill'
  | 'hidePill'
  | 'askConfirmation'
  | 'notifyResult'
  | 'setSafetyPolicy'
  | 'setTaskCommand'
>;

export type RunTaskOptions = {
  command: string;
  /** CMD-5: earlier questions of this task and the user's answers (from the chat). */
  clarifications?: readonly Clarification[];
  /** CMD-5: sends / calls / deletes already done earlier in this task (never repeated). */
  alreadyDone?: readonly DoneAction[];
  /**
   * CMD-5: called when the task ends with a question (the chat shows it and waits for the answer).
   * The home screen brings the app to the front here, so the user sees the question.
   */
  onQuestion?: (question: string) => void;
  device: AgentDevice;
  ai: { provider: AIProvider; model: string };
  /** Latest remote config (a getter, so a kill switch fetched mid-task is seen). */
  config: () => RemoteConfig;
  ui: TaskUi;
  /** SAFE-1: the user's automation levels and own app lists (default: Ask first). */
  safety?: SafetySettings;
  log?: (line: string) => void;
  onStep?: (text: string, record: StepRecord) => void;
};

/** Short plain-English label for the pill and the notification. */
export function stepLabel(r: StepRecord): string {
  const a = r.args;
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  switch (r.tool) {
    case 'youtube_search':
      return 'Searching YouTube';
    case 'instagram_profile':
      return 'Opening Instagram profile';
    case 'whatsapp_chat':
      return 'Opening WhatsApp chat';
    case 'dial':
      return 'Opening the dialer';
    case 'sms_compose':
      return 'Writing an SMS';
    case 'email_compose':
      return 'Writing an email';
    case 'maps_navigate':
      return 'Opening directions';
    case 'set_alarm':
      return 'Setting an alarm';
    case 'set_timer':
      return 'Starting a timer';
    case 'open_app':
      return `Opening ${s(a.package).split('.').pop() ?? 'app'}`;
    case 'tap':
      return 'Tapping';
    case 'type_text':
      return 'Typing';
    case 'scroll':
      return 'Scrolling';
    case 'back':
      return 'Going back';
    case 'home':
      return 'Going home';
    case 'wait':
    case 'read_screen':
      return 'Looking at the screen';
    case 'request_confirmation':
      return 'Waiting for you';
    default:
      return 'Working';
  }
}

/**
 * The pill question (SAFE-1): what / whom / where from screen facts — "About to: send "I'll be
 * late" to Mom on WhatsApp" — the real button label from the screen, and, when it asks only because
 * of a SAFE-2 limit, why ("Rahul wasn't named in your command.").
 */
export function confirmationText(req: ConfirmationRequest): string {
  const lines = [`About to: ${req.summary ?? `${req.action} (in ${appName(req.pkg)})`}`, `Button: "${req.target}"`];
  if (req.note) lines.push(req.note);
  return lines.join('\n');
}

/** The policy the native guard enforces (SAFE-1..5), from the user's settings and remote config. */
export function nativeSafetyPolicy(safety: SafetySettings, lists: AppLists, agentDisabled: boolean): NativeSafetyPolicy {
  return {
    levels: { ...safety.levels },
    undo: safety.undo,
    paymentApps: lists.payment,
    blockedApps: lists.blocked,
    disabledApps: lists.disabled,
    agentDisabled,
  };
}

/** Built-in ∪ remote ∪ user app lists for the current remote config (SAFE-3/4/5). */
export function appListsFor(cfg: RemoteConfig, safety: SafetySettings): AppLists {
  return effectiveAppLists(
    { payment_apps: cfg.payment_apps, blocked_apps: cfg.blocked_apps, app_targets_disabled: cfg.kill_switches.app_targets_disabled },
    { payment: safety.paymentApps, blocked: safety.blockedApps },
  );
}

export function resultTitle(r: TaskResult): string {
  switch (r.status) {
    case 'done':
      return 'Done';
    case 'needs_user':
      return 'I have a question';
    case 'cancelled':
      return 'Stopped';
    default:
      return 'Could not finish';
  }
}

/** The user's answers for the native payment check (never the AI's questions); null when there are none. */
export function nativeAnswers(clarifications: readonly Clarification[] = []): string | null {
  return clarifications.length ? clarifications.map((c) => c.answer).join('\n') : null;
}

export async function runTask(o: RunTaskOptions): Promise<TaskResult> {
  const { ui, log = () => {} } = o;
  const cfg = o.config();
  const safety = o.safety ?? DEFAULT_SAFETY_SETTINGS;
  // Live: a remote change (kill switch, app switched off, new payment app) applies from the next step.
  const appLists = () => appListsFor(o.config(), safety);
  const pushPolicy = () => ui.setSafetyPolicy(nativeSafetyPolicy(safety, appLists(), o.config().kill_switches.agent_disabled));
  const confirm: ConfirmFn = async (req) => {
    ui.updatePill('Waiting for you to confirm');
    const answer = await ui.askConfirmation(confirmationText(req), CONFIRM_TIMEOUT_MS, req.sid ?? null, req.index ?? null);
    log(`confirmation at step ${req.step}: ${answer}`);
    return answer;
  };

  let result: TaskResult;
  try {
    // Inside the try: if Android refuses the foreground service, the task fails cleanly (review SHOULD-9).
    ui.clearStop();
    pushPolicy();
    // Native checks (review M6-round2 MUST-1): the ORIGINAL command for the named-recipient check (a name
    // given only in an answer still needs a Confirm, QUESTIONS 20); the answers only for the payment refusal.
    ui.setTaskCommand(o.command, nativeAnswers(o.clarifications));
    ui.startForeground('Working on your task…');
    ui.showPill('Starting…');
    result = await runAgent({
      command: o.command,
      clarifications: o.clarifications,
      alreadyDone: o.alreadyDone,
      device: o.device,
      provider: o.ai.provider,
      model: o.ai.model,
      maxSteps: cfg.limits.max_steps,
      maxDurationMs: cfg.limits.max_duration_ms,
      tools: buildTools(cfg.kill_switches.quick_actions_disabled),
      disabledQuickActions: cfg.kill_switches.quick_actions_disabled,
      isKilled: () => o.config().kill_switches.agent_disabled,
      confirm,
      safety,
      appLists,
      beforeStep: pushPolicy,
      ownPackage: brand.androidPackage,
      allowOpenFeedApps: cfg.feature_flags.focus_allow_open_feed_apps === true,
      log,
      onStep: (rec, total) => {
        const text = `Step ${rec.step}/${total} · ${stepLabel(rec)}`;
        ui.updatePill(text);
        ui.updateForeground(text);
        o.onStep?.(text, rec);
      },
    });
  } catch (e) {
    log(`task crashed: ${(e as Error).message}`);
    result = {
      status: 'failed',
      summary: 'Something went wrong. Please try again.',
      error: 'UNKNOWN',
      steps: [],
      usage: { inputTokens: 0, outputTokens: 0 },
      aiCalls: [],
      durationMs: 0,
      promptVersion: SYSTEM_PROMPT_VERSION,
    };
  } finally {
    ui.setTaskCommand(null, null);
    ui.hidePill();
    ui.stopForeground();
  }
  // AGT-7: no "bring the app to the front" here — the user stays on the result screen. Only a
  // question (CMD-5) brings the chat forward, because the task waits for the user's answer.
  ui.notifyResult(resultTitle(result), result.summary);
  if (result.status === 'needs_user') {
    try {
      o.onQuestion?.(result.summary);
    } catch (e) {
      log(`showing the question failed: ${(e as Error).message}`);
    }
  }
  log(
    `task end: ${result.status} ${result.error ?? ''} steps=${result.steps.length} tokens=${result.usage.inputTokens}+${result.usage.outputTokens} prompt=${result.promptVersion} app=${result.finalPkg ?? '-'}`,
  );
  return result;
}
