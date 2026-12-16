import { completeOAuthRedirect, friendlyAuthError, sendEmailCode, isValidCode, isValidEmail, normalizeEmail, parseAuthCallback } from '../../src/backend/auth';
import { bindAutoRefresh } from '../../src/backend/autoRefresh';
import { CONSENT_VERSION, needsConsent } from '../../src/backend/consent';
import { newInstallId } from '../../src/backend/device';
import { decideRoute } from '../../src/backend/gate';

describe('auth helpers (ONB-1)', () => {
  it('validates and normalises emails and codes', () => {
    expect(normalizeEmail('  Me@Example.COM ')).toBe('me@example.com');
    expect(isValidEmail('me@example.com')).toBe(true);
    expect(isValidEmail('me@example')).toBe(false);
    expect(isValidEmail('not an email')).toBe(false);
    expect(isValidCode('123456')).toBe(true);
    expect(isValidCode(' 12345678 ')).toBe(true);
    expect(isValidCode('12345')).toBe(false);
    expect(isValidCode('87654321')).toBe(true); // tolerates 8-digit codes if the project setting changes
    expect(isValidCode('12a456')).toBe(false);
  });

  it('turns Supabase errors into plain messages', () => {
    expect(friendlyAuthError('Token has expired or is invalid')).toMatch(/wrong or has expired/);
    expect(friendlyAuthError('For security purposes, you can only request this after 60 seconds')).toMatch(/Too many tries/);
    expect(friendlyAuthError('Failed to fetch')).toMatch(/No connection/);
    expect(friendlyAuthError('something else')).toBe('Sign-in did not work. Please try again.');
  });

  it('accepts only a PKCE code (or an error) from the Google redirect', () => {
    expect(parseAuthCallback('phoneagent://auth-callback?code=abc123&sb_flow_id=flow12345678')).toEqual({ code: 'abc123', flowId: 'flow12345678' });
    expect(parseAuthCallback('phoneagent://auth-callback?code=abc123')).toEqual({ code: 'abc123', flowId: null });
    expect(parseAuthCallback('phoneagent://auth-callback?error=access_denied&error_description=User%20cancelled')).toEqual({ error: 'User cancelled' });
    expect(parseAuthCallback('phoneagent://auth-callback')).toEqual({ rejected: 'no_code' });
  });

  it('refuses tokens in the redirect (implicit flow), even next to a code', () => {
    expect(parseAuthCallback('phoneagent://auth-callback#access_token=a.b.c&refresh_token=r1')).toEqual({ rejected: 'tokens_in_url' });
    expect(parseAuthCallback('phoneagent://auth-callback?code=x#refresh_token=r1')).toEqual({ rejected: 'tokens_in_url' });
    expect(parseAuthCallback('phoneagent://auth-callback?access_token=a')).toEqual({ rejected: 'tokens_in_url' });
  });

  it('exchanges the code (with the flow id) and never accepts tokens', async () => {
    const exchangeCodeForSession = jest.fn(async () => ({ error: null }));
    const sb = { auth: { exchangeCodeForSession } };
    await completeOAuthRedirect(sb, 'phoneagent://auth-callback?code=c1&sb_flow_id=flow12345678');
    expect(exchangeCodeForSession).toHaveBeenCalledWith('c1', { flowId: 'flow12345678' });
    await completeOAuthRedirect(sb, 'phoneagent://auth-callback?code=c2');
    expect(exchangeCodeForSession).toHaveBeenLastCalledWith('c2', undefined);

    exchangeCodeForSession.mockClear();
    await expect(completeOAuthRedirect(sb, 'phoneagent://auth-callback#access_token=a&refresh_token=b')).rejects.toThrow(/did not finish/);
    await expect(completeOAuthRedirect(sb, 'phoneagent://auth-callback?error=access_denied')).rejects.toThrow(/refused/);
    expect(exchangeCodeForSession).not.toHaveBeenCalled();

    const failing = { auth: { exchangeCodeForSession: async () => ({ error: new Error('bad verifier') }) } };
    await expect(completeOAuthRedirect(failing, 'phoneagent://auth-callback?code=c3')).rejects.toThrow(/did not finish/);
  });
});

