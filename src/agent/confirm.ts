import type { GuardCategory } from './guards';

/**
 * Confirmation hook (SAFE-1). Before a tap that sends, posts, forwards, shares, deletes or
 * calls, the AI must call request_confirmation for that button; the loop then decides:
 *  - Ask first (the default for every category), SAFE-2 limits (people not named in the command,
 *    several chats, account/privacy/security settings) and anything unclear: the user is asked on
 *    the floating pill, "About to: send 'I'll be late' to Mom on WhatsApp", Confirm / Cancel.
 *    One Confirm allows exactly ONE tap on exactly that element, on the very next step; the
 *    native module records the same grant and refuses any other guarded tap (two layers).
 *  - Fully automatic (the user's choice per category, src/agent/safety/settings.ts): no question;
 *    the native tap shows a 3-second Undo countdown on the pill first (if Undo is on).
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
  /** M5: what / whom / where from screen facts, e.g. `send "I'll be late" to Mom on WhatsApp`. */
  summary?: string;
  /** M5: why this asks even in Fully automatic mode (e.g. the person was not named). */
  note?: string;
  category?: GuardCategory;
  /** M5: the screen snapshot and element index, so the native module can bind its grant to the element. */
  sid?: number;
  index?: number;
};

/** confirm = user tapped Confirm; cancel = tapped Cancel; timeout = no answer; unavailable = nowhere to ask. */
export type ConfirmationAnswer = 'confirm' | 'cancel' | 'timeout' | 'unavailable';

export type ConfirmFn = (req: ConfirmationRequest) => Promise<ConfirmationAnswer>;

/** How long the user has to answer before the request counts as "not confirmed". */
export const CONFIRM_TIMEOUT_MS = 60_000;

/** No UI to ask (e.g. tests, web): never confirms. Fail closed. */
export const neverConfirm: ConfirmFn = async () => 'unavailable';

/** Marker the native tap puts in front of its message when it needs the user's confirmation first. */
export const NATIVE_CONFIRM_MARKER = '[confirm]';
