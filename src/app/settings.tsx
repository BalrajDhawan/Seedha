import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';

import { buildInfo } from '../config/build';
import { ui } from '../ui/theme';

export const DEBUG_UNLOCK_TAPS = 7;

/** M0 settings: only the version line (tap it 7 times for the Debug screen in dev/preview builds). */
export default function Settings() {
  const router = useRouter();
  const taps = useRef(0);
  const [hint, setHint] = useState('');

  const onVersionPress = () => {
    if (!buildInfo.debugTools) return;
    taps.current += 1;
    const left = DEBUG_UNLOCK_TAPS - taps.current;
    if (left <= 0) {
      taps.current = 0;
      setHint('');
      router.push('/debug');
    } else if (left <= 3) {
      setHint(`${left} more taps for Debug`);
    }
  };

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content}>
      <Pressable onPress={onVersionPress} testID="version" accessibilityRole="text">
        <Text style={ui.body}>
          Version {buildInfo.appVersion} ({buildInfo.buildProfile})
        </Text>
      </Pressable>
      {!!hint && (
        <Text style={ui.muted} testID="debug-hint">
          {hint}
        </Text>
      )}
    </ScrollView>
  );
}