describe('emailed sign-in links (hosted templates without a code)', () => {
  it('asks Supabase to send the link back to the app', async () => {
    const signInWithOtp = jest.fn(async () => ({ error: null }));
    await sendEmailCode({ auth: { signInWithOtp } } as never, ' Me@Example.com ', 'phoneagent://auth-callback');
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: 'me@example.com',
      options: { shouldCreateUser: true, emailRedirectTo: 'phoneagent://auth-callback' },
    });
  });

  it('exchanges each code only once, even if two places finish the same redirect', async () => {
    let resolve!: (v: { error: null }) => void;
    const exchangeCodeForSession = jest.fn(() => new Promise<{ error: null }>((r) => (resolve = r)));
    const sb = { auth: { exchangeCodeForSession } };
    const a = completeOAuthRedirect(sb, 'phoneagent://auth-callback?code=same-code');
    const b = completeOAuthRedirect(sb, 'auth-callback?code=same-code');
    resolve({ error: null });
    await Promise.all([a, b]);
    expect(exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });
});

describe('token auto-refresh follows the app state', () => {
  it('runs only in the foreground and stops on cleanup', () => {
    const auth = { startAutoRefresh: jest.fn(async () => {}), stopAutoRefresh: jest.fn(async () => {}) };
    let listener: (s: string) => void = () => {};
    const remove = jest.fn();
    const appState = { currentState: 'active', addEventListener: (_: 'change', l: (s: string) => void) => ((listener = l), { remove }) };
    const unbind = bindAutoRefresh(auth, appState);
    expect(auth.startAutoRefresh).toHaveBeenCalledTimes(1);
    listener('background');
    expect(auth.stopAutoRefresh).toHaveBeenCalledTimes(1);
    listener('active');
    expect(auth.startAutoRefresh).toHaveBeenCalledTimes(2);
    unbind();
    expect(remove).toHaveBeenCalled();
    expect(auth.stopAutoRefresh).toHaveBeenCalledTimes(2);
  });
});

describe('consent (ONB-3)', () => {
  const row = (o: Partial<{ accepted: boolean; version: string }>) => ({ kind: 'agent_data', version: CONSENT_VERSION, accepted: true, created_at: '', ...o });
  it('is needed when missing, withdrawn, or for an older version', () => {
    expect(needsConsent(null)).toBe(true);
    expect(needsConsent(row({ accepted: false }))).toBe(true);
    expect(needsConsent(row({ version: '2020-01-01' }))).toBe(true);
    expect(needsConsent(row({}))).toBe(false);
  });
});

describe('route gate', () => {
  const s = (o: Partial<Parameters<typeof decideRoute>[0]>) => ({ ready: true, signedIn: false, consent: 'unknown' as const, ...o });
  it('waits until the session is loaded', () => {
    expect(decideRoute(s({ ready: false }), undefined)).toEqual({ wait: true });
  });
  it('sends signed-out users to sign-in, but keeps settings/debug/legal reachable', () => {
    expect(decideRoute(s({}), undefined)).toEqual({ redirect: '/sign-in' });
    expect(decideRoute(s({}), 'delete-account')).toEqual({ redirect: '/sign-in' });
    for (const seg of ['sign-in', 'auth-callback', 'settings', 'debug', 'legal']) expect(decideRoute(s({}), seg)).toEqual({ ok: true });
  });
  it('cannot skip consent', () => {
    for (const c of ['needed', 'error'] as const) {
      expect(decideRoute(s({ signedIn: true, consent: c }), undefined)).toEqual({ redirect: '/consent' });
      expect(decideRoute(s({ signedIn: true, consent: c }), 'consent')).toEqual({ ok: true });
      expect(decideRoute(s({ signedIn: true, consent: c }), 'delete-account')).toEqual({ ok: true });
    }
    expect(decideRoute(s({ signedIn: true, consent: 'unknown' }), undefined)).toEqual({ wait: true });
  });
  it('lets consented users in and moves them off sign-in/consent', () => {
    const ok = s({ signedIn: true, consent: 'given' });
    expect(decideRoute(ok, undefined)).toEqual({ ok: true });
    expect(decideRoute(ok, 'sign-in')).toEqual({ redirect: '/' });
    expect(decideRoute(ok, 'consent')).toEqual({ redirect: '/' });
    expect(decideRoute(ok, 'auth-callback')).toEqual({ redirect: '/' });
    expect(decideRoute(s({ signedIn: true, consent: 'needed' }), 'auth-callback')).toEqual({ redirect: '/consent' });
  });
});

describe('install id', () => {
  it('is 32 hex characters', () => {
    expect(newInstallId()).toMatch(/^[0-9a-f]{32}$/);
    expect(newInstallId(() => 0)).toBe('0'.repeat(32));
  });
});
