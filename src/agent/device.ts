import type { ErrorCategory } from './errors';
import type { IntentSpec } from './quickActions';
import type { ScreenSnapshot } from './screen';

export type ActionResult = { ok: true } | { ok: false; error: ErrorCategory; message?: string };

/**
 * What the agent loop needs from a phone. Implemented by the real native module
 * (src/native/agent.ts) and by the pretend phone in tests/harness.
 */
export interface AgentDevice {
  readScreen(): Promise<ScreenSnapshot>;
  /**
   * [note] (M5): for a send/call/delete tap, what it will do ("send 'hi' to Mom on WhatsApp"); the
   * native guard shows it during the Undo countdown in Fully automatic mode. The native side may
   * refuse with BLOCKED_ACTION (payment, not confirmed — message starts with "[confirm]") or answer
   * USER_CANCELLED when the user pressed Undo.
   */
  tap(sid: number, index: number, note?: string): Promise<ActionResult>;
  typeText(sid: number, index: number, text: string): Promise<ActionResult>;
  scroll(sid: number, index: number, direction: 'forward' | 'backward'): Promise<ActionResult>;
  back(): Promise<ActionResult>;
  home(): Promise<ActionResult>;
  openApp(pkg: string): Promise<ActionResult>;
  /**
   * AGT-1 / AGT-6: open a link or system intent (quick actions). The native side checks the
   * spec again (IntentGuard: VIEW/DIAL/SENDTO/SET_ALARM/SET_TIMER only, never CALL or SEND).
   */
  openIntent(spec: IntentSpec): Promise<ActionResult>;
  /** Resolves true when the screen changed, false on timeout. */
  waitForChange(timeoutMs: number): Promise<boolean>;
  /** Timer that keeps working in the background (native-backed on the phone). */
  sleep(ms: number): Promise<void>;
  /** STOP pill / notification Stop / kill switch. Checked before every step. */
  isStopRequested(): boolean;
  /**
   * Optional push notification of STOP, so the loop can cancel an in-flight AI call
   * and stop waiting at once (AGT-4: halt within 1 s). Returns an unsubscribe function.
   */
  onStopRequested?(listener: () => void): () => void;
  /**
   * ONB-2: can the agent act on this phone at all (Accessibility service on and running)?
   * Checked once before the first step; false ends the task with PERMISSION_MISSING.
   * Required, so a device wrapper cannot silently drop the check (fail closed).
   */
  isReady(): boolean | Promise<boolean>;
  /**
   * Carried forward 40 (M6 round 2): the AI asked again for the element the user just confirmed.
   * The native guard keeps the user's existing grant for this identical element (same node, same labels,
   * on the snapshot just read) for one more read; it never creates a grant. False = no such grant
   * (then the loop asks the user again). Missing = false (fail closed).
   */
  renewConfirmation?(sid: number, index: number): Promise<boolean>;
}
