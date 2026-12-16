import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { brand } from '../brand';
import { AuthProvider, useAuth } from '../backend/AuthProvider';
import { decideRoute } from '../backend/gate';
import { RemoteConfigProvider } from '../config/RemoteConfigProvider';

export default function RootLayout() {
  return (
    <RemoteConfigProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Gate />
      </AuthProvider>
    </RemoteConfigProvider>
  );
}

/** Sends signed-out users to sign-in and users without consent to the consent screen. */
function Gate() {
  const { ready, session, consent } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const decision = decideRoute({ ready, signedIn: session !== null, consent }, segments[0]);
  const redirect = 'redirect' in decision ? decision.redirect : null;

  useEffect(() => {
    if (redirect) router.replace(redirect as never);
  }, [redirect, router]);

  return (
    <>
      <Stack>
        <Stack.Screen name="index" options={{ title: brand.displayName }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign in', headerBackVisible: false }} />
        <Stack.Screen name="auth-callback" options={{ title: 'Signing in', headerBackVisible: false }} />
        <Stack.Screen name="consent" options={{ title: 'Before you start', headerBackVisible: false }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="delete-account" options={{ title: 'Delete my account' }} />
        <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
        <Stack.Screen name="debug" options={{ title: 'Debug' }} />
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
