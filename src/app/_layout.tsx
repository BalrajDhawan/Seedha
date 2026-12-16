import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { brand } from '../brand';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack>
        <Stack.Screen name="index" options={{ title: brand.displayName }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="debug" options={{ title: 'Debug' }} />
      </Stack>
    </>
  );
}
