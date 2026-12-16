import { Pressable, ScrollView, Text, View } from 'react-native';

import { useTheme } from '../ui/AppearanceProvider';
import type { AppearancePrefs } from '../ui/theme';

/** PRIV-4: the app's own accessibility settings. Changes apply at once and are saved on this phone. */
const OPTIONS: { key: keyof AppearancePrefs; title: string; detail: string }[] = [
  { key: 'largeText', title: 'Large text', detail: 'Bigger words and bigger buttons everywhere in the app.' },
  { key: 'highContrast', title: 'High contrast', detail: 'Black text on white, dark buttons and clear borders.' },
  {
    key: 'voiceFirst',
    title: 'Voice-first home screen',
    detail: 'The home screen starts with a big microphone button, so you can speak instead of type.',
  },
];

export default function Display() {
  const { ui, colors, prefs, setPref } = useTheme();
  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="display-screen">
      <Text style={ui.body}>
        These settings are for this app. Your phone&apos;s own font size and display settings work too.
      </Text>
      {OPTIONS.map((o) => {
        const on = prefs[o.key];
        return (
          <Pressable
            key={o.key}
            onPress={() => setPref(o.key, !on)}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={o.title}
            testID={`pref-${o.key}`}
            style={[ui.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[ui.body, { fontWeight: '700' }]}>{o.title}</Text>
              <Text style={ui.muted}>{o.detail}</Text>
            </View>
            <Text
              style={[ui.body, { fontWeight: '700', color: on ? colors.ok : colors.muted, minWidth: 40, textAlign: 'right' }]}
              testID={`pref-${o.key}-value`}
            >
              {on ? 'On' : 'Off'}
            </Text>
          </Pressable>
        );
      })}
      <View style={ui.card} testID="display-preview">
        <Text style={ui.h2}>Preview</Text>
        <Text style={ui.body}>This is how text looks with your settings.</Text>
      </View>
    </ScrollView>
  );
}
