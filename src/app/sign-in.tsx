import { Link } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { brand } from '../brand';
import { isValidCode, isValidEmail, sendEmailCode, verifyEmailCode } from '../backend/auth';
import { signInWithGoogle } from '../backend/googleSignIn';
import { authRedirectUrl } from '../backend/redirect';
import { getSupabase } from '../backend/supabase';
import { Button } from '../ui/Button';
import { useTheme } from '../ui/AppearanceProvider';

/** ONB-1: sign up or log in with Google or a one-time email code. */
export default function SignIn() {
  const { colors, ui } = useTheme();
  const sb = getSupabase();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!sb) {
    return (
      <View style={[ui.screen, ui.content]}>
        <Text style={ui.h1}>{brand.displayName}</Text>
        <Text style={ui.body} testID="no-backend">
          This build has no account server configured, so you cannot sign in. (Set EXPO_PUBLIC_SUPABASE_URL and
          EXPO_PUBLIC_SUPABASE_ANON_KEY when building.)
        </Text>
        <Link href="/settings" style={[ui.body, { color: colors.primary }]}>
          Settings
        </Link>
      </View>
    );
  }

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>Welcome to {brand.displayName}</Text>
      <Text style={ui.body}>Sign in to start. New here? Signing in creates your free account.</Text>

      <Button
        title="Continue with Google"
        onPress={() => run(async () => void (await signInWithGoogle(sb)))}
        disabled={busy}
        testID="google-sign-in"
      />

      <Text style={[ui.muted, { textAlign: 'center' }]}>or use your email</Text>

      {!codeSent ? (
        <View style={{ gap: 10 }}>
          <TextInput
            style={ui.input}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            testID="email-input"
            accessibilityLabel="Email address"
          />
          <Button
            title="Email me a code"
            secondary
            disabled={busy || !isValidEmail(email)}
            onPress={() =>
              run(async () => {
                await sendEmailCode(sb, email, authRedirectUrl());
                setCodeSent(true);
                setInfo(
                  `We sent an email to ${email.trim()}. Type the code from it below — or, if it has a sign-in link instead, tap the link on this phone.`,
                );
              })
            }
            testID="send-code"
          />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {!!info && <Text style={ui.body}>{info}</Text>}
          <TextInput
            style={ui.input}
            placeholder="Code from the email"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            value={code}
            onChangeText={setCode}
            testID="code-input"
            accessibilityLabel="Code from the email"
          />
          <Button
            title="Sign in"
            disabled={busy || !isValidCode(code)}
            onPress={() => run(() => verifyEmailCode(sb, email, code))}
            testID="verify-code"
          />
          <Button
            title="Use a different email"
            secondary
            onPress={() => {
              setCodeSent(false);
              setCode('');
              setInfo('');
            }}
          />
        </View>
      )}

      {!!error && (
        <Text style={[ui.body, { color: colors.bad }]} testID="sign-in-error" accessibilityRole="alert">
          {error}
        </Text>
      )}

      <Text style={ui.muted}>
        By continuing you agree to the{' '}
        <Link href="/legal/terms" style={{ color: colors.primary }}>
          Terms
        </Link>{' '}
        and{' '}
        <Link href="/legal/privacy" style={{ color: colors.primary }}>
          Privacy policy
        </Link>
        .
      </Text>
      <Link href="/settings" style={[ui.muted, { color: colors.primary }]} testID="sign-in-settings">
        Settings
      </Link>
    </ScrollView>
  );
}
