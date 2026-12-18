import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { nativeAgent } from '../native/agent';
import { classifyLaunch, nextNonce, setPendingLaunch } from '../voice/entry';

/**
 * CMD-4 entry point for `<scheme>://ask…` links. Any app or web page can open such a link, so only a
 * link carrying the app's per-install token (its own shortcut, notification or assist hand-off) may
 * make the chat listen (src/voice/entry.ts, review M6-round1 MUST-1); anything else just opens the
 * chat with the keyboard. The decision goes to the home screen in memory, with a fresh `listen` value
 * so home reacts even when it was already open. The navigation gate still applies.
 */
export default function Ask() {
  const params = useLocalSearchParams();
  const router = useRouter();
  useEffect(() => {
    setPendingLaunch(classifyLaunch(params, nativeAgent.getLaunchToken()));
    router.dismissTo({ pathname: '/', params: { listen: nextNonce() } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.voice, params.t, params.a, router]);
  return <View testID="ask-forwarding" />;
}
