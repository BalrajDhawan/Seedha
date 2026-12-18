/**
 * Where the user may be, given their sign-in, consent and first-run setup state (ONB-1, ONB-3, ONB-2/ONB-4).
 * Pure so it is unit-tested; the root layout applies it.
 */
export type GateState = {
  ready: boolean;
  signedIn: boolean;
  consent: 'unknown' | 'needed' | 'given' | 'error';
  /**
   * First-run setup (ONB-2 checklist → ONB-4 sample commands), stored on this phone.
   * Missing = done (callers that don't track it).
   */
  setup?: 'unknown' | 'needed' | 'done';
};

/** Reachable without signing in. Settings stays reachable so the Debug screen works before sign-in. */
const PUBLIC = new Set(['sign-in', 'auth-callback', 'settings', 'debug', 'legal']);
/** Reachable when signed in but consent is not (yet) given. */
const BEFORE_CONSENT = new Set(['consent', 'legal', 'settings', 'debug', 'delete-account']);
/** Reachable while first-run setup is not finished. Home (and so any task) is not. */
const DURING_SETUP = new Set(['permissions', 'tutorial', 'display', 'voice', 'safety', 'activity', 'usage', 'ai', 'ai-help', 'legal', 'settings', 'debug', 'delete-account']);

export type GateDecision = { redirect: string } | { wait: true } | { ok: true };

export function decideRoute(s: GateState, firstSegment: string | undefined): GateDecision {
  const seg = firstSegment ?? '';
  if (!s.ready) return { wait: true };
  if (!s.signedIn) return PUBLIC.has(seg) ? { ok: true } : { redirect: '/sign-in' };
  if (s.consent === 'unknown') return BEFORE_CONSENT.has(seg) ? { ok: true } : { wait: true };
  if (s.consent !== 'given') return BEFORE_CONSENT.has(seg) ? { ok: true } : { redirect: '/consent' };
  const setup = s.setup ?? 'done';
  if (seg === 'sign-in' || seg === 'consent' || seg === 'auth-callback') {
    return setup === 'unknown' ? { wait: true } : { redirect: setup === 'needed' ? '/permissions' : '/' };
  }
  if (setup === 'unknown') return DURING_SETUP.has(seg) ? { ok: true } : { wait: true };
  if (setup === 'needed') return DURING_SETUP.has(seg) ? { ok: true } : { redirect: '/permissions' };
  return { ok: true };
}
