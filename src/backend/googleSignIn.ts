import type { SupabaseClient } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { completeOAuthRedirect } from './auth';
import { authRedirectUrl } from './redirect';

/**
 * "Continue with Google" through the browser (Supabase OAuth, PKCE flow). On Android
 * this opens a Custom Tab and comes back to `<scheme>://auth-callback?code=…`, which
 * is exchanged for a session together with the code verifier kept in the app; on web
 * the page redirects and supabase-js exchanges the code itself. No Google SDK or
 * SHA-1 registration is needed for this flow (see DECISIONS.md). Returns false if the user closed the browser.
 */
export async function signInWithGoogle(sb: SupabaseClient): Promise<boolean> {
  if (Platform.OS === 'web') {
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: authRedirectUrl() },
    });
    if (error) throw new Error('Google sign-in did not start. Please try again.');
    return true; // the page navigates away
  }
  const redirectTo = authRedirectUrl();
  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw new Error('Google sign-in did not start. Please try again.');
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;
  // PKCE: the redirect has only a one-time code; auth-js holds the verifier.
  await completeOAuthRedirect(sb, result.url);
  return true;
}
