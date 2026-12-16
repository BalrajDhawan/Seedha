import { Link, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { completeOAuthRedirect } from '../backend/auth';
import { getSupabase } from '../backend/supabase';
import { useTheme } from '../ui/AppearanceProvider';

/**
 * Landing screen for `<scheme>://auth-callback?code=…` (emailed sign-in links, and
 * Google sign-in). Exchanges the PKCE code for a session; the route gate then moves
 * the user on to consent or home. On web supabase-js exchanges the code itself.
 */
export default function AuthCallback() {
  const { colors, ui } = useTheme();
  const params = useLocalSearchParams<{ code?: string; error?: string; error_description?: string }>();
  const [exchangeError, setExchangeError] = useState('');
  const urlError = params.error_description ?? params.error;
  const error = urlError ? 'Sign-in was refused or the link has expired. Please try again.' : exchangeError;

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || urlError) return;
    if (Platform.OS === 'web') {
      // supabase-js exchanges the code on web; if nothing happens, don't spin forever.
      const t = setTimeout(() => setExchangeError('Sign-in did not finish. Please try again.'), 15_000);
      return () => clearTimeout(t);
    }
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (typeof v === 'string') q.set(k, v);
    completeOAuthRedirect(sb, `auth-callback?${q.toString()}`).catch((e: Error) => setExchangeError(e.message));
  }, [params, urlError]);

  return (
    <View style={[ui.screen, ui.content]} testID="auth-callback">
      {error ? (
        <>
          <Text style={[ui.body, { color: colors.bad }]} accessibilityRole="alert">
            {error}
          </Text>
          <Link href="/sign-in" style={[ui.body, { color: colors.primary }]}>
            Back to sign-in
          </Link>
        </>
      ) : (
        <>
          <ActivityIndicator />
          <Text style={ui.body}>Signing you in…</Text>
        </>
      )}
    </View>
  );
}
