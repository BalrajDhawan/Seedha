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

export async function sendEmailCode(sb: SupabaseClient, email: string): Promise<void> {
  const { error } = await sb.auth.signInWithOtp({ email: normalizeEmail(email), options: { shouldCreateUser: true } });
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

/**
 * Reads the tokens Supabase puts in the redirect URL after Google sign-in
 * (implicit flow: `#access_token=…&refresh_token=…`, or `?error=…`).
 */
export function parseAuthRedirect(
  url: string,
): { accessToken: string; refreshToken: string } | { error: string } | null {
  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const parts: string[] = [];
  if (queryIndex >= 0) parts.push(url.slice(queryIndex + 1, hashIndex > queryIndex ? hashIndex : undefined));
  if (hashIndex >= 0) parts.push(url.slice(hashIndex + 1));
  const params = new URLSearchParams(parts.join('&'));
  const error = params.get('error_description') ?? params.get('error');
  if (error) return { error };
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) return { accessToken, refreshToken };
  return null;
}
