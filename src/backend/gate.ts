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
  /**
   * UPD-2: this installed build is below the server's `min_native_version`. Only the "Update needed" screen and
   * the privacy actions (policy / terms, delete my account when signed in; export is on the screen itself) and
   * the dev-only Debug screen stay reachable. Missing = not blocked.
   */
  nativeUpdateNeeded?: boolean;
};

/** Reachable without signing in. Settings stays reachable so the Debug screen works before sign-in. */
const PUBLIC = new Set(['sign-in', 'auth-callback', 'settings', 'debug', 'legal', 'collect', 'about']);
/** Reachable when signed in but consent is not (yet) given ("What we collect" is linked from the consent screen, OSS-7). */
const BEFORE_CONSENT = new Set(['consent', 'legal', 'settings', 'debug', 'delete-account', 'collect', 'about']);
/** Reachable while first-run setup is not finished. Home (and so any task) is not. */
const DURING_SETUP = new Set(['permissions', 'tutorial', 'display', 'voice', 'safety', 'activity', 'usage', 'ai', 'ai-help', 'legal', 'settings', 'debug', 'delete-account', 'collect', 'about']);

export type GateDecision = { redirect: string } | { wait: true } | { ok: true };

/** Reachable while the native update gate blocks the app (UPD-2). About shows the official download places (OSS-4). */
const WHILE_UPDATE_NEEDED = new Set(['update-needed', 'legal', 'debug', 'about', 'collect']);

export function decideRoute(s: GateState, firstSegment: string | undefined): GateDecision {
  const seg = firstSegment ?? '';
  if (s.nativeUpdateNeeded) {
    if (WHILE_UPDATE_NEEDED.has(seg)) return { ok: true };
    if (seg === 'delete-account' && s.ready && s.signedIn) return { ok: true };
    return { redirect: '/update-needed' };
  }
  // Not (or no longer) blocked: the screen is only for blocked builds.
  if (seg === 'update-needed') return { redirect: '/' };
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
