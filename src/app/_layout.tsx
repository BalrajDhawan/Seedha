import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AiConnectionProvider } from '../ai/AiConnectionProvider';
import { analyticsKnownOn, loadSavedFlags, onAnalyticsFlagsChange, startAnalytics } from '../analytics/client';
import { brand } from '../brand';
import { AuthProvider, useAuth } from '../backend/AuthProvider';
import { decideRoute } from '../backend/gate';
import { RemoteConfigProvider } from '../config/RemoteConfigProvider';
import { syncCrashReporting } from '../crash/sentry';
import { SetupProvider, useSetup } from '../onboarding/SetupProvider';
import { AppearanceProvider, useTheme } from '../ui/AppearanceProvider';
import { syncQuickLaunch } from '../voice/launch';
import { loadVoicePrefs } from '../voice/prefs';

export default function RootLayout() {
  // ANL-1: send queued analytics rows (now, when the app comes back, after sign-in).
  useEffect(() => startAnalytics(), []);
  // CMD-4: long-press shortcuts and the optional "Ask" notification, set again at every launch.
  useEffect(() => {
    void loadVoicePrefs(AsyncStorage).then((p) => syncQuickLaunch(p.askNotification));
  }, []);
  return (
    <RemoteConfigProvider>
      <AppearanceProvider>
        <AuthProvider>
          <SetupProvider>
            <AiConnectionProvider>
              <StatusBar style="dark" />
              <Gate />
            </AiConnectionProvider>
          </SetupProvider>
        </AuthProvider>
      </AppearanceProvider>
    </RemoteConfigProvider>
  );
}

/**
 * Sends signed-out users to sign-in, users without consent to the consent screen, and
 * users who have not finished first-run setup to the permission checklist.
 */
function Gate() {
  const { ready, session, consent } = useAuth();
  const setup = useSetup();
  const { colors, fontScale } = useTheme();
  const segments = useSegments();
  const router = useRouter();
  const decision = decideRoute({ ready, signedIn: session !== null, consent, setup: setup.status }, segments[0]);
  const redirect = 'redirect' in decision ? decision.redirect : null;
  // ANL-3 (QUESTIONS 22, owner-agreed): crash reporting runs only after the user accepted the current consent
  // (which names crash reports), only while the account's analytics setting is known to be on (saved on the
  // phone or read from the server), and only with a Sentry DSN in the build. Switching analytics off stops it.
  const [flagsVersion, setFlagsVersion] = useState(0);
  useEffect(() => {
    void loadSavedFlags().then(() => setFlagsVersion((v) => v + 1));
    return onAnalyticsFlagsChange(() => setFlagsVersion((v) => v + 1));
  }, []);
  useEffect(() => {
    syncCrashReporting({ consentGiven: consent === 'given', analyticsOn: analyticsKnownOn });
  }, [consent, flagsVersion]);

  useEffect(() => {
    if (redirect) router.replace(redirect as never);
  }, [redirect, router]);

  return (
    <>
      <Stack
        screenOptions={{
          headerTitleStyle: { fontSize: Math.round(20 * fontScale), color: colors.text },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: brand.displayName }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign in', headerBackVisible: false }} />
        <Stack.Screen name="auth-callback" options={{ title: 'Signing in', headerBackVisible: false }} />
        <Stack.Screen name="consent" options={{ title: 'Before you start', headerBackVisible: false }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="permissions" options={{ title: 'Phone setup' }} />
        <Stack.Screen name="tutorial" options={{ title: 'Try these first' }} />
        <Stack.Screen name="display" options={{ title: 'Text and display' }} />
        <Stack.Screen name="safety" options={{ title: 'Safety' }} />
        <Stack.Screen name="activity" options={{ title: 'Activity log' }} />
        <Stack.Screen name="ai" options={{ title: 'AI connection' }} />
        <Stack.Screen name="ai-help/[provider]" options={{ title: 'Get a key' }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete my account' }} />
        <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
        <Stack.Screen name="debug" options={{ title: 'Debug' }} />
        <Stack.Screen name="voice" options={{ title: 'Voice and quick launch' }} />
        <Stack.Screen name="usage" options={{ title: 'My usage' }} />
        <Stack.Screen name="ask" options={{ headerShown: false }} />
      </Stack>
      {'wait' in decision && (
        <View
          testID="gate-loading"
          style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' }}
        >
          <ActivityIndicator />
        </View>
      )}
    </>
  );
}
