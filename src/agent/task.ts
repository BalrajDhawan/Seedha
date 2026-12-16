import type { PhoneAgentCoreNative } from '../../modules/seedha-agent/src/PhoneAgentCore.types';
import type { AIProvider } from '../ai/types';
import { brand } from '../brand';
import type { RemoteConfig } from '../config/remoteConfigDefaults';
import { CONFIRM_TIMEOUT_MS, type ConfirmationRequest, type ConfirmFn } from './confirm';
import type { AgentDevice } from './device';
import { runAgent, type StepRecord, type TaskResult } from './loop';
import { SYSTEM_PROMPT_VERSION } from './prompts/system';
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
>;

export type RunTaskOptions = {
  command: string;
  device: AgentDevice;
  ai: { provider: AIProvider; model: string };
  /** Latest remote config (a getter, so a kill switch fetched mid-task is seen). */
  config: () => RemoteConfig;
  ui: TaskUi;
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

/** The pill question: the AI's words AND the real button label and app read from the screen. */
export function confirmationText(req: ConfirmationRequest): string {
  const app = req.pkg.split('.').filter((p) => !['com', 'android', 'app', 'apps', 'google'].includes(p)).pop() ?? req.pkg;
  return `About to: ${req.action}\nButton: "${req.target}" in ${app}`;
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

export async function runTask(o: RunTaskOptions): Promise<TaskResult> {
  const { ui, log = () => {} } = o;
  const cfg = o.config();
  const confirm: ConfirmFn = async (req) => {
    ui.updatePill('Waiting for you to confirm');
    const answer = await ui.askConfirmation(confirmationText(req), CONFIRM_TIMEOUT_MS);
    log(`confirmation at step ${req.step}: ${answer}`);
    return answer;
  };

  let result: TaskResult;
  try {
    // Inside the try: if Android refuses the foreground service, the task fails cleanly (review SHOULD-9).
    ui.clearStop();
    ui.startForeground('Working on your task…');
    ui.showPill('Starting…');
    result = await runAgent({
      command: o.command,
      device: o.device,
      provider: o.ai.provider,
      model: o.ai.model,
      maxSteps: cfg.limits.max_steps,
      maxDurationMs: cfg.limits.max_duration_ms,
      tools: buildTools(cfg.kill_switches.quick_actions_disabled),
      disabledQuickActions: cfg.kill_switches.quick_actions_disabled,
      isKilled: () => o.config().kill_switches.agent_disabled,
      confirm,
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
      durationMs: 0,
      promptVersion: SYSTEM_PROMPT_VERSION,
    };
  } finally {
    ui.hidePill();
    ui.stopForeground();
  }
  // AGT-7: no "bring the app to the front" here — the user stays on the result screen.
  ui.notifyResult(resultTitle(result), result.summary);
  log(
    `task end: ${result.status} ${result.error ?? ''} steps=${result.steps.length} tokens=${result.usage.inputTokens}+${result.usage.outputTokens} prompt=${result.promptVersion} app=${result.finalPkg ?? '-'}`,
  );
  return result;
}
