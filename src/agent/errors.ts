/** Typed failure categories. They feed analytics later (ANL-1), so keep them stable. */
export const ERROR_CATEGORIES = [
  'PERMISSION_MISSING',
  'AI_AUTH',
  /** No credit / billing not set up / quota used up on the user's AI account (AI-3). */
  'AI_QUOTA',
  'AI_RATE_LIMIT',
  'AI_NETWORK',
  'STEP_LIMIT',
  'TIMEOUT',
  'BLOCKED_APP',
  'BLOCKED_ACTION',
  'USER_CANCELLED',
  'ELEMENT_NOT_FOUND',
  'UNKNOWN',
] as const;

export type ErrorCategory = (typeof ERROR_CATEGORIES)[number];

export class AgentError extends Error {
  constructor(
    readonly category: ErrorCategory,
    message: string,
  ) {
    super(message);
    this.name = 'AgentError';
  }
}

export const toCategory = (value: string | null | undefined): ErrorCategory =>
  (ERROR_CATEGORIES as readonly string[]).includes(value ?? '') ? (value as ErrorCategory) : 'UNKNOWN';

/** Error thrown when STOP cancels an AI call (DOMException is not guaranteed under Hermes). */
export function abortError(): Error {
  const e = new Error('Aborted');
  e.name = 'AbortError';
  return e;
}
