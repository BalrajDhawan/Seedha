import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Sign-up / log-in (ONB-1): Google, or a one-time code sent by email.
 * There is no separate "sign up": the first successful sign-in creates the account
 * (and a profile row, via a database trigger).
 */

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export const isValidEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));

/** Supabase email codes are 6 digits by default (configurable up to 10). */
export const isValidCode = (code: string): boolean => /^\d{6,10}$/.test(code.trim());

/**
 * Sends the sign-in email. It contains a 6-digit code when the Supabase template has
 * `{{ .Token }}`; with the default template it contains only a link, which comes back
 * to `redirectTo` (the app's /auth-callback screen) with a PKCE code. The link works
 * on the phone that asked for it (the PKCE verifier is stored there).
 */
export async function sendEmailCode(sb: SupabaseClient, email: string, redirectTo?: string): Promise<void> {
  const { error } = await sb.auth.signInWithOtp({
    email: normalizeEmail(email),
    options: { shouldCreateUser: true, emailRedirectTo: redirectTo },
  });
  if (error) throw new Error(friendlyAuthError(error.message));
}

export async function verifyEmailCode(sb: SupabaseClient, email: string, code: string): Promise<void> {
  const { error } = await sb.auth.verifyOtp({ email: normalizeEmail(email), token: code.trim(), type: 'email' });
  if (error) throw new Error(friendlyAuthError(error.message));
}

/** Turns Supabase auth errors into short, plain messages. */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('expired') || m.includes('invalid') || m.includes('token')) {
    return 'That code is wrong or has expired. Ask for a new code.';
  }
  if (m.includes('rate') || m.includes('too many') || m.includes('security purposes')) {
    return 'Too many tries. Please wait a minute and try again.';
  }
  if (m.includes('network') || m.includes('fetch')) return 'No connection. Check your internet and try again.';
  return 'Sign-in did not work. Please try again.';
}

export type CallbackResult =
  | { code: string; flowId: string | null }
  | { error: string }
  | { rejected: 'tokens_in_url' | 'no_code' };

/**
 * Reads the Google sign-in redirect (`<scheme>://auth-callback?code=…`). PKCE only:
 * a one-time `code` (exchanged together with the verifier that never left the app)
 * or an `error`. A redirect that carries tokens (implicit flow) is refused, because
 * on Android another app could register the same scheme and receive them.
 */
export function parseAuthCallback(url: string): CallbackResult {
  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const query = queryIndex >= 0 ? url.slice(queryIndex + 1, hashIndex > queryIndex ? hashIndex : undefined) : '';
  const fragment = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
  const q = new URLSearchParams(query);
  const f = new URLSearchParams(fragment);
  const tokenKeys = ['access_token', 'refresh_token', 'provider_token', 'provider_refresh_token'];
  if (tokenKeys.some((k) => q.has(k) || f.has(k))) return { rejected: 'tokens_in_url' };
  const error = q.get('error_description') ?? q.get('error') ?? f.get('error_description') ?? f.get('error');
  if (error) return { error };
  const code = q.get('code');
  if (!code) return { rejected: 'no_code' };
  return { code, flowId: q.get('sb_flow_id') };
}

type CodeExchanger = {
  auth: {
    exchangeCodeForSession(code: string, options?: { flowId?: string }): Promise<{ error: unknown }>;
  };
};

// One exchange per code: on Android the Google redirect reaches both the browser
// session and the /auth-callback route, and a code can only be exchanged once.
const exchanges = new Map<string, Promise<void>>();

/**
 * Finishes Google sign-in or an emailed sign-in link from the redirect URL.
 * Throws a plain-language error on any problem.
 */
export function completeOAuthRedirect(sb: CodeExchanger, url: string): Promise<void> {
  const r = parseAuthCallback(url);
  if ('rejected' in r) return Promise.reject(new Error('Sign-in did not finish. Please try again.'));
  if ('error' in r) return Promise.reject(new Error('Sign-in was refused or the link has expired. Please try again.'));
  const existing = exchanges.get(r.code);
  if (existing) return existing;
  const p = (async () => {
    const { error } = await sb.auth.exchangeCodeForSession(r.code, r.flowId ? { flowId: r.flowId } : undefined);
    if (error) throw new Error('Sign-in did not finish. Open the link on the same phone where you asked for it, or ask for a new one.');
  })();
  exchanges.set(r.code, p);
  return p;
}
