import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

/**
 * CMD-4 entry point: `<scheme>://ask` (type) and `<scheme>://ask?voice=1` (speak) from the home-screen
 * shortcut, the "Ask" notification and long-press home. Forwards to the home screen (the chat) with
 * a fresh `listen` value, so it reacts even when it was already open. The navigation gate still
 * applies (signed out → sign-in; setup not finished → phone setup).
 */
export default function Ask() {
  const { voice } = useLocalSearchParams<{ voice?: string }>();
  const router = useRouter();
  useEffect(() => {
    const listen = `${voice === '1' ? 'voice' : 'type'}-${Date.now()}`;
    router.dismissTo({ pathname: '/', params: { listen } });
  }, [voice, router]);
  return <View testID="ask-forwarding" />;
}
