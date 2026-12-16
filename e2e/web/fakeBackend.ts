import type { Page, Route } from '@playwright/test';
import { createHash } from 'crypto';

/**
 * A pretend Supabase for UI tests. Intercepts every request the web build makes to
 * https://backend.test and answers like Auth, PostgREST and the Edge Functions would.
 * Tests inspect `state` to check what the app sent.
 */
export const BACKEND = 'https://backend.test';
export const GOOD_CODE = '123456';

const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

export function fakeJwt(userId: string, email: string): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: userId, email, role: 'authenticated', exp, aud: 'authenticated' })}.sig`;
}

export type FakeState = {
  otpRequests: string[];
  /** The sign-in link each OTP email would contain (Supabase's default template sends only a link). */
  emailLinks: string[];
  consents: { kind: string; version: string; accepted: boolean; created_at: string }[];
  devices: unknown[];
  deleteCalls: unknown[];
  googleAuthorizeUrls: string[];
  /** PKCE token exchanges: what the app sent and whether SHA-256(verifier) matched the challenge. */
  pkceExchanges: { authCode: string; verifierMatched: boolean }[];
  failConsentInsert: boolean;
  /** AI-5 feature flag served by the fake remote-config function. */
  siwcEnabled: boolean;
  /** Every request the app made to the backend (url + headers + body), for "no key leaks" checks (AI-2). */
  allRequests: string[];
};

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
  'access-control-expose-headers': '*',
};

export async function installFakeBackend(page: Page, init: Partial<FakeState> = {}): Promise<FakeState> {
  const state: FakeState = {
    otpRequests: [],
    emailLinks: [],
    consents: [],
    devices: [],
    deleteCalls: [],
    googleAuthorizeUrls: [],
    pkceExchanges: [],
    failConsentInsert: false,
    siwcEnabled: false,
    allRequests: [],
    ...init,
  };
  const challenges = new Map<string, string>(); // auth code -> code_challenge
  const session = (email: string) => ({
    access_token: fakeJwt(user.id, email),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'refresh-1',
    user: { ...user, email },
  });
  const user = { id: '11111111-2222-3333-4444-555555555555', email: 'owner@example.com', aud: 'authenticated', role: 'authenticated' };

  await page.route(`${BACKEND}/**`, async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
      route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
    state.allRequests.push(`${req.method()} ${req.url()} ${JSON.stringify(req.headers())} ${req.postData() ?? ''}`);
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = req.postData() ? (JSON.parse(req.postData()!) as Record<string, unknown>) : {};

    switch (`${req.method()} ${url.pathname}`) {
      case 'POST /auth/v1/otp': {
        state.otpRequests.push(String(body.email));
        // Like Supabase with the default template: the email holds a link that verifies
        // and then redirects to redirect_to with a one-time PKCE code.
        const code = `email-link-${state.otpRequests.length}`;
        challenges.set(code, String(body.code_challenge ?? ''));
        const back = url.searchParams.get('redirect_to') ?? 'http://localhost:3000';
        state.emailLinks.push(`${back}${back.includes('?') ? '&' : '?'}code=${code}`);
        return json({});
      }
      case 'POST /auth/v1/verify': {
        if (body.token !== GOOD_CODE) return json({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403);
        return json(session(String(body.email)));
      }
      case 'POST /auth/v1/token': {
        if (url.searchParams.get('grant_type') !== 'pkce') return json({ msg: 'unsupported grant' }, 400);
        const authCode = String(body.auth_code);
        const verifier = String(body.code_verifier ?? '');
        const expected = challenges.get(authCode);
        const s256 = createHash('sha256').update(verifier).digest('base64url');
        const verifierMatched = !!expected && verifier.length > 0 && s256 === expected;
        state.pkceExchanges.push({ authCode, verifierMatched });
        if (!verifierMatched) return json({ msg: 'invalid flow state' }, 400);
        return json(session(user.email));
      }
      case 'GET /auth/v1/user':
        return json(user);
      case 'POST /auth/v1/logout':
        return route.fulfill({ status: 204, headers: cors });
      case 'GET /auth/v1/authorize': {
        // Pretend Google + Supabase: remember the PKCE challenge, then send the browser back
        // to the app with a one-time code (never tokens).
        state.googleAuthorizeUrls.push(req.url());
        const code = `pkce-code-${state.googleAuthorizeUrls.length}`;
        challenges.set(code, url.searchParams.get('code_challenge') ?? '');
        const back = url.searchParams.get('redirect_to') ?? '/';
        const target = `${back}${back.includes('?') ? '&' : '?'}code=${code}`;
        return route.fulfill({
          status: 200,
          headers: { 'content-type': 'text/html' },
          body: `<p>Pretend Google sign-in page</p><script>setTimeout(() => location.replace(${JSON.stringify(target)}), 300)</script>`,
        });
      }
      case 'GET /rest/v1/consents':
        return json(state.consents.slice(-1));
      case 'POST /rest/v1/consents':
        if (state.failConsentInsert) return json({ message: 'down' }, 500);
        state.consents.push({ ...(body as FakeState['consents'][number]), created_at: new Date().toISOString() });
        return route.fulfill({ status: 201, headers: cors });
      case 'POST /rest/v1/devices':
        state.devices.push(body);
        return route.fulfill({ status: 201, headers: cors });
      case 'POST /rest/v1/rpc/export_my_data':
        return json({
          exported_at: new Date().toISOString(),
          user_id: user.id,
          profile: { id: user.id, share_command_text: false },
          devices: state.devices,
          consents: state.consents,
          tasks: [{ id: 't1', status: 'done' }],
          ai_calls: [],
        });
      case 'POST /functions/v1/delete-account':
        state.deleteCalls.push(body);
        return json({ deleted: true });
      case 'GET /functions/v1/remote-config':
        return json(
          {
            version: state.siwcEnabled ? 12 : 11,
            etag: state.siwcEnabled ? 'e12' : 'e11',
            config: { limits: { max_steps: 25, max_duration_ms: 180000 }, feature_flags: { siwc_enabled: state.siwcEnabled } },
          },
          200,
          { etag: state.siwcEnabled ? '"e12"' : '"e11"' },
        );
      default:
        return json({ message: `fake backend: no handler for ${req.method()} ${url.pathname}` }, 404);
    }
  });
  return state;
}

/**
 * Signs in with the email code flow and (unless told otherwise) accepts consent and
 * walks through first-run setup (permission checklist → "Skip for now" → sample commands
 * → home), like a new user.
 */
export async function signIn(page: Page, opts: { acceptConsent?: boolean; finishSetup?: boolean } = {}): Promise<void> {
  await page.goto('/');
  await page.getByTestId('email-input').fill('owner@example.com');
  await page.getByTestId('send-code').click();
  await page.getByTestId('code-input').fill(GOOD_CODE);
  await page.getByTestId('verify-code').click();
  await page.getByTestId('consent-screen').waitFor();
  if (opts.acceptConsent !== false) {
    await page.getByTestId('consent-accept').click();
    await page.getByTestId('permissions-screen').waitFor();
    if (opts.finishSetup !== false) {
      await page.getByTestId('perm-continue').click();
      await page.getByTestId('tutorial-done').click();
      await page.getByTestId('service-card').waitFor();
    }
  }
}
