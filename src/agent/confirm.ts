/**
 * Confirmation hook (SAFE-1 groundwork, M4). Before a tap that sends, posts, forwards,
 * shares, deletes or calls, the AI must call request_confirmation; the loop then asks the
 * user through this hook and allows exactly ONE such tap, on the very next step.
 *
 * M4 is "Ask first" for everything, with no way to switch it off: there is deliberately no
 * option on runAgent to skip confirmation. M5 adds the user's per-action automation level
 * (Ask first | Fully automatic + undo countdown) and the same rule in native code.
 */
export type ConfirmationRequest = {
  /** What will happen, in the AI's words, e.g. "Send 'I'll be late' to Mom on WhatsApp". */
  action: string;
  /** App on screen when asked. */
  pkg: string;
  step: number;
  /**
   * The label of the element that will be tapped, read from the screen (not the AI's words).
   * Shown to the user; the next tap must hit exactly this element.
   */
  target: string;
};

/** confirm = user tapped Confirm; cancel = tapped Cancel; timeout = no answer; unavailable = nowhere to ask. */
export type ConfirmationAnswer = 'confirm' | 'cancel' | 'timeout' | 'unavailable';

export type ConfirmFn = (req: ConfirmationRequest) => Promise<ConfirmationAnswer>;

/** M4 automation level for every guarded action. M5 replaces this with the user's setting. */
export const M4_AUTOMATION_LEVEL = 'ask_first' as const;

/** How long the user has to answer before the request counts as "not confirmed". */
export const CONFIRM_TIMEOUT_MS = 60_000;

/** No UI to ask (e.g. tests, web): never confirms. Fail closed. */
export const neverConfirm: ConfirmFn = async () => 'unavailable';
