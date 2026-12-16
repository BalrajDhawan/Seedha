import { friendlyAuthError, isValidCode, isValidEmail, normalizeEmail, parseAuthRedirect } from '../../src/backend/auth';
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
    expect(isValidCode('12a456')).toBe(false);
  });

  it('turns Supabase errors into plain messages', () => {
    expect(friendlyAuthError('Token has expired or is invalid')).toMatch(/wrong or has expired/);
    expect(friendlyAuthError('For security purposes, you can only request this after 60 seconds')).toMatch(/Too many tries/);
    expect(friendlyAuthError('Failed to fetch')).toMatch(/No connection/);
    expect(friendlyAuthError('something else')).toBe('Sign-in did not work. Please try again.');
  });

  it('parses the Google redirect', () => {
    expect(parseAuthRedirect('phoneagent://auth-callback#access_token=a.b.c&refresh_token=r1&expires_in=3600')).toEqual({ accessToken: 'a.b.c', refreshToken: 'r1' });
    expect(parseAuthRedirect('phoneagent://auth-callback?error=access_denied&error_description=User%20cancelled')).toEqual({ error: 'User cancelled' });
    expect(parseAuthRedirect('phoneagent://auth-callback')).toBeNull();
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
    for (const seg of ['sign-in', 'settings', 'debug', 'legal']) expect(decideRoute(s({}), seg)).toEqual({ ok: true });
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
  });
});

describe('install id', () => {
  it('is 32 hex characters', () => {
    expect(newInstallId()).toMatch(/^[0-9a-f]{32}$/);
    expect(newInstallId(() => 0)).toBe('0'.repeat(32));
  });
});
