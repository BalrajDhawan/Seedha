import { ScrollView, Text, View } from 'react-native';

import { useTheme } from '../ui/AppearanceProvider';
import { PrefSwitch } from '../ui/PrefSwitch';
import type { AppearancePrefs } from '../ui/theme';

/** PRIV-4: the app's own accessibility settings. Changes apply at once and are saved on this phone. */
export const DISPLAY_OPTIONS: { key: keyof AppearancePrefs; title: string; detail: string }[] = [
  { key: 'largeText', title: 'Large text', detail: 'Bigger words and bigger buttons everywhere in the app.' },
  { key: 'highContrast', title: 'High contrast', detail: 'Black text on white, dark buttons and clear borders.' },
  {
    key: 'voiceFirst',
    title: 'Voice-first home screen',
    detail: 'The home screen starts with a big microphone button, so you can speak instead of type.',
  },
];

export default function Display() {
  const { ui } = useTheme();
  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} testID="display-screen">
      <Text style={ui.body}>
        These settings are for this app. Your phone&apos;s own font size and display settings work too.
      </Text>
      {DISPLAY_OPTIONS.map((o) => (
        <PrefSwitch key={o.key} prefKey={o.key} title={o.title} detail={o.detail} />
      ))}
      <View style={ui.card} testID="display-preview">
        <Text style={ui.h2}>Preview</Text>
        <Text style={ui.body}>This is how text looks with your settings.</Text>
      </View>
    </ScrollView>
  );
}
