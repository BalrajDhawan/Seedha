/**
 * Where the user may be, given their sign-in and consent state (ONB-1, ONB-3).
 * Pure so it is unit-tested; the root layout applies it.
 */
export type GateState = {
  ready: boolean;
  signedIn: boolean;
  consent: 'unknown' | 'needed' | 'given' | 'error';
};

/** Reachable without signing in. Settings stays reachable so the Debug screen works before sign-in. */
const PUBLIC = new Set(['sign-in', 'auth-callback', 'settings', 'debug', 'legal']);
/** Reachable when signed in but consent is not (yet) given. */
const BEFORE_CONSENT = new Set(['consent', 'legal', 'settings', 'debug', 'delete-account']);

export type GateDecision = { redirect: string } | { wait: true } | { ok: true };

export function decideRoute(s: GateState, firstSegment: string | undefined): GateDecision {
  const seg = firstSegment ?? '';
  if (!s.ready) return { wait: true };
  if (!s.signedIn) return PUBLIC.has(seg) ? { ok: true } : { redirect: '/sign-in' };
  if (s.consent === 'unknown') return BEFORE_CONSENT.has(seg) ? { ok: true } : { wait: true };
  if (s.consent !== 'given') return BEFORE_CONSENT.has(seg) ? { ok: true } : { redirect: '/consent' };
  if (seg === 'sign-in' || seg === 'consent' || seg === 'auth-callback') return { redirect: '/' };
  return { ok: true };
}
