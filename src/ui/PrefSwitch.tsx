import { Pressable, Text, View } from 'react-native';

import { useTheme } from './AppearanceProvider';
import type { AppearancePrefs } from './theme';

/** One on/off row for a PRIV-4 display setting. Used on Text and display and in first-run setup. */
export function PrefSwitch({ prefKey, title, detail }: { prefKey: keyof AppearancePrefs; title: string; detail: string }) {
  const { ui, colors, prefs, setPref } = useTheme();
  const on = prefs[prefKey];
  return (
    <Pressable
      onPress={() => setPref(prefKey, !on)}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={title}
      testID={`pref-${prefKey}`}
      style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[ui.body, { fontWeight: '700' }]}>{title}</Text>
        <Text style={ui.muted}>{detail}</Text>
      </View>
      <Text
        style={[ui.body, { fontWeight: '700', color: on ? colors.ok : colors.muted, minWidth: 40, textAlign: 'right' }]}
        testID={`pref-${prefKey}-value`}
      >
        {on ? 'On' : 'Off'}
      </Text>
    </Pressable>
  );
}
