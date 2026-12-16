import type { SupabaseClient } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { parseAuthRedirect } from './auth';

/**
 * "Continue with Google" through the browser (Supabase OAuth). On Android this opens
 * a Custom Tab and comes back to `<scheme>://auth-callback`; on web the page itself
 * redirects. No Google SDK or SHA-1 registration is needed for this flow (see
 * DECISIONS.md). Returns false if the user closed the browser.
 */
export async function signInWithGoogle(sb: SupabaseClient): Promise<boolean> {
  if (Platform.OS === 'web') {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw new Error('Google sign-in did not start. Please try again.');
    return true; // the page navigates away
  }
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw new Error('Google sign-in did not start. Please try again.');
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;
  const parsed = parseAuthRedirect(result.url);
  if (!parsed) throw new Error('Google sign-in did not finish. Please try again.');
  if ('error' in parsed) throw new Error('Google sign-in was refused. Please try again.');
  const { error: setError } = await sb.auth.setSession({
    access_token: parsed.accessToken,
    refresh_token: parsed.refreshToken,
  });
  if (setError) throw new Error('Google sign-in did not finish. Please try again.');
  return true;
}
